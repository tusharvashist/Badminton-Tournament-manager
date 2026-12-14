import io
import json
import uuid
import pytest
import pytest_asyncio
from PIL import Image
from sqlalchemy import select

from app.models.entry import Entry
from app.models.payment import PaymentSubmission
from app.services import storage as storage_mod


@pytest_asyncio.fixture
async def client(async_client):
    return async_client


@pytest.mark.asyncio
async def test_partial_payment_rejection_keeps_entry_active(
    client, organizer_auth, player_auth, sample_tournament, async_db_session_factory
):
    slug = sample_tournament["slug"]
    cats = sample_tournament["categories_by_code"]

    # Player registers for MS35+ (1500), MD100+ (3000, partner age 66 -> 35+66=101), XD35+ (3000, partner age 36 -> 71)
    reg_res = await client.post(
        f"/api/v1/tournaments/{slug}/register",
        json={
            "primary_player_name": player_auth["full_name"],
            "primary_phone": player_auth["phone"],
            "primary_dob": player_auth["dob"],
            "primary_city": player_auth["city"],
            "primary_gender": player_auth["gender"],
            "upi_id_used": "sampleorg@upi",
            "utr_number": f"PART3CAT{uuid.uuid4().hex[:5].upper()}",
            "categories": [
                {"category_id": cats["MS35+"]["id"], "category_code": "MS35+"},
                {
                    "category_id": cats["MD100+"]["id"],
                    "category_code": "MD100+",
                    "partner_confirmed": True,
                    "partner": {
                        "full_name": "Suresh Senior",
                        "email": f"suresh_{uuid.uuid4().hex[:5]}@example.com",
                        "phone": f"97{uuid.uuid4().int % 100000000:08d}",
                        "password": "PartnerPass2026!",
                        "dob": "1961-01-10",
                        "gender": "MALE",
                        "state": "Haryana",
                        "city": "Faridabad",
                    },
                },
                {
                    "category_id": cats["XD35+"]["id"],
                    "category_code": "XD35+",
                    "partner_confirmed": True,
                    "partner": {
                        "full_name": "Meera Mixed",
                        "email": f"meera_{uuid.uuid4().hex[:5]}@example.com",
                        "phone": f"96{uuid.uuid4().int % 100000000:08d}",
                        "password": "PartnerPass2026!",
                        "dob": "1991-03-10",
                        "gender": "FEMALE",
                        "state": "Haryana",
                        "city": "Faridabad",
                    },
                },
            ],
        },
        headers={**player_auth["headers"], "x-skip-rate-limit": "true"},
    )
    assert reg_res.status_code == 201, reg_res.text
    reg_json = reg_res.json()
    assert float(reg_json["expected_amount"]) == 7500.0
    payment_id = reg_json["payment_id"]

    dash = (
        await client.get(f"/api/v1/admin/tournaments/{slug}/dashboard", headers=organizer_auth["headers"])
    ).json()
    entries_by_code = {e["category_code"]: e for e in dash["entries"]}
    ms_id = entries_by_code["MS35+"]["id"]
    md_id = entries_by_code["MD100+"]["id"]
    xd_id = entries_by_code["XD35+"]["id"]

    comment = "Received ₹4,500 only; ₹3,000 pending for XD35+"
    rev_res = await client.post(
        f"/api/v1/admin/payments/{payment_id}/review",
        json={
            "approved_entry_ids": [ms_id, md_id],
            "rejected_entry_ids": [xd_id],
            "comment": comment,
        },
        headers=organizer_auth["headers"],
    )
    assert rev_res.status_code == 200, rev_res.text
    assert rev_res.json()["verification_status"] == "PARTIALLY_APPROVED"

    async with async_db_session_factory() as session:
        xd_entry = (await session.execute(select(Entry).where(Entry.id == uuid.UUID(xd_id)))).scalar_one()
        ms_entry = (await session.execute(select(Entry).where(Entry.id == uuid.UUID(ms_id)))).scalar_one()
        md_entry = (await session.execute(select(Entry).where(Entry.id == uuid.UUID(md_id)))).scalar_one()

        assert xd_entry.status == "REGISTERED"
        assert xd_entry.payment_status == "PAYMENT_PENDING"
        assert xd_entry.rejection_comment == comment

        assert ms_entry.payment_status == "APPROVED" and ms_entry.rejection_comment is None
        assert md_entry.payment_status == "APPROVED" and md_entry.rejection_comment is None

    me_res = await client.get("/api/v1/players/me", headers=player_auth["headers"])
    assert me_res.status_code == 200
    me_by_code = {r["category_code"]: r for r in me_res.json()["registrations"]}
    assert me_by_code["MS35+"]["payment_status"] == "APPROVED"
    assert me_by_code["MD100+"]["payment_status"] == "APPROVED"
    assert me_by_code["XD35+"]["payment_status"] == "PAYMENT_PENDING"
    assert me_by_code["XD35+"]["rejection_comment"] == comment


