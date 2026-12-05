import uuid
from jose import jwt

from app.core.config import settings


def test_player_unified_register_and_login_roles(client):
    """Unified /auth/register and /auth/login support both 'player' and 'organizer' roles."""
    unique_tag = uuid.uuid4().hex[:6]
    player_email = f"arjun.{unique_tag}@example.com"
    player_phone = f"98{int(unique_tag, 16) % 100000000:08d}"

    # 1. Register as Player via /auth/register
    reg_res = client.post(
        "/api/v1/auth/register",
        json={
            "role": "player",
            "full_name": "Arjun Nair",
            "email": player_email,
            "phone": player_phone,
            "password": "PlayerPass2026!",
            "dob": "1986-03-21",
            "gender": "MALE",
            "state": "Karnataka",
            "city": "Bengaluru",
            "club_name": "Indiranagar Smashers",
        },
        headers={"x-skip-rate-limit": "true"},
    )
    assert reg_res.status_code == 201, f"Player register failed: {reg_res.text}"
    reg_data = reg_res.json()
    assert reg_data["role"] == "player"
    assert reg_data["user"]["email"] == player_email
    assert reg_data["user"]["state"] == "Karnataka"
    assert reg_data["user"]["city"] == "Bengaluru"

    # Decode JWT to verify 'role' claim
    payload = jwt.decode(reg_data["access_token"], settings.SECRET_KEY, algorithms=[settings.ALGORITHM])
    assert payload["role"] == "player"
    assert payload["email"] == player_email

    # 2. Login via unified /auth/login (explicit role='player' and auto-detect)
    login_res = client.post(
        "/api/v1/auth/login",
        json={
            "email": player_email,
            "password": "PlayerPass2026!",
            "role": "player",
        },
        headers={"x-skip-rate-limit": "true"},
    )
    assert login_res.status_code == 200, f"Player login failed: {login_res.text}"
    assert login_res.json()["role"] == "player"
    assert login_res.json()["user"]["full_name"] == "Arjun Nair"

    # 3. Auto-detect role during unified /auth/login
    auto_res = client.post(
        "/api/v1/auth/login",
        json={
            "email": player_email,
            "password": "PlayerPass2026!",
        },
        headers={"x-skip-rate-limit": "true"},
    )
    assert auto_res.status_code == 200, f"Auto-detect player login failed: {auto_res.text}"
    assert auto_res.json()["role"] == "player"
    assert auto_res.json()["user"]["state"] == "Karnataka"

    # 4. Register as Organizer via /auth/register
    org_email = f"org.{unique_tag}@example.com"
    org_res = client.post(
        "/api/v1/auth/register",
        json={
            "role": "organizer",
            "full_name": f"Academy {unique_tag}",
            "email": org_email,
            "password": "OrgPass2026!",
            "phone": "9911002233",
        },
        headers={"x-skip-rate-limit": "true"},
    )
    assert org_res.status_code == 201, f"Organizer register failed: {org_res.text}"
    assert org_res.json()["role"] == "organizer"
    org_payload = jwt.decode(org_res.json()["access_token"], settings.SECRET_KEY, algorithms=[settings.ALGORITHM])
    assert org_payload["role"] == "organizer"


def test_cross_role_authorization_isolation(client, auth_headers):
    """Player tokens cannot call Organizer admin routes, and Organizer tokens cannot call /players/me."""
    unique_tag = uuid.uuid4().hex[:6]
    player_res = client.post(
        "/api/v1/auth/player/register",
        json={
            "full_name": "Kavita Rao",
            "email": f"kavita.{unique_tag}@example.com",
            "phone": f"97{int(unique_tag, 16) % 100000000:08d}",
            "password": "PlayerPass2026!",
            "dob": "1989-11-04",
            "gender": "FEMALE",
            "state": "Maharashtra",
            "city": "Pune",
            "club_name": "Deccan Gymkhana",
        },
        headers={"x-skip-rate-limit": "true"},
    )
    assert player_res.status_code == 201
    player_headers = {"Authorization": f"Bearer {player_res.json()['access_token']}"}

    # Player blocked from Organizer routes
    admin_list_res = client.get("/api/v1/admin/tournaments", headers=player_headers)
    assert admin_list_res.status_code == 403, f"Expected 403 for player on admin route, got {admin_list_res.status_code}"

    create_tourney_res = client.post(
        "/api/v1/tournaments",
        json={
            "title": "Unauthorized Tournament",
            "slug": f"unauth-{unique_tag}",
            "start_date": "2026-10-10",
            "end_date": "2026-10-12",
            "registration_deadline": "2026-10-05T23:59:59Z",
            "age_cutoff_date": "2026-12-31",
            "upi_ids": ["test@upi"],
        },
        headers=player_headers,
    )
    assert create_tourney_res.status_code == 403

    # Organizer blocked from Player /me routes
    org_me_res = client.get("/api/v1/players/me", headers=auth_headers)
    assert org_me_res.status_code == 403, f"Expected 403 for organizer on /players/me, got {org_me_res.status_code}"

    org_patch_res = client.patch(
        "/api/v1/players/me",
        json={"city": "Mumbai"},
        headers=auth_headers,
    )
    assert org_patch_res.status_code == 403


