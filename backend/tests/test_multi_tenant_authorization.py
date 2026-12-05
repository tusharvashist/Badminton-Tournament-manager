import uuid
from starlette.testclient import TestClient


def test_strict_multi_tenant_isolation_between_organizers(client: TestClient):
    """
    Integration Test: Strict Multi-Tenant Authorization Guard
    1. Create Organizer A and Organizer B tokens.
    2. Organizer A creates Tournament A with categories, payments, and bracket draws.
    3. Assert Organizer A has full administrative control over Tournament A.
    4. Assert Organizer B receives 404 when attempting to view or modify any of Organizer A's resources:
       - Tournament Dashboard (GET /api/v1/tournaments/{slug}/admin-dashboard)
       - Tournament Cloning (POST /api/v1/admin/tournaments/{slug}/clone)
       - Tournament CSV Exports (GET /api/v1/admin/tournaments/{slug}/exports)
       - Tournament Entries List (GET /api/v1/tournaments/{tournament_id}/entries)
       - Entry Seeding Updates (PATCH /api/v1/admin/entries/{entry_id}/seeding)
       - Payment Approval (POST /api/v1/admin/payments/{payment_id}/approve)
       - Payment Rejection (POST /api/v1/admin/payments/{payment_id}/reject)
       - Category Draw Generation (POST /api/v1/admin/categories/{category_id}/generate-draw)
       - Draw Slot Swaps (PATCH /api/v1/admin/categories/{category_id}/draw/swap)
       - Match Details & Score Updates (GET/PATCH /api/v1/admin/matches/{match_id})
    5. Assert Organizer B's tournament list (GET /api/v1/admin/tournaments) does NOT contain Tournament A.
    6. Assert unauthenticated requests receive 401 Unauthorized.
    """
    # -------------------------------------------------------------------------
    # 1. Setup Organizer A and Organizer B via real DB registration
    # -------------------------------------------------------------------------
    reg_a = client.post(
        "/api/v1/auth/register",
        json={
            "role": "organizer",
            "full_name": "Delhi Badminton Academy",
            "email": f"organizer_a_{uuid.uuid4().hex[:6]}@delhibadminton.in",
            "phone": "9811000001",
            "password": "OrgPassword1!",
        },
        headers={"x-skip-rate-limit": "true"},
    )
    assert reg_a.status_code == 201, reg_a.text
    headers_a = {"Authorization": f"Bearer {reg_a.json()['access_token']}"}

    reg_b = client.post(
        "/api/v1/auth/register",
        json={
            "role": "organizer",
            "full_name": "Mumbai Shuttlers Club",
            "email": f"organizer_b_{uuid.uuid4().hex[:6]}@mumbaibadminton.in",
            "phone": "9811000002",
            "password": "OrgPassword2!",
        },
        headers={"x-skip-rate-limit": "true"},
    )
    assert reg_b.status_code == 201, reg_b.text
    headers_b = {"Authorization": f"Bearer {reg_b.json()['access_token']}"}

    # -------------------------------------------------------------------------
    # 2. Organizer A creates Tournament A
    # -------------------------------------------------------------------------
    tourney_payload = {
        "title": "Delhi Open Badminton Championship 2026",
        "slug": f"delhi-open-2026-{uuid.uuid4().hex[:6]}",
        "venue": "Thyagaraj Indoor Stadium, New Delhi",
        "city": "New Delhi",
        "venue_name": "Thyagaraj Indoor Stadium",
        "venue_address": "INA Colony, New Delhi",
        "latitude": 28.5772,
        "longitude": 77.2155,
        "google_maps_url": "https://www.google.com/maps/search/?api=1&query=28.5772,77.2155",
        "start_date": "2026-11-01",
        "end_date": "2026-11-03",
        "registration_deadline": "2026-10-28T23:59:59Z",
        "age_cutoff_date": "2026-12-31",
        "upi_ids": ["delhibadminton@upi"],
        "max_non_mixed_events": 3,
        "max_mixed_events": 1,
        "categories": [
            {
                "code": "MS35",
                "name": "Men's Singles 35+",
                "event_type": "SINGLES",
                "gender_rule": "MALE",
                "min_individual_age": 35,
                "entry_fee": 1200,
                "draw_size": 16
            }
        ]
    }

    create_res = client.post("/api/v1/admin/tournaments", json=tourney_payload, headers=headers_a)
    assert create_res.status_code == 201, f"Create tournament failed: {create_res.text}"
    tournament_a = create_res.json()
    slug_a = tournament_a["slug"]
    tournament_a_id = tournament_a["id"]
    category_a_id = tournament_a["categories"][0]["id"]

    # -------------------------------------------------------------------------
    # 3. Register Entry & Payment on Tournament A
    # -------------------------------------------------------------------------
    utr_code = f"DELHIUTR{uuid.uuid4().hex[:6].upper()}"
    reg_payload = {
        "primary_player_name": "Rohan Gupta",
        "primary_phone": "+919811223344",
        "primary_dob": "1988-04-12",
        "primary_city": "New Delhi",
        "upi_id_used": "delhibadminton@upi",
        "utr_number": utr_code,
        "categories": [
            {"category_code": "MS35"}
        ]
    }

    entry_res = client.post(
        f"/api/v1/tournaments/{slug_a}/register",
        json=reg_payload,
        headers={"x-skip-rate-limit": "true"}
    )
    assert entry_res.status_code == 201, f"Registration failed: {entry_res.text}"
    reg_data = entry_res.json()
    payment_a_id = reg_data["payment_id"]

    # Register second entrant so draw generation has >= 2 entries
    entry2_res = client.post(
        f"/api/v1/tournaments/{slug_a}/register",
        json={
            "primary_player_name": "Anil Sharma",
            "primary_phone": "+919811223399",
            "primary_dob": "1986-03-10",
            "primary_city": "New Delhi",
            "upi_id_used": "delhibadminton@upi",
            "utr_number": f"DELHIUTR2{uuid.uuid4().hex[:6].upper()}",
            "categories": [{"category_code": "MS35"}]
        },
        headers={"x-skip-rate-limit": "true"}
    )
    assert entry2_res.status_code == 201, f"Registration 2 failed: {entry2_res.text}"

    # -------------------------------------------------------------------------
    # 4. Generate Draw on Tournament A (as Organizer A)
    # -------------------------------------------------------------------------
    draw_res = client.post(f"/api/v1/admin/categories/{category_a_id}/generate-draw", headers=headers_a)
    assert draw_res.status_code == 200, f"Generate draw failed: {draw_res.text}"
    draw_data = draw_res.json()
    match_a_id = draw_data["rounds"][0]["matches"][0]["id"]

    # -------------------------------------------------------------------------
    # 5. Verify Organizer A Has Administrative Access
    # -------------------------------------------------------------------------
    # Dashboard
    dash_a = client.get(f"/api/v1/tournaments/{slug_a}/admin-dashboard", headers=headers_a)
    assert dash_a.status_code == 200, f"Organizer A should access their dashboard: {dash_a.text}"
    entry_a_id = dash_a.json()["entries"][0]["id"]

    # Tournament list
    list_a = client.get("/api/v1/admin/tournaments", headers=headers_a)
    assert list_a.status_code == 200
    slugs_a = [t["slug"] for t in list_a.json()]
    assert slug_a in slugs_a, "Organizer A should see Tournament A in their tournaments list"

    # Entries list
    entries_a = client.get(f"/api/v1/tournaments/{tournament_a_id}/entries", headers=headers_a)
    assert entries_a.status_code == 200

    # Payment Approval by Organizer A
    approve_a = client.post(f"/api/v1/admin/payments/{payment_a_id}/approve", headers=headers_a)
    assert approve_a.status_code == 200
    assert approve_a.json()["verification_status"] == "APPROVED"

    # Seeding update by Organizer A
    seed_a = client.patch(
        f"/api/v1/admin/entries/{entry_a_id}/seeding",
        json={"seed_rank": 1, "club_or_pool_group": "Delhi Smashers"},
        headers=headers_a
    )
    assert seed_a.status_code == 200

    # Draw swap by Organizer A
    swap_a = client.patch(
        f"/api/v1/admin/categories/{category_a_id}/draw/swap",
        json={"slot_index_a": 0, "slot_index_b": 1},
        headers=headers_a
    )
    assert swap_a.status_code == 200

    # -------------------------------------------------------------------------
    # 6. Verify Organizer B Receives 404 on ALL of Organizer A's Resources
    # -------------------------------------------------------------------------
    # 6.1 Admin Dashboard: B cannot view A's dashboard
    dash_b = client.get(f"/api/v1/tournaments/{slug_a}/admin-dashboard", headers=headers_b)
    assert dash_b.status_code == 404, f"Expected 404 for Organizer B dashboard, got {dash_b.status_code}"
    assert "not found" in dash_b.json().get("detail", "").lower()

    # 6.2 Tournament Clone: B cannot clone A's tournament
    clone_b = client.post(
        f"/api/v1/admin/tournaments/{slug_a}/clone",
        json={
            "new_title": "Hijacked Delhi Open 2027",
            "new_slug": f"hijacked-delhi-{uuid.uuid4().hex[:6]}",
            "start_date": "2027-11-01",
            "end_date": "2027-11-03",
            "registration_deadline": "2027-10-28T23:59:59Z",
            "age_cutoff_date": "2027-12-31"
        },
        headers=headers_b
    )
    assert clone_b.status_code == 404, f"Expected 404 for Organizer B clone, got {clone_b.status_code}"

    # 6.3 Exports: B cannot download A's financial/player audit exports
    export_b = client.get(
        f"/api/v1/admin/tournaments/{slug_a}/exports?type=financial",
        headers=headers_b
    )
    assert export_b.status_code == 404, f"Expected 404 for Organizer B export, got {export_b.status_code}"

    # 6.4 Entries: B cannot view A's tournament entries
    entries_b = client.get(
        f"/api/v1/tournaments/{tournament_a_id}/entries",
        headers=headers_b
    )
    assert entries_b.status_code == 404, f"Expected 404 for Organizer B entries list, got {entries_b.status_code}"

    # 6.5 Entry Seeding: B cannot alter A's entry seeding
    seed_b = client.patch(
        f"/api/v1/admin/entries/{entry_a_id}/seeding",
        json={"seed_rank": 99, "club_or_pool_group": "Hacked Club"},
        headers=headers_b
    )
    assert seed_b.status_code == 404, f"Expected 404 for Organizer B seeding update, got {seed_b.status_code}"

    # 6.6 Payment Approval & Rejection: B cannot verify or reject A's payments
    pay_approve_b = client.post(
        f"/api/v1/admin/payments/{payment_a_id}/approve",
        headers=headers_b
    )
    assert pay_approve_b.status_code == 404, f"Expected 404 for Organizer B payment approval, got {pay_approve_b.status_code}"

    pay_reject_b = client.post(
        f"/api/v1/admin/payments/{payment_a_id}/reject",
        headers=headers_b
    )
    assert pay_reject_b.status_code == 404, f"Expected 404 for Organizer B payment reject, got {pay_reject_b.status_code}"

    # 6.7 Draw Generation: B cannot re-generate A's category draws
    draw_gen_b = client.post(
        f"/api/v1/admin/categories/{category_a_id}/generate-draw",
        headers=headers_b
    )
    assert draw_gen_b.status_code == 404, f"Expected 404 for Organizer B draw generation, got {draw_gen_b.status_code}"

    # 6.8 Draw Swap: B cannot swap draw slots in A's bracket
    swap_b = client.patch(
        f"/api/v1/admin/categories/{category_a_id}/draw/swap",
        json={"slot_index_a": 0, "slot_index_b": 1},
        headers=headers_b
    )
    assert swap_b.status_code == 404, f"Expected 404 for Organizer B draw swap, got {swap_b.status_code}"

    # 6.9 Match Updates: B cannot inspect or modify match scores in A's tournament
    match_get_b = client.get(
        f"/api/v1/admin/matches/{match_a_id}",
        headers=headers_b
    )
    assert match_get_b.status_code == 404, f"Expected 404 for Organizer B match inspect, got {match_get_b.status_code}"

    match_patch_b = client.patch(
        f"/api/v1/admin/matches/{match_a_id}",
        json={"score_text": "21-0, 21-0", "status": "COMPLETED"},
        headers=headers_b
    )
    assert match_patch_b.status_code == 404, f"Expected 404 for Organizer B match score update, got {match_patch_b.status_code}"

    # 6.10 Tournament List: Organizer B's dashboard list must NOT contain Tournament A
    list_b = client.get("/api/v1/admin/tournaments", headers=headers_b)
    assert list_b.status_code == 200
    slugs_b = [t["slug"] for t in list_b.json()]
    assert slug_a not in slugs_b, "Organizer B MUST NOT see Tournament A in their admin list"

    # -------------------------------------------------------------------------
    # 7. Unauthenticated Requests Must Return 401
    # -------------------------------------------------------------------------
    anon_dash = client.get(f"/api/v1/tournaments/{slug_a}/admin-dashboard")
    assert anon_dash.status_code == 401, f"Expected 401 for anonymous dashboard, got {anon_dash.status_code}"

    anon_pay = client.post(f"/api/v1/admin/payments/{payment_a_id}/approve")
    assert anon_pay.status_code == 401, f"Expected 401 for anonymous payment approve, got {anon_pay.status_code}"

    # -------------------------------------------------------------------------
    # 8. Public Endpoints Remain Open to Players Without Leaking Admin Data
    # -------------------------------------------------------------------------
    public_tourney = client.get(f"/api/v1/tournaments/{slug_a}")
    assert public_tourney.status_code == 200
    pub_data = public_tourney.json()
    assert pub_data["slug"] == slug_a
    # Ensure raw payments or sensitive audit tables are not leaked on public endpoint
    assert "payments_queue" not in pub_data
    assert "analytics" not in pub_data
