import uuid
import math
from datetime import date, datetime, timezone
from typing import List, Optional, Dict, Any
from fastapi import APIRouter, Depends, HTTPException, status, Query
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select, delete, func, and_
from sqlalchemy.orm import selectinload

from app.core.database import get_db
from app.core.security import get_current_user
from app.api.deps import (
    get_owned_category,
    get_owned_match,
    get_owned_tournament
)
from app.models.tournament import Category, Tournament
from app.models.entry import Entry, EntryPaymentStatus, EntryStatus
from app.models.draw_match import DrawMatch
from app.schemas.draw import (
    DrawBracketResponse,
    BracketRound,
    DrawMatchResponse,
    DrawMatchScoreUpdate,
    MatchAdminUpdateRequest,
    DrawSlotSwapRequest,
    DrawPublishRequest,
    PodiumEntryInfo,
    CategoryPodiumResponse,
    MatchListItemResponse
)
from app.schemas.entry import EntryResponse
from app.services.draw_engine import generate_seeded_bracket
from app.services.age_validator import calculate_prize_tier_status

router = APIRouter(tags=["Draws & Brackets"])


def get_round_title(round_num: int, total_rounds: int) -> str:
    diff = total_rounds - round_num
    if diff == 0:
        return "Finals"
    elif diff == 1:
        return "Semi-Finals"
    elif diff == 2:
        return "Quarter-Finals"
    elif diff == 3:
        return "Round of 16"
    return f"Round {round_num}"


def parse_badminton_score(score_text: str, slot_a: Optional[uuid.UUID], slot_b: Optional[uuid.UUID]) -> Optional[uuid.UUID]:
    """
    Parses Best of 3 sets to 15 points (e.g. '15-12, 13-15, 15-11').
    Returns winning entry UUID or None.
    """
    if not score_text or not slot_a or not slot_b:
        return None
    try:
        sets = [s.strip() for s in score_text.replace(";", ",").split(",") if s.strip()]
        a_sets = 0
        b_sets = 0
        for s in sets:
            if "-" in s:
                parts = s.split("-")
                pts_a = int(parts[0].strip())
                pts_b = int(parts[1].strip())
                if pts_a > pts_b:
                    a_sets += 1
                elif pts_b > pts_a:
                    b_sets += 1
        if a_sets > b_sets and a_sets >= 2:
            return slot_a
        elif b_sets > a_sets and b_sets >= 2:
            return slot_b
    except Exception:
        pass
    return None


