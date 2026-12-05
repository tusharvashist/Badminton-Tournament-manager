import uuid
import pytest
import pytest_asyncio
from sqlalchemy import select

from app.models.draw_match import DrawMatch


@pytest_asyncio.fixture
async def client(async_client):
    return async_client


async def _seed_five_entries_in_ms35(client, organizer_auth, sample_tournament):
    slug = sample_tournament["slug"]
    cat_id = sample_tournament["categories_by_code"]["MS35+"]["id"]

    names = ["Player Alpha", "Player Beta", "Player Gamma", "Player Delta", "Player Epsilon"]
    for idx, name in enumerate(names):
        res = await client.post(
            f"/api/v1/tournaments/{slug}/register",
            json={
                "primary_player_name": name,
                "primary_phone": f"9{idx}{uuid.uuid4().int % 100000000:08d}",
                "primary_dob": "1986-05-10",
                "primary_city": f"City{idx}",
                "primary_gender": "MALE",
                "upi_id_used": "sampleorg@upi",
                "utr_number": f"DRAW{idx}{uuid.uuid4().hex[:5].upper()}",
                "categories": [{"category_id": cat_id, "category_code": "MS35+"}],
            },
            headers={"x-skip-rate-limit": "true"},
        )
        assert res.status_code == 201, res.text

    dash = (
        await client.get(f"/api/v1/admin/tournaments/{slug}/dashboard", headers=organizer_auth["headers"])
    ).json()
    entries_by_name = {e["player1_name"]: e["id"] for e in dash["entries"]}
    return cat_id, entries_by_name


@pytest.mark.asyncio
async def test_seeding_and_draw_generation_with_byes(
    client, organizer_auth, sample_tournament, async_db_session_factory
):
    cat_id, entries_by_name = await _seed_five_entries_in_ms35(client, organizer_auth, sample_tournament)

    # Seed #1 and Seed #2
    s1_res = await client.patch(
        f"/api/admin/entries/{entries_by_name['Player Alpha']}/seeding",
        json={"seed_rank": 1},
        headers=organizer_auth["headers"],
    )
    assert s1_res.status_code == 200, s1_res.text

    s2_res = await client.patch(
        f"/api/admin/entries/{entries_by_name['Player Beta']}/seeding",
        json={"seed_rank": 2},
        headers=organizer_auth["headers"],
    )
    assert s2_res.status_code == 200, s2_res.text

    gen_res = await client.post(
        f"/api/v1/admin/categories/{cat_id}/generate-draw",
        headers=organizer_auth["headers"],
    )
    assert gen_res.status_code == 200, gen_res.text
    bracket = gen_res.json()
    assert bracket["bracket_size"] == 8

    async with async_db_session_factory() as session:
        matches = (
            await session.execute(
                select(DrawMatch)
                .where(DrawMatch.category_id == uuid.UUID(cat_id))
                .order_by(DrawMatch.round_number.asc(), DrawMatch.match_number.asc())
            )
        ).scalars().all()

    r1 = [m for m in matches if m.round_number == 1]
    r2 = [m for m in matches if m.round_number == 2]
    assert len(r1) == 4
    bye_matches = [m for m in r1 if m.is_bye]
    assert len(bye_matches) == 3

    # Top seeds advance into Round 2 slots automatically
    r2_entry_ids = {m.slot_a_entry_id for m in r2 if m.slot_a_entry_id} | {
        m.slot_b_entry_id for m in r2 if m.slot_b_entry_id
    }
    assert uuid.UUID(entries_by_name["Player Alpha"]) in r2_entry_ids
    assert uuid.UUID(entries_by_name["Player Beta"]) in r2_entry_ids


