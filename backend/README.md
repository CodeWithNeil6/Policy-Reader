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

## Running Tests

```powershell
cd backend
.\.venv\Scripts\pytest
```
