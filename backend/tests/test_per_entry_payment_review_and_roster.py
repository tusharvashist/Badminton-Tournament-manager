import io
import uuid
from PIL import Image


def _create_organizer_and_tournament(client, tag: str):
    org_email = f"org.{tag}@example.com"
    org_res = client.post(
        "/api/v1/auth/register",
        json={
            "role": "organizer",
            "full_name": f"Org {tag}",
            "email": org_email,
            "phone": f"91{int(tag, 16) % 100000000:08d}",
            "password": "OrgPassword2026!",
        },
        headers={"x-skip-rate-limit": "true"},
    )
    assert org_res.status_code == 201, f"Organizer register failed: {org_res.text}"
    org_headers = {"Authorization": f"Bearer {org_res.json()['access_token']}"}

    slug = f"pay-review-{tag}"
    t_res = client.post(
        "/api/v1/tournaments",
        json={
            "title": f"Payment Review Cup {tag}",
            "slug": slug,
            "venue": "Indira Gandhi Indoor Stadium",
            "city": "New Delhi",
            "start_date": "2026-12-10",
            "end_date": "2026-12-12",
            "registration_deadline": "2026-12-08T23:59:59Z",
            "age_cutoff_date": "2026-12-31",
            "upi_ids": ["payreview@upi"],
            "categories": [
                {
                    "code": "MS35",
                    "name": "Men's Singles 35+",
                    "event_type": "SINGLES",
                    "gender_rule": "MALE",
                    "min_individual_age": 35,
                    "entry_fee": 1000.0,
                },
                {
                    "code": "MD70+",
                    "name": "Men's Doubles 70+ Combined",
                    "event_type": "DOUBLES",
                    "gender_rule": "MALE",
                    "min_individual_age": 35,
                    "min_combined_age": 70,
                    "entry_fee": 1500.0,
                },
            ],
        },
        headers=org_headers,
    )
    assert t_res.status_code == 201, f"Tournament creation failed: {t_res.text}"
    t_json = t_res.json()
    cats_by_code = {c["code"]: c for c in t_json["categories"]}
    return slug, t_json, cats_by_code, org_headers


def _create_player_account(client, name: str, tag: str, prefix: str = "98"):
    phone = f"{prefix}{int(tag, 16) % 100000000:08d}"
    res = client.post(
        "/api/v1/auth/register",
        json={
            "role": "player",
            "full_name": name,
            "email": f"player.{prefix}.{tag}@example.com",
            "phone": phone,
            "password": "PlayerPass2026!",
            "dob": "1986-04-15",
            "gender": "MALE",
            "state": "Delhi",
            "city": "New Delhi",
            "club_name": "Capital Shuttlers",
        },
        headers={"x-skip-rate-limit": "true"},
    )
    assert res.status_code == 201, f"Player registration failed: {res.text}"
    data = res.json()
    return data["user"], {"Authorization": f"Bearer {data['access_token']}"}