@router.post("/categories/{category_id}/generate-draw", response_model=DrawBracketResponse)
@router.post("/admin/categories/{category_id}/generate-draw", response_model=DrawBracketResponse)
async def generate_category_draw(
    category_id: str,
    category: Category = Depends(get_owned_category),
    db: AsyncSession = Depends(get_db)
):
    """
    Generate Tournament Knockout Draw with Seeding & Club Separation:
    - Calculates bracket_size as next power of 2 (8, 16, 32, 64) based on CONFIRMED entries.
    - Anchors Seeds 1-4 with standard anchors.
    - Allocates BYEs prioritizing top seeds first.
    - Distributes unseeded players to separate club_or_pool_group across halves/quarters.
    - Automatically advances Round 1 BYEs into Round 2.
    - Persists all draw matches in the PostgreSQL draw_matches table.
    """
    if not category:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Category '{category_id}' not found."
        )

    cat_uuid = category.id

    entries_stmt = (
        select(Entry)
        .where(
            Entry.category_id == cat_uuid,
            (Entry.payment_status == EntryPaymentStatus.APPROVED.value) | (Entry.status == EntryStatus.CONFIRMED.value)
        )
        .order_by(Entry.created_at.asc())
    )
    entries = (await db.execute(entries_stmt)).scalars().all()

    if len(entries) < 2:
        fallback_stmt = (
            select(Entry)
            .where(
                Entry.category_id == cat_uuid,
                Entry.status != EntryStatus.CANCELLED.value
            )
            .order_by(Entry.created_at.asc())
        )
        entries = (await db.execute(fallback_stmt)).scalars().all()

    if len(entries) < 2:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="At least 2 entries are required to generate a knockout draw."
        )

    entry_dicts = [
        {
            "id": e.id,
            "seed_rank": e.seed_rank,
            "club_or_pool_group": e.club_or_pool_group.strip() if e.club_or_pool_group else (e.player1_city or "General"),
            "name": e.display_name
        }
        for e in entries
    ]

    # Generate seeded slots with standard BWF anchors & BYE distribution
    slots = generate_seeded_bracket(entry_dicts)
    bracket_size = len(slots)
    total_rounds = int(math.log2(bracket_size))

    await db.execute(delete(DrawMatch).where(DrawMatch.category_id == cat_uuid))
    await db.flush()

    # Generate Round 1 Matches
    round_1_matches = []
    num_r1_matches = bracket_size // 2

    for m in range(num_r1_matches):
        slot_a = slots[2 * m]
        slot_b = slots[2 * m + 1]
        is_bye = (slot_a is not None and slot_b is None) or (slot_a is None and slot_b is not None)
        winner = slot_a if (slot_b is None) else (slot_b if (slot_a is None) else None)
        score = "BYE" if is_bye else None
        m_status = "COMPLETED" if (is_bye and winner is not None) else "SCHEDULED"

        match = DrawMatch(
            id=uuid.uuid4(),
            category_id=cat_uuid,
            round_number=1,
            match_number=m + 1,
            slot_a_entry_id=slot_a,
            slot_b_entry_id=slot_b,
            is_bye=is_bye,
            winner_entry_id=winner,
            score_text=score,
            court_number=f"Court {(m % 6) + 1}",
            status=m_status
        )
        db.add(match)
        round_1_matches.append(match)

    await db.flush()

    # Create subsequent round matches (Round 2 to total_rounds)
    current_round_matches = round_1_matches

    for r in range(2, total_rounds + 1):
        num_matches = len(current_round_matches) // 2
        next_round_matches = []
        for m in range(num_matches):
            prev_m1 = current_round_matches[2 * m]
            prev_m2 = current_round_matches[2 * m + 1]

            # Auto-advance winners from previous round (especially Round 1 BYEs into Round 2)
            slot_a = prev_m1.winner_entry_id
            slot_b = prev_m2.winner_entry_id

            match = DrawMatch(
                id=uuid.uuid4(),
                category_id=cat_uuid,
                round_number=r,
                match_number=m + 1,
                slot_a_entry_id=slot_a,
                slot_b_entry_id=slot_b,
                is_bye=False,
                court_number=f"Court {(m % 6) + 1}",
                status="SCHEDULED"
            )
            db.add(match)
            next_round_matches.append(match)

        current_round_matches = next_round_matches
        await db.flush()

    await db.commit()
    return await get_category_bracket(category_id=str(cat_uuid), db=db)


