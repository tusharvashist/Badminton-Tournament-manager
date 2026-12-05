import uuid
import pytest
import pytest_asyncio


@pytest_asyncio.fixture
async def client(async_client):
    return async_client


@pytest.mark.asyncio
async def test_create_tournament_starts_blank(client, organizer_auth):
    tag = uuid.uuid4().hex[:6]
    slug = f"blank-open-{tag}"
    create_res = await client.post(
        "/api/v1/admin/tournaments",
        json={
            "title": f"Blank Open {tag}",
            "slug": slug,
            "venue": "Panchkula Indoor Arena",
            "city": "Panchkula",
            "start_date": "2027-09-10",
            "end_date": "2027-09-12",
            "registration_deadline": "2027-09-05T23:59:59Z",
            "age_cutoff_date": "2027-12-31",
            "upi_ids": ["panchkula@upi"],
            "categories": [
                {
                    "code": "MS35",
                    "name": "Men's Singles 35+",
                    "event_type": "SINGLES",
                    "gender_rule": "MALE",
                    "min_individual_age": 35,
                    "entry_fee": 1200.0,
                }
            ],
        },
        headers=organizer_auth["headers"],
    )
    assert create_res.status_code == 201, create_res.text

    dash_res = await client.get(
        f"/api/v1/admin/tournaments/{slug}/dashboard",
        headers=organizer_auth["headers"],
    )
    assert dash_res.status_code == 200, dash_res.text
    dash = dash_res.json()
    assert dash["entries"] == []
    assert dash["payments_queue"] == []
    assert dash["analytics"]["total_approved_fees"] == 0
    assert dash["analytics"]["total_pending_fees"] == 0
    assert dash["analytics"]["total_confirmed_entries"] == 0

    list_res = await client.get("/api/v1/admin/tournaments", headers=organizer_auth["headers"])
    assert list_res.status_code == 200
    slugs = [t["slug"] for t in list_res.json()]
    assert slug in slugs


@pytest.mark.asyncio
async def test_public_tournament_fetch_and_404(client, sample_tournament):
    slug = sample_tournament["slug"]
    pub_res = await client.get(f"/api/v1/tournaments/{slug}")
    assert pub_res.status_code == 200, pub_res.text
    body = pub_res.json()
    assert body["slug"] == slug
    assert len(body["categories"]) == 3

    missing_res = await client.get(f"/api/v1/tournaments/nonexistent-{uuid.uuid4().hex[:6]}")
    assert missing_res.status_code == 404


@pytest.mark.asyncio
async def test_tournament_clone_and_status_toggle(client, organizer_auth, sample_tournament):
    source_slug = sample_tournament["slug"]
    clone_slug = f"{source_slug}-2028"
    clone_res = await client.post(
        f"/api/v1/admin/tournaments/{source_slug}/clone",
        json={
            "new_slug": clone_slug,
            "new_title": f"Cloned Cup {clone_slug}",
        },
        headers=organizer_auth["headers"],
    )
    assert clone_res.status_code == 201, clone_res.text
    cloned = clone_res.json()
    assert cloned["slug"] == clone_slug
    assert len(cloned["categories"]) == 3

    for next_status in ("CLOSED", "COMPLETED", "OPEN"):
        st_res = await client.patch(
            f"/api/v1/admin/tournaments/{clone_slug}/status",
            json={"status": next_status},
            headers=organizer_auth["headers"],
        )
        assert st_res.status_code == 200, st_res.text
        assert st_res.json()["status"] == next_status
