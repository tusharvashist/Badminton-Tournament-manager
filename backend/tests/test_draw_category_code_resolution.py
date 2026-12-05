import urllib.parse
import uuid
import pytest


def test_draw_resolution_with_category_code_and_uuid(client, auth_headers):
    """
    Verify that GET /draw and POST /generate-draw handle both:
    1. Category code string (e.g. 'MD100+' and encoded 'MD100%2B')
    2. Valid UUID
    without throwing a FastAPI 422 Unprocessable Entity error, backed by real DB entries.
    """
    slug = f"draw-res-{uuid.uuid4().hex[:6]}"
    category_code = "MD100+"
    t_res = client.post(
        "/api/v1/admin/tournaments",
        json={
            "title": "Draw Resolution Cup",
            "slug": slug,
            "venue": "National Court",
            "city": "Delhi",
            "start_date": "2026-12-10",
            "end_date": "2026-12-12",
            "registration_deadline": "2026-12-05T23:59:59Z",
            "age_cutoff_date": "2026-12-31",
            "upi_ids": ["draw@upi"],
        },
        headers=auth_headers,
    )
    assert t_res.status_code == 201, t_res.text
    cats = {c["code"]: c["id"] for c in t_res.json()["categories"]}
    md100_id = cats[category_code]
    ms35_id = cats["MS35+"]

    # Register 5 pairs in MD100+ (triggers 8-slot bracket) and 5 players in MS35+
    for i in range(5):
        tag = uuid.uuid4().hex[:4]
        r_md = client.post(
            f"/api/v1/tournaments/{slug}/register",
            json={
                "primary_player_name": f"Senior Pair {i+1}",
                "primary_phone": f"98700001{i:02d}",
                "primary_dob": "1972-01-01",
                "primary_city": "Delhi",
                "primary_gender": "MALE",
                "upi_id_used": "draw@upi",
                "utr_number": f"DRAWMD{i}{tag.upper()}",
                "categories": [
                    {
                        "category_id": md100_id,
                        "category_code": category_code,
                        "partner_confirmed": True,
                        "player2_name": f"Partner {i+1}",
                        "player2_email": f"partner_md_{i}_{tag}@example.com",
                        "player2_phone": f"98700002{i:02d}",
                        "player2_password": "Password1!",
                        "player2_dob": "1973-01-01",
                        "player2_gender": "MALE",
                        "player2_state": "Delhi",
                        "player2_city": "New Delhi",
                    },
                    {
                        "category_id": ms35_id,
                        "category_code": "MS35+",
                    },
                ],
            },
            headers={"x-skip-rate-limit": "true"},
        )
        assert r_md.status_code == 201, r_md.text

    encoded_code = urllib.parse.quote(category_code)

    headers = {**auth_headers, "x-skip-rate-limit": "true"}

    # 1. Public GET /api/v1/categories/{category_code}/draw before draw generated -> empty bracket
    res_get_draw = client.get(f"/api/v1/categories/{encoded_code}/draw", params={"tournament_slug": slug})
    assert res_get_draw.status_code == 200, f"GET draw by code failed: {res_get_draw.text}"
    draw_data = res_get_draw.json()
    assert draw_data["category_code"] == category_code

    # 2. Public GET /api/categories/{category_code}/draw (unversioned route mount)
    res_get_draw_unversioned = client.get(f"/api/categories/{encoded_code}/draw", params={"tournament_slug": slug})
    assert res_get_draw_unversioned.status_code == 200, f"Unversioned GET draw failed: {res_get_draw_unversioned.text}"

    # 3. Admin POST /api/v1/admin/categories/{category_code}/generate-draw with category code
    res_post_gen = client.post(
        f"/api/v1/admin/categories/{encoded_code}/generate-draw",
        headers=headers
    )
    assert res_post_gen.status_code == 200, f"Admin POST generate-draw by code failed: {res_post_gen.text}"
    gen_data = res_post_gen.json()
    assert "rounds" in gen_data
    assert len(gen_data["rounds"]) > 0

    # 4. Admin PATCH /api/v1/admin/categories/{category_code}/draw/swap with category code
    res_swap = client.patch(
        f"/api/v1/admin/categories/{encoded_code}/draw/swap",
        headers=headers,
        json={"slot_index_a": 1, "slot_index_b": 2, "slot_a": 1, "slot_b": 2}
    )
    assert res_swap.status_code == 200, f"Admin PATCH draw/swap by code failed: {res_swap.text}"
    swap_data = res_swap.json()
    assert "rounds" in swap_data
    assert len(swap_data["rounds"]) > 0

    # 4b. Test payload with slot_index_a: 5, slot_index_b: 4
    res_swap_5_4 = client.patch(
        f"/api/v1/admin/categories/{encoded_code}/draw/swap",
        headers=headers,
        json={"slot_index_a": 5, "slot_index_b": 4, "slot_a": 5, "slot_b": 4}
    )
    assert res_swap_5_4.status_code == 200, f"Admin PATCH draw/swap (5, 4) failed: {res_swap_5_4.text}"

    # 4c. Test payload with slot_index_a: 4, slot_index_b: 2 via both PATCH and POST
    res_swap_4_2_patch = client.patch(
        f"/api/v1/admin/categories/{encoded_code}/draw/swap",
        headers=headers,
        json={"slot_index_a": 4, "slot_index_b": 2, "slot_a": 4, "slot_b": 2}
    )
    assert res_swap_4_2_patch.status_code == 200, f"Admin PATCH draw/swap (4, 2) failed: {res_swap_4_2_patch.text}"

    res_swap_4_2_post = client.post(
        f"/api/v1/admin/categories/{encoded_code}/draw/swap",
        headers=headers,
        json={"slot_index_a": 4, "slot_index_b": 2, "slot_a": 4, "slot_b": 2}
    )
    assert res_swap_4_2_post.status_code == 200, f"Admin POST draw/swap (4, 2) failed: {res_swap_4_2_post.text}"

    # 5. POST alias on /draw/swap route
    res_post_swap = client.post(
        f"/api/v1/admin/categories/{encoded_code}/draw/swap",
        headers=headers,
        json={"slot_index_a": 0, "slot_index_b": 1}
    )
    assert res_post_swap.status_code == 200, f"Admin POST alias draw/swap failed: {res_post_swap.text}"

    # 6. Test 1-based slot indexing support (e.g. slots 1 and 8)
    res_1_based_swap = client.patch(
        f"/api/v1/admin/categories/{encoded_code}/draw/swap",
        headers=headers,
        json={"slot_index_a": 1, "slot_index_b": 8, "is_one_based": True}
    )
    assert res_1_based_swap.status_code == 200, f"1-based swap failed: {res_1_based_swap.text}"

    # 7. Test out-of-range index raises 400 with clean detail message
    res_invalid_swap = client.post(
        f"/api/v1/admin/categories/{encoded_code}/draw/swap",
        headers=headers,
        json={"slot_index_a": 0, "slot_index_b": 999}
    )
    assert res_invalid_swap.status_code == 400, f"Expected 400 for out-of-range swap: {res_invalid_swap.text}"
    assert "Invalid slot indices" in res_invalid_swap.json().get("detail", "")

    # 8. Admin POST /api/v1/admin/categories/{category_code}/draw/publish with category code
    res_pub = client.post(
        f"/api/v1/admin/categories/{encoded_code}/draw/publish",
        headers=headers,
        json={"is_live": True}
    )
    assert res_pub.status_code == 200, f"Admin POST draw/publish by code failed: {res_pub.text}"
    assert res_pub.json().get("success") is True

    # 9. Test swap by real UUID for MS35+
    res_ms35_swap = client.post(
        f"/api/v1/admin/categories/{ms35_id}/draw/swap",
        headers=headers,
        json={"slot_index_a": 4, "slot_index_b": 2, "slot_a": 4, "slot_b": 2}
    )
    assert res_ms35_swap.status_code == 200, f"MS35+ UUID swap failed: {res_ms35_swap.text}"
    assert res_ms35_swap.json()["category_code"] == "MS35+"


