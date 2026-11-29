"""Deterministic rules engine selecting grounded recommendations from JSON knowledge base."""

import json
from dataclasses import dataclass
from datetime import UTC, datetime
from functools import lru_cache
from pathlib import Path
from typing import Any

from app.schemas.air_quality import NAQICategory
from app.schemas.guidance import (
    RecommendationItem,
    RecommendationsBasis,
    RecommendationsResponse,
)

KNOWLEDGE_PATH = Path(__file__).resolve().parent.parent / "knowledge" / "recommendations.json"


@dataclass(frozen=True, slots=True)
class ProfileContext:
    """Coarse, PII-free household context used by rules engine and assistant."""

    household_size: int = 1
    has_children: bool = False
    has_elderly: bool = False
    sensitive_groups: tuple[str, ...] = ("none",)
    commute_mode: str = "metro"
    commute_minutes: int = 30
    outdoor_activity: str = "moderate"
    has_air_purifier: bool = False
    cooking_fuel: str = "lpg"
    smoking_indoors: bool = False


@dataclass(frozen=True, slots=True)
class KnowledgeEntry:
    """Loaded recommendation record with rule matching metadata."""

    item: RecommendationItem
    naqi_categories: frozenset[str]
    tags: frozenset[str]


@lru_cache
def load_knowledge_base() -> list[KnowledgeEntry]:
    """Load and validate recommendations.json into immutable KnowledgeEntry records."""
    raw_items: list[dict[str, Any]] = json.loads(KNOWLEDGE_PATH.read_text(encoding="utf-8"))
    entries: list[KnowledgeEntry] = []
    for raw in raw_items:
        item = RecommendationItem(
            id=str(raw["id"]),
            category=raw["category"],
            title=str(raw["title"]),
            body=str(raw["body"]),
            time_block=raw.get("time_block"),
            exposure_effect=str(raw["exposure_effect"]),
            emission_effect=str(raw["emission_effect"]),
            evidence_level=raw["evidence_level"],
            source_ids=[str(s) for s in raw["source_ids"]],
        )
        entries.append(
            KnowledgeEntry(
                item=item,
                naqi_categories=frozenset(str(c) for c in raw["naqi_categories"]),
                tags=frozenset(str(t) for t in raw["tags"]),
            )
        )
    return entries


def get_knowledge_index() -> dict[str, RecommendationItem]:
    """Map recommendation_id -> RecommendationItem for fast grounding verification."""
    return {entry.item.id: entry.item for entry in load_knowledge_base()}


def _score_entry(
    entry: KnowledgeEntry,
    *,
    profile: ProfileContext,
    dominant_pollutant: str | None,
) -> int:
    score = 1
    tags = entry.tags

    if "all" in tags:
        score += 1
    if profile.has_children and "children" in tags:
        score += 5
    if profile.has_elderly and "elderly" in tags:
        score += 5
    for group in profile.sensitive_groups:
        if group != "none" and group in tags:
            score += 6
    if any(g != "none" for g in profile.sensitive_groups) and "sensitive" in tags:
        score += 4

    if (profile.has_air_purifier and "purifier" in tags) or (
        not profile.has_air_purifier and "no_purifier" in tags
    ):
        score += 5

    if profile.cooking_fuel in tags:
        score += 6
    if profile.smoking_indoors and "smoking" in tags:
        score += 6
    if profile.commute_mode in tags:
        score += 5
    if profile.commute_minutes > 0 and "commute" in tags:
        score += 2
    if profile.outdoor_activity == "high" and "exercise" in tags:
        score += 3
    if dominant_pollutant and dominant_pollutant in tags:
        score += 3
    if "safety" in tags:
        score += 2

    return score


def select_candidates(
    *,
    naqi_category: NAQICategory,
    dominant_pollutant: str | None,
    profile: ProfileContext,
    limit: int = 12,
) -> list[RecommendationItem]:
    """Return top matching recommendations across all categories for grounding or fallback."""
    entries = load_knowledge_base()
    matched = [e for e in entries if naqi_category in e.naqi_categories]
    if not matched:
        matched = entries

    ranked = sorted(
        matched,
        key=lambda e: (
            -_score_entry(e, profile=profile, dominant_pollutant=dominant_pollutant),
            e.item.id,
        ),
    )
    return [entry.item for entry in ranked[:limit]]


def build_recommendations(
    *,
    naqi_category: NAQICategory,
    dominant_pollutant: str | None,
    profile: ProfileContext,
    personalized: bool,
) -> RecommendationsResponse:
    """Build grouped deterministic recommendations matching docs/API_CONTRACT.yaml."""
    entries = load_knowledge_base()
    matched = [e for e in entries if naqi_category in e.naqi_categories]

    def pick_for_group(categories: set[str], max_items: int = 4) -> list[RecommendationItem]:
        pool = [e for e in matched if e.item.category in categories]
        ranked = sorted(
            pool,
            key=lambda e: (
                -_score_entry(e, profile=profile, dominant_pollutant=dominant_pollutant),
                e.item.id,
            ),
        )
        return [e.item for e in ranked[:max_items]]

    return RecommendationsResponse(
        routine=pick_for_group({"routine"}, max_items=4),
        indoor=pick_for_group({"indoor"}, max_items=4),
        transport=pick_for_group({"transport", "sustainable"}, max_items=5),
        health=pick_for_group({"health"}, max_items=4),
        generated_at=datetime.now(UTC),
        basis=RecommendationsBasis(
            naqi_category=naqi_category,
            personalized=personalized,
        ),
    )