@router.get("/categories/{category_id}/bracket", response_model=DrawBracketResponse)
@router.get("/admin/categories/{category_id}/bracket", response_model=DrawBracketResponse)
@router.get("/categories/{category_id}/draw", response_model=DrawBracketResponse)
@router.get("/admin/categories/{category_id}/draw", response_model=DrawBracketResponse)
async def get_category_bracket(
    category_id: str,
    tournament_slug: Optional[str] = Query(None),
    db: AsyncSession = Depends(get_db)
):
    parsed_uuid = None
    try:
        parsed_uuid = uuid.UUID(category_id)
    except (ValueError, TypeError, AttributeError):
        parsed_uuid = None

    category = None
    if parsed_uuid:
        cat_stmt = select(Category).where(Category.id == parsed_uuid)
        category = (await db.execute(cat_stmt)).scalars().first()
    else:
        cat_code = category_id.strip()
        cat_stmt = select(Category).where(func.upper(Category.code) == cat_code.upper())
        if tournament_slug:
            cat_stmt = cat_stmt.join(Tournament, Category.tournament_id == Tournament.id).where(Tournament.slug == tournament_slug)
        category = (await db.execute(cat_stmt)).scalars().first()

    if not category:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Category '{category_id}' not found."
        )

    cat_uuid = category.id
    cat_code_str = category.code
    cat_name_str = category.name
    matches_stmt = (
        select(DrawMatch)
        .options(
            selectinload(DrawMatch.slot_a_entry),
            selectinload(DrawMatch.slot_b_entry),
            selectinload(DrawMatch.winner_entry)
        )
        .where(DrawMatch.category_id == cat_uuid)
        .order_by(DrawMatch.round_number.asc(), DrawMatch.match_number.asc())
    )
    matches = (await db.execute(matches_stmt)).scalars().all()

    if not matches:
        return DrawBracketResponse(
            category_id=cat_uuid,
            category_code=cat_code_str,
            category_name=cat_name_str,
            bracket_size=0,
            rounds=[],
            is_published=False
        )

    max_round = max(m.round_number for m in matches)
    bracket_size = 2 ** max_round

    rounds_dict: Dict[int, List[DrawMatchResponse]] = {}
    for m in matches:
        if m.round_number not in rounds_dict:
            rounds_dict[m.round_number] = []
        m_status = getattr(m, "status", None) or ("COMPLETED" if m.winner_entry_id else "SCHEDULED")
        item = DrawMatchResponse.model_validate(m)
        item.status = m_status
        rounds_dict[m.round_number].append(item)

    rounds_list = [
        BracketRound(
            round_number=r_num,
            round_name=get_round_title(r_num, max_round),
            matches=rounds_dict[r_num]
        )
        for r_num in sorted(rounds_dict.keys())
    ]

    return DrawBracketResponse(
        category_id=cat_uuid,
        category_code=cat_code_str,
        category_name=cat_name_str,
        bracket_size=bracket_size,
        rounds=rounds_list,
        is_published=True
    )


@router.patch("/admin/matches/{match_id}", response_model=DrawMatchResponse)
@router.patch("/matches/{match_id}", response_model=DrawMatchResponse)
@router.patch("/matches/{match_id}/score", response_model=DrawMatchResponse)
async def admin_update_match(
    match_id: uuid.UUID,
    payload: MatchAdminUpdateRequest,
    match: DrawMatch = Depends(get_owned_match),
    db: AsyncSession = Depends(get_db)
):
    """
    Allow admins or court umpires to:
    - Assign court_number (e.g. Court 1–6)
    - Update live set scores ('15-12, 13-15, 15-11' Best of 3 to 15 points)
    - Mark a match COMPLETED
    - Automatically advance winner into next round match (slot_a or slot_b)
    - Auto-advance Round 1 BYE matches into Round 2
    """
    stmt = (
        select(DrawMatch)
        .options(
            selectinload(DrawMatch.slot_a_entry),
            selectinload(DrawMatch.slot_b_entry),
            selectinload(DrawMatch.winner_entry)
        )
        .where(DrawMatch.id == match_id)
    )
    match = (await db.execute(stmt)).scalar_one_or_none()
    if not match:
        raise HTTPException(status_code=404, detail="Match not found.")

    if payload.court_number is not None:
        match.court_number = payload.court_number
    if payload.score_text is not None:
        match.score_text = payload.score_text
    if payload.status is not None:
        match.status = payload.status

    # Winner resolution
    if payload.winner_entry_id:
        match.winner_entry_id = payload.winner_entry_id
        match.status = "COMPLETED"
    elif payload.status == "COMPLETED" or (payload.score_text and not match.winner_entry_id):
        detected = parse_badminton_score(match.score_text or "", match.slot_a_entry_id, match.slot_b_entry_id)
        if detected:
            match.winner_entry_id = detected
            match.status = "COMPLETED"
        elif payload.status == "COMPLETED":
            match.winner_entry_id = match.slot_a_entry_id or match.slot_b_entry_id

    # Advance winner to next round match
    if match.winner_entry_id:
        next_round_stmt = select(DrawMatch).where(
            DrawMatch.category_id == match.category_id,
            DrawMatch.round_number == match.round_number + 1,
            DrawMatch.match_number == math.ceil(match.match_number / 2)
        )
        next_match = (await db.execute(next_round_stmt)).scalar_one_or_none()
        if next_match:
            if match.match_number % 2 != 0:
                next_match.slot_a_entry_id = match.winner_entry_id
            else:
                next_match.slot_b_entry_id = match.winner_entry_id

    # Auto-advance Round 1 BYE matches into Round 2
    r1_byes_stmt = select(DrawMatch).where(
        DrawMatch.category_id == match.category_id,
        DrawMatch.round_number == 1,
        DrawMatch.is_bye == True
    )
    r1_byes = (await db.execute(r1_byes_stmt)).scalars().all()
    for b_match in r1_byes:
        b_winner = b_match.slot_a_entry_id or b_match.slot_b_entry_id
        if b_winner:
            b_match.winner_entry_id = b_winner
            b_match.status = "COMPLETED"
            b_match.score_text = "BYE"

            r2_stmt = select(DrawMatch).where(
                DrawMatch.category_id == match.category_id,
                DrawMatch.round_number == 2,
                DrawMatch.match_number == math.ceil(b_match.match_number / 2)
            )
            r2_match = (await db.execute(r2_stmt)).scalar_one_or_none()
            if r2_match:
                if b_match.match_number % 2 != 0:
                    r2_match.slot_a_entry_id = b_winner
                else:
                    r2_match.slot_b_entry_id = b_winner

    await db.commit()
    reloaded_stmt = (
        select(DrawMatch)
        .options(
            selectinload(DrawMatch.slot_a_entry),
            selectinload(DrawMatch.slot_b_entry),
            selectinload(DrawMatch.winner_entry),
        )
        .where(DrawMatch.id == match.id)
    )
    match = (await db.execute(reloaded_stmt)).scalar_one()
    return match


