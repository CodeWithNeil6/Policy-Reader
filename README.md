# Policy Reader

**Tagline:** *Understand Before You Accept.*

Policy Reader is an AI-powered legal document intelligence platform that helps users understand complex policies, contracts, and agreements through simplified explanations, risk detection, structured extraction, document-isolated AI chat, and document comparison.

---

## Architecture Overview

- **Frontend (`frontend/`):** Next.js (App Router), React, TypeScript, Tailwind CSS, `pdfjs-dist` — deployed on **Vercel**.
- **Backend (`backend/`):** FastAPI, Python 3.12, SQLAlchemy (async), PyMuPDF, `python-docx`, Tesseract OCR (`pytesseract`), `google-genai`, local deterministic 768-d embeddings — deployed on **Render** via [Dockerfile](backend/Dockerfile) and [render.yaml](render.yaml).
- **Database, Auth & Storage:** **Supabase** PostgreSQL (`pgvector`), Supabase Auth (JWT/JWKS verification), Row Level Security (RLS), and private `documents` Storage bucket.

---

## Local Development

### 1. Backend (`backend/`)
```powershell
cd backend
python -m venv .venv
.\.venv\Scripts\activate
pip install -r requirements.txt
copy .env.example .env
# Fill in SUPABASE_*, DATABASE_URL, and GEMINI_API_KEY in backend/.env
uvicorn app.main:app --reload --port 8000
```

**Tesseract OCR (optional locally for scanned PDFs/images):**
- **Windows:** `winget install UB-Mannheim.TesseractOCR` (or set `TESSERACT_CMD` in `backend/.env`).
- **Linux:** `sudo apt-get update && sudo apt-get install -y tesseract-ocr tesseract-ocr-eng`
- On Render, [backend/Dockerfile](backend/Dockerfile) installs `tesseract-ocr` and `tesseract-ocr-eng` automatically.

### 2. Frontend (`frontend/`)
```powershell
cd frontend
npm install
copy .env.example .env.local
# Set NEXT_PUBLIC_DEMO_MODE=false and NEXT_PUBLIC_API_BASE_URL + NEXT_PUBLIC_SUPABASE_* for live mode
npm run dev
```

---

## Environment Variables Placement

| Variable | Where to Configure | Notes |
|---|---|---|
| `NEXT_PUBLIC_API_BASE_URL` | **Vercel** + `frontend/.env.local` | e.g. `https://<your-render-service>.onrender.com/api/v1` |
| `NEXT_PUBLIC_DEMO_MODE` | **Vercel** + `frontend/.env.local` | Set to `false` in production |
| `NEXT_PUBLIC_SUPABASE_URL` | **Vercel** + `frontend/.env.local` | Public Supabase project URL |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | **Vercel** + `frontend/.env.local` | Public Supabase publishable/anon key |
| `APP_ENV`, `DEBUG` | **Render** + `backend/.env` | Set `APP_ENV=production`, `DEBUG=false` |
| `CORS_ORIGINS` | **Render** + `backend/.env` | Exact Vercel origin (e.g. `https://policy-reader.vercel.app`) |
| `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY` | **Render** + `backend/.env` | Supabase project URL & publishable key |
| `SUPABASE_SECRET_KEY` | **Render** + `backend/.env` (**Backend Only**) | Never expose in frontend or Git |
| `DATABASE_URL` | **Render** + `backend/.env` (**Backend Only**) | Supabase Session Pooler PostgreSQL URI |
| `GEMINI_API_KEY`, `GEMINI_MODEL` | **Render** + `backend/.env` (**Backend Only**) | Never place in `NEXT_PUBLIC_*` |
| `RATE_LIMIT_ENABLED`, `AI_RATE_LIMIT_PER_MINUTE` | **Render** + `backend/.env` | Protects Gemini endpoints (`true`, `20`) |

---

## Deployment Steps

