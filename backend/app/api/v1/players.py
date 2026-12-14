import uuid
from typing import Any, Dict, List, Optional
from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import func, or_, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from app.api.deps import get_current_player
from app.core.database import get_db
from app.models.draw_match import DrawMatch
from app.models.entry import Entry
from app.models.player import Player
from app.models.tournament import Category, Tournament
from app.schemas.player import (
    CityCountItem,
    PlayerDirectoryResponse,
    PlayerMeDashboardResponse,
    PlayerRegistrationItem,
    PlayerResponse,
    PlayerUpcomingMatchItem,
    PlayerUpdate,
    StateCountItem,
)

router = APIRouter(prefix="/players", tags=["Players"])


def _normalize_phone(phone: str) -> str:
    return (phone or "").strip().replace(" ", "").replace("-", "")


def _player_to_response(p: Player) -> PlayerResponse:
    return PlayerResponse.model_validate(p)


@router.get("/me", response_model=PlayerMeDashboardResponse)
async def get_my_player_dashboard(
    current_player: Player = Depends(get_current_player),
    db: AsyncSession = Depends(get_db),
):
    """
    Returns the logged-in player's profile along with their registered tournament entries,
    payment verification statuses (PENDING / APPROVED / REJECTED), and upcoming matches
    strictly from PostgreSQL.
    """
    player_id = current_player.id
    player_resp = _player_to_response(current_player)

    registrations: List[PlayerRegistrationItem] = []
    upcoming_matches: List[PlayerUpcomingMatchItem] = []
    entry_ids_set = set()
    entry_to_meta: Dict[str, Dict[str, Any]] = {}

    try:
        stmt = (
            select(Entry)
            .options(
                selectinload(Entry.tournament),
                selectinload(Entry.category),
                selectinload(Entry.payment),
            )
            .where(
                or_(
                    Entry.player1_id == player_id,
                    Entry.player2_id == player_id,
                )
            )
            .order_by(Entry.created_at.desc())
        )
        entry_rows = (await db.execute(stmt)).scalars().all()

        for entry_row in entry_rows:
            tourney_row = entry_row.tournament
            cat_row = entry_row.category
            pay_row = entry_row.payment
            if not tourney_row or not cat_row:
                continue

            entry_status = entry_row.status or "REGISTERED"
            payment_status = (
                "APPROVED"
                if entry_status == "CONFIRMED"
                else (entry_row.payment_status or "PAYMENT_DONE")
            )
            mapped_verif_status = (
                "APPROVED"
                if payment_status == "APPROVED"
                else ("REJECTED" if payment_status == "PAYMENT_PENDING" else "PENDING")
            )
            entry_fee_val = float(
                entry_row.entry_fee
                or (cat_row.entry_fee if cat_row and cat_row.entry_fee is not None else 0)
            )
            partner_confirmed_val = (
                True
                if entry_row.partner_confirmed is None
                else bool(entry_row.partner_confirmed)
            )
            rejection_comment_val = entry_row.rejection_comment
            utr_number_val = pay_row.utr_number if pay_row else None
            raw_upis = getattr(tourney_row, "upi_ids", None)
            tourney_upis = (
                [str(u).strip() for u in raw_upis if isinstance(u, str) and u.strip()]
                if isinstance(raw_upis, list)
                else []
            )
            primary_upi = tourney_upis[0] if tourney_upis else None

            eid_str = str(entry_row.id)
            entry_ids_set.add(entry_row.id)
            entry_to_meta[eid_str] = {
                "tournament_slug": tourney_row.slug,
                "tournament_title": tourney_row.title,
                "category_code": cat_row.code,
                "category_name": cat_row.name,
                "partner_name": entry_row.player2_name,
            }
            registrations.append(
                PlayerRegistrationItem(
                    entry_id=entry_row.id,
                    tournament_id=tourney_row.id,
                    tournament_slug=tourney_row.slug,
                    tournament_title=tourney_row.title,
                    tournament_venue=tourney_row.venue,
                    tournament_start_date=str(tourney_row.start_date)
                    if getattr(tourney_row, "start_date", None)
                    else None,
                    tournament_upi_ids=tourney_upis,
                    primary_upi_id=primary_upi,
                    category_id=cat_row.id,
                    category_code=cat_row.code,
                    category_name=cat_row.name,
                    event_type=cat_row.event_type,
                    entry_fee=entry_fee_val,
                    entry_status=entry_status,
                    partner_confirmed=partner_confirmed_val,
                    player2_id=entry_row.player2_id,
                    player2_name=entry_row.player2_name,
                    player2_phone=getattr(entry_row, "player2_phone", None),
                    player2_dob=str(entry_row.player2_dob) if entry_row.player2_dob else None,
                    player1_dob=str(entry_row.player1_dob) if entry_row.player1_dob else None,
                    tournament_age_cutoff_date=str(tourney_row.age_cutoff_date)
                    if getattr(tourney_row, "age_cutoff_date", None)
                    else None,
                    min_individual_age=cat_row.min_individual_age
                    if getattr(cat_row, "min_individual_age", None) is not None
                    else 0,
                    max_individual_age=getattr(cat_row, "max_individual_age", None),
                    min_combined_age=getattr(cat_row, "min_combined_age", None),
                    club_or_pool_group=entry_row.club_or_pool_group,
                    seed_rank=entry_row.seed_rank,
                    payment_id=pay_row.id if pay_row else entry_row.payment_id,
                    utr_number=utr_number_val,
                    verification_status=mapped_verif_status,
                    payment_status=payment_status,
                    rejection_comment=rejection_comment_val,
                    screenshot_url=pay_row.screenshot_url if pay_row else None,
                    expected_amount=float(pay_row.expected_amount)
                    if pay_row and pay_row.expected_amount is not None
                    else entry_fee_val,
                    created_at=entry_row.created_at.isoformat() if entry_row.created_at else None,
                )
            )

        if entry_ids_set:
            entry_ids_list = list(entry_ids_set)
            m_stmt = (
                select(DrawMatch, Category, Tournament)
                .join(Category, DrawMatch.category_id == Category.id)
                .join(Tournament, Category.tournament_id == Tournament.id)
                .options(
                    selectinload(DrawMatch.slot_a_entry),
                    selectinload(DrawMatch.slot_b_entry),
                )
                .where(
                    or_(
                        DrawMatch.slot_a_entry_id.in_(entry_ids_list),
                        DrawMatch.slot_b_entry_id.in_(entry_ids_list),
                    )
                )
                .order_by(DrawMatch.round_number.asc(), DrawMatch.match_number.asc())
            )
            m_rows = (await db.execute(m_stmt)).all()
            for m_row, cat_row, tourney_row in m_rows:
                is_slot_a = m_row.slot_a_entry_id in entry_ids_set
                my_entry_id = m_row.slot_a_entry_id if is_slot_a else m_row.slot_b_entry_id
                opp_entry = m_row.slot_b_entry if is_slot_a else m_row.slot_a_entry
                opp_name = "BYE" if m_row.is_bye else (opp_entry.display_name if opp_entry else "TBD")

                meta = entry_to_meta.get(str(my_entry_id), {})
                upcoming_matches.append(
                    PlayerUpcomingMatchItem(
                        match_id=m_row.id,
                        tournament_slug=tourney_row.slug,
                        tournament_title=tourney_row.title,
                        category_id=cat_row.id,
                        category_code=cat_row.code,
                        category_name=cat_row.name,
                        round_number=m_row.round_number,
                        match_number=m_row.match_number,
                        court_number=m_row.court_number,
                        status=m_row.status or "SCHEDULED",
                        score_text=m_row.score_text,
                        opponent_name=opp_name,
                        partner_name=meta.get("partner_name"),
                        is_bye=bool(m_row.is_bye),
                    )
                )

        return PlayerMeDashboardResponse(
            player=player_resp,
            registrations=registrations,
            entries=registrations,
            upcoming_matches=upcoming_matches,
        )
    except HTTPException:
        await db.rollback()
        raise
    except Exception as e:
        await db.rollback()
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=str(e),
        )