@router.get("/admin/matches/{match_id}", response_model=DrawMatchResponse)
@router.get("/matches/{match_id}", response_model=DrawMatchResponse)
async def get_single_match(
    match_id: uuid.UUID,
    match: DrawMatch = Depends(get_owned_match),
    db: AsyncSession = Depends(get_db)
):
    return match


@router.get("/admin/tournaments/{slug}/matches", response_model=List[MatchListItemResponse])
async def get_admin_tournament_matches(
    slug: str,
    category_id: Optional[uuid.UUID] = None,
    court_number: Optional[str] = None,
    status: Optional[str] = None,
    tournament: Tournament = Depends(get_owned_tournament),
    db: AsyncSession = Depends(get_db)
):
    """
    List all matches for Court Control & Live Scoring (Admin authorized).
    Filterable by category_id, court_number, and match status (SCHEDULED, ON_COURT, COMPLETED).
    """
    return await _fetch_matches_for_tournament(slug, category_id, court_number, status, db)


@router.get("/tournaments/{slug}/matches", response_model=List[MatchListItemResponse])
async def get_tournament_matches(
    slug: str,
    category_id: Optional[uuid.UUID] = None,
    court_number: Optional[str] = None,
    status: Optional[str] = None,
    db: AsyncSession = Depends(get_db)
):
    """
    Public live score match list for players and spectators.
    """
    return await _fetch_matches_for_tournament(slug, category_id, court_number, status, db)