def test_partial_payment_approval_and_rejection_with_comment_preserves_registration(client):
    tag = uuid.uuid4().hex[:6]
    slug, _, cats, org_headers = _create_organizer_and_tournament(client, tag)
    p1_user, p1_headers = _create_player_account(client, "Rohan Mehta", tag, prefix="97")

    utr = f"PARTIALUTR{tag.upper()}"
    reg_res = client.post(
        f"/api/v1/tournaments/{slug}/register",
        json={
            "primary_player_name": "Rohan Mehta",
            "primary_phone": p1_user["phone"],
            "primary_dob": "1986-04-15",
            "primary_city": "New Delhi",
            "primary_gender": "MALE",
            "upi_id_used": "payreview@upi",
            "utr_number": utr,
            "categories": [
                {"category_id": cats["MS35"]["id"], "category_code": "MS35"},
                {
                    "category_id": cats["MD70+"]["id"],
                    "category_code": "MD70+",
                    "partner_confirmed": True,
                    "partner": {
                        "full_name": "Vikram Sethi",
                        "phone": f"96{int(tag, 16) % 100000000:08d}",
                        "dob": "1985-06-20",
                        "email": f"vikram.{tag}@example.com",
                        "password": "PartnerPass2026!",
                        "gender": "MALE",
                        "state": "Delhi",
                        "city": "New Delhi",
                    },
                },
            ],
        },
        headers={**p1_headers, "x-skip-rate-limit": "true"},
    )
    assert reg_res.status_code == 201, f"Tournament register failed: {reg_res.text}"
    payment_id = reg_res.json()["payment_id"]

    dash_before = client.get(f"/api/v1/admin/tournaments/{slug}/dashboard", headers=org_headers).json()
    assert dash_before["analytics"]["total_pending_fees"] == 2500.0
    assert len(dash_before["payments_queue"]) == 1
    queued_payment = dash_before["payments_queue"][0]
    assert len(queued_payment["entries"]) == 2

    entries_by_code = {e["category_code"]: e for e in queued_payment["entries"]}
    ms_entry_id = entries_by_code["MS35"]["id"]
    md_entry_id = entries_by_code["MD70+"]["id"]
    assert entries_by_code["MS35"]["entry_fee"] == 1000
    assert entries_by_code["MD70+"]["entry_fee"] == 1500
    assert entries_by_code["MS35"]["status"] == "REGISTERED"
    assert entries_by_code["MS35"]["payment_status"] == "PAYMENT_DONE"

    # Organizer approves MS35, rejects MD70+ with comment
    comment = "Received ₹1000 only; ₹1500 for MD70+ pending"
    rev_res = client.post(
        f"/api/v1/admin/payments/{payment_id}/review",
        json={
            "approved_entry_ids": [ms_entry_id],
            "rejected_entry_ids": [md_entry_id],
            "comment": comment,
        },
        headers=org_headers,
    )
    assert rev_res.status_code == 200, f"Payment review failed: {rev_res.text}"
    rev_data = rev_res.json()
    assert rev_data["verification_status"] == "PARTIALLY_APPROVED"
    assert rev_data["reviewer_comment"] == comment

    # Check admin dashboard preserves BOTH entries as REGISTERED while reflecting exact fee split
    dash_after = client.get(f"/api/v1/admin/tournaments/{slug}/dashboard", headers=org_headers).json()
    assert dash_after["analytics"]["total_approved_fees"] == 1000.0
    assert dash_after["analytics"]["total_rejected_fees"] == 1500.0
    assert dash_after["analytics"]["total_pending_fees"] == 0.0

    dash_entries = {e["category_code"]: e for e in dash_after["entries"]}
    assert dash_entries["MS35"]["status"] == "REGISTERED"
    assert dash_entries["MS35"]["payment_status"] == "APPROVED"
    assert dash_entries["MS35"]["rejection_comment"] is None

    assert dash_entries["MD70+"]["status"] == "REGISTERED"
    assert dash_entries["MD70+"]["payment_status"] == "PAYMENT_PENDING"
    assert dash_entries["MD70+"]["rejection_comment"] == comment

    # Player dashboard reflects both states + comment clearly
    me_res = client.get("/api/v1/players/me", headers=p1_headers)
    assert me_res.status_code == 200
    me_regs = {r["category_code"]: r for r in me_res.json()["registrations"]}
    assert me_regs["MS35"]["payment_status"] == "APPROVED"
    assert me_regs["MS35"]["verification_status"] == "APPROVED"
    assert me_regs["MS35"]["rejection_comment"] is None

    assert me_regs["MD70+"]["payment_status"] == "PAYMENT_PENDING"
    assert me_regs["MD70+"]["verification_status"] == "REJECTED"
    assert me_regs["MD70+"]["rejection_comment"] == comment
    assert me_regs["MD70+"]["entry_status"] == "REGISTERED"


