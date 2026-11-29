"""Account endpoints: profile, account deletion, daily checklist, and saved recommendations."""

from datetime import UTC, date, datetime
from typing import Annotated, Any
from uuid import UUID
from zoneinfo import ZoneInfo

from fastapi import APIRouter, Path, Query, Response, status

from app.api.v1 import SupabaseAdminDep
from app.core.errors import AppError
from app.core.security import CurrentUserDep
from app.db.repositories import ChecklistRepository, ProfileRepository, SavedRepository
from app.db.session import DbSessionDep
from app.schemas.account import (
    ChecklistCreateRequest,
    ChecklistItemResponse,
    ChecklistListResponse,
    ChecklistUpdateRequest,
    ProfileResponse,
    ProfileUpsertRequest,
    SavedRecommendationCreateRequest,
    SavedRecommendationListResponse,
    SavedRecommendationResponse,
)
from app.schemas.common import problem_response_doc

IST_TZ = ZoneInfo("Asia/Kolkata")

_ACCOUNT_RESPONSES: dict[int | str, dict[str, Any]] = {
    400: problem_response_doc("Malformed JSON or request body."),
    401: problem_response_doc("Authentication required or token invalid."),
    404: problem_response_doc("Requested resource not found."),
    405: problem_response_doc("Method not allowed."),
    413: problem_response_doc("Request payload too large."),
    422: problem_response_doc("Validation error."),
    429: problem_response_doc("Rate limit exceeded."),
    502: problem_response_doc("Supabase Auth deletion upstream failed."),
}

router = APIRouter(prefix="/me", tags=["Account"], responses=_ACCOUNT_RESPONSES)


@router.get("/profile", operation_id="getMyProfile")
async def get_my_profile(
    user: CurrentUserDep,
    session: DbSessionDep,
) -> ProfileResponse:
    """Return authenticated user's profile or a default template if not yet saved."""
    repo = ProfileRepository(session)
    profile = await repo.get_by_user_id(user.sub)
    if profile is None:
        now = datetime.now(UTC)
        return ProfileResponse(
            id=user.sub,
            created_at=now,
            updated_at=now,
        )
    return ProfileResponse.model_validate(profile)


@router.put("/profile", operation_id="upsertMyProfile")
async def upsert_my_profile(
    body: ProfileUpsertRequest,
    user: CurrentUserDep,
    session: DbSessionDep,
) -> ProfileResponse:
    """Create or update authenticated user's household and lifestyle profile."""
    repo = ProfileRepository(session)
    profile = await repo.upsert(
        user.sub,
        display_name=body.display_name,
        city_label=body.city_label,
        home_lat=body.home_lat,
        home_lon=body.home_lon,
        household_size=body.household_size,
        has_children=body.has_children,
        has_elderly=body.has_elderly,
        sensitive_groups=list(body.sensitive_groups),
        health_data_consent=body.health_data_consent,
        commute_mode=body.commute_mode,
        commute_minutes=body.commute_minutes,
        outdoor_activity=body.outdoor_activity,
        has_air_purifier=body.has_air_purifier,
        cooking_fuel=body.cooking_fuel,
        smoking_indoors=body.smoking_indoors,
    )
    return ProfileResponse.model_validate(profile)


@router.delete("", status_code=status.HTTP_204_NO_CONTENT, operation_id="deleteMyAccount")
async def delete_my_account(
    user: CurrentUserDep,
    session: DbSessionDep,
    supabase_admin: SupabaseAdminDep,
) -> Response:
    """Permanently delete user account via Supabase Admin API and remove all user records."""
    await supabase_admin.delete_user(user.sub)
    repo = ProfileRepository(session)
    await repo.delete_all_user_data(user.sub)
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@router.get("/checklist", operation_id="listChecklist")
async def list_checklist(
    user: CurrentUserDep,
    session: DbSessionDep,
    for_date: Annotated[date | None, Query()] = None,
) -> ChecklistListResponse:
    """List checklist items for a given date (defaults to today IST)."""
    target_date = for_date or datetime.now(IST_TZ).date()
    repo = ChecklistRepository(session)
    items = await repo.list_for_date(user.sub, target_date)
    return ChecklistListResponse(
        for_date=target_date,
        items=[ChecklistItemResponse.model_validate(item) for item in items],
    )


