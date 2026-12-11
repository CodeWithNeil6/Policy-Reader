import io
import json
from datetime import datetime, timedelta, timezone
from types import SimpleNamespace
from unittest.mock import patch
from uuid import UUID, uuid4

import docx
import fitz
import jwt
import pytest
from cryptography.hazmat.primitives.asymmetric import ec
from fastapi.testclient import TestClient

from app.core.config import get_settings
from app.db.database import get_privileged_db_session, get_rls_db_session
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


def _build_pdf(pages_text: list[str], password: str | None = None) -> bytes:
    doc = fitz.open()
    for txt in pages_text:
        page = doc.new_page()
        if txt:
            page.insert_text((72, 72), txt)
    buf = io.BytesIO()
    if password:
        doc.save(
            buf,
            encryption=fitz.PDF_ENCRYPT_AES_256,
            owner_pw=password,
            user_pw=password,
        )
    else:
        doc.save(buf)
    doc.close()
    return buf.getvalue()


def _build_docx(paragraphs: list[str], tables: list[list[list[str]]] | None = None) -> bytes:
    d = docx.Document()
    for p in paragraphs:
        d.add_paragraph(p)
    for tbl_data in tables or []:
        t = d.add_table(rows=len(tbl_data), cols=len(tbl_data[0]))
        for r_idx, row in enumerate(tbl_data):
            for c_idx, val in enumerate(row):
                t.cell(r_idx, c_idx).text = val
    buf = io.BytesIO()
    d.save(buf)
    return buf.getvalue()


class _FakeResult:
    def __init__(self, rows=None):
        self._rows = rows or []

    def mappings(self):
        return self

    def first(self):
        return self._rows[0] if self._rows else None

    def one(self):
        return self._rows[0]

    def all(self):
        return self._rows


