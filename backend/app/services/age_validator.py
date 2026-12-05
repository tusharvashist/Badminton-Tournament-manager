from __future__ import annotations
from datetime import date
from typing import Optional, Tuple, Dict, Any
from pydantic import BaseModel


def calculate_age_on_cutoff(dob: date, cutoff: date) -> int:
    """
    Calculate full completed years of age as of the specific cutoff date.
    Formula: cutoff.year - dob.year - ((cutoff.month, cutoff.day) < (dob.month, dob.day))
    """
    return cutoff.year - dob.year - ((cutoff.month, cutoff.day) < (dob.month, dob.day))


def validate_category_eligibility(
    cutoff: date,
    event_type: str,
    min_individual_age: int,
    min_combined_age: int | None,
    p1_dob: date,
    p2_dob: date | None = None
) -> tuple[bool, str]:
    """
    Validate category eligibility for singles, doubles, or combined veteran doubles:
    - Verifies individual minimum ages against cutoff date.
    - Evaluates minimum combined age sum for pairs.
    """
    p1_age = calculate_age_on_cutoff(p1_dob, cutoff)
    if p1_age < min_individual_age:
        return False, f"Player 1 age ({p1_age}) is below minimum required {min_individual_age}+."

    if event_type in ("DOUBLES", "MIXED_DOUBLES"):
        if not p2_dob:
            return False, "Partner Date of Birth is required for Doubles / Mixed Doubles."
        p2_age = calculate_age_on_cutoff(p2_dob, cutoff)
        if p2_age < min_individual_age:
            return False, f"Partner age ({p2_age}) is below minimum individual age {min_individual_age}+."
        if min_combined_age and (p1_age + p2_age) < min_combined_age:
            return False, (
                f"Combined age ({p1_age} + {p2_age} = {p1_age + p2_age}) "
                f"is below required combined age {min_combined_age}+."
            )

    return True, "Eligible"


def calculate_prize_tier_status(
    entry_count: int,
    draw_size: int,
    prize_tiers: Optional[Dict[str, Any]],
    entry_fee: float
) -> Dict[str, Any]:
    """
    Determines the unlocked prize tier, current active prizes, and entries remaining for next tier.
    Standard veteran prize tier convention:
      - '8-15': 1st and 2nd prize bracket for 8 to 15 entries
      - '16+': 1st and 2nd prize bracket for 16 or more entries
    """
    default_prizes = {
        "8-15": {"1st": int(entry_fee * 2.5), "2nd": int(entry_fee * 1.5)},
        "16+": {"1st": int(entry_fee * 4.0), "2nd": int(entry_fee * 2.5)}
    }
    tiers = prize_tiers or default_prizes

    if entry_count >= 16:
        tier_key = "16+"
        unlocked_text = "Tier 2 Unlocked (16+ Teams)"
        prize_info = tiers.get("16+", default_prizes["16+"])
        remaining = 0
    elif entry_count >= 8:
        tier_key = "8-15"
        unlocked_text = "Tier 1 Unlocked (8-15 Teams)"
        prize_info = tiers.get("8-15", default_prizes["8-15"])
        remaining = 16 - entry_count
    else:
        tier_key = "below_8"
        unlocked_text = f"Locked ({8 - entry_count} more needed for Tier 1)"
        prize_info = tiers.get("8-15", default_prizes["8-15"])
        remaining = 8 - entry_count

    return {
        "current_tier": tier_key,
        "unlocked_label": unlocked_text,
        "prizes": prize_info,
        "next_tier_remaining": remaining,
        "fill_percentage": min(100, int((entry_count / max(draw_size, 16)) * 100))
    }


class EligibilityCheckRequest(BaseModel):
    category_id: Optional[str] = None
    event_type: str
    min_individual_age: int
    min_combined_age: Optional[int] = None
    cutoff_date: date
    player1_dob: date
    player2_dob: Optional[date] = None


class EligibilityCheckResponse(BaseModel):
    is_eligible: bool
    message: str
    player1_age: int
    player2_age: Optional[int] = None
    combined_age: Optional[int] = None