@router.patch("/me", response_model=PlayerResponse)
async def update_my_player_profile(
    payload: PlayerUpdate,
    current_player: Player = Depends(get_current_player),
    db: AsyncSession = Depends(get_db),
):
    """Allows the logged-in player to update their profile in PostgreSQL."""
    res = await db.execute(select(Player).where(Player.id == current_player.id))
    db_player = res.scalar_one_or_none()
    if not db_player:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Player not found.")

    new_phone = _normalize_phone(payload.phone) if payload.phone else None
    if new_phone and _normalize_phone(db_player.phone) != new_phone:
        dup_stmt = select(Player).where(
            func.replace(func.replace(Player.phone, " ", ""), "-", "") == new_phone,
            Player.id != db_player.id,
        )
        if (await db.execute(dup_stmt)).scalars().first():
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="This phone number is already associated with another player account.",
            )
        db_player.phone = new_phone

    if payload.full_name is not None:
        db_player.full_name = payload.full_name.strip()
    if payload.dob is not None:
        db_player.dob = payload.dob
    if payload.gender is not None:
        db_player.gender = payload.gender.strip().upper()
    if payload.state is not None:
        db_player.state = payload.state.strip()
    if payload.city is not None:
        db_player.city = payload.city.strip()
    if payload.club_name is not None:
        db_player.club_name = payload.club_name.strip() or None

    try:
        await db.commit()
        await db.refresh(db_player)
    except IntegrityError:
        await db.rollback()
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Failed to update profile due to duplicate phone or email.",
        )

    return _player_to_response(db_player)


