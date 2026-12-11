from datetime import datetime, timedelta, timezone
from types import SimpleNamespace
from unittest.mock import patch
from uuid import UUID, uuid4

import jwt
import pytest
from cryptography.hazmat.primitives.asymmetric import ec
from fastapi.testclient import TestClient

from app.core.config import get_settings
from app.db.database import get_privileged_db_session, get_rls_db_session
from app.main import app


# Generate an ephemeral ES256 keypair for cryptographic JWT verification tests
_PRIVATE_KEY = ec.generate_private_key(ec.SECP256R1())
_PUBLIC_KEY = _PRIVATE_KEY.public_key()
_OTHER_PRIVATE_KEY = ec.generate_private_key(ec.SECP256R1())

USER_A_ID = uuid4()
USER_B_ID = uuid4()


def _make_token(
    sub: str,
    email: str = "user@example.com",
    exp_delta: timedelta = timedelta(minutes=15),
    issuer: str | None = None,
    private_key=None,
) -> str:
    settings = get_settings()
    iss = issuer if issuer is not None else f"{settings.supabase_url.rstrip('/')}/auth/v1"
    now = datetime.now(timezone.utc)
    payload = {
        "sub": sub,
        "email": email,
        "role": "authenticated",
        "aud": "authenticated",
        "iss": iss,
        "iat": int(now.timestamp()),
        "exp": int((now + exp_delta).timestamp()),
    }
    return jwt.encode(
        payload,
        private_key or _PRIVATE_KEY,
        algorithm="ES256",
        headers={"kid": "test-kid-1"},
    )


class _FakeResult:
    def __init__(self, row=None):
        self._row = row

    def mappings(self):
        return self

    def first(self):
        return self._row


class _InMemoryUserStoreSession:
    """Isolated in-memory store simulating RLS-scoped user_profiles, users, and user_settings."""

    def __init__(self, scoped_user_id: UUID, db_state: dict):
        self.scoped_user_id = scoped_user_id
        self.db = db_state

    async def execute(self, statement, params=None):
        sql = str(statement)
        params = params or {}
        target_uid = UUID(str(params.get("user_id", self.scoped_user_id)))

        # Enforce RLS: a session scoped to scoped_user_id can never read/write another user
        if target_uid != self.scoped_user_id:
            return _FakeResult(None)

        if "FROM public.user_profiles" in sql and "SELECT" in sql:
            u = self.db["users"].get(self.scoped_user_id)
            p = self.db["profiles"].get(self.scoped_user_id)
            if not u or not p:
                return _FakeResult(None)
            return _FakeResult({**p, "email": u["email"], "email_verified": u["email_verified"], "account_status": u["account_status"]})

        if "UPDATE public.user_profiles" in sql:
            p = self.db["profiles"].get(self.scoped_user_id)
            if not p:
                return _FakeResult(None)
            if "full_name" in params:
                p["full_name"] = params["full_name"]
            if "avatar_url" in params:
                p["avatar_url"] = params["avatar_url"]
            p["updated_at"] = datetime.now(timezone.utc)
            return _FakeResult({"user_id": self.scoped_user_id})

        if "FROM public.users" in sql and "SELECT" in sql:
            u = self.db["users"].get(self.scoped_user_id)
            return _FakeResult(u)

        if "UPDATE public.users" in sql and "account_status = 'deleted'" in sql:
            u = self.db["users"].get(self.scoped_user_id)
            if not u or u["account_status"] == "deleted":
                return _FakeResult(None)
            u["account_status"] = "deleted"
            return _FakeResult({"id": self.scoped_user_id})

        if "INSERT INTO public.user_settings" in sql:
            if self.scoped_user_id not in self.db["settings"]:
                now = datetime.now(timezone.utc)
                self.db["settings"][self.scoped_user_id] = {
                    "id": uuid4(),
                    "user_id": self.scoped_user_id,
                    "preferred_language": "en",
                    "retention_days": 90,
                    "theme_preference": "light",
                    "ai_consent_accepted": True,
                    "created_at": now,
                    "updated_at": now,
                }
            return _FakeResult(None)

        if "FROM public.user_settings" in sql and "SELECT" in sql:
            return _FakeResult(self.db["settings"].get(self.scoped_user_id))

        if "UPDATE public.user_settings" in sql:
            s = self.db["settings"].get(self.scoped_user_id)
            if not s:
                return _FakeResult(None)
            for k in ("preferred_language", "retention_days", "theme_preference", "ai_consent_accepted"):
                if k in params:
                    s[k] = params[k]
            s["updated_at"] = datetime.now(timezone.utc)
            return _FakeResult(s)

        return _FakeResult(None)


