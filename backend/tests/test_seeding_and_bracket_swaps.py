import uuid
import pytest
from app.services.draw_engine import (
    generate_seeded_bracket,
    get_bye_priority_slots
)


def test_seed_anchoring_bwf_rules():
    """
    Verify strict 1-4 Seed anchor slots for bracket size 16:
    - Seed 1: Slot 1 (index 0) - Top of top half
    - Seed 2: Slot 16 (index 15) - Bottom of bottom half
    - Seed 3: Slot 9 (index 8) - Top of bottom half
    - Seed 4: Slot 8 (index 7) - Bottom of top half
    """
    p1 = uuid.uuid4()
    p2 = uuid.uuid4()
    p3 = uuid.uuid4()
    p4 = uuid.uuid4()

    entries = [
        {"id": p1, "seed_rank": 1, "club_or_pool_group": "Club A", "name": "Seed One"},
        {"id": p2, "seed_rank": 2, "club_or_pool_group": "Club B", "name": "Seed Two"},
        {"id": p3, "seed_rank": 3, "club_or_pool_group": "Club C", "name": "Seed Three"},
        {"id": p4, "seed_rank": 4, "club_or_pool_group": "Club D", "name": "Seed Four"},
    ]
    # Add 5 unseeded players to trigger bracket_size 16 (next power of 2 for 9 entries is 16)
    for i in range(5):
        entries.append({
            "id": uuid.uuid4(),
            "seed_rank": None,
            "club_or_pool_group": f"Club {i+5}",
            "name": f"Unseeded {i+1}"
        })

    slots = generate_seeded_bracket(entries)
    assert len(slots) == 16

    # Slot 0 -> Seed 1 (p1)
    assert slots[0] == p1

    # Slot 15 (last slot) -> Seed 2 (p2)
    assert slots[15] == p2

    # Slot 8 (top of bottom half) -> Seed 3 (p3)
    assert slots[8] == p3

    # Slot 7 (bottom of top half) -> Seed 4 (p4)
    assert slots[7] == p4


def test_club_pool_separation():
    """
    Verify club/academy pool separation: players from the same academy
    should be balanced between top and bottom halves whenever possible.
    """
    p1 = uuid.uuid4()
    p2 = uuid.uuid4()
    p3 = uuid.uuid4()
    p4 = uuid.uuid4()
    p5 = uuid.uuid4()
    p6 = uuid.uuid4()

    entries = [
        {"id": p1, "seed_rank": 1, "club_or_pool_group": "Gopichand Academy", "name": "Player 1"},
        {"id": p2, "seed_rank": 2, "club_or_pool_group": "Prakash Padukone Academy", "name": "Player 2"},
        {"id": p3, "seed_rank": None, "club_or_pool_group": "Gopichand Academy", "name": "Player 3"},
        {"id": p4, "seed_rank": None, "club_or_pool_group": "Gopichand Academy", "name": "Player 4"},
        {"id": p5, "seed_rank": None, "club_or_pool_group": "Prakash Padukone Academy", "name": "Player 5"},
        {"id": p6, "seed_rank": None, "club_or_pool_group": "Delhi Smashers", "name": "Player 6"},
    ]

    slots = generate_seeded_bracket(entries)
    assert len(slots) == 8

    id_to_club = {e["id"]: e["club_or_pool_group"] for e in entries}
    top_half_clubs = [id_to_club[sid] for sid in slots[:4] if sid is not None]
    bottom_half_clubs = [id_to_club[sid] for sid in slots[4:] if sid is not None]

    # "Gopichand Academy" had 3 entries, so it MUST appear in both top and bottom halves
    assert "Gopichand Academy" in top_half_clubs
    assert "Gopichand Academy" in bottom_half_clubs


def test_api_generate_and_swap_draw_slots(client, auth_headers):
    """
    Test end-to-end API draw generation and drag-and-drop slot swapping on a real PostgreSQL category.
    """
    slug = f"swap-test-{uuid.uuid4().hex[:6]}"
    t_res = client.post(
        "/api/v1/admin/tournaments",
        json={
            "title": "Swap Test Open",
            "slug": slug,
            "venue": "Swap Arena",
            "city": "Delhi",
            "start_date": "2026-12-10",
            "end_date": "2026-12-12",
            "registration_deadline": "2026-12-05T23:59:59Z",
            "age_cutoff_date": "2026-12-31",
            "upi_ids": ["swap@upi"],
            "categories": [
                {
                    "code": "MS35",
                    "name": "Men's Singles 35+",
                    "event_type": "SINGLES",
                    "gender_rule": "MALE",
                    "min_individual_age": 35,
                    "entry_fee": 1000.0,
                    "draw_size": 8,
                }
            ],
        },
        headers=auth_headers,
    )
    assert t_res.status_code == 201, t_res.text
    category_id = t_res.json()["categories"][0]["id"]

    # Register 2 players so bracket draw can be generated
    for idx, (pname, phone) in enumerate([("Player One", "9810000001"), ("Player Two", "9810000002")]):
        r_res = client.post(
            f"/api/v1/tournaments/{slug}/register",
            json={
                "primary_player_name": pname,
                "primary_phone": phone,
                "primary_dob": "1988-01-01",
                "primary_city": "Delhi",
                "upi_id_used": "swap@upi",
                "utr_number": f"SWAP{idx}{uuid.uuid4().hex[:6].upper()}",
                "categories": [{"category_id": category_id, "category_code": "MS35"}],
            },
            headers={"x-skip-rate-limit": "true"},
        )
        assert r_res.status_code == 201, r_res.text

    # 1. Generate draw via API
    gen_res = client.post(
        f"/api/v1/admin/categories/{category_id}/generate-draw",
        headers={**auth_headers, "x-skip-rate-limit": "true"}
    )
    assert gen_res.status_code == 200, f"Generate draw failed: {gen_res.text}"
    draw_data = gen_res.json()
    assert "rounds" in draw_data
    assert len(draw_data["rounds"]) > 0

    # 2. Perform Drag-and-Drop Slot Swap (Slot index 0 and 1)
    swap_res = client.patch(
        f"/api/v1/admin/categories/{category_id}/draw/swap",
        json={"slot_index_a": 0, "slot_index_b": 1},
        headers={**auth_headers, "x-skip-rate-limit": "true"}
    )
    assert swap_res.status_code == 200, f"Swap failed: {swap_res.text}"
    swapped_data = swap_res.json()
    assert "rounds" in swapped_data