@router.post(
    "/checklist",
    status_code=status.HTTP_201_CREATED,
    operation_id="createChecklistItem",
)
async def create_checklist_item(
    body: ChecklistCreateRequest,
    user: CurrentUserDep,
    session: DbSessionDep,
) -> ChecklistItemResponse:
    """Add an action to the user's daily checklist."""
    target_date = body.for_date or datetime.now(IST_TZ).date()
    repo = ChecklistRepository(session)
    item = await repo.create_or_get(
        user.sub,
        recommendation_id=body.recommendation_id,
        title=body.title,
        category=body.category,
        for_date=target_date,
    )
    return ChecklistItemResponse.model_validate(item)


@router.patch("/checklist/{id}", operation_id="updateChecklistItem")
async def update_checklist_item(
    item_id: Annotated[UUID, Path(alias="id")],
    body: ChecklistUpdateRequest,
    user: CurrentUserDep,
    session: DbSessionDep,
) -> ChecklistItemResponse:
    """Toggle completion status of an owned checklist item."""
    repo = ChecklistRepository(session)
    item = await repo.set_completed(user.sub, item_id, completed=body.completed)
    if item is None:
        raise AppError(
            status_code=404,
            title="Not Found",
            detail="Checklist item not found.",
            error_type="https://airwise.local/errors/not-found",
        )
    return ChecklistItemResponse.model_validate(item)


@router.delete(
    "/checklist/{id}",
    status_code=status.HTTP_204_NO_CONTENT,
    operation_id="deleteChecklistItem",
)
async def delete_checklist_item(
    item_id: Annotated[UUID, Path(alias="id")],
    user: CurrentUserDep,
    session: DbSessionDep,
) -> Response:
    """Delete an owned checklist item."""
    repo = ChecklistRepository(session)
    deleted = await repo.delete_item(user.sub, item_id)
    if not deleted:
        raise AppError(
            status_code=404,
            title="Not Found",
            detail="Checklist item not found.",
            error_type="https://airwise.local/errors/not-found",
        )
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@router.get("/saved", operation_id="listSavedRecommendations")
async def list_saved_recommendations(
    user: CurrentUserDep,
    session: DbSessionDep,
) -> SavedRecommendationListResponse:
    """List saved recommendations for the authenticated user."""
    repo = SavedRepository(session)
    items = await repo.list_all(user.sub)
    return SavedRecommendationListResponse(
        items=[SavedRecommendationResponse.model_validate(item) for item in items]
    )


@router.post(
    "/saved",
    status_code=status.HTTP_201_CREATED,
    operation_id="saveRecommendation",
)
async def save_recommendation(
    body: SavedRecommendationCreateRequest,
    user: CurrentUserDep,
    session: DbSessionDep,
) -> SavedRecommendationResponse:
    """Save or update a note on a recommendation."""
    repo = SavedRepository(session)
    saved = await repo.upsert(
        user.sub,
        recommendation_id=body.recommendation_id,
        note=body.note,
    )
    return SavedRecommendationResponse.model_validate(saved)


@router.delete(
    "/saved/{id}",
    status_code=status.HTTP_204_NO_CONTENT,
    operation_id="deleteSavedRecommendation",
)
async def delete_saved_recommendation(
    saved_id: Annotated[UUID, Path(alias="id")],
    user: CurrentUserDep,
    session: DbSessionDep,
) -> Response:
    """Remove a saved recommendation."""
    repo = SavedRepository(session)
    deleted = await repo.delete_saved(user.sub, saved_id)
    if not deleted:
        raise AppError(
            status_code=404,
            title="Not Found",
            detail="Saved recommendation not found.",
            error_type="https://airwise.local/errors/not-found",
        )
    return Response(status_code=status.HTTP_204_NO_CONTENT)