@router.get("", response_model=PlayerDirectoryResponse)
async def list_players_directory(
    state: Optional[str] = Query(None, description="Filter players by State"),
    city: Optional[str] = Query(None, description="Filter players by City"),
    search: Optional[str] = Query(None, description="Search by player name or club"),
    db: AsyncSession = Depends(get_db),
):
    """
    Public & Admin Players Directory segregated by State and City from PostgreSQL.
    Returns empty list and 0 total when the players table has no matching records.
    """
    clean_state = state.strip() if state and state.strip() and state.strip().lower() != "all" else None
    clean_city = city.strip() if city and city.strip() and city.strip().lower() != "all" else None
    clean_search = search.strip() if search and search.strip() else None

    stmt = select(Player)
    if clean_state:
        stmt = stmt.where(func.lower(Player.state) == clean_state.lower())
    if clean_city:
        stmt = stmt.where(func.lower(Player.city) == clean_city.lower())
    if clean_search:
        pattern = f"%{clean_search}%"
        stmt = stmt.where(
            or_(
                Player.full_name.ilike(pattern),
                Player.club_name.ilike(pattern),
                Player.city.ilike(pattern),
                Player.state.ilike(pattern),
            )
        )
    stmt = stmt.order_by(Player.state.asc(), Player.city.asc(), Player.full_name.asc())
    db_players = (await db.execute(stmt)).scalars().all()

    state_stmt = select(Player.state, func.count(Player.id)).group_by(Player.state).order_by(func.count(Player.id).desc())
    state_rows = (await db.execute(state_stmt)).all()
    state_counts = [StateCountItem(state=s, count=c) for s, c in state_rows]

    city_stmt = (
        select(Player.state, Player.city, func.count(Player.id))
        .group_by(Player.state, Player.city)
        .order_by(func.count(Player.id).desc())
    )
    if clean_state:
        city_stmt = city_stmt.where(func.lower(Player.state) == clean_state.lower())
    city_rows = (await db.execute(city_stmt)).all()
    city_counts = [CityCountItem(state=s, city=ct, count=cnt) for s, ct, cnt in city_rows]

    return PlayerDirectoryResponse(
        players=[_player_to_response(p) for p in db_players],
        total=len(db_players),
        state_counts=state_counts,
        city_counts=city_counts,
    )
