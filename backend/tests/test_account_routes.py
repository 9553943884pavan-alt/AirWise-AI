"""Tests for user-scoped /me/* routes, consent gate, IDOR isolation, and account deletion."""

from datetime import date
from uuid import UUID, uuid4

import httpx
import pytest
import respx
from fastapi import FastAPI
from httpx import AsyncClient

from app.adapters.supabase_admin import SupabaseAdminClient
from app.api.v1 import get_supabase_admin_client
from app.config import Settings
from tests.conftest import TEST_SUPABASE_URL


@pytest.mark.asyncio
async def test_profile_default_upsert_and_consent_gate(
    async_client: AsyncClient,
    auth_headers_a: dict[str, str],
    user_a_id: UUID,
) -> None:
    # Default profile returned before first save
    r_default = await async_client.get("/api/v1/me/profile", headers=auth_headers_a)
    assert r_default.status_code == 200
    assert r_default.json()["id"] == str(user_a_id)
    assert r_default.json()["sensitive_groups"] == ["none"]

    # Reject non-'none' sensitive_groups when health_data_consent=False (422)
    invalid_payload = {
        "household_size": 3,
        "has_children": True,
        "has_elderly": False,
        "sensitive_groups": ["asthma"],
        "health_data_consent": False,
        "commute_mode": "metro",
        "commute_minutes": 40,
        "outdoor_activity": "moderate",
        "has_air_purifier": True,
        "cooking_fuel": "lpg",
        "smoking_indoors": False,
    }
    r_bad = await async_client.put(
        "/api/v1/me/profile", json=invalid_payload, headers=auth_headers_a
    )
    assert r_bad.status_code == 422
    assert r_bad.headers["content-type"].startswith("application/problem+json")

    # Succeeds when health_data_consent=True and rounds home_lat/home_lon to 2dp
    valid_payload = {
        **invalid_payload,
        "display_name": "Aarav",
        "city_label": "New Delhi",
        "home_lat": 28.6139,
        "home_lon": 77.209,
        "health_data_consent": True,
    }
    r_ok = await async_client.put("/api/v1/me/profile", json=valid_payload, headers=auth_headers_a)
    assert r_ok.status_code == 200
    body = r_ok.json()
    assert body["home_lat"] == 28.61
    assert body["home_lon"] == 77.21
    assert body["sensitive_groups"] == ["asthma"]


@pytest.mark.asyncio
async def test_checklist_and_saved_cross_user_isolation(
    async_client: AsyncClient,
    auth_headers_a: dict[str, str],
    auth_headers_b: dict[str, str],
) -> None:
    today = date.today().isoformat()
    create_item = {
        "recommendation_id": "rec_indoor_hepa_cadr_sizing",
        "title": "Run HEPA purifier in bedroom",
        "category": "indoor",
        "for_date": today,
    }
    r_create = await async_client.post(
        "/api/v1/me/checklist", json=create_item, headers=auth_headers_a
    )
    assert r_create.status_code == 201
    item_id = r_create.json()["id"]

    # User B cannot see, toggle, or delete User A's checklist item (404)
    r_list_b = await async_client.get(
        f"/api/v1/me/checklist?for_date={today}", headers=auth_headers_b
    )
    assert r_list_b.status_code == 200
    assert r_list_b.json()["items"] == []

    r_patch_b = await async_client.patch(
        f"/api/v1/me/checklist/{item_id}",
        json={"completed": True},
        headers=auth_headers_b,
    )
    assert r_patch_b.status_code == 404

    r_del_b = await async_client.delete(f"/api/v1/me/checklist/{item_id}", headers=auth_headers_b)
    assert r_del_b.status_code == 404

    # User A toggles and deletes successfully
    r_patch_a = await async_client.patch(
        f"/api/v1/me/checklist/{item_id}",
        json={"completed": True},
        headers=auth_headers_a,
    )
    assert r_patch_a.status_code == 200
    assert r_patch_a.json()["completed_at"] is not None

    r_del_a = await async_client.delete(f"/api/v1/me/checklist/{item_id}", headers=auth_headers_a)
    assert r_del_a.status_code == 204

    # Saved recommendations isolation
    r_save_a = await async_client.post(
        "/api/v1/me/saved",
        json={"recommendation_id": "rec_health_n95_fit_guidance", "note": "Keep in bag"},
        headers=auth_headers_a,
    )
    assert r_save_a.status_code == 201
    saved_id = r_save_a.json()["id"]

    r_saved_b = await async_client.get("/api/v1/me/saved", headers=auth_headers_b)
    assert r_saved_b.status_code == 200
    assert r_saved_b.json()["items"] == []

    r_del_saved_b = await async_client.delete(
        f"/api/v1/me/saved/{saved_id}", headers=auth_headers_b
    )
    assert r_del_saved_b.status_code == 404

    # Random non-existent UUID also returns 404
    assert (
        await async_client.delete(f"/api/v1/me/saved/{uuid4()}", headers=auth_headers_a)
    ).status_code == 404


@pytest.mark.asyncio
async def test_delete_account_cascades_and_calls_supabase_admin(
    async_client: AsyncClient,
    app_with_db: FastAPI,
    test_settings: Settings,
    auth_headers_a: dict[str, str],
    user_a_id: UUID,
) -> None:
    await async_client.put(
        "/api/v1/me/profile",
        json={
            "household_size": 2,
            "has_children": False,
            "has_elderly": True,
            "sensitive_groups": ["none"],
            "health_data_consent": False,
            "commute_mode": "metro",
            "commute_minutes": 30,
            "outdoor_activity": "low",
            "has_air_purifier": True,
            "cooking_fuel": "lpg",
            "smoking_indoors": False,
        },
        headers=auth_headers_a,
    )
    await async_client.post(
        "/api/v1/me/saved",
        json={"recommendation_id": "rec_indoor_zero_ozone_warning", "note": None},
        headers=auth_headers_a,
    )

    app_with_db.dependency_overrides[get_supabase_admin_client] = lambda: SupabaseAdminClient(
        test_settings
    )

    with respx.mock(assert_all_called=True) as mock_router:
        admin_route = mock_router.delete(
            f"{TEST_SUPABASE_URL}/auth/v1/admin/users/{user_a_id}"
        ).mock(return_value=httpx.Response(200, json={}))

        r_del = await async_client.delete("/api/v1/me", headers=auth_headers_a)
        assert r_del.status_code == 204
        assert admin_route.call_count == 1

    # Verify saved items are erased
    r_saved = await async_client.get("/api/v1/me/saved", headers=auth_headers_a)
    assert r_saved.status_code == 200
    assert r_saved.json()["items"] == []
