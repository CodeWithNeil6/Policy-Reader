import io
import zipfile
from datetime import datetime, timedelta, timezone
from types import SimpleNamespace
from unittest.mock import patch
from uuid import UUID, uuid4

import jwt
import pytest
from cryptography.hazmat.primitives.asymmetric import ec
from fastapi.testclient import TestClient

from app.core.config import get_settings
from app.db.database import get_rls_db_session
from app.main import app

_PRIVATE_KEY = ec.generate_private_key(ec.SECP256R1())
_PUBLIC_KEY = _PRIVATE_KEY.public_key()

USER_A_ID = uuid4()
USER_B_ID = uuid4()


def _make_token(sub: UUID) -> str:
    settings = get_settings()
    now = datetime.now(timezone.utc)
    payload = {
        "sub": str(sub),
        "email": f"{str(sub)[:6]}@example.com",
        "role": "authenticated",
        "aud": "authenticated",
        "iss": f"{settings.supabase_url.rstrip('/')}/auth/v1",
        "iat": int(now.timestamp()),
        "exp": int((now + timedelta(minutes=15)).timestamp()),
    }
    return jwt.encode(payload, _PRIVATE_KEY, algorithm="ES256", headers={"kid": "test-kid"})


def _valid_docx_bytes() -> bytes:
    buf = io.BytesIO()
    with zipfile.ZipFile(buf, "w") as zf:
        zf.writestr("[Content_Types].xml", "<Types></Types>")
        zf.writestr("word/document.xml", "<w:document></w:document>")
    return buf.getvalue()


SAMPLE_VALID_FILES = [
    ("lease.pdf", b"%PDF-1.4\n1 0 obj\n<<>>\nendobj\n", "application/pdf"),
    ("offer.docx", _valid_docx_bytes(), "application/vnd.openxmlformats-officedocument.wordprocessingml.document"),
    ("terms.txt", b"Standard legal agreement terms and conditions.", "text/plain"),
    ("scan1.jpg", b"\xff\xd8\xff\xe0\x00\x10JFIF", "image/jpeg"),
    ("scan2.jpeg", b"\xff\xd8\xff\xe1\x00\x10Exif", "image/jpeg"),
    ("scan3.png", b"\x89PNG\r\n\x1a\n\x00\x00\x00\rIHDR", "image/png"),
    ("scan4.webp", b"RIFF\x00\x00\x00\x00WEBPVP8 ", "image/webp"),
]


class _FakeResult:
    def __init__(self, rows=None, scalar_val=None):
        self._rows = rows or []
        self._scalar = scalar_val

    def mappings(self):
        return self

    def scalars(self):
        return self

    def first(self):
        return self._rows[0] if self._rows else None

    def one(self):
        return self._rows[0]

    def all(self):
        return self._rows

    def scalar(self):
        return self._scalar


