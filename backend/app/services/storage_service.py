from typing import List
from fastapi import HTTPException, status

from app.core.config import get_settings
from app.core.supabase_client import get_supabase_admin_client


def upload_to_private_storage(storage_path: str, content: bytes, mime_type: str) -> None:
    """Upload bytes to the private Supabase Storage 'documents' bucket."""
    settings = get_settings()
    admin = get_supabase_admin_client()
    if admin is None:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Supabase Storage client is not configured.",
        )

    try:
        admin.storage.from_(settings.storage_bucket_documents).upload(
            path=storage_path,
            file=content,
            file_options={"content-type": mime_type, "upsert": "false"},
        )
    except Exception as exc:
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail=f"Failed to upload file to private storage: {type(exc).__name__}",
        )


def download_from_private_storage(storage_path: str) -> bytes:
    """Download file bytes from the private Supabase Storage bucket (server-side only)."""
    settings = get_settings()
    admin = get_supabase_admin_client()
    if admin is None:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Supabase Storage client is not configured.",
        )

    try:
        data = admin.storage.from_(settings.storage_bucket_documents).download(storage_path)
        if not data:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Stored document file not found in private storage.",
            )
        return bytes(data)
    except HTTPException:
        raise
    except Exception as exc:
        msg = str(exc).lower()
        if "not found" in msg or "404" in msg or "object not found" in msg:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Stored document file not found in private storage.",
            )
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail=f"Failed to download file from private storage: {type(exc).__name__}",
        )


def create_signed_download_url(storage_path: str, expires_in_seconds: int = 60) -> str:
    """Generate a short-lived signed URL for an authorized user's private file."""
    settings = get_settings()
    admin = get_supabase_admin_client()
    if admin is None:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Supabase Storage client is not configured.",
        )

    try:
        res = admin.storage.from_(settings.storage_bucket_documents).create_signed_url(
            storage_path, expires_in_seconds
        )
        signed = res.get("signedURL") or res.get("signedUrl") if isinstance(res, dict) else None
        if not signed:
            raise RuntimeError("Missing signed URL in storage response")
        return str(signed)
    except Exception as exc:
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail=f"Failed to generate signed download URL: {type(exc).__name__}",
        )


def delete_from_private_storage(storage_paths: List[str], ignore_missing: bool = True) -> None:
    """Remove objects from the private Supabase Storage bucket."""
    if not storage_paths:
        return
    settings = get_settings()
    admin = get_supabase_admin_client()
    if admin is None:
        if ignore_missing:
            return
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Supabase Storage client is not configured.",
        )

    try:
        admin.storage.from_(settings.storage_bucket_documents).remove(storage_paths)
    except Exception as exc:
        if ignore_missing:
            return
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail=f"Failed to delete file from private storage: {type(exc).__name__}",
        )
