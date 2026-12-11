from pydantic import BaseModel


class HealthStatus(BaseModel):
    status: str
    service: str
    environment: str
    supabase_auth: dict
    postgres: dict
    storage_bucket: str