class _InMemoryDocSession:
    """Simulates RLS-enforced documents + document_versions tables."""

    def __init__(self, scoped_user_id: UUID, state: dict):
        self.scoped_user_id = scoped_user_id
        self.state = state

    async def execute(self, statement, params=None):
        sql = str(statement)
        params = params or {}

        if "FROM public.document_versions" in sql and "file_sha256" in sql:
            sha = params["sha256"]
            matches = [
                {"document_id": v["document_id"]}
                for v in self.state["versions"].values()
                if v["user_id"] == self.scoped_user_id and v["file_sha256"] == sha
            ]
            return _FakeResult(matches)

        if "INSERT INTO public.documents" in sql:
            if self.state.get("fail_db_insert"):
                raise RuntimeError("Simulated PostgreSQL insert failure")
            now = datetime.now(timezone.utc)
            doc_id = UUID(params["id"])
            row = {
                "id": doc_id,
                "user_id": UUID(params["user_id"]),
                "case_id": params["case_id"],
                "title": params["title"],
                "category": params["category"],
                "status": "uploaded",
                "page_count": 0,
                "processed_pages": 0,
                "warning_summary": None,
                "error_summary": None,
                "last_analyzed_at": None,
                "last_accessed_at": None,
                "created_at": now,
                "updated_at": now,
            }
            self.state["documents"][doc_id] = row
            return _FakeResult([row])

        if "INSERT INTO public.document_versions" in sql:
            ver_id = UUID(params["id"])
            self.state["versions"][ver_id] = {
                "id": ver_id,
                "document_id": UUID(params["document_id"]),
                "user_id": UUID(params["user_id"]),
                "version_number": 1,
                "file_name": params["file_name"],
                "mime_type": params["mime_type"],
                "file_size_bytes": params["file_size_bytes"],
                "storage_bucket": "documents",
                "storage_path": params["storage_path"],
                "file_sha256": params["file_sha256"],
                "is_current": True,
            }
            return _FakeResult([])

        if "SELECT COUNT(*) FROM public.documents" in sql:
            rows = self._filtered_docs(params)
            return _FakeResult(scalar_val=len(rows))

        if "FROM public.documents d" in sql and "WHERE d.id = :document_id" in sql:
            doc_id = UUID(params["document_id"])
            d = self.state["documents"].get(doc_id)
            if not d or d["user_id"] != self.scoped_user_id:
                return _FakeResult([])
            return _FakeResult([self._join_doc(d)])

        if "FROM public.documents d" in sql and "ORDER BY d.created_at DESC" in sql:
            rows = [self._join_doc(d) for d in self._filtered_docs(params)]
            rows.sort(key=lambda r: r["created_at"], reverse=True)
            offset = params.get("offset", 0)
            limit = params.get("limit", 20)
            return _FakeResult(rows[offset : offset + limit])

        if "UPDATE public.documents" in sql:
            doc_id = UUID(params["document_id"])
            d = self.state["documents"].get(doc_id)
            if not d or d["user_id"] != self.scoped_user_id:
                return _FakeResult([])
            if "title" in params:
                d["title"] = params["title"]
            if "category" in params:
                d["category"] = params["category"]
            d["updated_at"] = datetime.now(timezone.utc)
            return _FakeResult([{"id": doc_id}])

        if "SELECT storage_path" in sql and "FROM public.document_versions" in sql:
            doc_id = UUID(params["document_id"])
            paths = [
                v["storage_path"]
                for v in self.state["versions"].values()
                if v["document_id"] == doc_id and v["user_id"] == self.scoped_user_id
            ]
            return _FakeResult(paths)

        if "DELETE FROM public.documents" in sql:
            doc_id = UUID(params["document_id"])
            d = self.state["documents"].get(doc_id)
            if not d or d["user_id"] != self.scoped_user_id:
                return _FakeResult([])
            del self.state["documents"][doc_id]
            for vid in [k for k, v in self.state["versions"].items() if v["document_id"] == doc_id]:
                del self.state["versions"][vid]
            return _FakeResult([{"id": doc_id}])

        return _FakeResult([])

    def _filtered_docs(self, params: dict) -> list:
        out = [d for d in self.state["documents"].values() if d["user_id"] == self.scoped_user_id]
        if "category" in params:
            out = [d for d in out if d["category"] == params["category"]]
        if "status_filter" in params:
            out = [d for d in out if d["status"] == params["status_filter"]]
        if "search" in params:
            q = params["search"].strip("%").lower()
            out = [d for d in out if q in d["title"].lower() or q in d["case_id"].lower()]
        return out

    def _join_doc(self, d: dict) -> dict:
        ver = next(
            (v for v in self.state["versions"].values() if v["document_id"] == d["id"] and v["is_current"]),
            None,
        )
        return {
            **d,
            "file_name": ver["file_name"] if ver else None,
            "mime_type": ver["mime_type"] if ver else None,
            "file_size_bytes": ver["file_size_bytes"] if ver else None,
            "storage_path": ver["storage_path"] if ver else None,
            "version_number": ver["version_number"] if ver else None,
        }


