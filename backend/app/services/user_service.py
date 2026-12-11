from uuid import UUID

from fastapi import HTTPException, status
from sqlalchemy import text
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.supabase_client import get_supabase_admin_client
from app.schemas.user import (
    AccountDeleteResponse,
    UserProfileResponse,
    UserProfileUpdate,
    UserSettingsResponse,
    UserSettingsUpdate,
)


async def get_my_profile(session: AsyncSession, user_id: UUID) -> UserProfileResponse:
    query = text(
        """
        SELECT
            p.id,
            p.user_id,
            u.email,
            u.email_verified,
            u.account_status,
            p.full_name,
            p.avatar_url,
            p.created_at,
            p.updated_at
        FROM public.user_profiles p
        JOIN public.users u ON u.id = p.user_id
        WHERE p.user_id = :user_id
        LIMIT 1
        """
    )
    row = (await session.execute(query, {"user_id": str(user_id)})).mappings().first()
    if row is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="User profile not found.",
        )
    return UserProfileResponse(**dict(row))


async def update_my_profile(
    session: AsyncSession,
    user_id: UUID,
    payload: UserProfileUpdate,
) -> UserProfileResponse:
    if not payload.model_fields_set:
        return await get_my_profile(session, user_id)

    set_clauses = []
    params: dict = {"user_id": str(user_id)}

    if "full_name" in payload.model_fields_set:
        if payload.full_name is None:
            raise HTTPException(
                status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
                detail="full_name cannot be null.",
            )
        set_clauses.append("full_name = :full_name")
        params["full_name"] = payload.full_name

    if "avatar_url" in payload.model_fields_set:
        set_clauses.append("avatar_url = :avatar_url")
        params["avatar_url"] = payload.avatar_url

    update_sql = text(
        f"""
        UPDATE public.user_profiles
        SET {", ".join(set_clauses)}
        WHERE user_id = :user_id
        RETURNING user_id
        """
    )
    updated = (await session.execute(update_sql, params)).first()
    if updated is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="User profile not found.",
        )

    return await get_my_profile(session, user_id)


async def delete_my_account(
    rls_session: AsyncSession,
    privileged_session: AsyncSession,
    user_id: UUID,
) -> AccountDeleteResponse:
    # 1. Verify account exists under RLS (authenticated role)
    check_sql = text(
        """
        SELECT id, account_status
        FROM public.users
        WHERE id = :user_id
        LIMIT 1
        """
    )
    row = (await rls_session.execute(check_sql, {"user_id": str(user_id)})).mappings().first()
    if row is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="User account not found.",
        )

    # 2. Mark account_status = 'deleted' via server-side privileged session if not already marked
    #    (allows safe retry if a previous Auth deletion step failed)
    if row["account_status"] != "deleted":
        mark_sql = text(
            """
            UPDATE public.users
            SET account_status = 'deleted'
            WHERE id = :user_id AND account_status <> 'deleted'
            RETURNING id
            """
        )
        updated = (await privileged_session.execute(mark_sql, {"user_id": str(user_id)})).first()
        if updated is None:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="User account not found.",
            )

    # 3. Permanently remove Supabase Auth user (cascades ON DELETE CASCADE to public.users & child tables)
    admin = get_supabase_admin_client()
    if admin is not None:
        try:
            admin.auth.admin.delete_user(str(user_id))
        except Exception as exc:
            msg = str(exc).lower()
            if "not found" not in msg and "404" not in msg:
                raise HTTPException(
                    status_code=status.HTTP_502_BAD_GATEWAY,
                    detail="Account marked for deletion, but identity removal failed. Please retry.",
                )

    return AccountDeleteResponse(
        status="deleted",
        message="Account and associated data have been permanently deleted.",
    )


async def _ensure_settings_row(session: AsyncSession, user_id: UUID) -> None:
    insert_sql = text(
        """
        INSERT INTO public.user_settings (user_id)
        VALUES (:user_id)
        ON CONFLICT (user_id) DO NOTHING
        """
    )
    await session.execute(insert_sql, {"user_id": str(user_id)})


async def get_my_settings(session: AsyncSession, user_id: UUID) -> UserSettingsResponse:
    select_sql = text(
        """
        SELECT
            id,
            user_id,
            preferred_language,
            retention_days,
            theme_preference,
            ai_consent_accepted,
            created_at,
            updated_at
        FROM public.user_settings
        WHERE user_id = :user_id
        LIMIT 1
        """
    )
    row = (await session.execute(select_sql, {"user_id": str(user_id)})).mappings().first()
    if row is None:
        await _ensure_settings_row(session, user_id)
        row = (await session.execute(select_sql, {"user_id": str(user_id)})).mappings().first()

    if row is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="User settings could not be initialized.",
        )
    return UserSettingsResponse(**dict(row))


async def update_my_settings(
    session: AsyncSession,
    user_id: UUID,
    payload: UserSettingsUpdate,
) -> UserSettingsResponse:
    await _ensure_settings_row(session, user_id)

    if not payload.model_fields_set:
        return await get_my_settings(session, user_id)

    set_clauses = []
    params: dict = {"user_id": str(user_id)}

    for field in ("preferred_language", "retention_days", "theme_preference", "ai_consent_accepted"):
        if field in payload.model_fields_set:
            val = getattr(payload, field)
            if val is None:
                raise HTTPException(
                    status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
                    detail=f"{field} cannot be null.",
                )
            set_clauses.append(f"{field} = :{field}")
            params[field] = val

    update_sql = text(
        f"""
        UPDATE public.user_settings
        SET {", ".join(set_clauses)}
        WHERE user_id = :user_id
        RETURNING
            id,
            user_id,
            preferred_language,
            retention_days,
            theme_preference,
            ai_consent_accepted,
            created_at,
            updated_at
        """
    )
    row = (await session.execute(update_sql, params)).mappings().first()
    if row is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="User settings not found.",
        )
    return UserSettingsResponse(**dict(row))
