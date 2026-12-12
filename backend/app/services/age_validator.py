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
    min_individual_age: Optional[int],
    min_combined_age: Optional[int],
    p1_dob: date,
    p2_dob: Optional[date] = None,
    max_individual_age: Optional[int] = None,
) -> tuple[bool, str]:
    """
    Validate category eligibility for singles, doubles, or combined veteran doubles:
    - Verifies individual minimum and maximum ages against cutoff date (0/None = Open).
    - Evaluates minimum combined age sum for pairs.
    """
    effective_min_age = min_individual_age if min_individual_age is not None else 0
    p1_age = calculate_age_on_cutoff(p1_dob, cutoff)
    if effective_min_age > 0 and p1_age < effective_min_age:
        return False, f"Player 1 age ({p1_age}) is below minimum required {effective_min_age}+."
    if max_individual_age is not None and p1_age > max_individual_age:
        return False, f"Player 1 age ({p1_age}) exceeds maximum allowed {max_individual_age} yrs."

    if event_type in ("DOUBLES", "MIXED_DOUBLES"):
        if not p2_dob:
            return False, "Partner Date of Birth is required for Doubles / Mixed Doubles."
        p2_age = calculate_age_on_cutoff(p2_dob, cutoff)
        if effective_min_age > 0 and p2_age < effective_min_age:
            return False, f"Partner age ({p2_age}) is below minimum individual age {effective_min_age}+."
        if max_individual_age is not None and p2_age > max_individual_age:
            return False, f"Partner age ({p2_age}) exceeds maximum allowed {max_individual_age} yrs."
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
    min_individual_age: Optional[int] = 0
    max_individual_age: Optional[int] = None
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