@pytest.fixture()
def doc_env():
    state = {"documents": {}, "versions": {}, "storage": {}, "fail_db_insert": False}

    class _FakeBucket:
        def upload(self, path, file, file_options=None):
            if state.get("fail_storage_upload"):
                raise RuntimeError("Simulated Storage upload error")
            state["storage"][path] = file

        def create_signed_url(self, path, expires_in):
            if path not in state["storage"]:
                raise FileNotFoundError("Missing object")
            return {"signedURL": f"https://deqcjioxkrawdfbqdxat.supabase.co/storage/v1/object/sign/documents/{path}?token=shortlived&exp={expires_in}"}

        def remove(self, paths):
            if state.get("fail_storage_delete"):
                raise RuntimeError("Simulated Storage delete error")
            for p in paths:
                state["storage"].pop(p, None)

    fake_admin = SimpleNamespace(storage=SimpleNamespace(from_=lambda _b: _FakeBucket()))

    class _FakeJWKClient:
        def get_signing_key_from_jwt(self, _t):
            return SimpleNamespace(key=_PUBLIC_KEY)

    with (
        patch("app.core.security.get_jwks_client", return_value=_FakeJWKClient()),
        patch("app.services.storage_service.get_supabase_admin_client", return_value=fake_admin),
    ):
        yield state

    app.dependency_overrides.clear()


def _act_as(user_id: UUID, state: dict):
    async def _dep():
        yield _InMemoryDocSession(user_id, state)

    app.dependency_overrides[get_rls_db_session] = _dep


@pytest.mark.parametrize("filename,content,expected_mime", SAMPLE_VALID_FILES)
def test_upload_all_supported_file_types(doc_env, filename, content, expected_mime):
    _act_as(USER_A_ID, doc_env)
    client = TestClient(app)
    token = _make_token(USER_A_ID)

    res = client.post(
        "/api/v1/documents/upload",
        headers={"Authorization": f"Bearer {token}"},
        files={"file": (filename, content, expected_mime)},
        data={"category": "Rental Agreement"},
    )
    assert res.status_code == 201
    body = res.json()
    assert body["user_id"] == str(USER_A_ID)
    assert body["mime_type"] == expected_mime
    assert body["storage_path"].startswith(f"{USER_A_ID}/{body['id']}/")
    assert body["storage_path"] in doc_env["storage"]


def test_upload_rejects_unsupported_invalid_empty_and_oversized(doc_env):
    _act_as(USER_A_ID, doc_env)
    client = TestClient(app)
    token = _make_token(USER_A_ID)

    # Empty file
    empty_res = client.post(
        "/api/v1/documents/upload",
        headers={"Authorization": f"Bearer {token}"},
        files={"file": ("empty.pdf", b"", "application/pdf")},
    )
    assert empty_res.status_code == 400

    # Unsupported extension
    unsup_res = client.post(
        "/api/v1/documents/upload",
        headers={"Authorization": f"Bearer {token}"},
        files={"file": ("script.exe", b"MZ...", "application/octet-stream")},
    )
    assert unsup_res.status_code == 415

    # Invalid PDF signature
    bad_sig = client.post(
        "/api/v1/documents/upload",
        headers={"Authorization": f"Bearer {token}"},
        files={"file": ("fake.pdf", b"NOT_A_PDF_HEADER", "application/pdf")},
    )
    assert bad_sig.status_code == 400

    # Oversized (> 25 MB)
    too_big = client.post(
        "/api/v1/documents/upload",
        headers={"Authorization": f"Bearer {token}"},
        files={"file": ("huge.pdf", b"%PDF-" + b"0" * (25 * 1024 * 1024 + 1), "application/pdf")},
    )
    assert too_big.status_code == 413