@pytest.mark.asyncio
async def test_player_resubmit_rejected_payment(
    client, organizer_auth, player_auth, sample_tournament, async_db_session_factory
):
    slug = sample_tournament["slug"]
    ms_cat_id = sample_tournament["categories_by_code"]["MS35+"]["id"]

    reg_res = await client.post(
        f"/api/v1/tournaments/{slug}/register",
        json={
            "primary_player_name": player_auth["full_name"],
            "primary_phone": player_auth["phone"],
            "primary_dob": player_auth["dob"],
            "primary_city": player_auth["city"],
            "primary_gender": player_auth["gender"],
            "upi_id_used": "sampleorg@upi",
            "utr_number": f"BADUTR{uuid.uuid4().hex[:6].upper()}",
            "categories": [{"category_id": ms_cat_id, "category_code": "MS35+"}],
        },
        headers={**player_auth["headers"], "x-skip-rate-limit": "true"},
    )
    assert reg_res.status_code == 201
    payment_id = reg_res.json()["payment_id"]

    dash = (
        await client.get(f"/api/v1/admin/tournaments/{slug}/dashboard", headers=organizer_auth["headers"])
    ).json()
    entry_id = dash["entries"][0]["id"]

    rej_res = await client.post(
        f"/api/v1/admin/payments/{payment_id}/review",
        json={
            "approved_entry_ids": [],
            "rejected_entry_ids": [entry_id],
            "comment": "UTR not found in bank statement",
        },
        headers=organizer_auth["headers"],
    )
    assert rej_res.status_code == 200

    new_utr = f"FRESHUTR{uuid.uuid4().hex[:6].upper()}"
    resub_res = await client.post(
        f"/api/v1/entries/{entry_id}/resubmit-payment",
        json={"utr_number": new_utr},
        headers=player_auth["headers"],
    )
    assert resub_res.status_code == 200, resub_res.text
    assert resub_res.json()["payment_status"] == "PAYMENT_DONE"

    async with async_db_session_factory() as session:
        entry_row = (await session.execute(select(Entry).where(Entry.id == uuid.UUID(entry_id)))).scalar_one()
        assert entry_row.payment_status == "PAYMENT_DONE"
        assert entry_row.rejection_comment is None
        assert entry_row.status == "REGISTERED"


