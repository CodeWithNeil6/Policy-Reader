# Policy Reader — FastAPI Backend

Modular FastAPI backend for **Policy Reader** (`Understand Before You Accept.`), backed by Supabase PostgreSQL, Supabase Auth, and private Supabase Storage.

## Local Setup

```powershell
cd backend
python -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r requirements.txt
copy .env.example .env
uvicorn app.main:app --reload --port 8000
```

- **Swagger UI:** http://localhost:8000/docs
- **ReDoc:** http://localhost:8000/redoc
- **Health Check:** http://localhost:8000/api/v1/health

## Required Environment Variables (`backend/.env`)

- `SUPABASE_URL`: Your Supabase Project URL
- `SUPABASE_PUBLISHABLE_KEY`: Supabase Publishable/Anon key
- `SUPABASE_SECRET_KEY`: Supabase Secret (`service_role`) key (server-only, used only for admin deletion & signed Storage URLs)
- `DATABASE_URL`: Supabase Session Pooler PostgreSQL URI

## Authentication & RLS Security

All `/api/v1/users/*` routes require `Authorization: Bearer <supabase_access_token>`.

1. FastAPI verifies the JWT signature against Supabase's JWKS endpoint (`{SUPABASE_URL}/auth/v1/.well-known/jwks.json`, `ES256`/`RS256`), expiration (`exp`), audience (`authenticated`), and issuer (`{SUPABASE_URL}/auth/v1`).
2. User identity (`user_id`) is extracted strictly from the verified `sub` claim—never from request bodies or query parameters.
3. Database queries run inside a transaction-scoped RLS session (`get_rls_db_session`) that executes `SET LOCAL ROLE authenticated` and sets `request.jwt.claim.sub` / `request.jwt.claims` so PostgreSQL Row Level Security (`auth.uid() = user_id`) is enforced natively.

## Stage 2 Endpoints

### `GET /api/v1/users/me`
Returns the authenticated user's profile (`200 OK`) or `404` if not found.

```json
{
  "id": "uuid",
  "user_id": "uuid",
  "email": "ananya@example.com",
  "email_verified": true,
  "account_status": "active",
  "full_name": "Ananya Sharma",
  "avatar_url": null,
  "created_at": "2026-12-11T10:00:00Z",
  "updated_at": "2026-12-11T10:00:00Z"
}
```

### `PATCH /api/v1/users/me`
Updates permitted fields only (`full_name`, `avatar_url`). Protected fields (`user_id`, `email`, `account_status`) are rejected with `422 Unprocessable Entity`.

```json
{
  "full_name": "Ananya Sharma",
  "avatar_url": "https://example.com/avatar.png"
}
```

### `DELETE /api/v1/users/me`
Marks the authenticated user's account as `deleted` and removes their Supabase Auth user (requires explicit confirmation).

```json
{
  "confirmation": "DELETE_MY_ACCOUNT"
}
```

### `GET /api/v1/users/me/settings` & `PATCH /api/v1/users/me/settings`
Retrieves or updates `preferred_language` (`"en" | "hi" | "gu"`), `retention_days` (`0..3650`), `theme_preference` (`"light" | "dark"`), and `ai_consent_accepted`.

### Error Responses
- `401 Unauthorized`: Missing, malformed, expired, wrong-issuer, or invalid-signature Bearer token.
- `404 Not Found`: Profile or account not found.
- `422 Unprocessable Entity`: Invalid field values, extra/protected fields, or missing deletion confirmation.

## Running Tests

```powershell
cd backend
.\.venv\Scripts\pytest.exe -v
```
