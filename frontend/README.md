# Policy Reader — Frontend

**Tagline:** Understand Before You Accept.

Next.js (App Router) + TypeScript + Tailwind CSS frontend for **Policy Reader**, built from the Google Stitch design tokens and Product Requirements Document (`../PRD.md`).

## Quick Start

```bash
cd frontend
cp .env.example .env.local
npm install
npm run dev
```

Open `http://localhost:3000`.

## Routes

- `/` — Landing Page
- `/login` — Sign In
- `/signup` — Registration
- `/forgot-password` — Password Recovery
- `/dashboard` — Main Workspace Dashboard
- `/upload` — Document Upload & Validation (File, Paste Text, Mobile Camera/Gallery)
- `/documents` — Document History & Management
- `/documents/[id]` — Document Analysis Workspace (Split Viewer + 5 AI Tabs + Pipeline Status)
- `/settings` — Application Settings, Security, Retention & Language Preferences
- `/profile` — User Profile

## Backend & Supabase Integration

Set environment variables in `.env.local`:

```env
NEXT_PUBLIC_API_BASE_URL=http://localhost:8000/api/v1
NEXT_PUBLIC_DEMO_MODE=false
NEXT_PUBLIC_SUPABASE_URL=your-supabase-url
NEXT_PUBLIC_SUPABASE_ANON_KEY=your-supabase-anon-key
```

When `NEXT_PUBLIC_DEMO_MODE=true` (or `NEXT_PUBLIC_API_BASE_URL` is unset), the centralized API layer in `src/lib/api/index.ts` routes to the isolated Demo Mode adapter (`src/lib/api/demo-adapter.ts`).

### Expected FastAPI Endpoints

- `GET /health`
- `POST /auth/register`, `POST /auth/login`, `POST /auth/logout`, `POST /auth/forgot-password`
- `PATCH /users/me`, `DELETE /users/me`
- `POST /documents/upload` (multipart/form-data)
- `GET /documents`, `GET /documents/:id`, `PATCH /documents/:id`, `DELETE /documents/:id`
- `GET /documents/:id/status`
- `GET /documents/:id/overview`
- `GET /documents/:id/findings`
- `GET /documents/:id/extracted-fields`, `POST /documents/:id/extract`
- `GET /documents/:id/chat`, `POST /documents/:id/chat`
- `POST /documents/:id/clauses/explain`
- `GET /documents/:id/report`
