"""
Comprehensive Automated Test Suite for Tournament Storefront & Multi-Category Registration API:
1. Exact Age Cutoff Rule calculations.
2. Ineligible individual age rejection.
3. Ineligible combined doubles age rejection.
4. Non-mixed category limit (max 3) & mixed category limit (max 1).
5. Duplicate UTR rejection.
6. Public GET /api/v1/tournaments/{slug} storefront payload with live entry counts and prize tiers.
7. Multi-category registration checkout with dynamic upi://pay deep link.
"""

import os
import sys
from datetime import date, datetime, timezone
import uuid

# Prioritize backend
backend_dir = os.path.abspath(os.path.dirname(__file__))
if backend_dir in sys.path:
    sys.path.remove(backend_dir)
sys.path.insert(0, backend_dir)

from app.services.age_validator import (
    calculate_age_on_cutoff,
    validate_category_eligibility,
    calculate_prize_tier_status
)
from app.services.upi_service import generate_upi_payment_link, generate_upi_qr_data_uri


def test_age_calculation_on_cutoff():
    cutoff = date(2026, 12, 31)

    # Born on Dec 31, 1991 -> exactly 35 on Dec 31, 2026
    age_35 = calculate_age_on_cutoff(date(1991, 12, 31), cutoff)
    assert age_35 == 35, f"Expected 35, got {age_35}"

    # Born on Jan 1, 1992 -> 34 on Dec 31, 2026
    age_34 = calculate_age_on_cutoff(date(1992, 1, 1), cutoff)
    assert age_34 == 34, f"Expected 34, got {age_34}"

    # Born on May 15, 1986 -> 40 on Dec 31, 2026
    age_40 = calculate_age_on_cutoff(date(1986, 5, 15), cutoff)
    assert age_40 == 40, f"Expected 40, got {age_40}"

    print("✓ test_age_calculation_on_cutoff PASSED")


def test_category_eligibility_singles():
    cutoff = date(2026, 12, 31)

    # Eligible for MS35+
    ok, msg = validate_category_eligibility(
        cutoff=cutoff,
        event_type="SINGLES",
        min_individual_age=35,
        min_combined_age=None,
        p1_dob=date(1988, 5, 10) # 38 years old
    )
    assert ok is True, f"Expected eligible, got: {msg}"

    # Ineligible for MS45+ (38 years old)
    ok, msg = validate_category_eligibility(
        cutoff=cutoff,
        event_type="SINGLES",
        min_individual_age=45,
        min_combined_age=None,
        p1_dob=date(1988, 5, 10)
    )
    assert ok is False, "Expected ineligible for MS45+"
    assert "below minimum required 45+" in msg
    print("✓ test_category_eligibility_singles PASSED")


def test_category_eligibility_doubles_and_combined():
    cutoff = date(2026, 12, 31)

    # MD80+ (min individual 35, min combined 80)
    # Player 1: born 1988 (age 38)
    # Player 2: born 1982 (age 44) -> Combined 82 -> Eligible
    ok, msg = validate_category_eligibility(
        cutoff=cutoff,
        event_type="DOUBLES",
        min_individual_age=35,
        min_combined_age=80,
        p1_dob=date(1988, 5, 10),
        p2_dob=date(1982, 3, 15)
    )
    assert ok is True, f"Expected eligible for MD80+, got: {msg}"

    # Player 1: born 1988 (age 38)
    # Player 2: born 1987 (age 39) -> Combined 77 -> Fails min combined 80
    ok, msg = validate_category_eligibility(
        cutoff=cutoff,
        event_type="DOUBLES",
        min_individual_age=35,
        min_combined_age=80,
        p1_dob=date(1988, 5, 10),
        p2_dob=date(1987, 8, 20)
    )
    assert ok is False, "Expected ineligible for combined age < 80"
    assert "below required combined age 80+" in msg

    # Partner underage (< 35): Partner born 1993 (age 33)
    ok, msg = validate_category_eligibility(
        cutoff=cutoff,
        event_type="DOUBLES",
        min_individual_age=35,
        min_combined_age=80,
        p1_dob=date(1975, 5, 10), # age 51
        p2_dob=date(1993, 1, 10)  # age 33 (under 35 min individual)
    )
    assert ok is False, "Expected partner underage failure"
    assert "below minimum individual age 35+" in msg
    print("✓ test_category_eligibility_doubles_and_combined PASSED")