def test_list_pagination_get_update_download_delete(doc_env):
    _act_as(USER_A_ID, doc_env)
    client = TestClient(app)
    token = _make_token(USER_A_ID)

    created_ids = []
    for i in range(3):
        res = client.post(
            "/api/v1/documents/upload",
            headers={"Authorization": f"Bearer {token}"},
            files={"file": (f"doc_{i}.txt", f"Agreement content #{i}".encode(), "text/plain")},
            data={"category": "Employment Contract"},
        )
        assert res.status_code == 201
        created_ids.append(res.json()["id"])

    # Duplicate upload blocked by default
    dup_res = client.post(
        "/api/v1/documents/upload",
        headers={"Authorization": f"Bearer {token}"},
        files={"file": ("doc_0.txt", b"Agreement content #0", "text/plain")},
    )
    assert dup_res.status_code == 409

    # Pagination
    page1 = client.get(
        "/api/v1/documents?limit=2&offset=0",
        headers={"Authorization": f"Bearer {token}"},
    )
    assert page1.status_code == 200
    assert page1.json()["total"] == 3
    assert len(page1.json()["items"]) == 2

    # Metadata retrieval & update
    doc_id = created_ids[0]
    get_res = client.get(f"/api/v1/documents/{doc_id}", headers={"Authorization": f"Bearer {token}"})
    assert get_res.status_code == 200

    patch_res = client.patch(
        f"/api/v1/documents/{doc_id}",
        headers={"Authorization": f"Bearer {token}"},
        json={"title": "Renamed_Offer.txt"},
    )
    assert patch_res.status_code == 200
    assert patch_res.json()["title"] == "Renamed_Offer.txt"

    # Signed download URL
    dl_res = client.get(
        f"/api/v1/documents/{doc_id}/download",
        headers={"Authorization": f"Bearer {token}"},
    )
    assert dl_res.status_code == 200
    assert "token=shortlived" in dl_res.json()["signed_url"]

    # Delete removes both storage object and DB row
    del_res = client.delete(f"/api/v1/documents/{doc_id}", headers={"Authorization": f"Bearer {token}"})
    assert del_res.status_code == 200
    assert del_res.json()["deleted_storage_objects"] == 1
    assert len(doc_env["storage"]) == 2


def test_user_isolation_and_unauthorized_access(doc_env):
    client = TestClient(app)

    # Missing JWT
    assert client.get("/api/v1/documents").status_code == 401

    # User A uploads a private document
    _act_as(USER_A_ID, doc_env)
    token_a = _make_token(USER_A_ID)
    up = client.post(
        "/api/v1/documents/upload",
        headers={"Authorization": f"Bearer {token_a}"},
        files={"file": ("secret.pdf", b"%PDF-1.7\nConfidential", "application/pdf")},
    )
    assert up.status_code == 201
    doc_a_id = up.json()["id"]

    # User B cannot list, get, download, rename, or delete User A's document
    _act_as(USER_B_ID, doc_env)
    token_b = _make_token(USER_B_ID)

    assert client.get("/api/v1/documents", headers={"Authorization": f"Bearer {token_b}"}).json()["total"] == 0
    assert client.get(f"/api/v1/documents/{doc_a_id}", headers={"Authorization": f"Bearer {token_b}"}).status_code == 404
    assert client.get(f"/api/v1/documents/{doc_a_id}/download", headers={"Authorization": f"Bearer {token_b}"}).status_code == 404
    assert client.patch(f"/api/v1/documents/{doc_a_id}", headers={"Authorization": f"Bearer {token_b}"}, json={"title": "Hack"}).status_code == 404
    assert client.delete(f"/api/v1/documents/{doc_a_id}", headers={"Authorization": f"Bearer {token_b}"}).status_code == 404


def test_storage_failure_and_db_failure_prevent_orphans(doc_env):
    _act_as(USER_A_ID, doc_env)
    client = TestClient(app)
    token = _make_token(USER_A_ID)

    # 1. Storage upload fails -> 502, zero DB rows created
    doc_env["fail_storage_upload"] = True
    res_storage_fail = client.post(
        "/api/v1/documents/upload",
        headers={"Authorization": f"Bearer {token}"},
        files={"file": ("fail.pdf", b"%PDF-1.5\n", "application/pdf")},
    )
    assert res_storage_fail.status_code == 502
    assert len(doc_env["documents"]) == 0
    doc_env["fail_storage_upload"] = False

    # 2. DB insert fails -> 500, compensating Storage delete leaves zero orphaned objects
    doc_env["fail_db_insert"] = True
    res_db_fail = client.post(
        "/api/v1/documents/upload",
        headers={"Authorization": f"Bearer {token}"},
        files={"file": ("rollback.pdf", b"%PDF-1.5\n", "application/pdf")},
    )
    assert res_db_fail.status_code == 500
    assert len(doc_env["storage"]) == 0
    assert len(doc_env["documents"]) == 0