@pytest.fixture()
def isolated_env():
    now = datetime.now(timezone.utc)
    db_state = {
        "users": {
            USER_A_ID: {"id": USER_A_ID, "email": "alice@example.com", "email_verified": True, "account_status": "active"},
            USER_B_ID: {"id": USER_B_ID, "email": "bob@example.com", "email_verified": True, "account_status": "active"},
        },
        "profiles": {
            USER_A_ID: {
                "id": uuid4(),
                "user_id": USER_A_ID,
                "full_name": "Alice Reader",
                "avatar_url": None,
                "created_at": now,
                "updated_at": now,
            },
            USER_B_ID: {
                "id": uuid4(),
                "user_id": USER_B_ID,
                "full_name": "Bob Private",
                "avatar_url": None,
                "created_at": now,
                "updated_at": now,
            },
        },
        # Notice USER_A has no settings row initially to test missing-settings auto-initialization
        "settings": {
            USER_B_ID: {
                "id": uuid4(),
                "user_id": USER_B_ID,
                "preferred_language": "hi",
                "retention_days": 30,
                "theme_preference": "dark",
                "ai_consent_accepted": True,
                "created_at": now,
                "updated_at": now,
            }
        },
    }

    async def override_rls_session():
        # Extract active user from request via get_current_user dependency isn't needed here;
        # we bind per-test or via a small wrapper below.
        yield _InMemoryUserStoreSession(USER_A_ID, db_state)

    class _FakeJWKClient:
        def get_signing_key_from_jwt(self, _token: str):
            return SimpleNamespace(key=_PUBLIC_KEY)

    with patch("app.core.security.get_jwks_client", return_value=_FakeJWKClient()):
        yield db_state


def _use_user_session(user_id: UUID, db_state: dict):
    async def _dep():
        yield _InMemoryUserStoreSession(user_id, db_state)

    app.dependency_overrides[get_rls_db_session] = _dep
    app.dependency_overrides[get_privileged_db_session] = _dep


def test_missing_jwt_rejected():
    client = TestClient(app)
    res = client.get("/api/v1/users/me")
    assert res.status_code == 401


def test_malformed_jwt_rejected(isolated_env):
    client = TestClient(app)
    res = client.get("/api/v1/users/me", headers={"Authorization": "Bearer not-a-jwt"})
    assert res.status_code == 401


def test_invalid_signature_jwt_rejected(isolated_env):
    client = TestClient(app)
    bad_token = _make_token(str(USER_A_ID), private_key=_OTHER_PRIVATE_KEY)
    res = client.get("/api/v1/users/me", headers={"Authorization": f"Bearer {bad_token}"})
    assert res.status_code == 401


def test_expired_jwt_rejected(isolated_env):
    client = TestClient(app)
    expired = _make_token(str(USER_A_ID), exp_delta=timedelta(minutes=-5))
    res = client.get("/api/v1/users/me", headers={"Authorization": f"Bearer {expired}"})
    assert res.status_code == 401


def test_wrong_issuer_jwt_rejected(isolated_env):
    client = TestClient(app)
    wrong_iss = _make_token(str(USER_A_ID), issuer="https://evil.example.com/auth/v1")
    res = client.get("/api/v1/users/me", headers={"Authorization": f"Bearer {wrong_iss}"})
    assert res.status_code == 401


def test_get_and_update_own_profile(isolated_env):
    _use_user_session(USER_A_ID, isolated_env)
    try:
        client = TestClient(app)
        token_a = _make_token(str(USER_A_ID), email="alice@example.com")

        res = client.get("/api/v1/users/me", headers={"Authorization": f"Bearer {token_a}"})
        assert res.status_code == 200
        assert res.json()["full_name"] == "Alice Reader"
        assert res.json()["user_id"] == str(USER_A_ID)

        patch_res = client.patch(
            "/api/v1/users/me",
            headers={"Authorization": f"Bearer {token_a}"},
            json={"full_name": "Alice Updated", "avatar_url": "https://example.com/a.png"},
        )
        assert patch_res.status_code == 200
        assert patch_res.json()["full_name"] == "Alice Updated"
        assert patch_res.json()["avatar_url"] == "https://example.com/a.png"

        # Protected identifiers cannot be modified
        forbid_res = client.patch(
            "/api/v1/users/me",
            headers={"Authorization": f"Bearer {token_a}"},
            json={"user_id": str(USER_B_ID), "full_name": "Hack"},
        )
        assert forbid_res.status_code == 422
    finally:
        app.dependency_overrides.clear()


