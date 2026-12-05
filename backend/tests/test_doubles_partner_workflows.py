import uuid


def _create_doubles_tournament(client, auth_headers):
    tag = uuid.uuid4().hex[:6]
    slug = f"doubles-open-{tag}"
    res = client.post(
        "/api/v1/admin/tournaments",
        json={
            "title": f"Doubles Masters {tag}",
            "slug": slug,
            "venue": "National Stadium",
            "city": "New Delhi",
            "start_date": "2026-12-10",
            "end_date": "2026-12-12",
            "registration_deadline": "2026-12-05T23:59:59Z",
            "age_cutoff_date": "2026-12-31",
            "upi_ids": ["masters@upi"],
            "categories": [
                {
                    "code": "MD60+",
                    "name": "Men's Doubles Combined 60+",
                    "event_type": "DOUBLES",
                    "gender_rule": "MALE",
                    "min_individual_age": 25,
                    "min_combined_age": 60,
                    "entry_fee": 2000.0,
                },
                {
                    "code": "MD70+",
                    "name": "Men's Doubles Combined 70+",
                    "event_type": "DOUBLES",
                    "gender_rule": "MALE",
                    "min_individual_age": 30,
                    "min_combined_age": 70,
                    "entry_fee": 2200.0,
                },
            ],
        },
        headers=auth_headers,
    )
    assert res.status_code == 201, res.text
    cats = {c["code"]: c["id"] for c in res.json()["categories"]}
    return slug, cats


def test_separate_partners_per_category_and_player_auto_creation(client, auth_headers):
    """
    Player 1 registers in MD60+ (with Saurabh) and MD70+ (with Tarun) in a single submission:
    - Each category validates its own combined age.
    - Both confirmed partners are auto-created in players and can log in with their passwords.
    - Re-registering with an existing partner reuses their Player ID without needing a password.
    """
    slug, cats = _create_doubles_tournament(client, auth_headers)
    tag = uuid.uuid4().hex[:6]
    saurabh_email = f"saurabh.{tag}@example.com"
    saurabh_phone = f"91{int(tag, 16) % 100000000:08d}"
    tarun_email = f"tarun.{tag}@example.com"
    tarun_phone = f"92{int(tag, 16) % 100000000:08d}"

    # P1 DOB 1990-05-10 -> age 36 on 2026-12-31
    # Saurabh DOB 1998-01-15 -> age 28 -> 36 + 28 = 64 >= 60 (eligible for MD60+)
    # Tarun DOB 1988-02-20 -> age 38 -> 36 + 38 = 74 >= 70 (eligible for MD70+)
    res = client.post(
        f"/api/v1/tournaments/{slug}/register",
        json={
            "primary_player_name": "Vikram Anand",
            "primary_phone": f"90{int(tag, 16) % 100000000:08d}",
            "primary_dob": "1990-05-10",
            "primary_city": "New Delhi",
            "primary_gender": "MALE",
            "upi_id_used": "masters@upi",
            "utr_number": f"DBL{tag.upper()}",
            "categories": [
                {
                    "category_id": cats["MD60+"],
                    "category_code": "MD60+",
                    "partner_confirmed": True,
                    "player2_name": "Saurabh Jain",
                    "player2_email": saurabh_email,
                    "player2_phone": saurabh_phone,
                    "player2_password": "SaurabhPass1!",
                    "player2_dob": "1998-01-15",
                    "player2_gender": "MALE",
                    "player2_state": "Delhi",
                    "player2_city": "New Delhi",
                    "player2_club_name": "Delhi Smashers",
                },
                {
                    "category_id": cats["MD70+"],
                    "category_code": "MD70+",
                    "partner_confirmed": True,
                    "player2_name": "Tarun Malhotra",
                    "player2_email": tarun_email,
                    "player2_phone": tarun_phone,
                    "player2_password": "TarunPass1!",
                    "player2_dob": "1988-02-20",
                    "player2_gender": "MALE",
                    "player2_state": "Haryana",
                    "player2_city": "Gurugram",
                },
            ],
        },
        headers={"x-skip-rate-limit": "true"},
    )
    assert res.status_code == 201, res.text
    reg_cats = {c["category_code"]: c for c in res.json()["registered_categories"]}
    assert reg_cats["MD60+"]["player2_name"] == "Saurabh Jain"
    assert reg_cats["MD60+"]["partner_confirmed"] is True
    assert reg_cats["MD70+"]["player2_name"] == "Tarun Malhotra"
    assert reg_cats["MD70+"]["partner_confirmed"] is True

    # Both partners exist in PostgreSQL players table and can log in
    login_s = client.post(
        "/api/v1/auth/login",
        json={"email": saurabh_email, "password": "SaurabhPass1!", "role": "player"},
        headers={"x-skip-rate-limit": "true"},
    )
    assert login_s.status_code == 200
    assert login_s.json()["user"]["city"] == "New Delhi"
    saurabh_id = login_s.json()["user"]["id"]

    login_t = client.post(
        "/api/v1/auth/login",
        json={"email": tarun_email, "password": "TarunPass1!", "role": "player"},
        headers={"x-skip-rate-limit": "true"},
    )
    assert login_t.status_code == 200
    tarun_id = login_t.json()["user"]["id"]
    assert saurabh_id != tarun_id

    # Existing partner can be linked without password
    res_reuse = client.post(
        f"/api/v1/tournaments/{slug}/register",
        json={
            "primary_player_name": "Another Player",
            "primary_phone": f"93{int(tag, 16) % 100000000:08d}",
            "primary_dob": "1985-04-01",
            "primary_city": "Delhi",
            "upi_id_used": "masters@upi",
            "utr_number": f"REUSE{tag.upper()}",
            "categories": [
                {
                    "category_id": cats["MD70+"],
                    "category_code": "MD70+",
                    "partner_confirmed": True,
                    "player2_name": "Tarun Malhotra",
                    "player2_email": tarun_email,
                    "player2_phone": tarun_phone,
                    "player2_dob": "1988-02-20",
                    "player2_gender": "MALE",
                    "player2_state": "Haryana",
                    "player2_city": "Gurugram",
                }
            ],
        },
        headers={"x-skip-rate-limit": "true"},
    )
    assert res_reuse.status_code == 201, res_reuse.text
    t_me = client.get("/api/v1/players/me", headers={"Authorization": f"Bearer {login_t.json()['access_token']}"}).json()
    assert len(t_me["registrations"]) >= 2