@pytest.mark.asyncio
async def test_admin_players_roster_category_and_status_filters(
    client, organizer_auth, sample_tournament
):
    slug = sample_tournament["slug"]
    cats = sample_tournament["categories_by_code"]

    # Register Player 1 (MS35+ approved, MD100+ rejected)
    r1 = await client.post(
        f"/api/v1/tournaments/{slug}/register",
        json={
            "primary_player_name": "Roster One",
            "primary_phone": f"91{uuid.uuid4().int % 100000000:08d}",
            "primary_dob": "1985-04-01",
            "primary_city": "Faridabad",
            "primary_gender": "MALE",
            "upi_id_used": "sampleorg@upi",
            "utr_number": f"ROST1{uuid.uuid4().hex[:6].upper()}",
            "categories": [
                {"category_id": cats["MS35+"]["id"], "category_code": "MS35+"},
                {"category_id": cats["MD100+"]["id"], "category_code": "MD100+", "partner_confirmed": False},
            ],
        },
        headers={"x-skip-rate-limit": "true"},
    )
    assert r1.status_code == 201
    pay1_id = r1.json()["payment_id"]

    # Register Player 2 (MS35+ left PAYMENT_DONE)
    r2 = await client.post(
        f"/api/v1/tournaments/{slug}/register",
        json={
            "primary_player_name": "Roster Two",
            "primary_phone": f"92{uuid.uuid4().int % 100000000:08d}",
            "primary_dob": "1986-04-01",
            "primary_city": "Gurgaon",
            "primary_gender": "MALE",
            "upi_id_used": "sampleorg@upi",
            "utr_number": f"ROST2{uuid.uuid4().hex[:6].upper()}",
            "categories": [{"category_id": cats["MS35+"]["id"], "category_code": "MS35+"}],
        },
        headers={"x-skip-rate-limit": "true"},
    )
    assert r2.status_code == 201

    dash = (
        await client.get(f"/api/v1/admin/tournaments/{slug}/dashboard", headers=organizer_auth["headers"])
    ).json()
    p1_entries = {e["category_code"]: e["id"] for e in dash["entries"] if e["payment_id"] == str(pay1_id)}

    await client.post(
        f"/api/v1/admin/payments/{pay1_id}/review",
        json={
            "approved_entry_ids": [p1_entries["MS35+"]],
            "rejected_entry_ids": [p1_entries["MD100+"]],
            "comment": "Doubles fee due",
        },
        headers=organizer_auth["headers"],
    )

    full = (
        await client.get(f"/api/v1/admin/tournaments/{slug}/players-roster", headers=organizer_auth["headers"])
    ).json()
    assert full["summary"]["total_entries"] == 3
    assert full["summary"]["total_collected_fees"] == 1500
    assert full["summary"]["total_pending_fees"] == 4500

    approved_only = (
        await client.get(
            f"/api/v1/admin/tournaments/{slug}/players-roster?category_id={cats['MS35+']['id']}&payment_status=APPROVED",
            headers=organizer_auth["headers"],
        )
    ).json()
    assert len(approved_only["entries"]) == 1
    assert approved_only["entries"][0]["player1_name"] == "Roster One"

    pending_only = (
        await client.get(
            f"/api/v1/admin/tournaments/{slug}/players-roster?payment_status=PAYMENT_PENDING",
            headers=organizer_auth["headers"],
        )
    ).json()
    assert len(pending_only["entries"]) == 1
    assert pending_only["entries"][0]["category_code"] == "MD100+"


@pytest.mark.asyncio
async def test_approve_all_works_after_prior_rejection_and_partial_approval(
    client, organizer_auth, player_auth, sample_tournament, async_db_session_factory
):
    slug = sample_tournament["slug"]
    cats = sample_tournament["categories_by_code"]

    reg_res = await client.post(
        f"/api/v1/tournaments/{slug}/register",
        json={
            "primary_player_name": player_auth["full_name"],
            "primary_phone": player_auth["phone"],
            "primary_dob": player_auth["dob"],
            "primary_city": player_auth["city"],
            "primary_gender": player_auth["gender"],
            "upi_id_used": "sampleorg@upi",
            "utr_number": f"REAPP{uuid.uuid4().hex[:6].upper()}",
            "categories": [
                {"category_id": cats["MS35+"]["id"], "category_code": "MS35+"},
                {"category_id": cats["MD100+"]["id"], "category_code": "MD100+", "partner_confirmed": False},
            ],
        },
        headers={**player_auth["headers"], "x-skip-rate-limit": "true"},
    )
    assert reg_res.status_code == 201
    payment_id = reg_res.json()["payment_id"]

    # Step 1: Reject the entire payment first
    rej_res = await client.post(
        f"/api/v1/admin/payments/{payment_id}/reject",
        json={"verification_status": "REJECTED", "comment": "Temporary mismatch"},
        headers=organizer_auth["headers"],
    )
    assert rej_res.status_code == 200
    assert rej_res.json()["verification_status"] == "REJECTED"

    # Step 2: Organizer clicks "Approve All" (POST /admin/payments/{payment_id}/approve) directly on REJECTED payment
    app_res = await client.post(
        f"/api/v1/admin/payments/{payment_id}/approve",
        headers=organizer_auth["headers"],
    )
    assert app_res.status_code == 200, app_res.text
    assert app_res.json()["verification_status"] == "APPROVED"

    async with async_db_session_factory() as session:
        rows = (
            await session.execute(select(Entry).where(Entry.payment_id == uuid.UUID(payment_id)))
        ).scalars().all()
        assert len(rows) == 2
        assert all(e.payment_status == "APPROVED" for e in rows)
        assert all(e.rejection_comment is None for e in rows)
        assert all(e.status == "REGISTERED" for e in rows)

    # Step 3: Reject one entry -> PARTIALLY_APPROVED -> then POST /review with approve_all=True
    part_res = await client.post(
        f"/api/v1/admin/payments/{payment_id}/review",
        json={
            "approved_entry_ids": [str(rows[0].id)],
            "rejected_entry_ids": [str(rows[1].id)],
            "comment": "Wait check",
        },
        headers=organizer_auth["headers"],
    )
    assert part_res.status_code == 200
    assert part_res.json()["verification_status"] == "PARTIALLY_APPROVED"

    rev_all = await client.post(
        f"/api/v1/admin/payments/{payment_id}/review",
        json={"approve_all": True},
        headers=organizer_auth["headers"],
    )
    assert rev_all.status_code == 200, rev_all.text
    assert rev_all.json()["verification_status"] == "APPROVED"
    assert rev_all.json()["reviewer_comment"] is None