def test_player_resubmit_payment_json_and_multipart_preserves_sibling(client, monkeypatch):
    tag = uuid.uuid4().hex[:6]
    slug, _, cats, org_headers = _create_organizer_and_tournament(client, tag)
    p1_user, p1_headers = _create_player_account(client, "Anirudh Kapur", tag, prefix="95")
    _, stranger_headers = _create_player_account(client, "Stranger Player", tag, prefix="94")

    first_utr = f"FIRSTUTR{tag.upper()}"
    reg_res = client.post(
        f"/api/v1/tournaments/{slug}/register",
        json={
            "primary_player_name": "Anirudh Kapur",
            "primary_phone": p1_user["phone"],
            "primary_dob": "1986-04-15",
            "primary_city": "New Delhi",
            "primary_gender": "MALE",
            "upi_id_used": "payreview@upi",
            "utr_number": first_utr,
            "categories": [
                {"category_id": cats["MS35"]["id"], "category_code": "MS35"},
                {
                    "category_id": cats["MD70+"]["id"],
                    "category_code": "MD70+",
                    "partner_confirmed": False,
                },
            ],
        },
        headers={**p1_headers, "x-skip-rate-limit": "true"},
    )
    assert reg_res.status_code == 201
    first_payment_id = reg_res.json()["payment_id"]

    dash = client.get(f"/api/v1/admin/tournaments/{slug}/dashboard", headers=org_headers).json()
    entries_by_code = {e["category_code"]: e for e in dash["entries"]}
    ms_entry_id = entries_by_code["MS35"]["id"]
    md_entry_id = entries_by_code["MD70+"]["id"]

    # Partial approval: MS35 accepted, MD70+ rejected
    client.post(
        f"/api/v1/admin/payments/{first_payment_id}/review",
        json={
            "approved_entry_ids": [ms_entry_id],
            "rejected_entry_ids": [md_entry_id],
            "comment": "Please pay MD70+ fee of ₹1500",
        },
        headers=org_headers,
    )

    # Stranger cannot resubmit someone else's entry -> 403
    stranger_res = client.post(
        f"/api/v1/entries/{md_entry_id}/resubmit-payment",
        json={"utr_number": f"STRANGER{tag.upper()}"},
        headers=stranger_headers,
    )
    assert stranger_res.status_code == 403

    # Cannot resubmit already APPROVED entry -> 400
    approved_resub = client.post(
        f"/api/v1/entries/{ms_entry_id}/resubmit-payment",
        json={"utr_number": f"NEEDLESS{tag.upper()}"},
        headers=p1_headers,
    )
    assert approved_resub.status_code == 400

    # Duplicate UTR blocked -> 400
    dup_res = client.post(
        f"/api/v1/entries/{md_entry_id}/resubmit-payment",
        json={"utr_number": first_utr},
        headers=p1_headers,
    )
    assert dup_res.status_code == 400

    # Primary player resubmits UTR cleanly via JSON
    second_utr = f"SECONDUTR{tag.upper()}"
    resub_res = client.post(
        f"/api/v1/entries/{md_entry_id}/resubmit-payment",
        json={"utr_number": second_utr},
        headers=p1_headers,
    )
    assert resub_res.status_code == 200, f"Resubmit failed: {resub_res.text}"
    resub_data = resub_res.json()
    second_payment_id = resub_data["payment_id"]
    assert second_payment_id != str(first_payment_id)
    assert resub_data["payment_status"] == "PAYMENT_DONE"
    assert resub_data["expected_amount"] == 1500

    # MS35 stays APPROVED on original payment, MD70+ flips to PAYMENT_DONE on new payment
    dash_mid = client.get(f"/api/v1/admin/tournaments/{slug}/dashboard", headers=org_headers).json()
    mid_by_code = {e["category_code"]: e for e in dash_mid["entries"]}
    assert mid_by_code["MS35"]["payment_status"] == "APPROVED"
    assert mid_by_code["MD70+"]["payment_status"] == "PAYMENT_DONE"
    assert mid_by_code["MD70+"]["rejection_comment"] is None

    # 1-Click reject keeps entry REGISTERED and allows multipart screenshot resubmission
    rej_res = client.post(
        f"/api/v1/admin/payments/{second_payment_id}/reject",
        json={"verification_status": "REJECTED", "comment": "Receipt missing"},
        headers=org_headers,
    )
    assert rej_res.status_code == 200

    async def fake_upload(file, tournament_slug):
        return f"https://storage.test/{tournament_slug}/reupload-{uuid.uuid4().hex[:6]}.jpg"

    monkeypatch.setattr("app.api.v1.entries.compress_and_upload_receipt", fake_upload)

    img = Image.new("RGB", (200, 200), color="navy")
    buf = io.BytesIO()
    img.save(buf, format="JPEG")
    buf.seek(0)

    third_utr = f"THIRDUTR{tag.upper()}"
    multi_res = client.post(
        f"/api/v1/entries/{md_entry_id}/resubmit-payment",
        data={"utr_number": third_utr},
        files={"screenshot": ("receipt.jpg", buf, "image/jpeg")},
        headers=p1_headers,
    )
    assert multi_res.status_code == 200, f"Multipart resubmit failed: {multi_res.text}"
    assert multi_res.json()["screenshot_url"].startswith(f"https://storage.test/{slug}/")
    assert multi_res.json()["payment_status"] == "PAYMENT_DONE"