class _InMemoryProcessingSession:
    def __init__(self, scoped_user_id: UUID | None, state: dict):
        self.scoped_user_id = scoped_user_id  # None => privileged session
        self.state = state

    async def commit(self):
        return None

    async def execute(self, statement, params=None):
        sql = str(statement)
        params = params or {}

        if "FROM public.documents d" in sql and "WHERE d.id = :document_id" in sql:
            doc_id = UUID(params["document_id"])
            d = self.state["documents"].get(doc_id)
            if not d or (self.scoped_user_id and d["user_id"] != self.scoped_user_id):
                return _FakeResult([])
            v = self.state["versions"].get(doc_id)
            return _FakeResult(
                [
                    {
                        "document_id": d["id"],
                        "user_id": d["user_id"],
                        "title": d["title"],
                        "doc_status": d["status"],
                        "page_count": d["page_count"],
                        "processed_pages": d["processed_pages"],
                        "version_id": v["id"] if v else None,
                        "mime_type": v["mime_type"] if v else None,
                        "storage_path": v["storage_path"] if v else None,
                    }
                ]
            )

        if "FROM public.processing_jobs" in sql and "SELECT" in sql:
            doc_id = UUID(params["document_id"])
            jobs = [
                j
                for j in self.state["jobs"]
                if j["document_id"] == doc_id
                and (not self.scoped_user_id or j["user_id"] == self.scoped_user_id)
            ]
            jobs.sort(key=lambda j: j["created_at"], reverse=True)
            return _FakeResult(jobs[:1])

        if "INSERT INTO public.processing_jobs" in sql:
            now = datetime.now(timezone.utc)
            job = {
                "id": UUID(params["id"]),
                "document_id": UUID(params["document_id"]),
                "version_id": UUID(params["version_id"]),
                "user_id": UUID(params["user_id"]),
                "current_stage": "extracting_text",
                "overall_status": "extracting_text",
                "progress_percent": 25,
                "status_description": "Downloading file and extracting text...",
                "stages_json": json.loads(params["stages"]),
                "error_message": None,
                "retry_count": params["retry_count"],
                "started_at": params["started_at"],
                "completed_at": None,
                "created_at": now,
                "updated_at": now,
            }
            self.state["jobs"].append(job)
            return _FakeResult([])

        if "UPDATE public.processing_jobs" in sql:
            job_id = UUID(params["job_id"])
            for j in self.state["jobs"]:
                if j["id"] == job_id:
                    if "overall_status = 'failed'" in sql:
                        j["overall_status"] = "failed"
                        j["current_stage"] = "extracting_text"
                        j["progress_percent"] = 0
                        j["error_message"] = params["msg"]
                        j["status_description"] = params["msg"]
                    else:
                        j["overall_status"] = params["overall_status"]
                        j["current_stage"] = params["current_stage"]
                        j["progress_percent"] = params["progress"]
                        j["status_description"] = params["msg"]
                        j["error_message"] = None
                        j["completed_at"] = params["completed_at"]
                    j["stages_json"] = json.loads(params["stages"])
                    j["updated_at"] = datetime.now(timezone.utc)
            return _FakeResult([])

        if "UPDATE public.documents" in sql:
            doc_id = UUID(params.get("id") or params.get("document_id"))
            d = self.state["documents"].get(doc_id)
            if d:
                if "status = 'extracting_text'" in sql:
                    d["status"] = "extracting_text"
                    d["error_summary"] = None
                elif "status = 'failed'" in sql:
                    d["status"] = "failed"
                    d["error_summary"] = params["msg"]
                else:
                    d["status"] = params["status"]
                    d["page_count"] = params["page_count"]
                    d["processed_pages"] = params["processed_pages"]
                    d["warning_summary"] = params["warning_summary"]
                    d["error_summary"] = None
            return _FakeResult([])

        if "INSERT INTO public.document_pages" in sql:
            if self.state.get("fail_page_persist"):
                raise RuntimeError("Simulated page persistence failure")
            key = (UUID(params["version_id"]), params["page_number"])
            existing = self.state["pages"].get(key)
            page_id = existing["id"] if existing else uuid4()
            self.state["pages"][key] = {
                "id": page_id,
                "document_id": UUID(params["document_id"]),
                "version_id": UUID(params["version_id"]),
                "user_id": UUID(params["user_id"]),
                "page_number": params["page_number"],
                "section_label": params["section_label"],
                "heading": params["heading"],
                "ocr_confidence": params.get("ocr_confidence"),
                "is_unreadable": params["is_unreadable"],
                "unreadable_reason": params["unreadable_reason"],
            }
            return _FakeResult([(page_id,)])

        if "INSERT INTO public.extracted_content" in sql:
            page_id = UUID(params["page_id"])
            self.state["contents"][page_id] = {
                "page_id": page_id,
                "raw_text": params["raw_text"],
                "extraction_method": params["extraction_method"],
            }
            return _FakeResult([])

        if "FROM public.document_pages p" in sql:
            doc_id = UUID(params["document_id"])
            ver_id = UUID(params["version_id"])
            rows = []
            for p in sorted(self.state["pages"].values(), key=lambda x: x["page_number"]):
                if p["document_id"] == doc_id and p["version_id"] == ver_id:
                    ec = self.state["contents"].get(p["id"], {})
                    rows.append(
                        {
                            "page_number": p["page_number"],
                            "section_label": p["section_label"],
                            "heading": p["heading"],
                            "ocr_confidence": p.get("ocr_confidence"),
                            "is_unreadable": p["is_unreadable"],
                            "unreadable_reason": p["unreadable_reason"],
                            "extraction_method": ec.get("extraction_method"),
                            "raw_text": ec.get("raw_text", ""),
                        }
                    )
            return _FakeResult(rows)

        return _FakeResult([])


@pytest.fixture()
def proc_env():
    state = {
        "documents": {},
        "versions": {},
        "jobs": [],
        "pages": {},
        "contents": {},
        "storage": {},
        "fail_page_persist": False,
    }

    class _FakeBucket:
        def download(self, path):
            if path not in state["storage"]:
                raise FileNotFoundError("object not found")
            return state["storage"][path]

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


