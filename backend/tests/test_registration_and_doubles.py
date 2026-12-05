import io
import json
import uuid
import pytest
import pytest_asyncio
from PIL import Image
from sqlalchemy import select

from app.models.entry import Entry
from app.models.payment import PaymentSubmission
from app.models.player import Player
from app.services import storage as storage_mod


@pytest_asyncio.fixture
async def client(async_client):
    return async_client


@pytest.mark.asyncio
async def test_singles_and_age_eligibility_validation(client, sample_tournament):
    slug = sample_tournament["slug"]
    ms35_id = sample_tournament["categories_by_code"]["MS35+"]["id"]

    # Underage player (born 2000 -> age 27 on 2027-12-31 < 35) -> 400
    underage_res = await client.post(
        f"/api/v1/tournaments/{slug}/register",
        json={
            "primary_player_name": "Young Player",
            "primary_phone": f"91{uuid.uuid4().int % 100000000:08d}",
            "primary_dob": "2000-05-10",
            "primary_city": "Faridabad",
            "primary_gender": "MALE",
            "upi_id_used": "sampleorg@upi",
            "utr_number": f"YOUNGUTR{uuid.uuid4().hex[:6].upper()}",
            "categories": [{"category_id": ms35_id, "category_code": "MS35+"}],
        },
        headers={"x-skip-rate-limit": "true"},
    )
    assert underage_res.status_code == 400

    # Eligible player (born 1990 -> age 37 on 2027-12-31 >= 35) -> 201
    ok_res = await client.post(
        f"/api/v1/tournaments/{slug}/register",
        json={
            "primary_player_name": "Eligible Vet",
            "primary_phone": f"92{uuid.uuid4().int % 100000000:08d}",
            "primary_dob": "1990-05-10",
            "primary_city": "Faridabad",
            "primary_gender": "MALE",
            "upi_id_used": "sampleorg@upi",
            "utr_number": f"OKUTR{uuid.uuid4().hex[:6].upper()}",
            "categories": [{"category_id": ms35_id, "category_code": "MS35+"}],
        },
        headers={"x-skip-rate-limit": "true"},
    )
    assert ok_res.status_code == 201, ok_res.text


@pytest.mark.asyncio
async def test_event_limits_enforcement(client, organizer_auth):
    tag = uuid.uuid4().hex[:6]
    slug = f"limits-{tag}"
    t_res = await client.post(
        "/api/v1/admin/tournaments",
        json={
            "title": f"Limits Cup {tag}",
            "slug": slug,
            "venue": "Limits Hall",
            "city": "Delhi",
            "start_date": "2027-10-01",
            "end_date": "2027-10-03",
            "registration_deadline": "2027-09-25T23:59:59Z",
            "age_cutoff_date": "2027-12-31",
            "upi_ids": ["limits@upi"],
            "max_non_mixed_events": 3,
            "max_mixed_events": 1,
            "categories": [
                {"code": "MS35", "name": "MS 35+", "event_type": "SINGLES", "gender_rule": "MALE", "min_individual_age": 35, "entry_fee": 1000},
                {"code": "MS40", "name": "MS 40+", "event_type": "SINGLES", "gender_rule": "MALE", "min_individual_age": 35, "entry_fee": 1000},
                {"code": "MS45", "name": "MS 45+", "event_type": "SINGLES", "gender_rule": "MALE", "min_individual_age": 35, "entry_fee": 1000},
                {"code": "MD35", "name": "MD 35+", "event_type": "DOUBLES", "gender_rule": "MALE", "min_individual_age": 35, "min_combined_age": 70, "entry_fee": 2000},
                {"code": "XD35", "name": "XD 35+", "event_type": "MIXED_DOUBLES", "gender_rule": "MIXED", "min_individual_age": 35, "min_combined_age": 70, "entry_fee": 2000},
                {"code": "XD45", "name": "XD 45+", "event_type": "MIXED_DOUBLES", "gender_rule": "MIXED", "min_individual_age": 35, "min_combined_age": 70, "entry_fee": 2000},
            ],
        },
        headers=organizer_auth["headers"],
    )
    assert t_res.status_code == 201
    cats = {c["code"]: c["id"] for c in t_res.json()["categories"]}

    # 4 non-mixed categories (> max_non_mixed_events=3) -> 400
    too_many_non_mixed = await client.post(
        f"/api/v1/tournaments/{slug}/register",
        json={
            "primary_player_name": "Limit Tester",
            "primary_phone": f"93{uuid.uuid4().int % 100000000:08d}",
            "primary_dob": "1980-01-01",
            "primary_city": "Delhi",
            "primary_gender": "MALE",
            "upi_id_used": "limits@upi",
            "utr_number": f"LIMNM{tag.upper()}",
            "categories": [
                {"category_id": cats["MS35"], "category_code": "MS35"},
                {"category_id": cats["MS40"], "category_code": "MS40"},
                {"category_id": cats["MS45"], "category_code": "MS45"},
                {"category_id": cats["MD35"], "category_code": "MD35", "partner_confirmed": False},
            ],
        },
        headers={"x-skip-rate-limit": "true"},
    )
    assert too_many_non_mixed.status_code == 400

    # 2 mixed categories (> max_mixed_events=1) -> 400
    too_many_mixed = await client.post(
        f"/api/v1/tournaments/{slug}/register",
        json={
            "primary_player_name": "Limit Tester 2",
            "primary_phone": f"94{uuid.uuid4().int % 100000000:08d}",
            "primary_dob": "1980-01-01",
            "primary_city": "Delhi",
            "primary_gender": "MALE",
            "upi_id_used": "limits@upi",
            "utr_number": f"LIMMX{tag.upper()}",
            "categories": [
                {"category_id": cats["XD35"], "category_code": "XD35", "partner_confirmed": False},
                {"category_id": cats["XD45"], "category_code": "XD45", "partner_confirmed": False},
            ],
        },
        headers={"x-skip-rate-limit": "true"},
    )
    assert too_many_mixed.status_code == 400


