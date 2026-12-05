import pytest
import uuid
from httpx import AsyncClient, ASGITransport
from app.main import app


async def _register_organizer(client: AsyncClient, name: str, email: str, phone: str) -> str:
    res = await client.post(
        "/api/v1/auth/register",
        json={
            "role": "organizer",
            "full_name": name,
            "email": email,
            "phone": phone,
            "password": "OrgPassword2026!",
        },
        headers={"x-skip-rate-limit": "true"},
    )
    assert res.status_code == 201, res.text
    return res.json()["access_token"]


@pytest.mark.asyncio
async def test_admin_dashboard_endpoint_auth_and_isolation():
    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://testserver") as client:
        # Create Organizer A
        org_a_email = f"org_a_{uuid.uuid4().hex[:6]}@test.com"
        token_a = await _register_organizer(client, "Organizer A", org_a_email, f"98000{uuid.uuid4().int % 100000:05d}")

        # Create Tournament A via admin POST
        tourney_a_slug = f"tourney-a-{uuid.uuid4().hex[:6]}"
        tourney_payload = {
            "title": "Tournament A",
            "slug": tourney_a_slug,
            "venue": "Court A",
            "city": "Delhi",
            "venue_name": "Court A Venue",
            "venue_address": "Court A, Delhi",
            "start_date": "2026-12-01",
            "end_date": "2026-12-03",
            "registration_deadline": "2026-11-28T23:59:59Z",
            "age_cutoff_date": "2026-12-31",
            "upi_ids": ["orga@upi"],
            "max_non_mixed_events": 3,
            "max_mixed_events": 1
        }
        res_create = await client.post(
            "/api/v1/admin/tournaments",
            json=tourney_payload,
            headers={"Authorization": f"Bearer {token_a}"}
        )
        assert res_create.status_code == 201, res_create.text

        # Create Organizer B
        org_b_email = f"org_b_{uuid.uuid4().hex[:6]}@test.com"
        token_b = await _register_organizer(client, "Organizer B", org_b_email, f"98001{uuid.uuid4().int % 100000:05d}")

        # 1. Without Auth Header -> 401
        res_unauth = await client.get(f"/api/v1/admin/tournaments/{tourney_a_slug}/dashboard")
        assert res_unauth.status_code == 401

        # 2. Organizer A accessing own tournament -> 200 with complete payload
        res_auth_a = await client.get(
            f"/api/v1/admin/tournaments/{tourney_a_slug}/dashboard",
            headers={"Authorization": f"Bearer {token_a}"}
        )
        assert res_auth_a.status_code == 200
        data_a = res_auth_a.json()

        assert "tournament" in data_a
        assert data_a["tournament"]["slug"] == tourney_a_slug
        assert "categories" in data_a["tournament"]
        assert "analytics" in data_a
        assert "total_approved_fees" in data_a["analytics"]
        assert "total_pending_fees" in data_a["analytics"]
        assert "total_confirmed_players" in data_a["analytics"]
        assert "tshirt_inventory" not in data_a["analytics"]
        assert "entries" in data_a
        assert "payments_queue" in data_a

        # Check alternative paths
        res_dash = await client.get(
            f"/api/admin/tournaments/{tourney_a_slug}/dashboard",
            headers={"Authorization": f"Bearer {token_a}"}
        )
        assert res_dash.status_code == 200

        res_admin_dash = await client.get(
            f"/api/v1/admin/tournaments/{tourney_a_slug}/admin-dashboard",
            headers={"Authorization": f"Bearer {token_a}"}
        )
        assert res_admin_dash.status_code == 200

        # 3. Organizer B attempting to access Organizer A's tournament -> 404
        res_auth_b = await client.get(
            f"/api/v1/admin/tournaments/{tourney_a_slug}/dashboard",
            headers={"Authorization": f"Bearer {token_b}"}
        )
        assert res_auth_b.status_code == 404


@pytest.mark.asyncio
async def test_newly_created_tournament_has_zero_analytics_and_empty_queues():
    """A freshly created tournament must have 0 fees, 0 players, [] entries, [] payments, and [] matches."""
    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://testserver") as client:
        org_email = f"fresh_org_{uuid.uuid4().hex[:6]}@test.com"
        token = await _register_organizer(client, "Fresh Organizer", org_email, f"98002{uuid.uuid4().int % 100000:05d}")
        headers = {"Authorization": f"Bearer {token}"}

        fresh_slug = f"fresh-cup-{uuid.uuid4().hex[:6]}"
        res_create = await client.post(
            "/api/v1/admin/tournaments",
            json={
                "title": "Fresh Brand New Cup",
                "slug": fresh_slug,
                "venue": "Fresh Stadium",
                "city": "Pune",
                "start_date": "2027-01-10",
                "end_date": "2027-01-12",
                "registration_deadline": "2027-01-05T23:59:59Z",
                "age_cutoff_date": "2027-12-31",
                "upi_ids": ["fresh@upi"],
                "categories": [
                    {
                        "code": "MS_FRESH",
                        "name": "Men's Singles Fresh",
                        "event_type": "SINGLES",
                        "gender_rule": "MALE",
                        "min_individual_age": 35,
                        "entry_fee": 1000.0,
                        "draw_size": 16,
                    }
                ],
            },
            headers=headers,
        )
        assert res_create.status_code == 201, res_create.text
        created_id = res_create.json()["id"]

        dash_res = await client.get(f"/api/v1/admin/tournaments/{fresh_slug}/dashboard", headers=headers)
        assert dash_res.status_code == 200, dash_res.text
        data = dash_res.json()

        assert data["analytics"]["total_approved_fees"] == 0
        assert data["analytics"]["total_pending_fees"] == 0
        assert data["analytics"]["total_rejected_fees"] == 0
        assert data["analytics"]["total_confirmed_players"] == 0
        assert data["analytics"]["total_confirmed_entries"] == 0
        assert data["analytics"]["total_pending_entries"] == 0
        assert data["entries"] == []
        assert data["payments_queue"] == []
        assert data["pending_payments"] == []

        assert len(data["category_breakdown"]) == 1
        cat_stat = data["category_breakdown"][0]
        assert cat_stat["code"] == "MS_FRESH"
        assert cat_stat["confirmed_count"] == 0
        assert cat_stat["pending_count"] == 0
        assert cat_stat["total_count"] == 0

        # Related list endpoints return empty lists too
        entries_res = await client.get(f"/api/v1/admin/tournaments/{created_id}/entries", headers=headers)
        assert entries_res.status_code == 200
        assert entries_res.json() == []

        payments_res = await client.get(f"/api/v1/admin/tournaments/{created_id}/payments", headers=headers)
        assert payments_res.status_code == 200
        assert payments_res.json() == []

        matches_res = await client.get(f"/api/v1/tournaments/{fresh_slug}/matches")
        assert matches_res.status_code == 200
        assert matches_res.json() == []
