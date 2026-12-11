from fastapi import APIRouter
from app.api.v1 import ai, documents, health, processing, users

api_router = APIRouter()
api_router.include_router(health.router)
api_router.include_router(users.router)
api_router.include_router(documents.router)
api_router.include_router(processing.router)
api_router.include_router(ai.router)