@pytest.mark.asyncio
async def test_doubles_separate_partners_and_auto_player2_creation(client, organizer_auth, async_db_session_factory):
    tag = uuid.uuid4().hex[:6]
    slug = f"doubles-{tag}"
    t_res = await client.post(
        "/api/v1/admin/tournaments",
        json={
            "title": f"Doubles Cup {tag}",
            "slug": slug,
            "venue": "Siri Fort",
            "city": "New Delhi",
            "start_date": "2027-11-10",
            "end_date": "2027-11-12",
            "registration_deadline": "2027-11-05T23:59:59Z",
            "age_cutoff_date": "2027-12-31",
            "upi_ids": ["doubles@upi"],
            "categories": [
                {"code": "MD60+", "name": "Men's Doubles 60+", "event_type": "DOUBLES", "gender_rule": "MALE", "min_individual_age": 30, "min_combined_age": 60, "entry_fee": 2500},
                {"code": "MD70+", "name": "Men's Doubles 70+", "event_type": "DOUBLES", "gender_rule": "MALE", "min_individual_age": 30, "min_combined_age": 70, "entry_fee": 2500},
            ],
        },
        headers=organizer_auth["headers"],
    )
    assert t_res.status_code == 201
    cats = {c["code"]: c["id"] for c in t_res.json()["categories"]}

    saurabh_email = f"saurabh_{tag}@example.com"
    tarun_email = f"tarun_{tag}@example.com"
    tushar_phone = f"95{uuid.uuid4().int % 100000000:08d}"

    # Tushar (age 34 in 2027 -> dob 1993-05-01) registers with Saurabh (age 32 -> combined 66 >= 60) & Tarun (age 38 -> combined 72 >= 70)
    reg_res = await client.post(
        f"/api/v1/tournaments/{slug}/register",
        json={
            "primary_player_name": "Tushar",
            "primary_phone": tushar_phone,
            "primary_dob": "1993-05-01",
            "primary_city": "Faridabad",
            "primary_gender": "MALE",
            "upi_id_used": "doubles@upi",
            "utr_number": f"MULTIPART{tag.upper()}",
            "categories": [
                {
                    "category_id": cats["MD60+"],
                    "category_code": "MD60+",
                    "partner_confirmed": True,
                    "partner": {
                        "full_name": "Saurabh",
                        "email": saurabh_email,
                        "phone": f"96{uuid.uuid4().int % 100000000:08d}",
                        "password": "SaurabhPass2026!",
                        "dob": "1995-03-15",
                        "gender": "MALE",
                        "state": "Haryana",
                        "city": "Faridabad",
                    },
                },
                {
                    "category_id": cats["MD70+"],
                    "category_code": "MD70+",
                    "partner_confirmed": True,
                    "partner": {
                        "full_name": "Tarun",
                        "email": tarun_email,
                        "phone": f"97{uuid.uuid4().int % 100000000:08d}",
                        "password": "TarunPass2026!",
                        "dob": "1989-07-20",
                        "gender": "MALE",
                        "state": "Haryana",
                        "city": "Gurgaon",
                    },
                },
            ],
        },
        headers={"x-skip-rate-limit": "true"},
    )
    assert reg_res.status_code == 201, reg_res.text

    async with async_db_session_factory() as session:
        saurabh = (await session.execute(select(Player).where(Player.email == saurabh_email))).scalar_one_or_none()
        tarun = (await session.execute(select(Player).where(Player.email == tarun_email))).scalar_one_or_none()
        assert saurabh is not None and saurabh.password_hash
        assert tarun is not None and tarun.password_hash

        entries = (await session.execute(select(Entry).where(Entry.player1_phone == tushar_phone))).scalars().all()
        assert len(entries) == 2
        by_cat = {str(e.category_id): e for e in entries}
        e60 = by_cat[cats["MD60+"]]
        e70 = by_cat[cats["MD70+"]]
        assert e60.partner_confirmed is True and e60.player2_id == saurabh.id
        assert e70.partner_confirmed is True and e70.player2_id == tarun.id


