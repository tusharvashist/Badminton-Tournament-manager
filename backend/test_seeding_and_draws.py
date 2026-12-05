import sys
import os
import uuid
from datetime import date

# Ensure backend root is on sys.path
backend_dir = os.path.abspath(os.path.dirname(__file__))
if backend_dir in sys.path:
    sys.path.remove(backend_dir)
sys.path.insert(0, backend_dir)

for mod in list(sys.modules.keys()):
    if mod == "app" or mod.startswith("app."):
        sys.modules.pop(mod, None)

from app.services.draw_engine import generate_seeded_bracket, get_bye_priority_slots
from fastapi.testclient import TestClient
from app.main import app

client = TestClient(app)


def test_bye_priority_order():
    """Verify BWF BYE priority slots order for bracket size 16."""
    # 1st BYE -> Slot 1 (Seed 1 opponent)
    # 2nd BYE -> Slot 14 (Seed 2 opponent)
    # 3rd BYE -> Slot 9 (Seed 3 opponent)
    # 4th BYE -> Slot 6 (Seed 4 opponent)
    byes_4 = get_bye_priority_slots(16, 4)
    assert 1 in byes_4
    assert 14 in byes_4
    assert 9 in byes_4
    assert 6 in byes_4
    assert len(byes_4) == 4


def test_seed_anchoring_and_pool_separation():
    """
    Verify standard anchor positions for Seeds 1-4 and pool separation across halves.
    """
    p1 = uuid.uuid4()
    p2 = uuid.uuid4()
    p3 = uuid.uuid4()
    p4 = uuid.uuid4()
    p5 = uuid.uuid4()
    p6 = uuid.uuid4()
    p7 = uuid.uuid4()
    p8 = uuid.uuid4()
    p9 = uuid.uuid4()
    p10 = uuid.uuid4()

    entries = [
        {"id": p1, "seed_rank": 1, "club_or_pool_group": "Surjit Academy", "name": "Player 1"},
        {"id": p2, "seed_rank": 2, "club_or_pool_group": "Delhi Smashers", "name": "Player 2"},
        {"id": p3, "seed_rank": 3, "club_or_pool_group": "Noida Sports", "name": "Player 3"},
        {"id": p4, "seed_rank": 4, "club_or_pool_group": "Surjit Academy", "name": "Player 4"},
        {"id": p5, "seed_rank": None, "club_or_pool_group": "Surjit Academy", "name": "Player 5"},
        {"id": p6, "seed_rank": None, "club_or_pool_group": "Delhi Smashers", "name": "Player 6"},
        {"id": p7, "seed_rank": None, "club_or_pool_group": "DLF Club", "name": "Player 7"},
        {"id": p8, "seed_rank": None, "club_or_pool_group": "DLF Club", "name": "Player 8"},
        {"id": p9, "seed_rank": None, "club_or_pool_group": "Aravali", "name": "Player 9"},
        {"id": p10, "seed_rank": None, "club_or_pool_group": "Gurgaon", "name": "Player 10"},
    ]

    slots = generate_seeded_bracket(entries)

    # 10 entries -> next power of 2 is 16
    assert len(slots) == 16

    # Seed 1 -> Slot 0 (Top of Top Half)
    assert slots[0] == p1

    # Seed 2 -> Slot 15 (Bottom of Bottom Half)
    assert slots[15] == p2

    # Seed 3 -> Slot 8 (Top of Bottom Half)
    assert slots[8] == p3

    # Seed 4 -> Slot 7 (Bottom of Top Half)
    assert slots[7] == p4

    # Top half slots (0-7), Bottom half slots (8-15)
    top_half = set(slots[:8])
    bottom_half = set(slots[8:])

    # Player 1 is in top half, Player 4 is in top half. Player 5 (Surjit Academy) should be steered to bottom half
    assert p1 in top_half
    assert p5 in bottom_half

    # Player 2 (Delhi Smashers) is in bottom half. Player 6 (Delhi Smashers) should be steered to top half
    assert p2 in bottom_half
    assert p6 in top_half


def test_api_generate_draw_endpoint():
    """Verify POST /api/v1/admin/categories/{category_id}/generate-draw."""
    cat_id = uuid.uuid5(uuid.NAMESPACE_DNS, "category.MD80+")
    response = client.post(f"/api/v1/admin/categories/{cat_id}/generate-draw")
    assert response.status_code == 200

    data = response.json()
    assert "bracket_size" in data
    assert data["bracket_size"] in (8, 16, 32, 64)
    assert "rounds" in data
    assert len(data["rounds"]) > 0

    # Round 1 matches validation
    r1 = data["rounds"][0]
    assert r1["round_number"] == 1
    assert len(r1["matches"]) == data["bracket_size"] // 2


def test_api_entry_seeding_update():
    """Verify PATCH /api/v1/entries/{entry_id}/seeding endpoint."""
    entry_id = uuid.uuid4()
    payload = {
        "seed_rank": 1,
        "club_or_pool_group": "Surjit Academy Elite"
    }
    response = client.patch(f"/api/v1/entries/{entry_id}/seeding", json=payload)
    assert response.status_code == 200

    data = response.json()
    assert data["seed_rank"] == 1
    assert data["club_or_pool_group"] == "Surjit Academy Elite"


def test_api_swap_draw_slots():
    """Verify PATCH /api/v1/admin/categories/{category_id}/draw/swap endpoint."""
    cat_id = uuid.uuid5(uuid.NAMESPACE_DNS, "category.MD80+")
    swap_payload = {
        "slot_index_a": 0,
        "slot_index_b": 2
    }
    response = client.patch(f"/api/v1/admin/categories/{cat_id}/draw/swap", json=swap_payload)
    assert response.status_code == 200

    data = response.json()
    assert "rounds" in data
    assert len(data["rounds"]) > 0


def test_api_publish_draw():
    """Verify POST /api/v1/admin/categories/{category_id}/draw/publish endpoint."""
    cat_id = uuid.uuid5(uuid.NAMESPACE_DNS, "category.MD80+")
    response = client.post(f"/api/v1/admin/categories/{cat_id}/draw/publish", json={"is_live": True})
    assert response.status_code == 200

    data = response.json()
    assert data["success"] is True
    assert data["is_published"] is True
    assert data["status"] == "DRAWS_LIVE"


if __name__ == "__main__":
    test_bye_priority_order()
    test_seed_anchoring_and_pool_separation()
    test_api_generate_draw_endpoint()
    test_api_entry_seeding_update()
    test_api_swap_draw_slots()
    test_api_publish_draw()
    print("✓ All Seeding, Pool Separation, Draw Swap & Publish Tests PASSED!")