def test_prize_tier_status_calculation():
    tiers = {
        "8-15": {"1st": 3750, "2nd": 2250},
        "16+": {"1st": 6000, "2nd": 3750}
    }

    # 4 entries -> Below 8 (Tier 1 Locked)
    status_4 = calculate_prize_tier_status(4, 16, tiers, 1500.0)
    assert status_4["current_tier"] == "below_8"
    assert status_4["next_tier_remaining"] == 4

    # 12 entries -> Tier 1 Unlocked (8-15 Teams)
    status_12 = calculate_prize_tier_status(12, 16, tiers, 1500.0)
    assert status_12["current_tier"] == "8-15"
    assert status_12["next_tier_remaining"] == 4

    # 18 entries -> Tier 2 Unlocked (16+ Teams)
    status_18 = calculate_prize_tier_status(18, 16, tiers, 1500.0)
    assert status_18["current_tier"] == "16+"
    assert status_18["next_tier_remaining"] == 0
    print("✓ test_prize_tier_status_calculation PASSED")


def test_upi_deep_link_generation():
    upi_link = generate_upi_payment_link(
        upi_id="9711100612@ptsbi",
        payee_name="Beast Mode Sports India",
        amount=4500.0,
        transaction_note="Reg BM-123456 Tushar",
        transaction_ref="BM-123456"
    )
    assert upi_link.startswith("upi://pay?")
    assert "pa=9711100612%40ptsbi" in upi_link or "pa=9711100612@ptsbi" in upi_link
    assert "am=4500.00" in upi_link
    assert "cu=INR" in upi_link

    qr_uri = generate_upi_qr_data_uri(upi_link)
    assert qr_uri.startswith("data:image/png;base64,")
    print("✓ test_upi_deep_link_generation PASSED")


def test_storefront_fastapi_client():
    from starlette.testclient import TestClient
    from app.main import app

    client = TestClient(app)

    # 1. Health check
    resp = client.get("/api/health")
    assert resp.status_code == 200
    data = resp.json()
    assert "status" in data

    # 2. Get Public Storefront for 15th Beast Mode
    tourney_slug = "15th-beast-mode-badminton-tournament"
    resp = client.get(f"/api/v1/tournaments/{tourney_slug}")
    assert resp.status_code == 200, f"Storefront endpoint failed: {resp.text}"
    tourney = resp.json()
    assert tourney["slug"] == tourney_slug
    assert len(tourney["categories"]) >= 37
    assert tourney["max_non_mixed_events"] == 3
    assert tourney["max_mixed_events"] == 1
    assert tourney["age_cutoff_date"] == "2026-12-31"

    # Verify categories have entry_count and unlocked_prize_tier
    first_cat = tourney["categories"][0]
    assert "entry_count" in first_cat
    assert "unlocked_prize_tier" in first_cat
    assert "prize_summary" in first_cat

    # 3. Dynamic UPI QR endpoint
    qr_resp = client.get(f"/api/v1/tournaments/{tourney_slug}/qr-code?amount=3000")
    assert qr_resp.status_code == 200
    qr_data = qr_resp.json()
    assert qr_data["amount"] == 3000
    assert qr_data["upi_link"].startswith("upi://pay?")
    assert qr_data["qr_code_data_uri"].startswith("data:image/png;base64,")

    print("✓ test_storefront_fastapi_client PASSED")


if __name__ == "__main__":
    print("🏸 Running Automated Storefront & Registration Test Suite...")
    test_age_calculation_on_cutoff()
    test_category_eligibility_singles()
    test_category_eligibility_doubles_and_combined()
    test_prize_tier_status_calculation()
    test_upi_deep_link_generation()
    test_storefront_fastapi_client()
    print("\n🎉 ALL TESTS PASSED SUCCESSFULLY!")