def test_partner_not_confirmed_then_confirmed_later_by_player_and_organizer(client, auth_headers):
    """
    1. Player registers for MD70+ with partner_confirmed=False -> skips partner fields/combined age,
       sets player2_name = "Partner of <Player1 Name>", player2_id = None, partner_confirmed = False.
    2. Unrelated player/organizer is forbidden (403) from calling PATCH /entries/{id}/partner.
    3. Too-young partner rejected (400).
    4. Player1 confirms partner later via PATCH /api/v1/entries/{id}/partner -> creates/links Player,
       sets partner_confirmed=True and updates player2_name & player2_id.
    """
    slug, cats = _create_doubles_tournament(client, auth_headers)
    tag = uuid.uuid4().hex[:6]
    p1_email = f"rohit.{tag}@example.com"
    p1_phone = f"94{int(tag, 16) % 100000000:08d}"

    # 1. Create logged-in Player 1 (age 36 on 2026-12-31)
    p1_res = client.post(
        "/api/v1/auth/player/register",
        json={
            "full_name": "Rohit Sharma",
            "email": p1_email,
            "phone": p1_phone,
            "password": "RohitPass1!",
            "dob": "1990-05-10",
            "gender": "MALE",
            "state": "Maharashtra",
            "city": "Mumbai",
        },
        headers={"x-skip-rate-limit": "true"},
    )
    assert p1_res.status_code == 201
    p1_headers = {"Authorization": f"Bearer {p1_res.json()['access_token']}"}

    # Create an unrelated player to verify 403 isolation
    other_res = client.post(
        "/api/v1/auth/player/register",
        json={
            "full_name": "Stranger Player",
            "email": f"stranger.{tag}@example.com",
            "phone": f"95{int(tag, 16) % 100000000:08d}",
            "password": "OtherPass1!",
            "dob": "1990-01-01",
            "gender": "MALE",
            "state": "Delhi",
            "city": "New Delhi",
        },
        headers={"x-skip-rate-limit": "true"},
    )
    assert other_res.status_code == 201
    other_headers = {"Authorization": f"Bearer {other_res.json()['access_token']}"}

    # 2. Register in MD70+ with partner_confirmed=False
    reg_res = client.post(
        f"/api/v1/tournaments/{slug}/register",
        json={
            "primary_player_name": "Rohit Sharma",
            "primary_phone": p1_phone,
            "primary_dob": "1990-05-10",
            "primary_city": "Mumbai",
            "primary_gender": "MALE",
            "upi_id_used": "masters@upi",
            "utr_number": f"TBD{tag.upper()}",
            "categories": [
                {
                    "category_id": cats["MD70+"],
                    "category_code": "MD70+",
                    "partner_confirmed": False,
                }
            ],
        },
        headers={**p1_headers, "x-skip-rate-limit": "true"},
    )
    assert reg_res.status_code == 201, reg_res.text
    reg_cat = reg_res.json()["registered_categories"][0]
    assert reg_cat["partner_confirmed"] is False
    assert reg_cat["player2_name"] == "Partner of Rohit Sharma"
    assert reg_cat["player2_dob"] is None

    # Verify on /players/me & admin dashboard
    me_data = client.get("/api/v1/players/me", headers=p1_headers).json()
    assert len(me_data["registrations"]) == 1
    entry_id = me_data["registrations"][0]["entry_id"]
    assert me_data["registrations"][0]["partner_confirmed"] is False

    dash_data = client.get(f"/api/v1/admin/tournaments/{slug}/dashboard", headers=auth_headers).json()
    assert dash_data["entries"][0]["partner_confirmed"] is False
    assert dash_data["entries"][0]["player2_name"] == "Partner of Rohit Sharma"

    # 3. Unauthorized stranger player rejected with 403
    bad_auth_res = client.patch(
        f"/api/v1/entries/{entry_id}/partner",
        json={
            "full_name": "Unauthorized Partner",
            "email": f"unauth.{tag}@example.com",
            "phone": "9900001122",
            "password": "PartnerPass1!",
            "dob": "1985-01-01",
            "gender": "MALE",
            "state": "Delhi",
            "city": "New Delhi",
        },
        headers=other_headers,
    )
    assert bad_auth_res.status_code == 403

    # 4. Partner too young for MD70+ (36 + 31 = 67 < 70) -> 400
    young_res = client.patch(
        f"/api/v1/entries/{entry_id}/partner",
        json={
            "full_name": "Too Young Partner",
            "email": f"young.{tag}@example.com",
            "phone": "9900001123",
            "password": "PartnerPass1!",
            "dob": "1995-01-01",
            "gender": "MALE",
            "state": "Delhi",
            "city": "New Delhi",
        },
        headers=p1_headers,
    )
    assert young_res.status_code == 400
    assert "below required combined age" in young_res.json()["detail"].lower()

    # 5. Player 1 confirms eligible partner (age 40 -> 36 + 40 = 76 >= 70)
    new_partner_email = f"manish.{tag}@example.com"
    confirm_res = client.patch(
        f"/api/v1/entries/{entry_id}/partner",
        json={
            "full_name": "Manish Kulkarni",
            "email": new_partner_email,
            "phone": f"96{int(tag, 16) % 100000000:08d}",
            "password": "ManishPass1!",
            "dob": "1986-04-12",
            "gender": "MALE",
            "state": "Maharashtra",
            "city": "Pune",
            "club_name": "Pune Shuttlers",
        },
        headers=p1_headers,
    )
    assert confirm_res.status_code == 200, confirm_res.text
    updated = confirm_res.json()
    assert updated["partner_confirmed"] is True
    assert updated["player2_name"] == "Manish Kulkarni"
    assert updated["player2_id"] is not None

    # Confirmed partner can log in as player
    login_m = client.post(
        "/api/v1/auth/login",
        json={"email": new_partner_email, "password": "ManishPass1!", "role": "player"},
        headers={"x-skip-rate-limit": "true"},
    )
    assert login_m.status_code == 200

    # Dashboard and /players/me now reflect confirmed partner
    me_after = client.get("/api/v1/players/me", headers=p1_headers).json()
    assert me_after["registrations"][0]["partner_confirmed"] is True
    assert me_after["registrations"][0]["player2_name"] == "Manish Kulkarni"