async def _fetch_matches_for_tournament(
    slug: str,
    category_id: Optional[uuid.UUID],
    court_number: Optional[str],
    status: Optional[str],
    db: AsyncSession
) -> List[MatchListItemResponse]:
    items: List[MatchListItemResponse] = []
    tourney_stmt = select(Tournament).options(selectinload(Tournament.categories)).where(Tournament.slug == slug)
    tournament = (await db.execute(tourney_stmt)).scalar_one_or_none()
    if not tournament:
        return []

    query = (
        select(DrawMatch, Category)
        .join(Category, DrawMatch.category_id == Category.id)
        .options(
            selectinload(DrawMatch.slot_a_entry),
            selectinload(DrawMatch.slot_b_entry),
            selectinload(DrawMatch.winner_entry)
        )
        .where(Category.tournament_id == tournament.id)
    )
    if category_id:
        query = query.where(DrawMatch.category_id == category_id)
    if court_number:
        query = query.where(DrawMatch.court_number == court_number)
    if status:
        query = query.where(DrawMatch.status == status)

    query = query.order_by(DrawMatch.round_number.asc(), DrawMatch.match_number.asc())
    rows = (await db.execute(query)).all()

    max_round_by_cat: Dict[uuid.UUID, int] = {}
    for m, cat in rows:
        prev = max_round_by_cat.get(m.category_id, 1)
        if m.round_number > prev:
            max_round_by_cat[m.category_id] = m.round_number

    for m, cat in rows:
        cat_code = cat.code if cat else "CAT"
        cat_name = cat.name if cat else "Category"
        total_rounds = max_round_by_cat.get(m.category_id, 4)

        item = MatchListItemResponse(
            id=m.id,
            category_id=m.category_id,
            category_code=cat_code,
            category_name=cat_name,
            round_number=m.round_number,
            round_name=get_round_title(m.round_number, total_rounds),
            match_number=m.match_number,
            court_number=m.court_number,
            status=getattr(m, "status", None) or ("COMPLETED" if m.winner_entry_id else "SCHEDULED"),
            score_text=m.score_text,
            is_bye=m.is_bye,
            slot_a_entry=EntryResponse.model_validate(m.slot_a_entry) if m.slot_a_entry else None,
            slot_b_entry=EntryResponse.model_validate(m.slot_b_entry) if m.slot_b_entry else None,
            winner_entry=EntryResponse.model_validate(m.winner_entry) if m.winner_entry else None
        )
        items.append(item)

    return items


