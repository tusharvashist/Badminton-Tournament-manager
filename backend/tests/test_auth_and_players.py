import uuid
import pytest
import pytest_asyncio
from jose import jwt
from sqlalchemy import select

from app.core.config import settings
from app.models.player import Player


@pytest_asyncio.fixture
async def client(async_client):
    return async_client


@pytest.mark.asyncio
async def test_organizer_register_and_login(client):
    tag = uuid.uuid4().hex[:6]
    email = f"org_{tag}@example.com"
    phone = f"91{int(tag, 16) % 100000000:08d}"

    reg_res = await client.post(
        "/api/v1/auth/register",
        json={
            "role": "organizer",
            "full_name": "Sunita Rao",
            "email": email,
            "phone": phone,
            "password": "OrgPassword2026!",
        },
        headers={"x-skip-rate-limit": "true"},
    )
    assert reg_res.status_code == 201, reg_res.text
    reg_body = reg_res.json()
    assert reg_body["role"] == "organizer"
    decoded = jwt.decode(reg_body["access_token"], settings.SECRET_KEY, algorithms=[settings.ALGORITHM])
    assert decoded["role"] == "organizer"

    login_res = await client.post(
        "/api/v1/auth/login",
        json={"email": email, "password": "OrgPassword2026!", "role": "organizer"},
        headers={"x-skip-rate-limit": "true"},
    )
    assert login_res.status_code == 200, login_res.text
    login_body = login_res.json()
    assert login_body["role"] == "organizer"
    decoded_login = jwt.decode(login_body["access_token"], settings.SECRET_KEY, algorithms=[settings.ALGORITHM])
    assert decoded_login["role"] == "organizer"


@pytest.mark.asyncio
async def test_player_register_and_login(client, async_db_session_factory):
    tag = uuid.uuid4().hex[:6]
    email = f"player_{tag}@example.com"
    phone = f"98{int(tag, 16) % 100000000:08d}"

    payload = {
        "role": "player",
        "full_name": "Karan Gill",
        "email": email,
        "phone": phone,
        "password": "PlayerPass2026!",
        "dob": "1990-05-12",
        "gender": "MALE",
        "state": "Haryana",
        "city": "Faridabad",
        "club_name": "Smash Club",
    }
    res = await client.post("/api/v1/auth/register", json=payload, headers={"x-skip-rate-limit": "true"})
    assert res.status_code == 201, res.text
    data = res.json()
    assert data["role"] == "player"
    created_id = uuid.UUID(data["user"]["id"])

    async with async_db_session_factory() as session:
        row = (await session.execute(select(Player).where(Player.id == created_id))).scalar_one_or_none()
        assert row is not None
        assert row.state == "Haryana"
        assert row.city == "Faridabad"
        assert str(row.dob) == "1990-05-12"
        assert row.gender == "MALE"
        assert row.club_name == "Smash Club"

    # Duplicate email -> 400 or 409
    dup_email = await client.post(
        "/api/v1/auth/register",
        json={**payload, "phone": f"97{int(tag, 16) % 100000000:08d}"},
        headers={"x-skip-rate-limit": "true"},
    )
    assert dup_email.status_code in (400, 409)

    # Duplicate phone -> 400 or 409
    dup_phone = await client.post(
        "/api/v1/auth/register",
        json={**payload, "email": f"other_{tag}@example.com"},
        headers={"x-skip-rate-limit": "true"},
    )
    assert dup_phone.status_code in (400, 409)

    # Login with role="player"
    login_res = await client.post(
        "/api/v1/auth/login",
        json={"email": email, "password": "PlayerPass2026!", "role": "player"},
        headers={"x-skip-rate-limit": "true"},
    )
    assert login_res.status_code == 200
    assert login_res.json()["role"] == "player"


@pytest.mark.asyncio
async def test_role_isolation_guards(client, organizer_auth, player_auth):
    # Player JWT cannot access organizer admin tournaments
    p_to_admin = await client.get("/api/v1/admin/tournaments", headers=player_auth["headers"])
    assert p_to_admin.status_code in (401, 403)

    # Organizer JWT cannot access player profile endpoint
    o_to_player = await client.get("/api/v1/players/me", headers=organizer_auth["headers"])
    assert o_to_player.status_code in (401, 403)


@pytest.mark.asyncio
async def test_player_profile_me_and_update(client, player_auth):
    me_res = await client.get("/api/v1/players/me", headers=player_auth["headers"])
    assert me_res.status_code == 200, me_res.text
    me_data = me_res.json()
    assert me_data["player"]["email"] == player_auth["email"]
    assert me_data["entries"] == []

    new_phone = f"99{uuid.uuid4().int % 100000000:08d}"
    patch_res = await client.patch(
        "/api/v1/players/me",
        json={
            "state": "Delhi",
            "city": "New Delhi",
            "club_name": "Siri Fort Academy",
            "phone": new_phone,
        },
        headers=player_auth["headers"],
    )
    assert patch_res.status_code == 200, patch_res.text
    updated = patch_res.json()
    assert updated["state"] == "Delhi"
    assert updated["city"] == "New Delhi"
    assert updated["club_name"] == "Siri Fort Academy"
    assert updated["phone"] == new_phone


@pytest.mark.asyncio
async def test_players_state_city_segregation(client):
    tag = uuid.uuid4().hex[:5]
    seed_players = [
        ("Haryana Player 1", "Haryana", "Faridabad", f"91{tag[:3]}00001"),
        ("Haryana Player 2", "Haryana", "Gurgaon", f"91{tag[:3]}00002"),
        ("Delhi Player 1", "Delhi", "New Delhi", f"91{tag[:3]}00003"),
    ]
    for idx, (name, state, city, suffix) in enumerate(seed_players):
        phone = f"9{uuid.uuid4().int % 1000000000:09d}"
        res = await client.post(
            "/api/v1/auth/register",
            json={
                "role": "player",
                "full_name": f"{name} {tag}",
                "email": f"seg_{idx}_{tag}@example.com",
                "phone": phone,
                "password": "PlayerPass2026!",
                "dob": "1988-01-10",
                "gender": "MALE",
                "state": state,
                "city": city,
            },
            headers={"x-skip-rate-limit": "true"},
        )
        assert res.status_code == 201, res.text

    haryana_res = await client.get("/api/v1/players?state=Haryana")
    assert haryana_res.status_code == 200
    haryana_data = haryana_res.json()
    assert haryana_data["total"] == 2
    assert all(p["state"] == "Haryana" for p in haryana_data["players"])

    fbd_res = await client.get("/api/v1/players?state=Haryana&city=Faridabad")
    assert fbd_res.status_code == 200
    fbd_data = fbd_res.json()
    assert fbd_data["total"] == 1
    assert fbd_data["players"][0]["city"] == "Faridabad"