def _seed_doc(state: dict, user_id: UUID, filename: str, mime_type: str, content: bytes | None) -> UUID:
    doc_id = uuid4()
    ver_id = uuid4()
    path = f"{user_id}/{doc_id}/{ver_id}/{filename}"
    state["documents"][doc_id] = {
        "id": doc_id,
        "user_id": user_id,
        "title": filename,
        "status": "uploaded",
        "page_count": 0,
        "processed_pages": 0,
        "warning_summary": None,
        "error_summary": None,
    }
    state["versions"][doc_id] = {
        "id": ver_id,
        "document_id": doc_id,
        "mime_type": mime_type,
        "storage_path": path,
    }
    if content is not None:
        state["storage"][path] = content
    return doc_id


def _act_as(user_id: UUID, state: dict):
    async def _rls():
        yield _InMemoryProcessingSession(user_id, state)

    async def _priv():
        yield _InMemoryProcessingSession(None, state)

    app.dependency_overrides[get_rls_db_session] = _rls
    app.dependency_overrides[get_privileged_db_session] = _priv


def test_pdf_single_multi_page_scanned_corrupted_and_password(proc_env):
    _act_as(USER_A_ID, proc_env)
    client = TestClient(app)
    token = _make_token(USER_A_ID)

    # Single-page PDF
    d1 = _seed_doc(proc_env, USER_A_ID, "single.pdf", "application/pdf", _build_pdf(["Clause 1: Monthly rent INR 50,000."]))
    r1 = client.post(f"/api/v1/documents/{d1}/process", headers={"Authorization": f"Bearer {token}"})
    assert r1.status_code == 200
    assert r1.json()["overall_status"] == "completed"
    assert r1.json()["total_pages"] == 1

    # Multi-page PDF preserves ordering
    d2 = _seed_doc(proc_env, USER_A_ID, "multi.pdf", "application/pdf", _build_pdf(["Page One Text", "Page Two Text", "Page Three Text"]))
    r2 = client.post(f"/api/v1/documents/{d2}/process", headers={"Authorization": f"Bearer {token}"})
    assert r2.status_code == 200
    assert r2.json()["processed_pages"] == 3
    content = client.get(f"/api/v1/documents/{d2}/content", headers={"Authorization": f"Bearer {token}"}).json()
    assert [p["page_number"] for p in content["pages"]] == [1, 2, 3]
    assert "Page Two Text" in content["pages"][1]["raw_text"]

    # Blank / no-text PDF -> Stage 5 runs OCR and flags blank pages as completed_with_warnings
    d3 = _seed_doc(proc_env, USER_A_ID, "scanned.pdf", "application/pdf", _build_pdf(["", ""]))
    with patch("app.services.ocr_service._resolve_tesseract_cmd", return_value="tesseract"):
        r3 = client.post(f"/api/v1/documents/{d3}/process", headers={"Authorization": f"Bearer {token}"})
    assert r3.status_code == 200
    assert r3.json()["overall_status"] == "completed_with_warnings"
    assert r3.json()["processed_pages"] == 0

    # Corrupted PDF -> 422 and job marked failed
    d4 = _seed_doc(proc_env, USER_A_ID, "corrupt.pdf", "application/pdf", b"%PDF-1.4\ncorrupted-garbage")
    r4 = client.post(f"/api/v1/documents/{d4}/process", headers={"Authorization": f"Bearer {token}"})
    assert r4.status_code == 422
    st4 = client.get(f"/api/v1/documents/{d4}/processing-status", headers={"Authorization": f"Bearer {token}"}).json()
    assert st4["overall_status"] == "failed"

    # Password-protected PDF -> 422 and job marked failed
    d5 = _seed_doc(proc_env, USER_A_ID, "locked.pdf", "application/pdf", _build_pdf(["Secret"], password="secret123"))
    r5 = client.post(f"/api/v1/documents/{d5}/process", headers={"Authorization": f"Bearer {token}"})
    assert r5.status_code == 422
    st5 = client.get(f"/api/v1/documents/{d5}/processing-status", headers={"Authorization": f"Bearer {token}"}).json()
    assert st5["overall_status"] == "failed"