@pytest.mark.asyncio
async def test_draw_slot_swap_persists_without_missing_greenlet(
    client, organizer_auth, sample_tournament, async_db_session_factory
):
    cat_id, _ = await _seed_five_entries_in_ms35(client, organizer_auth, sample_tournament)
    gen_res = await client.post(
        f"/api/v1/admin/categories/{cat_id}/generate-draw",
        headers=organizer_auth["headers"],
    )
    assert gen_res.status_code == 200

    async with async_db_session_factory() as session:
        r1_before = (
            await session.execute(
                select(DrawMatch)
                .where(DrawMatch.category_id == uuid.UUID(cat_id), DrawMatch.round_number == 1)
                .order_by(DrawMatch.match_number.asc())
            )
        ).scalars().all()
        slots_before = []
        for m in r1_before:
            slots_before.append(m.slot_a_entry_id)
            slots_before.append(m.slot_b_entry_id)

    # Swap slot 4 and slot 2 via PATCH
    swap_patch = await client.patch(
        f"/api/v1/admin/categories/{cat_id}/draw/swap",
        json={"slot_index_a": 4, "slot_index_b": 2, "slot_a": 4, "slot_b": 2},
        headers=organizer_auth["headers"],
    )
    assert swap_patch.status_code == 200, swap_patch.text

    async with async_db_session_factory() as session:
        r1_after_patch = (
            await session.execute(
                select(DrawMatch)
                .where(DrawMatch.category_id == uuid.UUID(cat_id), DrawMatch.round_number == 1)
                .order_by(DrawMatch.match_number.asc())
            )
        ).scalars().all()
        slots_after_patch = []
        for m in r1_after_patch:
            slots_after_patch.append(m.slot_a_entry_id)
            slots_after_patch.append(m.slot_b_entry_id)

    assert slots_after_patch[4] == slots_before[2]
    assert slots_after_patch[2] == slots_before[4]

    # Swap back via POST
    swap_post = await client.post(
        f"/api/v1/admin/categories/{cat_id}/draw/swap",
        json={"slot_index_a": 4, "slot_index_b": 2, "slot_a": 4, "slot_b": 2},
        headers=organizer_auth["headers"],
    )
    assert swap_post.status_code == 200, swap_post.text


@pytest.mark.asyncio
async def test_live_match_scoring_and_winner_advancement(
    client, organizer_auth, sample_tournament, async_db_session_factory
):
    cat_id, _ = await _seed_five_entries_in_ms35(client, organizer_auth, sample_tournament)
    gen_res = await client.post(
        f"/api/v1/admin/categories/{cat_id}/generate-draw",
        headers=organizer_auth["headers"],
    )
    assert gen_res.status_code == 200

    async with async_db_session_factory() as session:
        r1_matches = (
            await session.execute(
                select(DrawMatch)
                .where(DrawMatch.category_id == uuid.UUID(cat_id), DrawMatch.round_number == 1)
                .order_by(DrawMatch.match_number.asc())
            )
        ).scalars().all()

    playable = next(m for m in r1_matches if not m.is_bye and m.slot_a_entry_id and m.slot_b_entry_id)
    winner_id = str(playable.slot_a_entry_id)

    score_res = await client.patch(
        f"/api/v1/admin/matches/{playable.id}",
        json={
            "score_text": "21-18, 21-15",
            "court_number": "Court 2",
            "winner_entry_id": winner_id,
            "status": "COMPLETED",
        },
        headers=organizer_auth["headers"],
    )
    assert score_res.status_code == 200, score_res.text
    scored = score_res.json()
    assert scored["status"] == "COMPLETED"
    assert scored["score_text"] == "21-18, 21-15"
    assert scored["court_number"] == "Court 2"
    assert scored["winner_entry_id"] == winner_id

    async with async_db_session_factory() as session:
        next_match_num = (playable.match_number + 1) // 2
        r2_match = (
            await session.execute(
                select(DrawMatch).where(
                    DrawMatch.category_id == uuid.UUID(cat_id),
                    DrawMatch.round_number == 2,
                    DrawMatch.match_number == next_match_num,
                )
            )
        ).scalar_one()
        expected_slot = r2_match.slot_a_entry_id if playable.match_number % 2 != 0 else r2_match.slot_b_entry_id
        assert str(expected_slot) == winner_id