@pytest.mark.asyncio
async def test_doubles_partner_not_confirmed_and_late_assignment(client, player_auth, sample_tournament, async_db_session_factory):
    slug = sample_tournament["slug"]
    md100_id = sample_tournament["categories_by_code"]["MD100+"]["id"]

    reg_res = await client.post(
        f"/api/v1/tournaments/{slug}/register",
        json={
            "primary_player_name": player_auth["full_name"],
            "primary_phone": player_auth["phone"],
            "primary_dob": player_auth["dob"],
            "primary_city": player_auth["city"],
            "primary_gender": player_auth["gender"],
            "upi_id_used": "sampleorg@upi",
            "utr_number": f"TBARES{uuid.uuid4().hex[:6].upper()}",
            "categories": [
                {
                    "category_id": md100_id,
                    "category_code": "MD100+",
                    "partner_confirmed": False,
                }
            ],
        },
        headers={**player_auth["headers"], "x-skip-rate-limit": "true"},
    )
    assert reg_res.status_code == 201, reg_res.text

    me_res = await client.get("/api/v1/players/me", headers=player_auth["headers"])
    entry_id = me_res.json()["registrations"][0]["entry_id"]

    async with async_db_session_factory() as session:
        entry_row = (await session.execute(select(Entry).where(Entry.id == uuid.UUID(entry_id)))).scalar_one()
        assert entry_row.player2_name == f"Partner of {player_auth['full_name']}"
        assert entry_row.player2_id is None
        assert entry_row.partner_confirmed is False

    # Confirm partner later (P1 age 35 + P2 age 66 = 101 >= 100)
    partner_email = f"senior_{uuid.uuid4().hex[:6]}@example.com"
    confirm_res = await client.patch(
        f"/api/v1/entries/{entry_id}/partner",
        json={
            "full_name": "Rajesh Senior",
            "email": partner_email,
            "phone": f"99{uuid.uuid4().int % 100000000:08d}",
            "password": "SeniorPass2026!",
            "dob": "1961-02-14",
            "gender": "MALE",
            "state": "Haryana",
            "city": "Faridabad",
        },
        headers=player_auth["headers"],
    )
    assert confirm_res.status_code == 200, confirm_res.text
    confirmed = confirm_res.json()
    assert confirmed["partner_confirmed"] is True
    assert confirmed["player2_id"] is not None
    assert confirmed["player2_name"] == "Rajesh Senior"


@pytest.mark.asyncio
async def test_receipt_image_compression_and_storage_url(client, sample_tournament, async_db_session_factory, monkeypatch):
    slug = sample_tournament["slug"]
    ms35_id = sample_tournament["categories_by_code"]["MS35+"]["id"]

    monkeypatch.setattr(storage_mod.settings, "SUPABASE_URL", "https://mockproj.supabase.co")
    monkeypatch.setattr(storage_mod.settings, "SUPABASE_SERVICE_ROLE_KEY", "mock-service-key")
    monkeypatch.setattr(storage_mod.settings, "SUPABASE_STORAGE_BUCKET", "payment-receipts")

    uploaded_payloads = []

    class _FakeResp:
        status_code = 200
        text = '{"Key":"ok.jpg"}'

    class _FakeStorageClient:
        def __init__(self, *args, **kwargs):
            pass

        async def __aenter__(self):
            return self

        async def __aexit__(self, exc_type, exc, tb):
            return False

        async def post(self, url, content, headers):
            uploaded_payloads.append((url, content))
            return _FakeResp()

    monkeypatch.setattr(storage_mod.httpx, "AsyncClient", _FakeStorageClient)

    buf = io.BytesIO()
    Image.new("RGBA", (2000, 2000), (20, 120, 90, 255)).save(buf, format="PNG")
    buf.seek(0)

    payload_dict = {
        "primary_player_name": "Upload Tester",
        "primary_phone": f"91{uuid.uuid4().int % 100000000:08d}",
        "primary_dob": "1988-04-01",
        "primary_city": "Faridabad",
        "primary_gender": "MALE",
        "upi_id_used": "sampleorg@upi",
        "utr_number": f"IMGUPLOAD{uuid.uuid4().hex[:5].upper()}",
        "categories": [{"category_id": ms35_id, "category_code": "MS35+"}],
    }

    reg_res = await client.post(
        f"/api/v1/tournaments/{slug}/register",
        data={"data": json.dumps(payload_dict)},
        files={"screenshot": ("big_receipt.png", buf, "image/png")},
        headers={"x-skip-rate-limit": "true"},
    )
    assert reg_res.status_code == 201, reg_res.text
    payment_id = uuid.UUID(reg_res.json()["payment_id"])

    assert len(uploaded_payloads) == 1
    _, compressed_bytes = uploaded_payloads[0]
    with Image.open(io.BytesIO(compressed_bytes)) as compressed_img:
        assert compressed_img.format == "JPEG"
        assert max(compressed_img.size) <= 1000

    async with async_db_session_factory() as session:
        pay = (await session.execute(select(PaymentSubmission).where(PaymentSubmission.id == payment_id))).scalar_one()
        assert pay.screenshot_url.startswith("https://mockproj.supabase.co/storage/v1/object/public/payment-receipts/")
        assert not pay.screenshot_url.startswith("data:image")