### 1. Deploy Backend on Render
1. In Render Dashboard, create a **New Web Service** (or **Blueprint** using `render.yaml`) connected to `CodeWithNeil6/Policy-Reader`.
2. Set **Root Directory** to `backend` and **Runtime** to **Docker** (uses `backend/Dockerfile`).
3. Set **Health Check Path** to `/api/v1/health`.
4. Add all **Render** environment variables listed above (`APP_ENV=production`, `DEBUG=false`, `SUPABASE_*`, `DATABASE_URL`, `GEMINI_API_KEY`, and `CORS_ORIGINS`).
5. Deploy and verify `https://<your-render-service>.onrender.com/api/v1/health` returns `{"status":"ok",...}`.

### 2. Deploy Frontend on Vercel
1. In Vercel Dashboard, import `CodeWithNeil6/Policy-Reader`.
2. Set **Root Directory** to `frontend` (Framework Preset: **Next.js**).
3. Add Vercel environment variables (`NEXT_PUBLIC_API_BASE_URL`, `NEXT_PUBLIC_DEMO_MODE=false`, `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`).
4. Deploy and note the live Vercel URL (`https://<your-app>.vercel.app`).

### 3. Finalize CORS & Supabase Auth Redirects
1. Update `CORS_ORIGINS` in **Render** to your exact Vercel domain (`CORS_ORIGINS=https://MY-NEW-VERCEL-DOMAIN.vercel.app`, comma-separated if you also keep `http://localhost:3000` for dev) and redeploy/restart Render.
2. In **Supabase Dashboard -> Authentication -> URL Configuration**, set **Site URL** to `https://MY-NEW-VERCEL-DOMAIN.vercel.app` and add `https://MY-NEW-VERCEL-DOMAIN.vercel.app/**` to **Redirect URLs**.

### 4. Custom SMTP for Production Emails (Recommended: Resend)
Supabase's built-in email service is rate-limited (~2–4 emails/hour on free projects) and can trigger `Email rate limit exceeded` during signup or password resets.
1. Create a free account at [Resend](https://resend.com) (free tier: 3,000 emails/month, 100/day) and verify a sending domain (DNS `TXT`/`DKIM`/`SPF` records).
2. Generate a Resend SMTP API key.
3. In **Supabase Dashboard -> Project Settings -> Authentication -> SMTP Settings**, enable **Custom SMTP** with:
   - **Host:** `smtp.resend.com` | **Port:** `465` (or `587`)
   - **Username:** `resend` | **Password:** `<RESEND_API_KEY>`
   - **Sender Email:** `noreply@your-verified-domain.com` | **Sender Name:** `Policy Reader`

---

## Running Tests & Verification

```powershell
# Backend tests (46+ tests, Gemini mocked in automated runs)
cd backend
.\.venv\Scripts\pytest.exe -v

# Frontend verification
cd frontend
npm run typecheck
npm run lint
npm run build
```

---

## Troubleshooting & Known Limitations
- **CORS blocked in browser:** Ensure `CORS_ORIGINS` in Render matches the exact Vercel URL (including `https://`, no trailing slash). Wildcard `*` is automatically stripped when `APP_ENV=production`.
- **Email rate limit exceeded on signup:** Configure Custom SMTP (Resend) in Supabase Auth as described above.
- **`503` on AI endpoints:** Verify `GEMINI_API_KEY` is set in Render and has remaining quota.
- **OCR unavailable:** Local Windows requires `UB-Mannheim.TesseractOCR` (or `TESSERACT_CMD`). Render Docker image includes Tesseract automatically.
- **401 Unauthorized after login:** Confirm `NEXT_PUBLIC_SUPABASE_URL` / `NEXT_PUBLIC_SUPABASE_ANON_KEY` in Vercel match the same Supabase project configured in Render.
- **In-memory AI rate limiter:** Per-user AI rate limiting (`AI_RATE_LIMIT_PER_MINUTE`) runs in-process on a single Render instance; multi-instance horizontal scaling would require a shared store such as Redis.
