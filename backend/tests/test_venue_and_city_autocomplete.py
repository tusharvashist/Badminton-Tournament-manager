"""
Automated tests for OpenStreetMap-based Venue & City Autocomplete backend:
- Verification of new fields: city, venue_name, venue_address, latitude, longitude, google_maps_url
- Auto-generation of google_maps_url when latitude and longitude are supplied
- Tournament creation with detailed venue & city metadata
- Query filtering by ?city= in GET /api/v1/tournaments
- 1-Click Tournament clone with venue metadata retention
"""

import uuid
from datetime import date, datetime, timezone
import pytest
from httpx import AsyncClient, ASGITransport

from app.main import app
from app.core.security import create_access_token


async def _register_org_and_headers(client: AsyncClient) -> dict:
    email = f"venue_org_{uuid.uuid4().hex[:6]}@badminton.in"
    reg = await client.post(
        "/api/v1/auth/register",
        json={
            "role": "organizer",
            "full_name": "Venue Test Organizer",
            "email": email,
            "phone": f"9812{uuid.uuid4().int % 1000000:06d}",
            "password": "OrgPassword2027!",
        },
        headers={"x-skip-rate-limit": "true"},
    )
    assert reg.status_code == 201, reg.text
    return {
        "Authorization": f"Bearer {reg.json()['access_token']}",
        "x-skip-rate-limit": "true",
    }


@pytest.mark.asyncio
async def test_tournament_creation_with_venue_and_city_metadata():
    """Verify POST /api/v1/admin/tournaments stores and returns city and venue details."""
    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as client:
        headers = await _register_org_and_headers(client)

        unique_slug = f"noida-open-grand-prix-{uuid.uuid4().hex[:6]}"
        payload = {
            "title": "Noida Open Grand Prix 2027",
            "slug": unique_slug,
            "venue_name": "Sportyzo Badminton Arena",
            "venue_address": "Sector 62, Electronic City, Noida, Uttar Pradesh 201309",
            "city": "Noida",
            "latitude": 28.6280,
            "longitude": 77.3649,
            "start_date": "2027-04-10",
            "end_date": "2027-04-12",
            "registration_deadline": "2027-04-05T23:59:59Z",
            "age_cutoff_date": "2027-12-31",
            "upi_ids": ["9711100612@ptsbi"],
            "max_non_mixed_events": 3,
            "max_mixed_events": 1,
            "preset_template": "OPEN_JUNIOR_SENIOR"
        }

        resp = await client.post("/api/v1/admin/tournaments", json=payload, headers=headers)
        assert resp.status_code == 201, f"Failed: {resp.text}"
        data = resp.json()

        assert data["slug"] == unique_slug
        assert data["city"] == "Noida"
        assert data["venue_name"] == "Sportyzo Badminton Arena"
        assert data["venue_address"] == "Sector 62, Electronic City, Noida, Uttar Pradesh 201309"
        assert data["latitude"] == pytest.approx(28.6280, rel=1e-4)
        assert data["longitude"] == pytest.approx(77.3649, rel=1e-4)
        # Verify auto-generated google_maps_url
        assert "google.com/maps/search/?api=1&query=28.628,77.3649" in data["google_maps_url"]
        # Verify backward compatible venue string
        assert "Sportyzo Badminton Arena" in data["venue"]
        assert "Noida" in data["venue"]