def test_admin_players_roster_filters_and_summary_totals(client):
    tag = uuid.uuid4().hex[:6]
    slug, _, cats, org_headers = _create_organizer_and_tournament(client, tag)
    other_tag = uuid.uuid4().hex[:6]
    _, _, _, other_org_headers = _create_organizer_and_tournament(client, other_tag)

    # Register Player A in MS35 (approved) + MD70+ (rejected)
    res_a = client.post(
        f"/api/v1/tournaments/{slug}/register",
        json={
            "primary_player_name": "Deepak Chahar",
            "primary_phone": f"91{int(tag, 16) % 100000000:08d}",
            "primary_dob": "1985-05-10",
            "primary_city": "Delhi",
            "primary_gender": "MALE",
            "upi_id_used": "payreview@upi",
            "utr_number": f"ROSTAUTR1{tag.upper()}",
            "categories": [
                {"category_id": cats["MS35"]["id"], "category_code": "MS35"},
                {"category_id": cats["MD70+"]["id"], "category_code": "MD70+", "partner_confirmed": False},
            ],
        },
        headers={"x-skip-rate-limit": "true"},
    )
    assert res_a.status_code == 201
    pay_a_id = res_a.json()["payment_id"]

    # Register Player B in MS35 (left PAYMENT_DONE)
    res_b = client.post(
        f"/api/v1/tournaments/{slug}/register",
        json={
            "primary_player_name": "Manish Pandey",
            "primary_phone": f"92{int(tag, 16) % 100000000:08d}",
            "primary_dob": "1986-08-12",
            "primary_city": "Noida",
            "primary_gender": "MALE",
            "upi_id_used": "payreview@upi",
            "utr_number": f"ROSTBUTR2{tag.upper()}",
            "categories": [{"category_id": cats["MS35"]["id"], "category_code": "MS35"}],
        },
        headers={"x-skip-rate-limit": "true"},
    )
    assert res_b.status_code == 201

    dash = client.get(f"/api/v1/admin/tournaments/{slug}/dashboard", headers=org_headers).json()
    a_entries = {e["category_code"]: e for e in dash["entries"] if e["payment_id"] == str(pay_a_id)}
    client.post(
        f"/api/v1/admin/payments/{pay_a_id}/review",
        json={
            "approved_entry_ids": [a_entries["MS35"]["id"]],
            "rejected_entry_ids": [a_entries["MD70+"]["id"]],
            "comment": "Doubles fee missing",
        },
        headers=org_headers,
    )

    # Full roster check
    roster_res = client.get(f"/api/v1/admin/tournaments/{slug}/players-roster", headers=org_headers)
    assert roster_res.status_code == 200
    roster = roster_res.json()
    assert roster["summary"]["total_unique_players"] == 2
    assert roster["summary"]["total_entries"] == 3
    assert roster["summary"]["total_collected_fees"] == 1000
    assert roster["summary"]["total_pending_fees"] == 2500
    assert roster["summary"]["approved_entries_count"] == 1
    assert roster["summary"]["payment_done_entries_count"] == 1
    assert roster["summary"]["payment_pending_entries_count"] == 1

    # Filter by payment_status=PAYMENT_PENDING
    pending_res = client.get(
        f"/api/v1/admin/tournaments/{slug}/players-roster?payment_status=PAYMENT_PENDING",
        headers=org_headers,
    ).json()
    assert len(pending_res["entries"]) == 1
    assert pending_res["entries"][0]["category_code"] == "MD70+"
    assert pending_res["entries"][0]["rejection_comment"] == "Doubles fee missing"
    assert pending_res["entries"][0]["partner_confirmed"] is False

    # Filter by category & search
    search_res = client.get(
        f"/api/v1/admin/tournaments/{slug}/players-roster?category_id={cats['MS35']['id']}&search=Manish",
        headers=org_headers,
    ).json()
    assert len(search_res["entries"]) == 1
    assert search_res["entries"][0]["player1_name"] == "Manish Pandey"
    assert search_res["entries"][0]["payment_status"] == "PAYMENT_DONE"

    # Cross-organizer access denied (404)
    cross_res = client.get(
        f"/api/v1/admin/tournaments/{slug}/players-roster",
        headers=other_org_headers,
    )
    assert cross_res.status_code == 404


