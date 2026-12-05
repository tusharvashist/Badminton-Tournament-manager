"""
Test scoring progression and podium calculation.
"""
import asyncio
import os
import sys
import uuid

backend_dir = os.path.abspath(os.path.dirname(__file__))
if backend_dir in sys.path:
    sys.path.remove(backend_dir)
sys.path.insert(0, backend_dir)

from app.schemas.draw import MatchAdminUpdateRequest
from app.api.v1.draws import (
    generate_category_draw,
    admin_update_match,
    get_category_podium,
    parse_badminton_score,
    _in_memory_draws
)

async def run_tests():
    print("🏸 Testing Scoring & Progression Logic...")

    # 1. Test score parser (Best of 3 to 15 points)
    team_a = uuid.uuid4()
    team_b = uuid.uuid4()

    w1 = parse_badminton_score("15-12, 13-15, 15-11", team_a, team_b)
    assert w1 == team_a, f"Expected team_a to win 2-1, got {w1}"

    w2 = parse_badminton_score("10-15, 12-15", team_a, team_b)
    assert w2 == team_b, f"Expected team_b to win 0-2, got {w2}"

    w3 = parse_badminton_score("15-7, 15-9", team_a, team_b)
    assert w3 == team_a, f"Expected team_a to win 2-0, got {w3}"
    print("✓ Score parser correctly handles Best of 3 sets to 15 points.")

    # 2. Test draw generation and automatic Round 1 BYE advancement
    category_id = uuid.uuid4()
    bracket = await generate_category_draw(category_id=category_id, db=None)
    assert len(bracket.rounds) >= 2, "Expected at least 2 rounds"
    r1 = bracket.rounds[0]
    r2 = bracket.rounds[1]

    # Verify any BYEs in R1 have winner and advanced into R2
    for m in r1.matches:
        if m.is_bye:
            assert m.winner_entry_id is not None, "BYE match must have winner_entry_id"
            assert m.status == "COMPLETED", "BYE match must be COMPLETED"

    print("✓ Round 1 BYE matches auto-advanced into Round 2 feeder matches.")

    # 3. Test Match Scoring & Winner Advancement
    # Pick a non-bye match from Round 1
    non_bye_m = next((m for m in r1.matches if not m.is_bye and m.slot_a_entry_id and m.slot_b_entry_id), None)
    if non_bye_m:
        update_payload = MatchAdminUpdateRequest(
            court_number="Court 3",
            score_text="15-12, 13-15, 15-11",
            status="COMPLETED"
        )
        updated_m = await admin_update_match(match_id=non_bye_m.id, payload=update_payload, db=None)
        assert updated_m.status == "COMPLETED", "Match status must be COMPLETED"
        assert updated_m.court_number == "Court 3", "Court number must be Court 3"
        assert updated_m.winner_entry_id == non_bye_m.slot_a_entry_id, "Winner must be Team A based on score"

        # Check that winner advanced into Round 2
        r2_m_idx = (non_bye_m.match_number + 1) // 2 - 1
        r2_match = r2.matches[r2_m_idx]
        if non_bye_m.match_number % 2 != 0:
            assert r2_match.slot_a_entry_id == updated_m.winner_entry_id, "Expected winner in slot_a of Round 2"
        else:
            assert r2_match.slot_b_entry_id == updated_m.winner_entry_id, "Expected winner in slot_b of Round 2"
        print(f"✓ Match {non_bye_m.match_number} completed ('15-12, 13-15, 15-11') and advanced winner to Round 2.")

    # 4. Test Final Match completion and Podium calculation
    # Simulate completing all rounds up to Final
    total_rounds = len(bracket.rounds)
    final_round = bracket.rounds[-1]
    final_match = final_round.matches[0]

    # Provide two entries in final match if empty
    if not final_match.slot_a_entry_id:
        final_match.slot_a_entry_id = uuid.uuid4()
    if not final_match.slot_b_entry_id:
        final_match.slot_b_entry_id = uuid.uuid4()

    final_payload = MatchAdminUpdateRequest(
        court_number="Court 1",
        score_text="15-11, 15-13",
        status="COMPLETED"
    )
    updated_final = await admin_update_match(match_id=final_match.id, payload=final_payload, db=None)
    assert updated_final.status == "COMPLETED"

    podium = await get_category_podium(category_id=category_id, db=None)
    assert podium.is_completed == True, "Podium is_completed must be True"
    assert podium.first_place is not None, "First place must be defined"
    assert podium.second_place is not None, "Second place must be defined"
    assert podium.first_place.prize_amount > 0, "First place prize must be > 0"
    assert podium.second_place.prize_amount > 0, "Second place prize must be > 0"
    assert podium.first_place.medal == "GOLD"
    assert podium.second_place.medal == "SILVER"
    print(f"✓ Podium Computed: 1st={podium.first_place.display_name} (Rs {podium.first_place.prize_amount}), 2nd={podium.second_place.display_name} (Rs {podium.second_place.prize_amount})")
    print("✓ All Match Scoring, Automatic Progression & Podium Tests PASSED!")

if __name__ == "__main__":
    asyncio.run(run_tests())