def test_player_profile_dashboard_and_registration_linking(client, auth_headers):
    """
    A logged-in player registers for a tournament, sees it in /players/me (with PENDING -> APPROVED
    status), sees upcoming draw matches after draw generation, and can update their profile.
    """
    unique_tag = uuid.uuid4().hex[:6]
    player_phone = f"96{int(unique_tag, 16) % 100000000:08d}"

    # 1. Create Player
    p_res = client.post(
        "/api/v1/auth/register",
        json={
            "role": "player",
            "full_name": "Siddharth Verma",
            "email": f"sid.{unique_tag}@example.com",
            "phone": player_phone,
            "password": "PlayerPass2026!",
            "dob": "1987-07-12",
            "gender": "MALE",
            "state": "Haryana",
            "city": "Gurugram",
            "club_name": "DLF Shuttlers",
        },
        headers={"x-skip-rate-limit": "true"},
    )
    assert p_res.status_code == 201
    p_data = p_res.json()
    player_id = p_data["user"]["id"]
    p_headers = {"Authorization": f"Bearer {p_data['access_token']}"}

    # 2. Organizer creates a tournament
    slug = f"state-open-{unique_tag}"
    t_res = client.post(
        "/api/v1/tournaments",
        json={
            "title": "Haryana Veterans Open",
            "slug": slug,
            "venue": "Tau Devi Lal Stadium",
            "city": "Gurugram",
            "start_date": "2026-11-10",
            "end_date": "2026-11-12",
            "registration_deadline": "2026-11-05T23:59:59Z",
            "age_cutoff_date": "2026-12-31",
            "upi_ids": ["haryana@upi"],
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
        headers=auth_headers,
    )
    assert t_res.status_code == 201, f"Tournament create failed: {t_res.text}"
    cat_id = t_res.json()["categories"][0]["id"]

    # 3. Player submits registration with Bearer token
    utr = f"PLAYUTR{unique_tag.upper()}"
    reg_res = client.post(
        f"/api/v1/tournaments/{slug}/register",
        json={
            "primary_player_name": "Siddharth Verma",
            "primary_phone": player_phone,
            "primary_dob": "1987-07-12",
            "primary_city": "Gurugram",
            "primary_gender": "MALE",
            "club_or_pool_group": "DLF Shuttlers",
            "upi_id_used": "haryana@upi",
            "utr_number": utr,
            "categories": [{"category_id": cat_id, "category_code": "MS35"}],
        },
        headers={**p_headers, "x-skip-rate-limit": "true"},
    )
    assert reg_res.status_code == 201, f"Registration failed: {reg_res.text}"
    payment_id = reg_res.json()["payment_id"]

    # 4. Player views /players/me dashboard -> sees PENDING registration linked to player_id
    me_res = client.get("/api/v1/players/me", headers=p_headers)
    assert me_res.status_code == 200, f"GET /players/me failed: {me_res.text}"
    me_data = me_res.json()
    assert len(me_data["registrations"]) == 1
    assert me_data["registrations"][0]["tournament_slug"] == slug
    assert me_data["registrations"][0]["verification_status"] == "PENDING"
    assert me_data["registrations"][0]["utr_number"] == utr
    assert me_data["registrations"][0]["payment_id"] == str(payment_id)

    # 5. Register a second player in MS35, approve Siddharth's payment & generate draw
    opp_res = client.post(
        f"/api/v1/tournaments/{slug}/register",
        json={
            "primary_player_name": "Karan Khanna",
            "primary_phone": f"94{int(unique_tag, 16) % 100000000:08d}",
            "primary_dob": "1986-02-10",
            "primary_city": "Delhi",
            "primary_gender": "MALE",
            "upi_id_used": "haryana@upi",
            "utr_number": f"OPPUTR{unique_tag.upper()}",
            "categories": [{"category_id": cat_id, "category_code": "MS35"}],
        },
        headers={"x-skip-rate-limit": "true"},
    )
    assert opp_res.status_code == 201

    app_res = client.post(f"/api/v1/admin/payments/{payment_id}/approve", headers=auth_headers)
    assert app_res.status_code == 200

    draw_res = client.post(f"/api/v1/admin/categories/{cat_id}/generate-draw", headers=auth_headers)
    assert draw_res.status_code == 200

    # 6. Player refreshes /players/me -> sees APPROVED status & upcoming match
    me_after = client.get("/api/v1/players/me", headers=p_headers).json()
    assert me_after["registrations"][0]["verification_status"] == "APPROVED"
    assert len(me_after["upcoming_matches"]) >= 1
    assert me_after["upcoming_matches"][0]["category_code"] == "MS35"

    # 7. Player updates profile via PATCH /players/me
    patch_res = client.patch(
        "/api/v1/players/me",
        json={"city": "Faridabad", "club_name": "NCR Badminton Academy"},
        headers=p_headers,
    )
    assert patch_res.status_code == 200
    assert patch_res.json()["city"] == "Faridabad"
    assert patch_res.json()["club_name"] == "NCR Badminton Academy"


def test_players_directory_filtering_by_state_city_and_search(client):
    """GET /api/v1/players filters by state, city, search and returns accurate state/city counts."""
    unique_tag = uuid.uuid4().hex[:6]
    # Ensure a newly registered player in Tamil Nadu / Chennai appears cleanly
    client.post(
        "/api/v1/auth/player/register",
        json={
            "full_name": f"Deepak Sundaram {unique_tag}",
            "email": f"deepak.{unique_tag}@example.com",
            "phone": f"95{int(unique_tag, 16) % 100000000:08d}",
            "password": "PlayerPass2026!",
            "dob": "1984-01-19",
            "gender": "MALE",
            "state": "Tamil Nadu",
            "city": "Chennai",
            "club_name": "Madras Shuttle Club",
        },
        headers={"x-skip-rate-limit": "true"},
    )

    all_res = client.get("/api/v1/players")
    assert all_res.status_code == 200
    all_data = all_res.json()
    assert all_data["total"] >= 1
    assert any(s["state"] == "Tamil Nadu" for s in all_data["state_counts"])

    # Filter by state & city
    tn_res = client.get("/api/v1/players", params={"state": "Tamil Nadu", "city": "Chennai"})
    assert tn_res.status_code == 200
    tn_data = tn_res.json()
    assert tn_data["total"] >= 1
    assert all(p["state"] == "Tamil Nadu" and p["city"] == "Chennai" for p in tn_data["players"])

    # Filter by search query
    search_res = client.get("/api/v1/players", params={"search": unique_tag})
    assert search_res.status_code == 200
    assert search_res.json()["total"] == 1
    assert search_res.json()["players"][0]["club_name"] == "Madras Shuttle Club"


def test_fresh_player_without_registrations_gets_200_from_players_me(client):
    """Newly signed-up player with optional club_name=None and zero entries receives 200 OK."""
    from app.core.security import create_access_token

    tag = uuid.uuid4().hex[:6]
    reg_res = client.post(
        "/api/v1/auth/register",
        json={
            "role": "player",
            "full_name": f"Fresh Player {tag}",
            "email": f"fresh_{tag}@example.com",
            "phone": f"97{int(tag, 16) % 100000000:08d}",
            "password": "PlayerPass2026!",
            "dob": "1990-01-15",
            "gender": "FEMALE",
            "state": "Karnataka",
            "city": "Bengaluru",
        },
        headers={"x-skip-rate-limit": "true"},
    )
    assert reg_res.status_code == 201, reg_res.text
    p_token = reg_res.json()["access_token"]

    me_res = client.get("/api/v1/players/me", headers={"Authorization": f"Bearer {p_token}"})
    assert me_res.status_code == 200, me_res.text
    data = me_res.json()
    assert data["player"]["email"] == f"fresh_{tag}@example.com"
    assert data["player"]["club_name"] is None
    assert data["entries"] == []
    assert data["registrations"] == []
    assert data["upcoming_matches"] == []

    # Nonexistent player sub in valid JWT returns 401 cleanly
    missing_token = create_access_token(
        subject=str(uuid.uuid4()),
        claims={"email": "ghost@example.com", "role": "player"},
    )
    missing_res = client.get("/api/v1/players/me", headers={"Authorization": f"Bearer {missing_token}"})
    assert missing_res.status_code == 401
    assert missing_res.json()["detail"] == "Player account not found"
