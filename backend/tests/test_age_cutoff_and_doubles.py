from datetime import date
import pytest
from app.services.age_validator import (
    calculate_age_on_cutoff,
    validate_category_eligibility
)


def test_age_cutoff_exact_boundary_cases():
    """Test age cutoff calculation around exact day boundaries."""
    cutoff = date(2026, 12, 31)

    # 1. Born exactly on cutoff date 35 years ago (Dec 31, 1991)
    assert calculate_age_on_cutoff(date(1991, 12, 31), cutoff) == 35

    # 2. Born 1 day after cutoff (Jan 1, 1992) -> Has not yet reached 35 on Dec 31, 2026
    assert calculate_age_on_cutoff(date(1992, 1, 1), cutoff) == 34

    # 3. Born 1 day before cutoff (Dec 30, 1991) -> Reached 35 yesterday
    assert calculate_age_on_cutoff(date(1991, 12, 30), cutoff) == 35

    # 4. Leap year birthday (Feb 29, 2000)
    assert calculate_age_on_cutoff(date(2000, 2, 29), date(2024, 2, 28)) == 23
    assert calculate_age_on_cutoff(date(2000, 2, 29), date(2024, 2, 29)) == 24
    assert calculate_age_on_cutoff(date(2000, 2, 29), date(2024, 3, 1)) == 24


def test_singles_age_eligibility_validation():
    """Verify that players below individual minimum age are blocked."""
    cutoff = date(2026, 12, 31)

    # Eligible: 36 years old in 35+ category
    eligible, reason = validate_category_eligibility(
        cutoff=cutoff,
        event_type="SINGLES",
        min_individual_age=35,
        min_combined_age=None,
        p1_dob=date(1990, 6, 15)
    )
    assert eligible is True
    assert reason == "Eligible"

    # Ineligible: 34 years old in 35+ category
    eligible, reason = validate_category_eligibility(
        cutoff=cutoff,
        event_type="SINGLES",
        min_individual_age=35,
        min_combined_age=None,
        p1_dob=date(1992, 6, 15)
    )
    assert eligible is False
    assert "below minimum required 35+" in reason

    # Open Singles category (min age 0)
    eligible, reason = validate_category_eligibility(
        cutoff=cutoff,
        event_type="SINGLES",
        min_individual_age=0,
        min_combined_age=None,
        p1_dob=date(2008, 1, 1)
    )
    assert eligible is True
    assert reason == "Eligible"


def test_doubles_combined_age_validation():
    """
    Verify doubles categories requiring both individual min age and combined age.
    Example: MD80+ requires:
      - Player 1 >= 35
      - Player 2 >= 35
      - Player 1 age + Player 2 age >= 80
    """
    cutoff = date(2026, 12, 31)

    # Case A: Both >= 35 AND sum >= 80 (42 + 40 = 82) -> APPROVED
    eligible, reason = validate_category_eligibility(
        cutoff=cutoff,
        event_type="DOUBLES",
        min_individual_age=35,
        min_combined_age=80,
        p1_dob=date(1984, 5, 10),  # Age 42
        p2_dob=date(1986, 8, 20)   # Age 40
    )
    assert eligible is True
    assert reason == "Eligible"

    # Case B: Both >= 35 BUT sum < 80 (38 + 38 = 76) -> REJECTED
    eligible, reason = validate_category_eligibility(
        cutoff=cutoff,
        event_type="DOUBLES",
        min_individual_age=35,
        min_combined_age=80,
        p1_dob=date(1988, 5, 10),  # Age 38
        p2_dob=date(1988, 8, 20)   # Age 38
    )
    assert eligible is False
    assert "below required combined age 80+" in reason

    # Case C: P1 is 50, but P2 is 34 (below individual min age 35) -> REJECTED
    eligible, reason = validate_category_eligibility(
        cutoff=cutoff,
        event_type="DOUBLES",
        min_individual_age=35,
        min_combined_age=80,
        p1_dob=date(1976, 5, 10),  # Age 50
        p2_dob=date(1992, 8, 20)   # Age 34
    )
    assert eligible is False
    assert "below minimum individual age 35+" in reason

    # Case D: Missing Partner DOB for doubles
    eligible, reason = validate_category_eligibility(
        cutoff=cutoff,
        event_type="DOUBLES",
        min_individual_age=35,
        min_combined_age=80,
        p1_dob=date(1984, 5, 10),
        p2_dob=None
    )
    assert eligible is False
    assert "Partner Date of Birth is required" in reason


def test_mixed_doubles_age_validation():
    """Verify mixed doubles eligibility."""
    cutoff = date(2026, 12, 31)

    # XD75+ (min individual age 35, combined 75)
    # P1: 40, P2: 36 -> combined 76 >= 75 -> APPROVED
    eligible, reason = validate_category_eligibility(
        cutoff=cutoff,
        event_type="MIXED_DOUBLES",
        min_individual_age=35,
        min_combined_age=75,
        p1_dob=date(1986, 2, 1),   # 40
        p2_dob=date(1990, 3, 1)    # 36
    )
    assert eligible is True
    assert reason == "Eligible"

    # P1: 34 (under 35) -> REJECTED
    eligible, reason = validate_category_eligibility(
        cutoff=cutoff,
        event_type="MIXED_DOUBLES",
        min_individual_age=35,
        min_combined_age=75,
        p1_dob=date(1992, 2, 1),   # 34
        p2_dob=date(1984, 3, 1)    # 42
    )
    assert eligible is False
    assert "below minimum required 35+" in reason
