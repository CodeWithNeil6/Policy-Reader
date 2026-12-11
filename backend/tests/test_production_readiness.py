from fastapi.testclient import TestClient

from app.core.config import Settings
from app.core.rate_limit import check_rate_limit, reset_rate_limits
from app.main import create_app


def test_production_cors_strips_wildcard():
    settings = Settings(
        app_env="production",
        debug=False,
        cors_origins="https://policy-reader.vercel.app, *, http://localhost:3000",
    )
    assert settings.cors_origin_list == [
        "https://policy-reader.vercel.app",
        "http://localhost:3000",
    ]


def test_security_headers_and_root_endpoint():
    app = create_app()
    with TestClient(app) as client:
        res = client.get("/")
        assert res.status_code == 200
        assert res.headers.get("x-content-type-options") == "nosniff"
        assert res.headers.get("x-frame-options") == "DENY"
        assert res.headers.get("referrer-policy") == "strict-origin-when-cross-origin"


def test_ai_rate_limit_enforced():
    reset_rate_limits()
    check_rate_limit("user-1", "ai", limit=2)
    check_rate_limit("user-1", "ai", limit=2)
    try:
        check_rate_limit("user-1", "ai", limit=2)
        assert False, "Expected HTTPException 429"
    except Exception as exc:
        assert getattr(exc, "status_code", None) == 429
    finally:
        reset_rate_limits()
