"""User-scoped database repositories for Profile, Checklist, Saved, and AssistantUsage."""

from datetime import UTC, date, datetime
from uuid import UUID

from sqlalchemy import delete, func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.errors import AppError
from app.db.models import AssistantUsage, ChecklistItem, Profile, SavedRecommendation


def _validate_health_consent(health_data_consent: bool, sensitive_groups: list[str]) -> None:
    if not health_data_consent and sensitive_groups != ["none"]:
        raise AppError(
            status_code=422,
            title="Validation Error",
            detail="health_data_consent must be true before storing sensitive_groups.",
            error_type="https://airwise.local/errors/consent-required",
        )


class ProfileRepository:
    """Repository for user household profiles strictly scoped by user_id."""

    def __init__(self, session: AsyncSession) -> None:
        self.session = session

    async def get_by_user_id(self, user_id: UUID) -> Profile | None:
        stmt = select(Profile).where(Profile.id == user_id)
        result = await self.session.execute(stmt)
        return result.scalar_one_or_none()

    async def upsert(
        self,
        user_id: UUID,
        *,
        display_name: str | None,
        city_label: str | None,
        home_lat: float | None,
        home_lon: float | None,
        household_size: int,
        has_children: bool,
        has_elderly: bool,
        sensitive_groups: list[str],
        health_data_consent: bool,
        commute_mode: str,
        commute_minutes: int,
        outdoor_activity: str,
        has_air_purifier: bool,
        cooking_fuel: str,
        smoking_indoors: bool,
    ) -> Profile:
        _validate_health_consent(health_data_consent, sensitive_groups)
        rounded_lat = round(home_lat, 2) if home_lat is not None else None
        rounded_lon = round(home_lon, 2) if home_lon is not None else None

        existing = await self.get_by_user_id(user_id)
        if existing is None:
            profile = Profile(
                id=user_id,
                display_name=display_name,
                city_label=city_label,
                home_lat=rounded_lat,
                home_lon=rounded_lon,
                household_size=household_size,
                has_children=has_children,
                has_elderly=has_elderly,
                sensitive_groups=list(sensitive_groups),
                health_data_consent=health_data_consent,
                commute_mode=commute_mode,
                commute_minutes=commute_minutes,
                outdoor_activity=outdoor_activity,
                has_air_purifier=has_air_purifier,
                cooking_fuel=cooking_fuel,
                smoking_indoors=smoking_indoors,
            )
            self.session.add(profile)
        else:
            existing.display_name = display_name
            existing.city_label = city_label
            existing.home_lat = rounded_lat
            existing.home_lon = rounded_lon
            existing.household_size = household_size
            existing.has_children = has_children
            existing.has_elderly = has_elderly
            existing.sensitive_groups = list(sensitive_groups)
            existing.health_data_consent = health_data_consent
            existing.commute_mode = commute_mode
            existing.commute_minutes = commute_minutes
            existing.outdoor_activity = outdoor_activity
            existing.has_air_purifier = has_air_purifier
            existing.cooking_fuel = cooking_fuel
            existing.smoking_indoors = smoking_indoors
            existing.updated_at = datetime.now(UTC)
            profile = existing

        await self.session.commit()
        await self.session.refresh(profile)
        return profile

    async def delete_all_user_data(self, user_id: UUID) -> None:
        """Delete user records explicitly (supports SQLite tests and cascades in Postgres)."""
        await self.session.execute(delete(ChecklistItem).where(ChecklistItem.user_id == user_id))
        await self.session.execute(
            delete(SavedRecommendation).where(SavedRecommendation.user_id == user_id)
        )
        await self.session.execute(delete(AssistantUsage).where(AssistantUsage.user_id == user_id))
        await self.session.execute(delete(Profile).where(Profile.id == user_id))
        await self.session.commit()