def test_docx_normal_tables_empty_and_corrupted(proc_env):
    _act_as(USER_A_ID, proc_env)
    client = TestClient(app)
    token = _make_token(USER_A_ID)
    mime = "application/vnd.openxmlformats-officedocument.wordprocessingml.document"

    # Normal + tables
    docx_bytes = _build_docx(
        ["Employment Agreement"],
        tables=[[["Field", "Value"], ["Salary", "INR 28,00,000"]]],
    )
    d1 = _seed_doc(proc_env, USER_A_ID, "offer.docx", mime, docx_bytes)
    r1 = client.post(f"/api/v1/documents/{d1}/process", headers={"Authorization": f"Bearer {token}"})
    assert r1.status_code == 200
    c1 = client.get(f"/api/v1/documents/{d1}/content", headers={"Authorization": f"Bearer {token}"}).json()
    assert "Salary | INR 28,00,000" in c1["pages"][0]["raw_text"]

    # Empty DOCX -> 422
    d2 = _seed_doc(proc_env, USER_A_ID, "empty.docx", mime, _build_docx([]))
    assert client.post(f"/api/v1/documents/{d2}/process", headers={"Authorization": f"Bearer {token}"}).status_code == 422

    # Corrupted DOCX -> 422
    d3 = _seed_doc(proc_env, USER_A_ID, "corrupt.docx", mime, b"PK\x03\x04brokenzip")
    assert client.post(f"/api/v1/documents/{d3}/process", headers={"Authorization": f"Bearer {token}"}).status_code == 422


def test_txt_utf8_bom_unicode_and_invalid_encoding(proc_env):
    _act_as(USER_A_ID, proc_env)
    client = TestClient(app)
    token = _make_token(USER_A_ID)

    # UTF-8 BOM + multi-line + Unicode (Hindi & Gujarati)
    txt = "\ufeffLine 1: किराया समझौता\n\nLine 2: ભાડા કરાર".encode("utf-8")
    d1 = _seed_doc(proc_env, USER_A_ID, "unicode.txt", "text/plain", txt)
    r1 = client.post(f"/api/v1/documents/{d1}/process", headers={"Authorization": f"Bearer {token}"})
    assert r1.status_code == 200
    c1 = client.get(f"/api/v1/documents/{d1}/content", headers={"Authorization": f"Bearer {token}"}).json()
    assert not c1["pages"][0]["raw_text"].startswith("\ufeff")
    assert "किराया समझौता" in c1["pages"][0]["raw_text"]
    assert "ભાડા કરાર" in c1["pages"][0]["raw_text"]

    # Invalid encoding (Latin-1 / arbitrary invalid UTF-8 bytes) -> 422
    d2 = _seed_doc(proc_env, USER_A_ID, "bad_enc.txt", "text/plain", b"\xff\xfe\x80\x81invalid")
    assert client.post(f"/api/v1/documents/{d2}/process", headers={"Authorization": f"Bearer {token}"}).status_code == 422


@pytest.mark.parametrize(
    "filename,mime",
    [
        ("a.jpg", "image/jpeg"),
        ("b.jpeg", "image/jpeg"),
        ("c.png", "image/png"),
        ("d.webp", "image/webp"),
    ],
)
def test_images_routed_through_ocr_pipeline(proc_env, filename, mime):
    from PIL import Image, ImageDraw

    _act_as(USER_A_ID, proc_env)
    client = TestClient(app)
    token = _make_token(USER_A_ID)

    img = Image.new("RGB", (400, 120), color="white")
    ImageDraw.Draw(img).text((20, 40), "Clause 1", fill="black")
    buf = io.BytesIO()
    fmt = "JPEG" if mime == "image/jpeg" else "PNG" if mime == "image/png" else "WEBP"
    img.save(buf, format=fmt)

    d = _seed_doc(proc_env, USER_A_ID, filename, mime, buf.getvalue())
    with (
        patch("app.services.ocr_service._resolve_tesseract_cmd", return_value="tesseract"),
        patch("pytesseract.image_to_data", return_value={"text": ["Clause", "1"], "conf": ["91", "93"]}),
        patch("pytesseract.image_to_string", return_value="Clause 1"),
    ):
        res = client.post(f"/api/v1/documents/{d}/process", headers={"Authorization": f"Bearer {token}"})
    assert res.status_code == 200
    assert res.json()["overall_status"] == "completed"
    content = client.get(f"/api/v1/documents/{d}/content", headers={"Authorization": f"Bearer {token}"}).json()
    assert content["pages"][0]["extraction_method"] == "ocr"
    assert content["pages"][0]["raw_text"] == "Clause 1"
    assert content["pages"][0]["ocr_confidence"] == 92.0