@pytest.mark.asyncio
async def test_swap_draw_slots_db_orm_path():
    """
    Exercise the real ORM swap_draw_slots DB code path with DrawMatch rows:
    - Flattens Round 1 matches ordered by match_number asc
    - Swaps indices 4 and 2
    - Recalculates is_bye on Round 1 matches
    - Resets Round 2 slots and repopulates solely from Round 1 BYE matches
    - Calls db.commit()
    """
    import uuid
    from unittest.mock import AsyncMock, MagicMock, patch
    from app.models.draw_match import DrawMatch
    from app.models.tournament import Category
    from app.schemas.draw import DrawSlotSwapRequest
    from app.api.v1.draws import swap_draw_slots

    cat_id = uuid.uuid4()
    e1, e2, e3, e4, e5 = [uuid.uuid4() for _ in range(5)]

    cat = Category(id=cat_id, tournament_id=uuid.uuid4(), code="MD80+", name="Men Doubles", event_type="DOUBLES", gender_rule="MALE", draw_size=8)

    # 4 Round 1 matches = 8 slots:
    # M1: (e1, None) -> BYE -> winner e1
    # M2: (e2, e3)   -> slot 2=e2, slot 3=e3 -> not BYE
    # M3: (e4, None) -> slot 4=e4, slot 5=None -> BYE -> winner e4
    # M4: (e5, None) -> BYE -> winner e5
    m1 = DrawMatch(id=uuid.uuid4(), category_id=cat_id, round_number=1, match_number=1, slot_a_entry_id=e1, slot_b_entry_id=None, is_bye=True, winner_entry_id=e1, score_text="BYE", status="COMPLETED")
    m2 = DrawMatch(id=uuid.uuid4(), category_id=cat_id, round_number=1, match_number=2, slot_a_entry_id=e2, slot_b_entry_id=e3, is_bye=False, winner_entry_id=None, status="SCHEDULED")
    m3 = DrawMatch(id=uuid.uuid4(), category_id=cat_id, round_number=1, match_number=3, slot_a_entry_id=e4, slot_b_entry_id=None, is_bye=True, winner_entry_id=e4, score_text="BYE", status="COMPLETED")
    m4 = DrawMatch(id=uuid.uuid4(), category_id=cat_id, round_number=1, match_number=4, slot_a_entry_id=e5, slot_b_entry_id=None, is_bye=True, winner_entry_id=e5, score_text="BYE", status="COMPLETED")

    r2_m1 = DrawMatch(id=uuid.uuid4(), category_id=cat_id, round_number=2, match_number=1, slot_a_entry_id=e1, slot_b_entry_id=None)
    r2_m2 = DrawMatch(id=uuid.uuid4(), category_id=cat_id, round_number=2, match_number=2, slot_a_entry_id=e4, slot_b_entry_id=e5)

    r1_res = MagicMock()
    r1_res.scalars.return_value.all.return_value = [m1, m2, m3, m4]

    r2_res = MagicMock()
    r2_res.scalars.return_value.all.return_value = [r2_m1, r2_m2]

    mock_db = AsyncMock()
    mock_db.execute.side_effect = [r1_res, r2_res]

    payload = DrawSlotSwapRequest(slot_index_a=4, slot_index_b=2, slot_a=4, slot_b=2)

    with patch("app.api.v1.draws.get_category_bracket", new=AsyncMock(return_value={"ok": True})):
        res = await swap_draw_slots(category_id=str(cat_id), payload=payload, category=cat, db=mock_db)

    assert res == {"ok": True}
    # Slot 4 (m3.slot_a_entry_id) and Slot 2 (m2.slot_a_entry_id) should be swapped:
    assert m2.slot_a_entry_id == e4
    assert m2.slot_b_entry_id == e3
    assert m2.is_bye is False
    assert m3.slot_a_entry_id == e2
    assert m3.slot_b_entry_id is None
    assert m3.is_bye is True
    assert m3.winner_entry_id == e2
    # Round 2 should have been reset and repopulated with BYE winners (M1->e1, M3->e2, M4->e5)
    assert r2_m1.slot_a_entry_id == e1
    assert r2_m1.slot_b_entry_id is None
    assert r2_m2.slot_a_entry_id == e2
    assert r2_m2.slot_b_entry_id == e5
    mock_db.commit.assert_awaited_once()