class ChecklistRepository:
    """Repository for daily checklist items strictly scoped by user_id."""

    def __init__(self, session: AsyncSession) -> None:
        self.session = session

    async def list_for_date(self, user_id: UUID, for_date: date) -> list[ChecklistItem]:
        stmt = (
            select(ChecklistItem)
            .where(ChecklistItem.user_id == user_id, ChecklistItem.for_date == for_date)
            .order_by(ChecklistItem.created_at.asc())
        )
        result = await self.session.execute(stmt)
        return list(result.scalars().all())

    async def create_or_get(
        self,
        user_id: UUID,
        *,
        recommendation_id: str,
        title: str,
        category: str,
        for_date: date,
    ) -> ChecklistItem:
        stmt = select(ChecklistItem).where(
            ChecklistItem.user_id == user_id,
            ChecklistItem.recommendation_id == recommendation_id,
            ChecklistItem.for_date == for_date,
        )
        existing = (await self.session.execute(stmt)).scalar_one_or_none()
        if existing is not None:
            return existing

        item = ChecklistItem(
            user_id=user_id,
            recommendation_id=recommendation_id,
            title=title,
            category=category,
            for_date=for_date,
            completed_at=None,
        )
        self.session.add(item)
        await self.session.commit()
        await self.session.refresh(item)
        return item

    async def set_completed(
        self, user_id: UUID, item_id: UUID, *, completed: bool
    ) -> ChecklistItem | None:
        stmt = select(ChecklistItem).where(
            ChecklistItem.id == item_id,
            ChecklistItem.user_id == user_id,
        )
        item = (await self.session.execute(stmt)).scalar_one_or_none()
        if item is None:
            return None
        item.completed_at = datetime.now(UTC) if completed else None
        await self.session.commit()
        await self.session.refresh(item)
        return item

    async def delete_item(self, user_id: UUID, item_id: UUID) -> bool:
        stmt = select(ChecklistItem).where(
            ChecklistItem.id == item_id,
            ChecklistItem.user_id == user_id,
        )
        item = (await self.session.execute(stmt)).scalar_one_or_none()
        if item is None:
            return False
        await self.session.delete(item)
        await self.session.commit()
        return True


class SavedRepository:
    """Repository for saved recommendations strictly scoped by user_id."""

    def __init__(self, session: AsyncSession) -> None:
        self.session = session

    async def list_all(self, user_id: UUID) -> list[SavedRecommendation]:
        stmt = (
            select(SavedRecommendation)
            .where(SavedRecommendation.user_id == user_id)
            .order_by(SavedRecommendation.created_at.desc())
        )
        result = await self.session.execute(stmt)
        return list(result.scalars().all())

    async def upsert(
        self,
        user_id: UUID,
        *,
        recommendation_id: str,
        note: str | None,
    ) -> SavedRecommendation:
        stmt = select(SavedRecommendation).where(
            SavedRecommendation.user_id == user_id,
            SavedRecommendation.recommendation_id == recommendation_id,
        )
        existing = (await self.session.execute(stmt)).scalar_one_or_none()
        if existing is not None:
            existing.note = note
            await self.session.commit()
            await self.session.refresh(existing)
            return existing

        saved = SavedRecommendation(
            user_id=user_id,
            recommendation_id=recommendation_id,
            note=note,
        )
        self.session.add(saved)
        await self.session.commit()
        await self.session.refresh(saved)
        return saved

    async def delete_saved(self, user_id: UUID, saved_id: UUID) -> bool:
        stmt = select(SavedRecommendation).where(
            SavedRecommendation.id == saved_id,
            SavedRecommendation.user_id == user_id,
        )
        saved = (await self.session.execute(stmt)).scalar_one_or_none()
        if saved is None:
            return False
        await self.session.delete(saved)
        await self.session.commit()
        return True


class AssistantUsageRepository:
    """Repository for per-user and global daily assistant quota enforcement."""

    def __init__(self, session: AsyncSession) -> None:
        self.session = session

    async def get_user_daily_count(self, user_id: UUID, usage_date: date) -> int:
        stmt = select(AssistantUsage.count).where(
            AssistantUsage.user_id == user_id,
            AssistantUsage.usage_date == usage_date,
        )
        count = (await self.session.execute(stmt)).scalar_one_or_none()
        return int(count or 0)

    async def get_global_daily_count(self, usage_date: date) -> int:
        stmt = select(func.coalesce(func.sum(AssistantUsage.count), 0)).where(
            AssistantUsage.usage_date == usage_date
        )
        total = (await self.session.execute(stmt)).scalar_one()
        return int(total or 0)

    async def increment_usage(self, user_id: UUID, usage_date: date) -> int:
        stmt = select(AssistantUsage).where(
            AssistantUsage.user_id == user_id,
            AssistantUsage.usage_date == usage_date,
        )
        record = (await self.session.execute(stmt)).scalar_one_or_none()
        if record is None:
            record = AssistantUsage(user_id=user_id, usage_date=usage_date, count=1)
            self.session.add(record)
        else:
            record.count += 1
        await self.session.commit()
        return record.count