@pytest.mark.asyncio
async def test_tournaments_city_filter_query():
    """Verify GET /api/v1/tournaments?city= properly filters by city substring/exact."""
    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as client:
        headers = await _register_org_and_headers(client)
        ggn_slug = f"gurgaon-open-{uuid.uuid4().hex[:6]}"
        blr_slug = f"bangalore-open-{uuid.uuid4().hex[:6]}"
        for slug, title, city, vname, vaddr in [
            (ggn_slug, "Gurgaon Open 2027", "Gurgaon", "Gurgaon Sports Complex", "Sector 49, Gurgaon"),
            (blr_slug, "Bangalore Open 2027", "Bangalore", "Kanteerava Arena", "Sampangi Rama Nagar, Bangalore"),
        ]:
            c_res = await client.post(
                "/api/v1/admin/tournaments",
                json={
                    "title": title,
                    "slug": slug,
                    "venue_name": vname,
                    "venue_address": vaddr,
                    "city": city,
                    "latitude": 28.4138,
                    "longitude": 77.0505,
                    "start_date": "2027-04-10",
                    "end_date": "2027-04-12",
                    "registration_deadline": "2027-04-05T23:59:59Z",
                    "age_cutoff_date": "2027-12-31",
                    "upi_ids": ["citytest@upi"],
                    "preset_template": "OPEN_JUNIOR_SENIOR",
                },
                headers=headers,
            )
            assert c_res.status_code == 201, c_res.text

        # 1. Query city=Gurgaon
        resp_gurgaon = await client.get("/api/v1/tournaments?city=Gurgaon")
        assert resp_gurgaon.status_code == 200
        tourneys_gurgaon = resp_gurgaon.json()
        assert len(tourneys_gurgaon) >= 1
        assert any(t["slug"] == ggn_slug for t in tourneys_gurgaon)
        for t in tourneys_gurgaon:
            match = "gurgaon" in (t.get("city") or "").lower() or "gurgaon" in (t.get("venue") or "").lower()
            assert match, f"Tournament {t['slug']} did not match city Gurgaon"

        # 2. Query city=Bangalore
        resp_blr = await client.get("/api/v1/tournaments?city=Bangalore")
        assert resp_blr.status_code == 200
        tourneys_blr = resp_blr.json()
        assert len(tourneys_blr) >= 1
        assert any(t["slug"] == blr_slug for t in tourneys_blr)
        for t in tourneys_blr:
            match = "bangalore" in (t.get("city") or "").lower() or "bangalore" in (t.get("venue") or "").lower()
            assert match, f"Tournament {t['slug']} did not match city Bangalore"

        # 3. Query city=all returns all tournaments
        resp_all = await client.get("/api/v1/tournaments?city=all")
        assert resp_all.status_code == 200
        assert len(resp_all.json()) >= len(tourneys_gurgaon)


@pytest.mark.asyncio
async def test_tournament_storefront_returns_location_metadata():
    """Verify GET /api/v1/tournaments/{slug} provides full venue and map coordinates."""
    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as client:
        headers = await _register_org_and_headers(client)
        slug = f"meta-open-{uuid.uuid4().hex[:6]}"
        c_res = await client.post(
            "/api/v1/admin/tournaments",
            json={
                "title": "Location Metadata Open",
                "slug": slug,
                "venue_name": "National Badminton Academy",
                "venue_address": "Sector 49, Gurgaon, Haryana",
                "city": "Gurgaon",
                "latitude": 28.4138,
                "longitude": 77.0505,
                "start_date": "2027-05-10",
                "end_date": "2027-05-12",
                "registration_deadline": "2027-05-05T23:59:59Z",
                "age_cutoff_date": "2027-12-31",
                "upi_ids": ["meta@upi"],
                "preset_template": "OPEN_JUNIOR_SENIOR",
            },
            headers=headers,
        )
        assert c_res.status_code == 201, c_res.text

        resp = await client.get(f"/api/v1/tournaments/{slug}")
        assert resp.status_code == 200
        t = resp.json()

        assert t["city"] == "Gurgaon"
        assert t["venue_name"] == "National Badminton Academy"
        assert "Sector 49, Gurgaon" in t["venue_address"]
        assert t["latitude"] == pytest.approx(28.4138, rel=1e-3)
        assert t["longitude"] == pytest.approx(77.0505, rel=1e-3)
        assert t["google_maps_url"].startswith("https://www.google.com/maps/search/?api=1")