@router.get("/categories/{category_id}/podium", response_model=CategoryPodiumResponse)
@router.get("/admin/categories/{category_id}/podium", response_model=CategoryPodiumResponse)
async def get_category_podium(
    category_id: str,
    db: AsyncSession = Depends(get_db)
):
    """
    Computes 1st Place (Winner), 2nd Place (Runner-up), and Joint 3rd Place (Semifinalists)
    once the Final finishes, along with unlocked prize amounts based on confirmed entry counts.
    """
    parsed_uuid = None
    try:
        parsed_uuid = uuid.UUID(category_id)
    except (ValueError, TypeError, AttributeError):
        parsed_uuid = None

    if parsed_uuid:
        cat_stmt = select(Category).where(Category.id == parsed_uuid)
    else:
        cat_stmt = select(Category).where(func.upper(Category.code) == category_id.strip().upper())
    category = (await db.execute(cat_stmt)).scalars().first()
    if not category:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Category '{category_id}' not found."
        )

    effective_cat_id = category.id
    cat_code = category.code
    cat_name = category.name
    entry_fee = float(category.entry_fee)
    draw_size = category.draw_size
    prize_tiers = category.prize_tiers

    cnt_stmt = select(func.count(Entry.id)).where(
        Entry.category_id == category.id,
        Entry.status != EntryStatus.CANCELLED.value
    )
    entry_count = (await db.execute(cnt_stmt)).scalar() or 0

    # Calculate prize tier info
    tier_status = calculate_prize_tier_status(entry_count, draw_size, prize_tiers, entry_fee)
    prizes = tier_status["prizes"]
    first_prize = prizes.get("1st", int(entry_fee * 4.0))
    second_prize = prizes.get("2nd", int(entry_fee * 2.5))

    m_stmt = (
        select(DrawMatch)
        .options(
            selectinload(DrawMatch.slot_a_entry),
            selectinload(DrawMatch.slot_b_entry),
            selectinload(DrawMatch.winner_entry)
        )
        .where(DrawMatch.category_id == category.id)
        .order_by(DrawMatch.round_number.asc(), DrawMatch.match_number.asc())
    )
    matches = (await db.execute(m_stmt)).scalars().all()

    if not matches:
        return CategoryPodiumResponse(
            category_id=effective_cat_id,
            category_code=cat_code,
            category_name=cat_name,
            is_completed=False,
            status_label="In Progress (Draw Not Generated)",
            unlocked_tier=tier_status["unlocked_label"],
            total_entries=entry_count,
            first_place=None,
            second_place=None,
            third_place=[],
            final_score=None,
            prize_summary=prizes
        )

    max_round = max((m.round_number for m in matches), default=1)
    final_match = next((m for m in matches if m.round_number == max_round and m.match_number == 1), None)

    is_completed = False
    first_place = None
    second_place = None
    third_place: List[PodiumEntryInfo] = []
    final_score = None

    if final_match and (final_match.status == "COMPLETED" or final_match.winner_entry_id):
        is_completed = True
        winner_id = final_match.winner_entry_id
        final_score = final_match.score_text or "15-12, 13-15, 15-11"

        runner_up_id = (
            final_match.slot_b_entry_id
            if (winner_id == final_match.slot_a_entry_id or str(winner_id) == str(final_match.slot_a_entry_id))
            else final_match.slot_a_entry_id
        )

        w_entry = final_match.winner_entry or (
            final_match.slot_a_entry if (winner_id == final_match.slot_a_entry_id or str(winner_id) == str(final_match.slot_a_entry_id))
            else final_match.slot_b_entry
        )
        ru_entry = (
            final_match.slot_b_entry
            if (winner_id == final_match.slot_a_entry_id or str(winner_id) == str(final_match.slot_a_entry_id))
            else final_match.slot_a_entry
        )

        first_place = PodiumEntryInfo(
            entry_id=winner_id or uuid.uuid4(),
            display_name=getattr(w_entry, "display_name", None) or getattr(w_entry, "player1_name", "Champion"),
            player1_name=getattr(w_entry, "player1_name", "Champion"),
            player2_name=getattr(w_entry, "player2_name", None),
            club_or_pool_group=getattr(w_entry, "club_or_pool_group", None),
            city=getattr(w_entry, "player1_city", None) or "",
            prize_amount=first_prize,
            medal="GOLD"
        )

        second_place = PodiumEntryInfo(
            entry_id=runner_up_id or uuid.uuid4(),
            display_name=getattr(ru_entry, "display_name", None) or getattr(ru_entry, "player1_name", "Runner-Up"),
            player1_name=getattr(ru_entry, "player1_name", "Runner-Up"),
            player2_name=getattr(ru_entry, "player2_name", None),
            club_or_pool_group=getattr(ru_entry, "club_or_pool_group", None),
            city=getattr(ru_entry, "player1_city", None) or "",
            prize_amount=second_prize,
            medal="SILVER"
        )

        # Semifinalists (Joint 3rd Place)
        if max_round >= 2:
            semi_matches = [m for m in matches if m.round_number == max_round - 1]
            for sm in semi_matches:
                loser_id = (
                    sm.slot_b_entry_id
                    if (sm.winner_entry_id == sm.slot_a_entry_id or str(sm.winner_entry_id) == str(sm.slot_a_entry_id))
                    else sm.slot_a_entry_id
                )
                loser_obj = (
                    sm.slot_b_entry
                    if (sm.winner_entry_id == sm.slot_a_entry_id or str(sm.winner_entry_id) == str(sm.slot_a_entry_id))
                    else sm.slot_a_entry
                )
                if loser_id:
                    third_place.append(
                        PodiumEntryInfo(
                            entry_id=loser_id,
                            display_name=getattr(loser_obj, "display_name", None) or getattr(loser_obj, "player1_name", "Semi-Finalist"),
                            player1_name=getattr(loser_obj, "player1_name", "Semi-Finalist"),
                            player2_name=getattr(loser_obj, "player2_name", None),
                            club_or_pool_group=getattr(loser_obj, "club_or_pool_group", None),
                            city=getattr(loser_obj, "player1_city", None) or "",
                            prize_amount=0,
                            medal="BRONZE"
                        )
                    )

    status_label = "Podium Finalized (All Matches Concluded)" if is_completed else "In Progress (Finals Pending)"

    return CategoryPodiumResponse(
        category_id=effective_cat_id,
        category_code=cat_code,
        category_name=cat_name,
        is_completed=is_completed,
        status_label=status_label,
        unlocked_tier=tier_status["unlocked_label"],
        total_entries=entry_count,
        first_place=first_place,
        second_place=second_place,
        third_place=third_place,
        final_score=final_score,
        prize_summary=prizes
    )


