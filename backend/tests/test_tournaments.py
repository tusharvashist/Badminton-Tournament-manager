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


@pytest.mark.asyncio
async def test_tournament_format_max_age_and_min_entries_alert(client, organizer_auth):
    tag = uuid.uuid4().hex[:6]
    # Invalid format rejected
    bad_fmt = await client.post(
        "/api/v1/admin/tournaments",
        json={
            "title": f"Bad Format {tag}",
            "slug": f"bad-fmt-{tag}",
            "venue": "Court Arena",
            "city": "Gurgaon",
            "start_date": "2027-10-10",
            "end_date": "2027-10-12",
            "registration_deadline": "2027-10-05T23:59:59Z",
            "age_cutoff_date": "2027-12-31",
            "upi_ids": ["arena@upi"],
            "format": "INVALID_FORMAT",
        },
        headers=organizer_auth["headers"],
    )
    assert bad_fmt.status_code == 400

    slug = f"league-cup-{tag}"
    create_res = await client.post(
        "/api/v1/admin/tournaments",
        json={
            "title": f"League Cup {tag}",
            "slug": slug,
            "venue": "League Indoor Arena",
            "city": "Gurgaon",
            "start_date": "2027-10-10",
            "end_date": "2027-10-12",
            "registration_deadline": "2027-10-05T23:59:59Z",
            "age_cutoff_date": "2027-12-31",
            "upi_ids": ["league@upi"],
            "format": "LEAGUE",
            "categories": [
                {
                    "code": "MS_CAP40",
                    "name": "Men's Singles Under 40",
                    "event_type": "SINGLES",
                    "gender_rule": "MALE",
                    "min_individual_age": None,
                    "max_individual_age": 40,
                    "entry_fee": 1500.0,
                    "min_entries_required": 2,
                }
            ],
        },
        headers=organizer_auth["headers"],
    )
    assert create_res.status_code == 201, create_res.text
    created = create_res.json()
    assert created["format"] == "LEAGUE"
    cat = created["categories"][0]
    assert cat["min_individual_age"] == 0
    assert cat["max_individual_age"] == 40
    assert cat["min_entries_required"] == 2

    # Player older than max_individual_age (born 1980 -> age 47 > 40) is rejected
    overage_res = await client.post(
        f"/api/v1/tournaments/{slug}/register",
        json={
            "primary_player_name": "Too Old Player",
            "primary_phone": f"98{uuid.uuid4().int % 100000000:08d}",
            "primary_dob": "1980-05-01",
            "primary_city": "Gurgaon",
            "primary_gender": "MALE",
            "upi_id_used": "league@upi",
            "utr_number": f"OVERAGE{uuid.uuid4().hex[:6].upper()}",
            "categories": [{"category_id": cat["id"], "category_code": "MS_CAP40"}],
        },
        headers={"x-skip-rate-limit": "true"},
    )
    assert overage_res.status_code == 400
    assert "maximum allowed 40" in overage_res.json()["detail"].lower()

    # Register 2 eligible players (ages 22 and 35 -> both <= 40)
    pay_ids = []
    for idx, dob in enumerate(("2005-03-15", "1992-07-20"), start=1):
        reg = await client.post(
            f"/api/v1/tournaments/{slug}/register",
            json={
                "primary_player_name": f"Player {idx}",
                "primary_phone": f"9{idx}{uuid.uuid4().int % 100000000:08d}",
                "primary_dob": dob,
                "primary_city": "Gurgaon",
                "primary_gender": "MALE",
                "upi_id_used": "league@upi",
                "utr_number": f"LEAGUE{idx}{uuid.uuid4().hex[:5].upper()}",
                "categories": [{"category_id": cat["id"], "category_code": "MS_CAP40"}],
            },
            headers={"x-skip-rate-limit": "true"},
        )
        assert reg.status_code == 201, reg.text
        pay_ids.append(reg.json()["payment_id"])

    # Before payment approval: confirmed_count=0 < min_entries_required=2 -> RISK
    dash1 = (
        await client.get(f"/api/v1/admin/tournaments/{slug}/dashboard", headers=organizer_auth["headers"])
    ).json()
    assert dash1["tournament"]["format"] == "LEAGUE"
    assert dash1["category_breakdown"][0]["alert_badge"] == "RISK"
    assert dash1["category_breakdown"][0]["min_entries_required"] == 2

    # Approve both payments -> confirmed_count=2 >= min_entries_required=2 -> FORMING
    for pid in pay_ids:
        app_res = await client.post(
            f"/api/v1/admin/payments/{pid}/approve",
            headers=organizer_auth["headers"],
        )
        assert app_res.status_code == 200, app_res.text

    dash2 = (
        await client.get(f"/api/v1/admin/tournaments/{slug}/dashboard", headers=organizer_auth["headers"])
    ).json()
    assert dash2["category_breakdown"][0]["confirmed_count"] == 2
    assert dash2["category_breakdown"][0]["alert_badge"] == "FORMING"