@pytest.mark.asyncio
async def test_swap_draw_slots_no_missing_greenlet_after_rollback():
    """
    Simulate an ORM Category object whose attributes expire on db.rollback()
    and verify swap_draw_slots uses captured plain scalars (cat_id, cat_code)
    without raising MissingGreenlet.
    """
    import uuid
    from unittest.mock import AsyncMock, MagicMock
    from fastapi import HTTPException
    from app.models.draw_match import DrawMatch
    from app.schemas.draw import DrawSlotSwapRequest
    from app.api.v1.draws import swap_draw_slots

    cat_id = uuid.uuid4()
    e1, e2, e3, e4 = [uuid.uuid4() for _ in range(4)]

    class ExpiringCategory:
        def __init__(self):
            self._expired = False
            self._id = cat_id
            self._code = "MS35+"
            self._name = "Men's Singles 35+"
            self._tournament_id = uuid.uuid4()

        @property
        def id(self):
            if self._expired:
                raise RuntimeError("MissingGreenlet simulation: accessed expired category.id")
            return self._id

        @property
        def code(self):
            if self._expired:
                raise RuntimeError("MissingGreenlet simulation: accessed expired category.code")
            return self._code

        @property
        def name(self):
            if self._expired:
                raise RuntimeError("MissingGreenlet simulation: accessed expired category.name")
            return self._name

        @property
        def tournament_id(self):
            if self._expired:
                raise RuntimeError("MissingGreenlet simulation: accessed expired category.tournament_id")
            return self._tournament_id

    exp_cat = ExpiringCategory()

    m1 = DrawMatch(id=uuid.uuid4(), category_id=cat_id, round_number=1, match_number=1, slot_a_entry_id=e1, slot_b_entry_id=e2, is_bye=False, status="SCHEDULED")
    m2 = DrawMatch(id=uuid.uuid4(), category_id=cat_id, round_number=1, match_number=2, slot_a_entry_id=e3, slot_b_entry_id=e4, is_bye=False, status="SCHEDULED")
    r1_res = MagicMock()
    r1_res.scalars.return_value.all.return_value = [m1, m2]

    async def expire_on_rollback():
        exp_cat._expired = True

    mock_db = AsyncMock()
    mock_db.execute.side_effect = [r1_res, ConnectionError("Commit phase DB error triggering rollback")]
    mock_db.rollback.side_effect = expire_on_rollback

    payload = DrawSlotSwapRequest(slot_index_a=2, slot_index_b=0, slot_a=2, slot_b=0)
    with pytest.raises(HTTPException) as exc_info:
        await swap_draw_slots(category_id=str(cat_id), payload=payload, category=exp_cat, db=mock_db)

    assert exc_info.value.status_code == 400
    assert exp_cat._expired is True