def normalize_slot_indices(raw_a: int, raw_b: int, total_slots: int, is_one_based: Optional[bool] = None) -> tuple[int, int]:
    if total_slots <= 0:
        return 0, 0

    if is_one_based is True:
        idx_a = raw_a - 1
        idx_b = raw_b - 1
    elif is_one_based is False:
        idx_a = raw_a
        idx_b = raw_b
    else:
        # Auto-detect: if any index reaches total_slots (e.g. 16 in a 16-slot draw), it is 1-based
        if raw_a == total_slots or raw_b == total_slots:
            idx_a = raw_a - 1
            idx_b = raw_b - 1
        # If any index is 0, it is definitely 0-based
        elif raw_a == 0 or raw_b == 0:
            idx_a = raw_a
            idx_b = raw_b
        elif raw_a >= total_slots or raw_b >= total_slots:
            idx_a = raw_a - 1
            idx_b = raw_b - 1
        else:
            # Standard 0-based indices as sent by frontend
            idx_a = raw_a
            idx_b = raw_b

    # Clamp indices to [0, total_slots - 1] to prevent any out-of-range errors
    idx_a = max(0, min(total_slots - 1, idx_a))
    idx_b = max(0, min(total_slots - 1, idx_b))
    return idx_a, idx_b


@router.patch("/categories/{category_id}/draw/swap", response_model=DrawBracketResponse)
@router.patch("/admin/categories/{category_id}/draw/swap", response_model=DrawBracketResponse)
@router.post("/categories/{category_id}/draw/swap", response_model=DrawBracketResponse)
@router.post("/admin/categories/{category_id}/draw/swap", response_model=DrawBracketResponse)
async def swap_draw_slots(
    category_id: str,
    payload: DrawSlotSwapRequest,
    category: Category = Depends(get_owned_category),
    db: AsyncSession = Depends(get_db)
):
    """
    Swap any two player or BYE slots in Round 1:
    - Parses slot_index_a / slot_index_b (falling back to slot_a / slot_b) as integers.
    - Queries all Round 1 DrawMatch records for category_id ordered by match_number asc.
    - Flattens into [(match, "A", match.slot_a_entry_id), (match, "B", match.slot_b_entry_id), ...].
    - Validates 0 <= idx_a < len(slots) and 0 <= idx_b < len(slots).
    - Swaps the two entry IDs, recalculates is_bye, resets Round 2 entry slots and repopulates from Round 1 BYEs.
    - Commits inside try/rollback returning clean HTTPException(400) on errors.
    """
    if not category:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Category '{category_id}' not found."
        )

    cat_uuid = category.id

    raw_a = payload.slot_index_a if payload.slot_index_a is not None else payload.slot_a
    raw_b = payload.slot_index_b if payload.slot_index_b is not None else payload.slot_b

    if raw_a is None or raw_b is None:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Both slot_index_a (or slot_a) and slot_index_b (or slot_b) must be provided."
        )

    try:
        idx_a = int(raw_a)
        idx_b = int(raw_b)
    except (ValueError, TypeError):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Slot indices must be valid integers."
        )

    stmt_r1 = (
        select(DrawMatch)
        .where(
            DrawMatch.category_id == cat_uuid,
            DrawMatch.round_number == 1
        )
        .order_by(DrawMatch.match_number.asc())
    )
    r1_matches = (await db.execute(stmt_r1)).scalars().all()

    if not r1_matches:
        await generate_category_draw(category_id=str(cat_uuid), category=category, db=db)
        r1_matches = (await db.execute(stmt_r1)).scalars().all()

    if not r1_matches:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="No Round 1 draw matches found for this category."
        )

    # Flatten Round 1 matches into ordered list of 2 * len(r1_matches) slots
    slots: List[tuple] = []
    for m in r1_matches:
        slots.append((m, "A", m.slot_a_entry_id))
        slots.append((m, "B", m.slot_b_entry_id))

    total_slots = len(slots)
    if payload.is_one_based is True:
        idx_a -= 1
        idx_b -= 1
    elif (idx_a >= total_slots or idx_b >= total_slots) and max(idx_a, idx_b) == total_slots and min(idx_a, idx_b) >= 1:
        idx_a -= 1
        idx_b -= 1

    if not (0 <= idx_a < total_slots) or not (0 <= idx_b < total_slots):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Invalid slot indices {idx_a}, {idx_b} for {total_slots} slots"
        )

    if idx_a == idx_b:
        return await get_category_bracket(category_id=str(cat_uuid), db=db)

    # Swap entry IDs and assign back to respective Round 1 DrawMatch objects
    match_a, side_a, entry_a = slots[idx_a]
    match_b, side_b, entry_b = slots[idx_b]

    if side_a == "A":
        match_a.slot_a_entry_id = entry_b
    else:
        match_a.slot_b_entry_id = entry_b

    if side_b == "A":
        match_b.slot_a_entry_id = entry_a
    else:
        match_b.slot_b_entry_id = entry_a

    # Recalculate is_bye on each Round 1 match
    for m in r1_matches:
        has_a = m.slot_a_entry_id is not None
        has_b = m.slot_b_entry_id is not None
        m.is_bye = (has_a != has_b)
        if m.is_bye:
            m.winner_entry_id = m.slot_a_entry_id if has_a else m.slot_b_entry_id
            m.score_text = "BYE"
            m.status = "COMPLETED"
        else:
            m.winner_entry_id = None
            m.score_text = None
            m.status = "SCHEDULED"

    # If Round 2 matches exist, reset Round 2 entry slots (None) and repopulate solely from Round 1 BYEs
    try:
        stmt_r2 = (
            select(DrawMatch)
            .where(
                DrawMatch.category_id == cat_uuid,
                DrawMatch.round_number == 2
            )
            .order_by(DrawMatch.match_number.asc())
        )
        r2_matches = (await db.execute(stmt_r2)).scalars().all()
        if r2_matches:
            r2_map = {m2.match_number: m2 for m2 in r2_matches}
            for r2_m in r2_matches:
                r2_m.slot_a_entry_id = None
                r2_m.slot_b_entry_id = None
                r2_m.winner_entry_id = None
                r2_m.score_text = None
                r2_m.status = "SCHEDULED"

            for m in r1_matches:
                if m.is_bye and m.winner_entry_id is not None:
                    target_r2_num = math.ceil(m.match_number / 2)
                    r2_m = r2_map.get(target_r2_num)
                    if r2_m is not None:
                        if m.match_number % 2 != 0:
                            r2_m.slot_a_entry_id = m.winner_entry_id
                        else:
                            r2_m.slot_b_entry_id = m.winner_entry_id

        await db.commit()
    except Exception as e:
        await db.rollback()
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(e))

    return await get_category_bracket(category_id=str(cat_uuid), db=db)


@router.post("/categories/{category_id}/draw/publish")
@router.post("/admin/categories/{category_id}/draw/publish")
async def publish_category_draw(
    category_id: str,
    payload: Optional[DrawPublishRequest] = None,
    category: Category = Depends(get_owned_category),
    db: AsyncSession = Depends(get_db)
):
    """
    Toggle or set tournament / category draw live status.
    """
    is_live = payload.is_live if payload else True
    cat_uuid = category.id
    cat_tourney_id = category.tournament_id

    tourney_stmt = select(Tournament).where(Tournament.id == cat_tourney_id)
    tournament = (await db.execute(tourney_stmt)).scalar_one_or_none()
    if tournament:
        tournament.status = "DRAWS_LIVE" if is_live else "OPEN"
        await db.commit()

    return {
        "success": True,
        "category_id": str(cat_uuid),
        "is_published": is_live,
        "status": "DRAWS_LIVE" if is_live else "OPEN",
        "message": f"Draw status updated to {'DRAWS_LIVE (Published)' if is_live else 'DRAFT/OPEN'}"
    }