@pytest.mark.asyncio
async def test_multi_entry_resubmit_payment_and_bulk_approve(
    client, organizer_auth, player_auth, sample_tournament, async_db_session_factory, monkeypatch
):
    slug = sample_tournament["slug"]
    cats = sample_tournament["categories_by_code"]

    # Register 3 categories (MS35+, MD100+, XD35+) -> reject MD100+ & XD35+
    reg_res = await client.post(
        f"/api/v1/tournaments/{slug}/register",
        json={
            "primary_player_name": player_auth["full_name"],
            "primary_phone": player_auth["phone"],
            "primary_dob": player_auth["dob"],
            "primary_city": player_auth["city"],
            "primary_gender": player_auth["gender"],
            "upi_id_used": "sampleorg@upi",
            "utr_number": f"MULTIRET{uuid.uuid4().hex[:5].upper()}",
            "categories": [
                {"category_id": cats["MS35+"]["id"], "category_code": "MS35+"},
                {"category_id": cats["MD100+"]["id"], "category_code": "MD100+", "partner_confirmed": False},
                {"category_id": cats["XD35+"]["id"], "category_code": "XD35+", "partner_confirmed": False},
            ],
        },
        headers={**player_auth["headers"], "x-skip-rate-limit": "true"},
    )
    assert reg_res.status_code == 201
    old_payment_id = reg_res.json()["payment_id"]

    dash = (
        await client.get(f"/api/v1/admin/tournaments/{slug}/dashboard", headers=organizer_auth["headers"])
    ).json()
    by_code = {e["category_code"]: e["id"] for e in dash["entries"]}

    await client.post(
        f"/api/v1/admin/payments/{old_payment_id}/review",
        json={
            "approved_entry_ids": [by_code["MS35+"]],
            "rejected_entry_ids": [by_code["MD100+"], by_code["XD35+"]],
            "comment": "₹6000 pending for MD100+ and XD35+",
        },
        headers=organizer_auth["headers"],
    )

    async def fake_upload(_file, tournament_slug):
        return f"https://storage.test/{tournament_slug}/retry-{uuid.uuid4().hex[:6]}.jpg"

    monkeypatch.setattr("app.api.v1.entries.compress_and_upload_receipt", fake_upload)

    img = Image.new("RGB", (300, 300), color="teal")
    buf = io.BytesIO()
    img.save(buf, format="PNG")
    buf.seek(0)

    retry_utr = f"RETRY2CAT{uuid.uuid4().hex[:5].upper()}"
    retry_res = await client.post(
        "/api/v1/entries/resubmit-payment",
        data={
            "data": json.dumps(
                {
                    "entry_ids": [by_code["MD100+"], by_code["XD35+"]],
                    "utr_number": retry_utr,
                    "upi_id_used": "sampleorg@upi",
                }
            )
        },
        files={"screenshot": ("retry.png", buf, "image/png")},
        headers=player_auth["headers"],
    )
    assert retry_res.status_code == 200, retry_res.text
    retry_json = retry_res.json()
    new_payment_id = retry_json["payment_id"]
    assert new_payment_id != str(old_payment_id)
    assert retry_json["expected_amount"] == 6000
    assert set(retry_json["entry_ids"]) == {by_code["MD100+"], by_code["XD35+"]}

    async with async_db_session_factory() as session:
        new_pay = (
            await session.execute(select(PaymentSubmission).where(PaymentSubmission.id == uuid.UUID(new_payment_id)))
        ).scalar_one()
        assert new_pay.expected_amount == 6000.0
        assert new_pay.verification_status == "PENDING"
        assert new_pay.screenshot_url.startswith("https://storage.test/")

        md_e = (await session.execute(select(Entry).where(Entry.id == uuid.UUID(by_code["MD100+"])))).scalar_one()
        xd_e = (await session.execute(select(Entry).where(Entry.id == uuid.UUID(by_code["XD35+"])))).scalar_one()
        assert md_e.payment_status == "PAYMENT_DONE" and md_e.rejection_comment is None
        assert xd_e.payment_status == "PAYMENT_DONE" and xd_e.rejection_comment is None

    # Organizer bulk-approves MD100+ first -> new_payment becomes PARTIALLY_APPROVED
    b1 = await client.post(
        "/api/v1/admin/entries/bulk-approve",
        json={"entry_ids": [by_code["MD100+"]]},
        headers=organizer_auth["headers"],
    )
    assert b1.status_code == 200, b1.text
    assert b1.json()["approved_count"] == 1

    async with async_db_session_factory() as session:
        pay_mid = (
            await session.execute(select(PaymentSubmission).where(PaymentSubmission.id == uuid.UUID(new_payment_id)))
        ).scalar_one()
        assert pay_mid.verification_status == "PARTIALLY_APPROVED"

    # Organizer bulk-approves remaining XD35+ -> new_payment flips cleanly to APPROVED
    b2 = await client.post(
        "/api/v1/admin/entries/bulk-approve",
        json={"entry_ids": [by_code["XD35+"]]},
        headers=organizer_auth["headers"],
    )
    assert b2.status_code == 200, b2.text

    async with async_db_session_factory() as session:
        pay_final = (
            await session.execute(select(PaymentSubmission).where(PaymentSubmission.id == uuid.UUID(new_payment_id)))
        ).scalar_one()
        assert pay_final.verification_status == "APPROVED"

    # Non-owner player cannot call bulk-approve -> 403
    unauth_bulk = await client.post(
        "/api/v1/admin/entries/bulk-approve",
        json={"entry_ids": [by_code["MD100+"]]},
        headers=player_auth["headers"],
    )
    assert unauth_bulk.status_code == 403