@pytest.mark.asyncio
async def test_update_tournament_settings_ownership_and_upi_validation(
    client, organizer_auth, player_auth, sample_tournament
):
    t_id = sample_tournament["id"]
    slug = sample_tournament["slug"]

    # 1. Owner updates settings including multiple UPI IDs, venue, dates, limits, and status
    update_res = await client.patch(
        f"/api/v1/admin/tournaments/{t_id}",
        json={
            "title": "Updated Championship Title",
            "venue": "Tau Devi Lal Indoor Stadium, Panchkula",
            "start_date": "2027-11-10",
            "end_date": "2027-11-12",
            "registration_deadline": "2027-11-05T18:30:00Z",
            "age_cutoff_date": "2027-12-01",
            "upi_ids": ["newupi@okicici", "backup@ptsbi"],
            "max_non_mixed_events": 4,
            "max_mixed_events": 2,
            "status": "CLOSED",
        },
        headers=organizer_auth["headers"],
    )
    assert update_res.status_code == 200, update_res.text
    updated = update_res.json()
    assert updated["title"] == "Updated Championship Title"
    assert updated["venue"] == "Tau Devi Lal Indoor Stadium, Panchkula"
    assert updated["start_date"] == "2027-11-10"
    assert updated["end_date"] == "2027-11-12"
    assert updated["age_cutoff_date"] == "2027-12-01"
    assert updated["upi_ids"] == ["newupi@okicici", "backup@ptsbi"]
    assert updated["max_non_mixed_events"] == 4
    assert updated["max_mixed_events"] == 2
    assert updated["status"] == "CLOSED"

    # Verify persisted on public storefront GET
    pub_res = await client.get(f"/api/v1/tournaments/{slug}")
    assert pub_res.status_code == 200
    assert pub_res.json()["upi_ids"] == ["newupi@okicici", "backup@ptsbi"]
    assert pub_res.json()["title"] == "Updated Championship Title"

    # 2. Empty or whitespace-only UPI list returns 400
    bad_upi_res = await client.patch(
        f"/api/v1/admin/tournaments/{t_id}",
        json={"upi_ids": ["   "]},
        headers=organizer_auth["headers"],
    )
    assert bad_upi_res.status_code == 400

    # 3. Another organizer gets 403 Forbidden
    other_reg = await client.post(
        "/api/v1/auth/register",
        json={
            "role": "organizer",
            "full_name": "Other Organizer",
            "email": f"other_org_{uuid.uuid4().hex[:6]}@example.com",
            "phone": f"97{uuid.uuid4().int % 100000000:08d}",
            "password": "OtherOrgPassword1!",
        },
        headers={"x-skip-rate-limit": "true"},
    )
    assert other_reg.status_code == 201
    other_headers = {"Authorization": f"Bearer {other_reg.json()['access_token']}"}

    forbidden_res = await client.patch(
        f"/api/v1/admin/tournaments/{t_id}",
        json={"title": "Hijacked Title"},
        headers=other_headers,
    )
    assert forbidden_res.status_code == 403

    # 4. Player token gets 403 Forbidden
    player_res = await client.patch(
        f"/api/v1/admin/tournaments/{t_id}",
        json={"title": "Player Edit"},
        headers=player_auth["headers"],
    )
    assert player_res.status_code == 403

    # 5. Unknown ID returns 404 Not Found
    missing_res = await client.patch(
        f"/api/v1/admin/tournaments/{uuid.uuid4()}",
        json={"title": "Missing"},
        headers=organizer_auth["headers"],
    )
    assert missing_res.status_code == 404