def test_job_concurrency_retry_missing_storage_db_failure_and_security(proc_env):
    client = TestClient(app)

    # Unauthenticated
    d_unauth = _seed_doc(proc_env, USER_A_ID, "x.txt", "text/plain", b"Hello")
    assert client.post(f"/api/v1/documents/{d_unauth}/process").status_code == 401

    # Cross-user isolation (User B cannot process or read User A's content)
    _act_as(USER_B_ID, proc_env)
    token_b = _make_token(USER_B_ID)
    assert client.post(f"/api/v1/documents/{d_unauth}/process", headers={"Authorization": f"Bearer {token_b}"}).status_code == 404
    assert client.get(f"/api/v1/documents/{d_unauth}/processing-status", headers={"Authorization": f"Bearer {token_b}"}).status_code == 404
    assert client.get(f"/api/v1/documents/{d_unauth}/content", headers={"Authorization": f"Bearer {token_b}"}).status_code == 404

    # Repeated processing blocked without force=true; force=true creates no duplicate pages
    _act_as(USER_A_ID, proc_env)
    token_a = _make_token(USER_A_ID)
    assert client.post(f"/api/v1/documents/{d_unauth}/process", headers={"Authorization": f"Bearer {token_a}"}).status_code == 200
    assert client.post(f"/api/v1/documents/{d_unauth}/process", headers={"Authorization": f"Bearer {token_a}"}).status_code == 409
    assert client.post(f"/api/v1/documents/{d_unauth}/process?force=true", headers={"Authorization": f"Bearer {token_a}"}).status_code == 200
    assert len(proc_env["pages"]) == 1

    # Missing Storage object -> 404 and job marked failed
    d_missing = _seed_doc(proc_env, USER_A_ID, "missing.txt", "text/plain", None)
    assert client.post(f"/api/v1/documents/{d_missing}/process", headers={"Authorization": f"Bearer {token_a}"}).status_code == 404
    assert proc_env["documents"][d_missing]["status"] == "failed"

    # Retry after failure succeeds cleanly
    ver = proc_env["versions"][d_missing]
    proc_env["storage"][ver["storage_path"]] = b"Recovered file text"
    retry_res = client.post(f"/api/v1/documents/{d_missing}/process", headers={"Authorization": f"Bearer {token_a}"})
    assert retry_res.status_code == 200
    assert retry_res.json()["retry_count"] == 1

    # DB persistence failure -> 500 and job marked failed (not stuck in extracting_text)
    d_dbfail = _seed_doc(proc_env, USER_A_ID, "dbfail.txt", "text/plain", b"Valid text")
    proc_env["fail_page_persist"] = True
    assert client.post(f"/api/v1/documents/{d_dbfail}/process", headers={"Authorization": f"Bearer {token_a}"}).status_code == 500
    assert proc_env["documents"][d_dbfail]["status"] == "failed"
    proc_env["fail_page_persist"] = False

    # Active concurrent job prevention -> 409
    proc_env["jobs"].append(
        {
            "id": uuid4(),
            "document_id": d_dbfail,
            "version_id": proc_env["versions"][d_dbfail]["id"],
            "user_id": USER_A_ID,
            "current_stage": "extracting_text",
            "overall_status": "extracting_text",
            "progress_percent": 25,
            "status_description": "In progress",
            "stages_json": [],
            "error_message": None,
            "retry_count": 0,
            "started_at": datetime.now(timezone.utc),
            "completed_at": None,
            "created_at": datetime.now(timezone.utc) + timedelta(seconds=5),
            "updated_at": datetime.now(timezone.utc),
        }
    )
    assert client.post(f"/api/v1/documents/{d_dbfail}/process", headers={"Authorization": f"Bearer {token_a}"}).status_code == 409