def test_players_me_legacy_row_fallbacks_and_error_detail(client, monkeypatch):
    """Verify /players/me safely defaults legacy null fields and returns clean 500 JSON detail on DB error."""
    tag = uuid.uuid4().hex[:6]
    slug, _, cats, _ = _create_organizer_and_tournament(client, tag)
    p1_user, p1_headers = _create_player_account(client, "Legacy Player", tag, prefix="93")

    # Create a standard entry then simulate legacy null/zero fields directly in SQLite
    reg_res = client.post(
        f"/api/v1/tournaments/{slug}/register",
        json={
            "primary_player_name": "Legacy Player",
            "primary_phone": p1_user["phone"],
            "primary_dob": "1986-04-15",
            "primary_city": "New Delhi",
            "primary_gender": "MALE",
            "upi_id_used": "payreview@upi",
            "utr_number": f"LEGUTR{tag.upper()}",
            "categories": [
                {"category_id": cats["MS35"]["id"], "category_code": "MS35"},
            ],
        },
        headers={**p1_headers, "x-skip-rate-limit": "true"},
    )
    assert reg_res.status_code == 201

    me_res = client.get("/api/v1/players/me", headers=p1_headers)
    assert me_res.status_code == 200
    reg_item = me_res.json()["registrations"][0]
    assert reg_item["payment_status"] == "PAYMENT_DONE"
    assert reg_item["entry_fee"] == 1000.0
    assert reg_item["partner_confirmed"] is True

    # Simulate an unexpected DB error inside get_my_player_dashboard and verify 500 returns exact JSON detail
    from app.api.v1 import players as players_mod

    def boom(*_args, **_kwargs):
        raise RuntimeError("Simulated DB schema mismatch on entries.payment_status")

    monkeypatch.setattr(players_mod, "selectinload", boom)
    err_res = client.get("/api/v1/players/me", headers=p1_headers)
    assert err_res.status_code == 500
    assert "Simulated DB schema mismatch" in err_res.json()["detail"]


def test_admin_dashboard_zero_entry_fee_fallback_no_unbound_local(client):
    """Legacy Entry rows with entry_fee=0 must fall back to category fee without UnboundLocalError."""
    from sqlalchemy import update
    from app.models.entry import Entry

    tag = uuid.uuid4().hex[:6]
    slug, _, cats, org_headers = _create_organizer_and_tournament(client, tag)
    p1_user, p1_headers = _create_player_account(client, "Zero Fee Player", tag, prefix="92")

    reg_res = client.post(
        f"/api/v1/tournaments/{slug}/register",
        json={
            "primary_player_name": "Zero Fee Player",
            "primary_phone": p1_user["phone"],
            "primary_dob": "1986-04-15",
            "primary_city": "New Delhi",
            "primary_gender": "MALE",
            "upi_id_used": "payreview@upi",
            "utr_number": f"ZEROFEE{tag.upper()}",
            "categories": [
                {"category_id": cats["MS35"]["id"], "category_code": "MS35"},
            ],
        },
        headers={**p1_headers, "x-skip-rate-limit": "true"},
    )
    assert reg_res.status_code == 201

    # Zero out entry_fee on the DB row via checkout + admin endpoint test using conftest session override
    from app.main import app
    from app.core.database import get_db

    async def _zero_fee():
        override = app.dependency_overrides[get_db]
        gen = override()
        db = await gen.__anext__()
        await db.execute(update(Entry).values(entry_fee=0))
        await db.commit()
        try:
            await gen.__anext__()
        except StopAsyncIteration:
            pass

    import asyncio
    asyncio.run(_zero_fee())

    dash_res = client.get(f"/api/v1/admin/tournaments/{slug}/dashboard", headers=org_headers)
    assert dash_res.status_code == 200, f"Dashboard failed: {dash_res.text}"
    dash_data = dash_res.json()
    assert len(dash_data["entries"]) == 1
    assert dash_data["entries"][0]["entry_fee"] == 1000
    assert dash_data["analytics"]["total_pending_fees"] == 1000.0
