from __future__ import annotations
import math
import random
from uuid import UUID
from typing import Dict, List, Optional, Any, Set


def get_bye_priority_slots(bracket_size: int, num_byes: int) -> Set[int]:
    """
    Returns the set of slot indices that should be assigned as BYEs,
    prioritizing top seeds first according to standard BWF / Grand Slam bracket rules:
    - 1st BYE: Slot 1 (Seed 1's opponent at Slot 0)
    - 2nd BYE: Slot bracket_size - 2 (Seed 2's opponent at Slot bracket_size - 1)
    - 3rd BYE: Slot (bracket_size // 2) + 1 (Seed 3's opponent at Slot bracket_size // 2)
    - 4th BYE: Slot (bracket_size // 2) - 2 (Seed 4's opponent at Slot (bracket_size // 2) - 1)
    - Remaining BYEs: Symmetrically distributed across quarter matches.
    """
    if num_byes <= 0:
        return set()

    half = bracket_size // 2
    quarter = bracket_size // 4

    priority_order: List[int] = []

    # 1. Top 4 seeds opponents
    if bracket_size >= 4:
        priority_order.append(1)              # Seed 1 opponent
        priority_order.append(bracket_size - 2) # Seed 2 opponent
        priority_order.append(half + 1)        # Seed 3 opponent
        priority_order.append(half - 2)        # Seed 4 opponent

    # 2. Symmetrical distribution for further BYEs
    for m in range(bracket_size // 2):
        slot_b = 2 * m + 1
        slot_a = 2 * m
        if slot_b not in priority_order and slot_b != 0 and slot_b != (bracket_size - 1):
            priority_order.append(slot_b)
        if slot_a not in priority_order and slot_a != 0 and slot_a != (bracket_size - 1):
            priority_order.append(slot_a)

    return set(priority_order[:num_byes])


def generate_seeded_bracket(entries: list[dict]) -> list[UUID | None]:
    """
    Returns an ordered list of entry IDs of length `bracket_size` (power of 2: 8, 16, 32, 64).
    `None` represents a BYE.
    
    1. Calculates bracket_size as next power of 2 (min 8).
    2. Anchors Seeds 1-4 at standard anchor positions:
       - Seed 1 -> Slot 0 (Top of Top Half)
       - Seed 2 -> Slot N - 1 (Bottom of Bottom Half)
       - Seed 3 -> Slot N // 2 (Top of Bottom Half)
       - Seed 4 -> Slot (N // 2) - 1 (Bottom of Top Half)
    3. Allocates BYEs prioritizing top seeds first (Seed 1's opponent, Seed 2's opponent, etc.).
    4. Distributes unseeded players to separate players sharing club_or_pool_group across halves.
    """
    n = len(entries)
    if n == 0:
        return [None] * 8

    # Calculate bracket_size as next power of 2 (8, 16, 32, 64)
    bracket_size = max(8, 2 ** math.ceil(math.log2(max(n, 2))))
    slots: list[UUID | None] = [None] * bracket_size

    # Separate seeded (1-4) and unseeded entries
    seeded: Dict[int, dict] = {}
    unseeded: List[dict] = []

    for e in entries:
        sr = e.get("seed_rank")
        if sr in (1, 2, 3, 4) and sr not in seeded:
            seeded[sr] = e
        else:
            unseeded.append(e)

    # Standard bracket anchor positions for Seeds 1-4
    seed_positions = {
        1: 0,                                  # Top of Top Half (Slot 1 in 1-based)
        2: bracket_size - 1,                   # Bottom of Bottom Half (Slot N in 1-based)
        3: bracket_size // 2,                  # Top of Bottom Half (Slot N/2 + 1)
        4: (bracket_size // 2) - 1,            # Bottom of Top Half (Slot N/2)
    }

    for rank, pos in seed_positions.items():
        if rank in seeded:
            slots[pos] = seeded[rank]["id"]

    # Calculate and assign BYEs prioritizing top seeds
    num_byes = bracket_size - n
    bye_slots = get_bye_priority_slots(bracket_size, num_byes)

    # Track clubs/pool groups across Top Half vs Bottom Half
    top_half_clubs: Set[str] = set()
    bottom_half_clubs: Set[str] = set()

    for r in (1, 4):
        if r in seeded and seeded[r].get("club_or_pool_group"):
            top_half_clubs.add(seeded[r]["club_or_pool_group"].strip().lower())

    for r in (2, 3):
        if r in seeded and seeded[r].get("club_or_pool_group"):
            bottom_half_clubs.add(seeded[r]["club_or_pool_group"].strip().lower())

    # Find open indices for unseeded players (excluding anchored seed slots and reserved bye slots)
    top_indices = [
        i for i in range(0, bracket_size // 2)
        if slots[i] is None and i not in bye_slots
    ]
    bottom_indices = [
        i for i in range(bracket_size // 2, bracket_size)
        if slots[i] is None and i not in bye_slots
    ]

    # In case reserved bye slots left insufficient spaces, expand open pool
    if len(top_indices) + len(bottom_indices) < len(unseeded):
        all_open = [i for i in range(bracket_size) if slots[i] is None]
        top_indices = [i for i in all_open if i < bracket_size // 2]
        bottom_indices = [i for i in all_open if i >= bracket_size // 2]

    # Distribute unseeded players with club/pool separation
    random.seed(42)  # Deterministic seed for reproducible testing
    random.shuffle(unseeded)

    for player in unseeded:
        raw_club = player.get("club_or_pool_group")
        club = raw_club.strip().lower() if raw_club else None

        if club and club in top_half_clubs and bottom_indices:
            idx = bottom_indices.pop(0)
            slots[idx] = player["id"]
            bottom_half_clubs.add(club)
        elif club and club in bottom_half_clubs and top_indices:
            idx = top_indices.pop(0)
            slots[idx] = player["id"]
            top_half_clubs.add(club)
        elif top_indices:
            idx = top_indices.pop(0)
            slots[idx] = player["id"]
            if club:
                top_half_clubs.add(club)
        elif bottom_indices:
            idx = bottom_indices.pop(0)
            slots[idx] = player["id"]
            if club:
                bottom_half_clubs.add(club)

    return slots