def test_missing_profile_returns_404_without_duplicate(isolated_env):
    missing_uid = uuid4()
    _use_user_session(missing_uid, isolated_env)
    try:
        client = TestClient(app)
        token = _make_token(str(missing_uid))
        res = client.get("/api/v1/users/me", headers={"Authorization": f"Bearer {token}"})
        assert res.status_code == 404
        assert missing_uid not in isolated_env["profiles"]
    finally:
        app.dependency_overrides.clear()


def test_settings_auto_init_and_update(isolated_env):
    _use_user_session(USER_A_ID, isolated_env)
    try:
        client = TestClient(app)
        token_a = _make_token(str(USER_A_ID))

        # USER_A had no settings row initially -> GET initializes defaults cleanly
        get_res = client.get("/api/v1/users/me/settings", headers={"Authorization": f"Bearer {token_a}"})
        assert get_res.status_code == 200
        assert get_res.json()["preferred_language"] == "en"
        assert get_res.json()["retention_days"] == 90

        patch_res = client.patch(
            "/api/v1/users/me/settings",
            headers={"Authorization": f"Bearer {token_a}"},
            json={"preferred_language": "gu", "retention_days": 30, "theme_preference": "dark"},
        )
        assert patch_res.status_code == 200
        assert patch_res.json()["preferred_language"] == "gu"
        assert patch_res.json()["retention_days"] == 30
        assert patch_res.json()["theme_preference"] == "dark"

        # Invalid language rejected
        bad_res = client.patch(
            "/api/v1/users/me/settings",
            headers={"Authorization": f"Bearer {token_a}"},
            json={"preferred_language": "fr"},
        )
        assert bad_res.status_code == 422
    finally:
        app.dependency_overrides.clear()


def test_user_a_cannot_access_or_modify_user_b(isolated_env):
    _use_user_session(USER_A_ID, isolated_env)
    try:
        client = TestClient(app)
        token_a = _make_token(str(USER_A_ID))

        # User A's profile response strictly belongs to User A, never User B
        res = client.get("/api/v1/users/me", headers={"Authorization": f"Bearer {token_a}"})
        assert res.status_code == 200
        assert res.json()["user_id"] == str(USER_A_ID)
        assert res.json()["email"] != "bob@example.com"

        # User B's settings remain completely untouched
        assert isolated_env["settings"][USER_B_ID]["preferred_language"] == "hi"
    finally:
        app.dependency_overrides.clear()


def test_account_deletion_safeguards(isolated_env):
    _use_user_session(USER_A_ID, isolated_env)
    try:
        client = TestClient(app)
        token_a = _make_token(str(USER_A_ID))

        # Missing/wrong confirmation rejected
        bad_del = client.request(
            "DELETE",
            "/api/v1/users/me",
            headers={"Authorization": f"Bearer {token_a}"},
            json={"confirmation": "YES"},
        )
        assert bad_del.status_code == 422
        assert isolated_env["users"][USER_A_ID]["account_status"] == "active"

        # Valid confirmation succeeds
        with patch("app.services.user_service.get_supabase_admin_client", return_value=None):
            ok_del = client.request(
                "DELETE",
                "/api/v1/users/me",
                headers={"Authorization": f"Bearer {token_a}"},
                json={"confirmation": "DELETE_MY_ACCOUNT"},
            )
        assert ok_del.status_code == 200
        assert ok_del.json()["status"] == "deleted"
        assert isolated_env["users"][USER_A_ID]["account_status"] == "deleted"
    finally:
        app.dependency_overrides.clear()


def test_account_deletion_retry_after_auth_failure(isolated_env):
    _use_user_session(USER_A_ID, isolated_env)
    try:
        client = TestClient(app)
        token_a = _make_token(str(USER_A_ID))
        calls = {"count": 0}

        class _FlakyAuthAdmin:
            def delete_user(self, _uid: str):
                calls["count"] += 1
                if calls["count"] == 1:
                    raise RuntimeError("Transient Supabase Auth timeout")

        fake_admin = SimpleNamespace(auth=SimpleNamespace(admin=_FlakyAuthAdmin()))

        with patch("app.services.user_service.get_supabase_admin_client", return_value=fake_admin):
            first = client.request(
                "DELETE",
                "/api/v1/users/me",
                headers={"Authorization": f"Bearer {token_a}"},
                json={"confirmation": "DELETE_MY_ACCOUNT"},
            )
            assert first.status_code == 502
            assert isolated_env["users"][USER_A_ID]["account_status"] == "deleted"

            # Safe retry succeeds cleanly
            retry = client.request(
                "DELETE",
                "/api/v1/users/me",
                headers={"Authorization": f"Bearer {token_a}"},
                json={"confirmation": "DELETE_MY_ACCOUNT"},
            )
            assert retry.status_code == 200
            assert retry.json()["status"] == "deleted"
            assert calls["count"] == 2
    finally:
        app.dependency_overrides.clear()
