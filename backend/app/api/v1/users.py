from fastapi import APIRouter, Depends
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.security import AuthenticatedUser, get_current_user
from app.db.database import get_privileged_db_session, get_rls_db_session
from app.schemas.user import (
    AccountDeleteRequest,
    AccountDeleteResponse,
    UserProfileResponse,
    UserProfileUpdate,
    UserSettingsResponse,
    UserSettingsUpdate,
)
from app.services import user_service

router = APIRouter(prefix="/users", tags=["Users & Settings"])


@router.get(
    "/me",
    response_model=UserProfileResponse,
    summary="Get authenticated user profile",
)
async def read_my_profile(
    current_user: AuthenticatedUser = Depends(get_current_user),
    session: AsyncSession = Depends(get_rls_db_session),
) -> UserProfileResponse:
    return await user_service.get_my_profile(session, current_user.user_id)


@router.patch(
    "/me",
    response_model=UserProfileResponse,
    summary="Update authenticated user profile",
)
async def patch_my_profile(
    payload: UserProfileUpdate,
    current_user: AuthenticatedUser = Depends(get_current_user),
    session: AsyncSession = Depends(get_rls_db_session),
) -> UserProfileResponse:
    return await user_service.update_my_profile(session, current_user.user_id, payload)


@router.delete(
    "/me",
    response_model=AccountDeleteResponse,
    summary="Delete authenticated user account (requires confirmation)",
)
async def remove_my_account(
    payload: AccountDeleteRequest,
    current_user: AuthenticatedUser = Depends(get_current_user),
    rls_session: AsyncSession = Depends(get_rls_db_session),
    privileged_session: AsyncSession = Depends(get_privileged_db_session),
) -> AccountDeleteResponse:
    return await user_service.delete_my_account(
        rls_session, privileged_session, current_user.user_id
    )


@router.get(
    "/me/settings",
    response_model=UserSettingsResponse,
    summary="Get authenticated user settings",
)
async def read_my_settings(
    current_user: AuthenticatedUser = Depends(get_current_user),
    session: AsyncSession = Depends(get_rls_db_session),
) -> UserSettingsResponse:
    return await user_service.get_my_settings(session, current_user.user_id)


@router.patch(
    "/me/settings",
    response_model=UserSettingsResponse,
    summary="Update authenticated user settings",
)
async def patch_my_settings(
    payload: UserSettingsUpdate,
    current_user: AuthenticatedUser = Depends(get_current_user),
    session: AsyncSession = Depends(get_rls_db_session),
) -> UserSettingsResponse:
    return await user_service.update_my_settings(session, current_user.user_id, payload)