@pytest.mark.asyncio
async def test_pay_later_registration_player_pay_dues_and_organizer_approval(
    client, organizer_auth, player_auth, sample_tournament, async_db_session_factory, monkeypatch
):
    slug = sample_tournament["slug"]
    cats = sample_tournament["categories_by_code"]

    # 1. Player registers with pay_later=True and no UTR/screenshot
    reg_res = await client.post(
        f"/api/v1/tournaments/{slug}/register",
        json={
            "primary_player_name": player_auth["full_name"],
            "primary_phone": player_auth["phone"],
            "primary_dob": player_auth["dob"],
            "primary_city": player_auth["city"],
            "primary_gender": player_auth["gender"],
            "pay_later": True,
            "categories": [
                {"category_id": cats["MS35+"]["id"], "category_code": "MS35+"},
                {"category_id": cats["MD100+"]["id"], "category_code": "MD100+", "partner_confirmed": False},
            ],
        },
        headers={**player_auth["headers"], "x-skip-rate-limit": "true"},
    )
    assert reg_res.status_code == 201, reg_res.text
    reg_json = reg_res.json()
    assert reg_json["pay_later"] is True
    assert reg_json["payment_id"] is None
    assert reg_json["payment_status"] == "PAYMENT_PENDING"
    assert reg_json["utr_number"] == ""
    assert float(reg_json["expected_amount"]) == 4500.0

    # Verify DB: 0 PaymentSubmissions yet, 2 REGISTERED entries with PAYMENT_PENDING and no rejection_comment
    async with async_db_session_factory() as session:
        t_uuid = uuid.UUID(sample_tournament["id"])
        pay_rows = (
            await session.execute(
                select(PaymentSubmission).where(PaymentSubmission.tournament_id == t_uuid)
            )
        ).scalars().all()
        assert len(pay_rows) == 0

        e_rows = (
            await session.execute(select(Entry).where(Entry.tournament_id == t_uuid))
        ).scalars().all()
        assert len(e_rows) == 2
        for e in e_rows:
            assert e.status == "REGISTERED"
            assert e.payment_status == "PAYMENT_PENDING"
            assert e.rejection_comment is None
            assert e.payment_id is None
        entry_ids = [str(e.id) for e in e_rows]

    # 2. GET /api/v1/players/me includes tournament_upi_ids and pending Pay Later entries
    me_res = await client.get("/api/v1/players/me", headers=player_auth["headers"])
    assert me_res.status_code == 200, me_res.text
    me_regs = me_res.json()["registrations"]
    assert len(me_regs) == 2
    for r in me_regs:
        assert r["payment_status"] == "PAYMENT_PENDING"
        assert r["rejection_comment"] is None
        assert r["utr_number"] is None
        assert r["tournament_upi_ids"] == ["sampleorg@upi"]
        assert r["primary_upi_id"] == "sampleorg@upi"

    # 3. Organizer dashboard & players-roster distinguish unpaid Pay Later dues
    dash1 = (
        await client.get(f"/api/v1/admin/tournaments/{slug}/dashboard", headers=organizer_auth["headers"])
    ).json()
    assert dash1["analytics"]["total_unpaid_dues"] == 4500.0
    assert dash1["analytics"]["total_pending_fees"] == 4500.0
    assert dash1["analytics"]["unpaid_dues_count"] == 2
    assert dash1["payments_queue"] == []

    roster1 = (
        await client.get(
            f"/api/v1/admin/tournaments/{slug}/players-roster?payment_status=PAY_LATER",
            headers=organizer_auth["headers"],
        )
    ).json()
    assert roster1["summary"]["unpaid_pay_later_count"] == 2
    assert roster1["summary"]["total_unpaid_dues"] == 4500
    assert len(roster1["entries"]) == 2

    # 4. Player pays dues from dashboard via /api/v1/entries/resubmit-payment
    async def fake_upload(_file, tournament_slug):
        return f"https://storage.test/{tournament_slug}/dues-{uuid.uuid4().hex[:6]}.jpg"

    monkeypatch.setattr("app.api.v1.entries.compress_and_upload_receipt", fake_upload)

    img = Image.new("RGB", (300, 300), color="navy")
    buf = io.BytesIO()
    img.save(buf, format="PNG")
    buf.seek(0)

    dues_utr = f"PAYDUES{uuid.uuid4().hex[:6].upper()}"
    pay_res = await client.post(
        "/api/v1/entries/resubmit-payment",
        data={
            "data": json.dumps(
                {
                    "entry_ids": entry_ids,
                    "utr_number": dues_utr,
                    "upi_id_used": "sampleorg@upi",
                }
            )
        },
        files={"screenshot": ("dues.png", buf, "image/png")},
        headers=player_auth["headers"],
    )
    assert pay_res.status_code == 200, pay_res.text
    new_pay_id = pay_res.json()["payment_id"]
    assert pay_res.json()["payment_status"] == "PAYMENT_DONE"

    # 5. Organizer sees payment in queue & approves it -> APPROVED
    dash2 = (
        await client.get(f"/api/v1/admin/tournaments/{slug}/dashboard", headers=organizer_auth["headers"])
    ).json()
    assert len(dash2["payments_queue"]) == 1
    assert dash2["payments_queue"][0]["id"] == new_pay_id
    assert dash2["analytics"]["awaiting_verification_count"] == 2
    assert dash2["analytics"]["unpaid_dues_count"] == 0

    app_res = await client.post(
        f"/api/v1/admin/payments/{new_pay_id}/approve",
        headers=organizer_auth["headers"],
    )
    assert app_res.status_code == 200, app_res.text

    roster2 = (
        await client.get(
            f"/api/v1/admin/tournaments/{slug}/players-roster",
            headers=organizer_auth["headers"],
        )
    ).json()
    assert roster2["summary"]["total_collected_fees"] == 4500
    assert roster2["summary"]["approved_entries_count"] == 2
    assert roster2["summary"]["total_unpaid_dues"] == 0

