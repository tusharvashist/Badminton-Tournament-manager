import os
import json
import uuid
import csv
import io
import logging
from datetime import date, datetime, timezone, timedelta
from decimal import Decimal
from typing import List, Optional, Dict, Any

from fastapi import (
    APIRouter,
    Depends,
    HTTPException,
    Query,
    Request,
    UploadFile,
    File,
    Form,
    status
)
from fastapi.responses import Response
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select, func, and_, or_
from sqlalchemy.orm import selectinload
from sqlalchemy.exc import IntegrityError

from app.core.database import get_db
from app.core.security import get_current_user, decode_access_token
from app.api.deps import (
    get_current_organizer,
    get_owned_tournament,
    get_owned_tournament_by_id,
    get_optional_current_player
)
from app.models.organizer import Organizer
from app.models.player import Player
from app.models.tournament import Tournament, Category, TournamentStatus, TournamentFormat
from app.models.payment import PaymentSubmission, PaymentVerificationStatus
from app.models.entry import Entry, EntryPaymentStatus, EntryStatus
from app.schemas.tournament import (
    TournamentCreate,
    TournamentCloneRequest,
    TournamentStatusUpdate,
    TournamentUpdate,
    TournamentResponse,
    TournamentDetailResponse,
    CategoryResponse,
    TournamentRegistrationRequest,
    TournamentRegistrationResponse,
    RegisteredCategoryInfo
)
from app.services.upi_service import generate_upi_payment_link, generate_upi_qr_data_uri
from app.services.age_validator import (
    calculate_age_on_cutoff,
    validate_category_eligibility,
    calculate_prize_tier_status
)
from app.services.storage import compress_and_upload_receipt
from app.services.partner_service import (
    extract_partner_fields,
    validate_required_partner_fields,
    resolve_or_create_partner_player,
)
from app.core.rate_limit import register_rate_limiter

router = APIRouter(prefix="/tournaments", tags=["Tournaments & Storefront"])
admin_router = APIRouter(prefix="/admin/tournaments", tags=["Tournament Administration"])
logger = logging.getLogger(__name__)

# Category presets for self-service tournament creation
OPEN_JUNIOR_SENIOR_CATEGORIES = [
    {"code": "BS_U13", "name": "Boys Singles Under 13", "event_type": "SINGLES", "gender_rule": "MALE", "min_individual_age": 0, "min_combined_age": None, "entry_fee": 1000.0, "draw_size": 32},
    {"code": "GS_U13", "name": "Girls Singles Under 13", "event_type": "SINGLES", "gender_rule": "FEMALE", "min_individual_age": 0, "min_combined_age": None, "entry_fee": 1000.0, "draw_size": 16},
    {"code": "BS_U15", "name": "Boys Singles Under 15", "event_type": "SINGLES", "gender_rule": "MALE", "min_individual_age": 0, "min_combined_age": None, "entry_fee": 1000.0, "draw_size": 32},
    {"code": "GS_U15", "name": "Girls Singles Under 15", "event_type": "SINGLES", "gender_rule": "FEMALE", "min_individual_age": 0, "min_combined_age": None, "entry_fee": 1000.0, "draw_size": 16},
    {"code": "BS_U17", "name": "Boys Singles Under 17", "event_type": "SINGLES", "gender_rule": "MALE", "min_individual_age": 0, "min_combined_age": None, "entry_fee": 1000.0, "draw_size": 32},
    {"code": "GS_U17", "name": "Girls Singles Under 17", "event_type": "SINGLES", "gender_rule": "FEMALE", "min_individual_age": 0, "min_combined_age": None, "entry_fee": 1000.0, "draw_size": 16},
    {"code": "BS_U19", "name": "Boys Singles Under 19", "event_type": "SINGLES", "gender_rule": "MALE", "min_individual_age": 0, "min_combined_age": None, "entry_fee": 1000.0, "draw_size": 32},
    {"code": "GS_U19", "name": "Girls Singles Under 19", "event_type": "SINGLES", "gender_rule": "FEMALE", "min_individual_age": 0, "min_combined_age": None, "entry_fee": 1000.0, "draw_size": 16},
    {"code": "BD_U15", "name": "Boys Doubles Under 15", "event_type": "DOUBLES", "gender_rule": "MALE", "min_individual_age": 0, "min_combined_age": None, "entry_fee": 1800.0, "draw_size": 16},
    {"code": "GD_U15", "name": "Girls Doubles Under 15", "event_type": "DOUBLES", "gender_rule": "FEMALE", "min_individual_age": 0, "min_combined_age": None, "entry_fee": 1800.0, "draw_size": 16},
    {"code": "BD_U17", "name": "Boys Doubles Under 17", "event_type": "DOUBLES", "gender_rule": "MALE", "min_individual_age": 0, "min_combined_age": None, "entry_fee": 1800.0, "draw_size": 16},
    {"code": "BD_U19", "name": "Boys Doubles Under 19", "event_type": "DOUBLES", "gender_rule": "MALE", "min_individual_age": 0, "min_combined_age": None, "entry_fee": 1800.0, "draw_size": 16},
    {"code": "MS_OPEN", "name": "Men's Singles Open", "event_type": "SINGLES", "gender_rule": "MALE", "min_individual_age": 0, "min_combined_age": None, "entry_fee": 1500.0, "draw_size": 64},
    {"code": "WS_OPEN", "name": "Women's Singles Open", "event_type": "SINGLES", "gender_rule": "FEMALE", "min_individual_age": 0, "min_combined_age": None, "entry_fee": 1500.0, "draw_size": 32},
    {"code": "MD_OPEN", "name": "Men's Doubles Open", "event_type": "DOUBLES", "gender_rule": "MALE", "min_individual_age": 0, "min_combined_age": None, "entry_fee": 3000.0, "draw_size": 64},
    {"code": "WD_OPEN", "name": "Women's Doubles Open", "event_type": "DOUBLES", "gender_rule": "FEMALE", "min_individual_age": 0, "min_combined_age": None, "entry_fee": 3000.0, "draw_size": 32},
    {"code": "XD_OPEN", "name": "Mixed Doubles Open", "event_type": "MIXED_DOUBLES", "gender_rule": "MIXED", "min_individual_age": 0, "min_combined_age": None, "entry_fee": 3000.0, "draw_size": 32},
]

UPLOADS_DIR = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", "..", "..", "uploads"))
os.makedirs(UPLOADS_DIR, exist_ok=True)


def is_mixed_category(cat: Category) -> bool:
    """Helper to determine if a category is a mixed event."""
    return (
        cat.event_type == "MIXED_DOUBLES"
        or cat.gender_rule == "MIXED"
        or cat.code.startswith("XD")
    )


# ---------------------------------------------------------------------------
# GET /tournaments
# ---------------------------------------------------------------------------
@router.get("", response_model=List[TournamentResponse])
async def list_tournaments(
    status_filter: Optional[str] = Query(None, alias="status"),
    city: Optional[str] = Query(None, alias="city"),
    search: Optional[str] = Query(None, alias="search"),
    db: AsyncSession = Depends(get_db)
):
    filter_val = status_filter if isinstance(status_filter, str) and status_filter.strip() else None
    stmt = (
        select(Tournament)
        .options(selectinload(Tournament.categories))
        .order_by(Tournament.start_date.asc())
    )
    if filter_val:
        stmt = stmt.where(Tournament.status == filter_val)

    if isinstance(city, str) and city.strip().lower() != "all":
        c_clean = city.strip().lower()
        stmt = stmt.where(
            or_(
                func.lower(Tournament.city) == c_clean,
                func.lower(Tournament.city).contains(c_clean),
                func.lower(Tournament.venue).contains(c_clean),
                func.lower(Tournament.venue_name).contains(c_clean),
                func.lower(Tournament.venue_address).contains(c_clean),
                func.lower(Tournament.title).contains(c_clean)
            )
        )

    if isinstance(search, str) and search.strip():
        s = search.strip().lower()
        stmt = stmt.where(
            or_(
                func.lower(Tournament.title).contains(s),
                func.lower(Tournament.venue).contains(s),
                func.lower(Tournament.slug).contains(s),
            )
        )

    result = await db.execute(stmt)
    return list(result.scalars().all())


# ---------------------------------------------------------------------------
# GET /admin/tournaments - List Authenticated Organizer's Tournaments
# ---------------------------------------------------------------------------
@admin_router.get("", response_model=List[TournamentResponse])
async def list_organizer_tournaments(
    current_organizer: Organizer = Depends(get_current_organizer),
    db: AsyncSession = Depends(get_db)
):
    """
    List tournaments owned strictly by the authenticated organizer.
    Guarantees strict multi-tenant isolation so an organizer never sees another organizer's tournaments.
    """
    stmt = (
        select(Tournament)
        .options(selectinload(Tournament.categories))
        .where(Tournament.organizer_id == current_organizer.id)
        .order_by(Tournament.start_date.desc())
    )
    res = await db.execute(stmt)
    return [TournamentResponse.model_validate(row) for row in res.scalars().all()]


# ---------------------------------------------------------------------------
# POST /admin/tournaments - Create New Tournament
# ---------------------------------------------------------------------------
@admin_router.post("", response_model=TournamentResponse, status_code=status.HTTP_201_CREATED)
@router.post("", response_model=TournamentResponse, status_code=status.HTTP_201_CREATED)
async def create_tournament(
    payload: TournamentCreate,
    current_organizer: Organizer = Depends(get_current_organizer),
    db: AsyncSession = Depends(get_db)
):
    """
    Organizer Self-Service: Create a new tournament with custom slug, dates, venue,
    age cutoff date, multiple UPI IDs, and custom or preset categories.
    Always binds the newly created tournament to current_organizer.id.
    """
    user_id = current_organizer.id

    # Verify slug uniqueness
    check_stmt = select(Tournament).where(Tournament.slug == payload.slug)
    existing = (await db.execute(check_stmt)).scalar_one_or_none()
    if existing:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Tournament with slug '{payload.slug}' already exists."
        )

    venue_val = payload.venue
    if not venue_val:
        if payload.venue_name and payload.venue_address:
            venue_val = f"{payload.venue_name}, {payload.venue_address}"
        else:
            venue_val = payload.venue_name or payload.venue_address or "TBD"

    gmaps_url = payload.google_maps_url
    if not gmaps_url and payload.latitude is not None and payload.longitude is not None:
        gmaps_url = f"https://www.google.com/maps/search/?api=1&query={payload.latitude},{payload.longitude}"

    tourney_id = uuid.uuid4()
    now_utc = datetime.now(timezone.utc)
    city_val = payload.city or ""
    venue_name_val = payload.venue_name or ""
    venue_addr_val = payload.venue_address or ""
    status_val = payload.status or "OPEN"
    format_val = (getattr(payload, "format", None) or TournamentFormat.KNOCKOUT.value).strip().upper()
    if format_val not in {TournamentFormat.KNOCKOUT.value, TournamentFormat.LEAGUE.value}:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Invalid tournament format '{payload.format}'. Must be KNOCKOUT or LEAGUE.",
        )

    league_mode_val: Optional[str] = None
    pool_size_val: Optional[int] = None
    if format_val == TournamentFormat.LEAGUE.value:
        raw_mode = (getattr(payload, "league_mode", None) or "AGE_CATEGORIES").strip().upper()
        if raw_mode not in {"AGE_CATEGORIES", "POOL_TEAMS"}:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=f"Invalid league_mode '{payload.league_mode}'. Must be AGE_CATEGORIES or POOL_TEAMS.",
            )
        league_mode_val = raw_mode
        if league_mode_val == "POOL_TEAMS":
            raw_ps = getattr(payload, "pool_size", None)
            pool_size_val = int(raw_ps) if raw_ps is not None else 6
            if pool_size_val not in {6, 7, 8}:
                raise HTTPException(
                    status_code=status.HTTP_400_BAD_REQUEST,
                    detail="pool_size must be 6, 7, or 8 for 3-Pool Team Draft league mode.",
                )

    cat_dicts: List[Dict[str, Any]] = []
    if format_val == TournamentFormat.LEAGUE.value and league_mode_val == "POOL_TEAMS" and not (payload.categories and len(payload.categories) > 0):
        cat_dicts = []
    elif payload.categories and len(payload.categories) > 0:
        for c in payload.categories:
            min_age_val = 0 if c.min_individual_age is None else c.min_individual_age
            if c.max_individual_age is not None and c.max_individual_age < min_age_val:
                raise HTTPException(
                    status_code=status.HTTP_400_BAD_REQUEST,
                    detail=f"Category '{c.code}' max_individual_age ({c.max_individual_age}) cannot be less than min_individual_age ({min_age_val}).",
                )
            cat_dicts.append({
                "id": uuid.uuid4(),
                "tournament_id": tourney_id,
                "code": c.code,
                "name": c.name,
                "event_type": c.event_type,
                "gender_rule": c.gender_rule,
                "min_individual_age": min_age_val,
                "max_individual_age": c.max_individual_age,
                "min_combined_age": c.min_combined_age,
                "entry_fee": c.entry_fee,
                "draw_size": c.draw_size,
                "min_entries_required": getattr(c, "min_entries_required", 4) or 4,
                "prize_tiers": c.prize_tiers,
            })
    elif payload.preset_template == "OPEN_JUNIOR_SENIOR":
        for c_def in OPEN_JUNIOR_SENIOR_CATEGORIES:
            fee = float(c_def["entry_fee"])
            p_tiers = {
                "8-15": {"1st": int(fee * 2.5), "2nd": int(fee * 1.5)},
                "16+": {"1st": int(fee * 4.0), "2nd": int(fee * 2.5)}
            }
            cat_dicts.append({
                "id": uuid.uuid4(),
                "tournament_id": tourney_id,
                "code": c_def["code"],
                "name": c_def["name"],
                "event_type": c_def["event_type"],
                "gender_rule": c_def["gender_rule"],
                "min_individual_age": c_def["min_individual_age"],
                "max_individual_age": c_def.get("max_individual_age"),
                "min_combined_age": c_def["min_combined_age"],
                "entry_fee": Decimal(str(c_def["entry_fee"])),
                "draw_size": c_def["draw_size"],
                "min_entries_required": 4,
                "prize_tiers": p_tiers,
            })
    else:  # Default to VETERANS_37 preset
        from seed import CATEGORIES_37, generate_prize_tiers
        for c_def in CATEGORIES_37:
            cat_dicts.append({
                "id": uuid.uuid4(),
                "tournament_id": tourney_id,
                "code": c_def["code"],
                "name": c_def["name"],
                "event_type": c_def["event_type"],
                "gender_rule": c_def["gender_rule"],
                "min_individual_age": c_def["min_individual_age"],
                "max_individual_age": c_def.get("max_individual_age"),
                "min_combined_age": c_def["min_combined_age"],
                "entry_fee": Decimal(str(c_def["entry_fee"])),
                "draw_size": c_def["draw_size"],
                "min_entries_required": 4,
                "prize_tiers": generate_prize_tiers(c_def["entry_fee"]),
            })

    # Build pure scalar response BEFORE committing/closing session
    cat_resps = [
        CategoryResponse(
            id=cd["id"],
            tournament_id=tourney_id,
            code=cd["code"],
            name=cd["name"],
            event_type=cd["event_type"],
            gender_rule=cd["gender_rule"],
            min_individual_age=cd["min_individual_age"],
            max_individual_age=cd.get("max_individual_age"),
            min_combined_age=cd["min_combined_age"],
            entry_fee=cd["entry_fee"],
            draw_size=cd["draw_size"],
            min_entries_required=cd.get("min_entries_required", 4),
            prize_tiers=cd["prize_tiers"],
            entry_count=0,
        )
        for cd in cat_dicts
    ]

    response_obj = TournamentResponse(
        id=tourney_id,
        organizer_id=user_id,
        slug=payload.slug,
        title=payload.title,
        venue=venue_val,
        city=city_val,
        venue_name=venue_name_val,
        venue_address=venue_addr_val,
        latitude=payload.latitude,
        longitude=payload.longitude,
        google_maps_url=gmaps_url,
        start_date=payload.start_date,
        end_date=payload.end_date,
        registration_deadline=payload.registration_deadline,
        age_cutoff_date=payload.age_cutoff_date,
        upi_ids=payload.upi_ids,
        max_non_mixed_events=payload.max_non_mixed_events,
        max_mixed_events=payload.max_mixed_events,
        format=format_val,
        league_mode=league_mode_val,
        pool_size=pool_size_val,
        status=status_val,
        created_at=now_utc,
        categories=cat_resps,
    )

    new_tourney = Tournament(
        id=tourney_id,
        organizer_id=user_id,
        slug=payload.slug,
        title=payload.title,
        venue=venue_val,
        city=city_val,
        venue_name=venue_name_val,
        venue_address=venue_addr_val,
        latitude=payload.latitude,
        longitude=payload.longitude,
        google_maps_url=gmaps_url,
        start_date=payload.start_date,
        end_date=payload.end_date,
        registration_deadline=payload.registration_deadline,
        age_cutoff_date=payload.age_cutoff_date,
        upi_ids=payload.upi_ids,
        max_non_mixed_events=payload.max_non_mixed_events,
        max_mixed_events=payload.max_mixed_events,
        format=format_val,
        league_mode=league_mode_val,
        pool_size=pool_size_val,
        status=status_val,
        created_at=now_utc,
    )
    cats_to_create = [
        Category(
            id=cd["id"],
            tournament_id=tourney_id,
            code=cd["code"],
            name=cd["name"],
            event_type=cd["event_type"],
            gender_rule=cd["gender_rule"],
            min_individual_age=cd["min_individual_age"],
            max_individual_age=cd.get("max_individual_age"),
            min_combined_age=cd["min_combined_age"],
            entry_fee=cd["entry_fee"],
            draw_size=cd["draw_size"],
            min_entries_required=cd.get("min_entries_required", 4),
            prize_tiers=cd["prize_tiers"],
        )
        for cd in cat_dicts
    ]

    try:
        db.add(new_tourney)
        for c in cats_to_create:
            db.add(c)
        await db.flush()
        await db.commit()
    except IntegrityError as ie:
        logger.warning(f"IntegrityError during create_tournament: {ie}")
        try:
            await db.rollback()
        except Exception:
            pass
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail=f"Tournament creation conflict: slug '{payload.slug}' or category code already exists."
        )
    except Exception as e:
        logger.error(f"Database error during create_tournament: {e}", exc_info=True)
        await db.rollback()
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Failed to create tournament: {e}"
        )

    return response_obj


# ---------------------------------------------------------------------------
# POST /admin/tournaments/{slug}/clone - Clone Past Tournament
# ---------------------------------------------------------------------------
@admin_router.post("/{slug}/clone", response_model=TournamentResponse, status_code=status.HTTP_201_CREATED)
@router.post("/{slug}/clone", response_model=TournamentResponse, status_code=status.HTTP_201_CREATED)
async def clone_tournament(
    slug: str,
    payload: TournamentCloneRequest,
    source: Tournament = Depends(get_owned_tournament),
    current_organizer: Organizer = Depends(get_current_organizer),
    db: AsyncSession = Depends(get_db)
):
    """
    1-Click Tournament Cloner:
    Duplicates past tournament (all age categories, entry fees, prize brackets, rules)
    into a brand new tournament event.
    Enforces strict authorization: only the tournament organizer can clone their event.
    """
    user_id = current_organizer.id

    # 3. Check new slug uniqueness
    check_stmt = select(Tournament).where(Tournament.slug == payload.new_slug)
    existing = (await db.execute(check_stmt)).scalar_one_or_none()
    if existing:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Tournament with slug '{payload.new_slug}' already exists."
        )

    # 4. Create cloned tournament from plain scalars BEFORE commit
    cloned_id = uuid.uuid4()
    now_utc = datetime.now(timezone.utc)
    cloned_city = (payload.city if payload.city is not None else getattr(source, "city", "")) or ""
    cloned_venue_name = (payload.venue_name if payload.venue_name is not None else getattr(source, "venue_name", "")) or ""
    cloned_venue_addr = (payload.venue_address if payload.venue_address is not None else getattr(source, "venue_address", "")) or ""
    cloned_lat = payload.latitude if payload.latitude is not None else getattr(source, "latitude", None)
    cloned_lon = payload.longitude if payload.longitude is not None else getattr(source, "longitude", None)
    cloned_gmaps = payload.google_maps_url if payload.google_maps_url is not None else getattr(source, "google_maps_url", None)
    if not cloned_gmaps and cloned_lat is not None and cloned_lon is not None:
        cloned_gmaps = f"https://www.google.com/maps/search/?api=1&query={cloned_lat},{cloned_lon}"

    cloned_venue = payload.venue or source.venue
    cloned_start = payload.start_date or (source.start_date + timedelta(days=365))
    cloned_end = payload.end_date or (source.end_date + timedelta(days=365))
    cloned_deadline = payload.registration_deadline or (source.registration_deadline + timedelta(days=365))
    cloned_cutoff = payload.age_cutoff_date or (source.age_cutoff_date + timedelta(days=365))
    cloned_upis = payload.upi_ids or list(source.upi_ids or [])
    cloned_max_non_mixed = source.max_non_mixed_events
    cloned_max_mixed = source.max_mixed_events
    cloned_format = getattr(source, "format", None) or TournamentFormat.KNOCKOUT.value

    # 5. Clone all categories into plain dicts first
    source_categories = getattr(source, "categories", [])
    cat_dicts: List[Dict[str, Any]] = []
    if not source_categories:
        from seed import CATEGORIES_37, generate_prize_tiers
        for c_def in CATEGORIES_37:
            cat_dicts.append({
                "id": uuid.uuid4(),
                "tournament_id": cloned_id,
                "code": c_def["code"],
                "name": c_def["name"],
                "event_type": c_def["event_type"],
                "gender_rule": c_def["gender_rule"],
                "min_individual_age": c_def["min_individual_age"],
                "max_individual_age": c_def.get("max_individual_age"),
                "min_combined_age": c_def["min_combined_age"],
                "entry_fee": Decimal(str(c_def["entry_fee"])),
                "draw_size": c_def["draw_size"],
                "min_entries_required": 4,
                "prize_tiers": generate_prize_tiers(c_def["entry_fee"]),
            })
    else:
        for c in source_categories:
            cat_dicts.append({
                "id": uuid.uuid4(),
                "tournament_id": cloned_id,
                "code": c.code,
                "name": c.name,
                "event_type": c.event_type,
                "gender_rule": c.gender_rule,
                "min_individual_age": c.min_individual_age if c.min_individual_age is not None else 0,
                "max_individual_age": getattr(c, "max_individual_age", None),
                "min_combined_age": c.min_combined_age,
                "entry_fee": c.entry_fee,
                "draw_size": c.draw_size,
                "min_entries_required": getattr(c, "min_entries_required", 4) or 4,
                "prize_tiers": c.prize_tiers,
            })

    cat_resps = [
        CategoryResponse(
            id=cd["id"],
            tournament_id=cloned_id,
            code=cd["code"],
            name=cd["name"],
            event_type=cd["event_type"],
            gender_rule=cd["gender_rule"],
            min_individual_age=cd["min_individual_age"],
            max_individual_age=cd.get("max_individual_age"),
            min_combined_age=cd["min_combined_age"],
            entry_fee=cd["entry_fee"],
            draw_size=cd["draw_size"],
            min_entries_required=cd.get("min_entries_required", 4),
            prize_tiers=cd["prize_tiers"],
            entry_count=0,
        )
        for cd in cat_dicts
    ]

    response_obj = TournamentResponse(
        id=cloned_id,
        organizer_id=user_id,
        slug=payload.new_slug,
        title=payload.new_title,
        venue=cloned_venue,
        city=cloned_city,
        venue_name=cloned_venue_name,
        venue_address=cloned_venue_addr,
        latitude=cloned_lat,
        longitude=cloned_lon,
        google_maps_url=cloned_gmaps,
        start_date=cloned_start,
        end_date=cloned_end,
        registration_deadline=cloned_deadline,
        age_cutoff_date=cloned_cutoff,
        upi_ids=cloned_upis,
        max_non_mixed_events=cloned_max_non_mixed,
        max_mixed_events=cloned_max_mixed,
        format=cloned_format,
        status="OPEN",
        created_at=now_utc,
        categories=cat_resps,
    )

    cloned_tourney = Tournament(
        id=cloned_id,
        organizer_id=user_id,
        slug=payload.new_slug,
        title=payload.new_title,
        venue=cloned_venue,
        city=cloned_city,
        venue_name=cloned_venue_name,
        venue_address=cloned_venue_addr,
        latitude=cloned_lat,
        longitude=cloned_lon,
        google_maps_url=cloned_gmaps,
        start_date=cloned_start,
        end_date=cloned_end,
        registration_deadline=cloned_deadline,
        age_cutoff_date=cloned_cutoff,
        upi_ids=cloned_upis,
        max_non_mixed_events=cloned_max_non_mixed,
        max_mixed_events=cloned_max_mixed,
        format=cloned_format,
        status="OPEN",
        created_at=now_utc,
    )
    cloned_cats = [
        Category(
            id=cd["id"],
            tournament_id=cloned_id,
            code=cd["code"],
            name=cd["name"],
            event_type=cd["event_type"],
            gender_rule=cd["gender_rule"],
            min_individual_age=cd["min_individual_age"],
            max_individual_age=cd.get("max_individual_age"),
            min_combined_age=cd["min_combined_age"],
            entry_fee=cd["entry_fee"],
            draw_size=cd["draw_size"],
            min_entries_required=cd.get("min_entries_required", 4),
            prize_tiers=cd["prize_tiers"],
        )
        for cd in cat_dicts
    ]

    try:
        db.add(cloned_tourney)
        for c in cloned_cats:
            db.add(c)
        await db.flush()
        await db.commit()
    except IntegrityError as ie:
        logger.warning(f"IntegrityError during clone_tournament: {ie}")
        try:
            await db.rollback()
        except Exception:
            pass
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail=f"Tournament cloning conflict: slug '{payload.new_slug}' already exists."
        )
    except Exception as e:
        logger.error(f"Database error during clone_tournament: {e}", exc_info=True)
        await db.rollback()
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Failed to clone tournament: {e}"
        )

    return response_obj


@admin_router.patch("/{slug}/status")
@router.patch("/{slug}/status")
async def update_tournament_status(
    slug: str,
    payload: TournamentStatusUpdate,
    tournament: Tournament = Depends(get_owned_tournament),
    db: AsyncSession = Depends(get_db),
):
    """Allow the owning organizer to toggle tournament status (OPEN, DRAWS_LIVE, CLOSED, COMPLETED)."""
    allowed = {s.value for s in TournamentStatus}
    clean_status = (payload.status or "").strip().upper()
    if clean_status not in allowed:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Invalid tournament status '{payload.status}'. Must be one of: {', '.join(sorted(allowed))}.",
        )
    tournament.status = clean_status
    await db.commit()
    return {
        "id": str(tournament.id),
        "slug": tournament.slug,
        "title": tournament.title,
        "status": tournament.status,
    }


@admin_router.patch("/{tournament_id}", response_model=TournamentResponse)
async def update_tournament(
    tournament_id: str,
    payload: TournamentUpdate,
    current_organizer: Organizer = Depends(get_current_organizer),
    current_user: dict = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """
    Allow the owning organizer (or super admin) to update tournament settings,
    including title, venue, dates, registration deadline, age cutoff, UPI IDs,
    event limits, format, and status.
    Accepts either Tournament UUID or slug in the path.
    """
    parsed_id: Optional[uuid.UUID] = None
    try:
        parsed_id = uuid.UUID(str(tournament_id))
    except (ValueError, TypeError):
        parsed_id = None

    stmt = select(Tournament).options(selectinload(Tournament.categories))
    if parsed_id is not None:
        stmt = stmt.where(or_(Tournament.id == parsed_id, Tournament.slug == tournament_id))
    else:
        stmt = stmt.where(Tournament.slug == tournament_id)

    tournament = (await db.execute(stmt)).scalar_one_or_none()
    if not tournament:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Tournament not found.",
        )

    user_role = str(current_user.get("role") or "").strip().lower()
    is_super_admin = user_role in {"super_admin", "superadmin"}
    if not is_super_admin and str(tournament.organizer_id) != str(current_organizer.id):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="You do not have permission to edit this tournament.",
        )

    if payload.title is not None:
        clean_title = payload.title.strip()
        if not clean_title:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Tournament title cannot be empty.",
            )
        tournament.title = clean_title

    if payload.city is not None:
        tournament.city = payload.city.strip()
    if payload.venue_name is not None:
        tournament.venue_name = payload.venue_name.strip()
    if payload.venue_address is not None:
        tournament.venue_address = payload.venue_address.strip()
    if payload.latitude is not None:
        tournament.latitude = payload.latitude
    if payload.longitude is not None:
        tournament.longitude = payload.longitude
    if payload.google_maps_url is not None:
        tournament.google_maps_url = payload.google_maps_url

    if payload.venue is not None:
        clean_venue = payload.venue.strip()
        if not clean_venue:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Venue cannot be empty.",
            )
        tournament.venue = clean_venue
    elif payload.venue_name is not None or payload.venue_address is not None:
        v_name = (tournament.venue_name or "").strip()
        v_addr = (tournament.venue_address or "").strip()
        if v_name and v_addr:
            tournament.venue = f"{v_name}, {v_addr}"
        elif v_name or v_addr:
            tournament.venue = v_name or v_addr

    next_start = payload.start_date if payload.start_date is not None else tournament.start_date
    next_end = payload.end_date if payload.end_date is not None else tournament.end_date
    if next_start and next_end and next_end < next_start:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="End date cannot be earlier than start date.",
        )
    if payload.start_date is not None:
        tournament.start_date = payload.start_date
    if payload.end_date is not None:
        tournament.end_date = payload.end_date
    if payload.registration_deadline is not None:
        tournament.registration_deadline = payload.registration_deadline
    if payload.age_cutoff_date is not None:
        tournament.age_cutoff_date = payload.age_cutoff_date

    if payload.upi_ids is not None:
        clean_upis: List[str] = []
        for u in payload.upi_ids:
            if isinstance(u, str):
                stripped = u.strip()
                if stripped and stripped not in clean_upis:
                    clean_upis.append(stripped)
        if not clean_upis:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="At least one non-empty UPI ID is required.",
            )
        tournament.upi_ids = clean_upis

    if payload.max_non_mixed_events is not None:
        tournament.max_non_mixed_events = payload.max_non_mixed_events
    if payload.max_mixed_events is not None:
        tournament.max_mixed_events = payload.max_mixed_events

    if payload.format is not None:
        clean_format = payload.format.strip().upper()
        if clean_format not in {TournamentFormat.KNOCKOUT.value, TournamentFormat.LEAGUE.value}:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=f"Invalid tournament format '{payload.format}'. Must be KNOCKOUT or LEAGUE.",
            )
        tournament.format = clean_format

    if payload.league_mode is not None:
        clean_lm = payload.league_mode.strip().upper()
        if clean_lm not in {"AGE_CATEGORIES", "POOL_TEAMS"}:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="league_mode must be AGE_CATEGORIES or POOL_TEAMS.",
            )
        tournament.league_mode = clean_lm
    if payload.pool_size is not None:
        if payload.pool_size not in {6, 7, 8}:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="pool_size must be 6, 7, or 8.",
            )
        tournament.pool_size = payload.pool_size

    if payload.status is not None:
        allowed = {s.value for s in TournamentStatus}
        clean_status = payload.status.strip().upper()
        if clean_status not in allowed:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=f"Invalid tournament status '{payload.status}'. Must be one of: {', '.join(sorted(allowed))}.",
            )
        tournament.status = clean_status

    cat_resps = [
        CategoryResponse(
            id=cat.id,
            tournament_id=cat.tournament_id,
            code=cat.code,
            name=cat.name,
            event_type=cat.event_type,
            gender_rule=cat.gender_rule,
            min_individual_age=cat.min_individual_age if cat.min_individual_age is not None else 0,
            max_individual_age=getattr(cat, "max_individual_age", None),
            min_combined_age=cat.min_combined_age,
            entry_fee=cat.entry_fee,
            draw_size=cat.draw_size,
            min_entries_required=getattr(cat, "min_entries_required", 4) or 4,
            prize_tiers=cat.prize_tiers,
            entry_count=0,
        )
        for cat in (tournament.categories or [])
    ]

    response_obj = TournamentResponse(
        id=tournament.id,
        organizer_id=tournament.organizer_id,
        slug=tournament.slug,
        title=tournament.title,
        venue=tournament.venue,
        city=getattr(tournament, "city", "") or "",
        venue_name=getattr(tournament, "venue_name", "") or "",
        venue_address=getattr(tournament, "venue_address", "") or "",
        latitude=getattr(tournament, "latitude", None),
        longitude=getattr(tournament, "longitude", None),
        google_maps_url=getattr(tournament, "google_maps_url", None),
        start_date=tournament.start_date,
        end_date=tournament.end_date,
        registration_deadline=tournament.registration_deadline,
        age_cutoff_date=tournament.age_cutoff_date,
        upi_ids=list(tournament.upi_ids or []),
        max_non_mixed_events=tournament.max_non_mixed_events,
        max_mixed_events=tournament.max_mixed_events,
        format=getattr(tournament, "format", None) or TournamentFormat.KNOCKOUT.value,
        league_mode=getattr(tournament, "league_mode", None),
        pool_size=getattr(tournament, "pool_size", None),
        status=tournament.status,
        created_at=tournament.created_at,
        categories=cat_resps,
    )

    await db.commit()
    return response_obj


# ---------------------------------------------------------------------------
# GET /tournaments/{slug} - Public Storefront Data
# ---------------------------------------------------------------------------
@router.get("/{slug}", response_model=TournamentDetailResponse)
async def get_tournament_by_slug(
    slug: str,
    db: AsyncSession = Depends(get_db)
):
    """
    Public Tournament Storefront Endpoint:
    Returns full tournament details, age cutoff, UPI IDs, and all categories
    augmented with live entry counts, unlocked prize tier status, and remaining entries.
    """
    stmt = (
        select(Tournament)
        .options(selectinload(Tournament.categories))
        .where(Tournament.slug == slug)
    )

    result = await db.execute(stmt)
    tournament = result.scalar_one_or_none()

    if not tournament:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Tournament '{slug}' not found."
        )

    # Calculate live entry count and unlocked prize tiers per category from DB
    cat_entry_counts: Dict[uuid.UUID, int] = {}
    counts_stmt = (
        select(Entry.category_id, func.count(Entry.id))
        .where(
            and_(
                Entry.tournament_id == tournament.id,
                Entry.status != EntryStatus.CANCELLED.value
            )
        )
        .group_by(Entry.category_id)
    )
    counts_res = await db.execute(counts_stmt)
    for cat_id, cnt in counts_res.all():
        cat_entry_counts[cat_id] = cnt

    # Build category response items with calculated prize tiers
    categories_augmented: List[CategoryResponse] = []
    total_entries_count = 0

    for cat in tournament.categories:
        count = cat_entry_counts.get(cat.id, 0)
        total_entries_count += count
        tier_status = calculate_prize_tier_status(
            entry_count=count,
            draw_size=cat.draw_size,
            prize_tiers=cat.prize_tiers,
            entry_fee=float(cat.entry_fee)
        )
        cat_resp = CategoryResponse(
            id=cat.id,
            tournament_id=cat.tournament_id,
            code=cat.code,
            name=cat.name,
            event_type=cat.event_type,
            gender_rule=cat.gender_rule,
            min_individual_age=cat.min_individual_age if cat.min_individual_age is not None else 0,
            max_individual_age=getattr(cat, "max_individual_age", None),
            min_combined_age=cat.min_combined_age,
            entry_fee=cat.entry_fee,
            draw_size=cat.draw_size,
            min_entries_required=getattr(cat, "min_entries_required", 4) or 4,
            prize_tiers=cat.prize_tiers,
            entry_count=count,
            unlocked_prize_tier=tier_status["unlocked_label"],
            prize_summary=tier_status["prizes"],
            next_tier_remaining=tier_status["next_tier_remaining"]
        )
        categories_augmented.append(cat_resp)

    # Sort categories: Singles first, then Doubles, then Mixed Doubles
    event_order = {"SINGLES": 1, "DOUBLES": 2, "MIXED_DOUBLES": 3}
    categories_augmented.sort(key=lambda c: (event_order.get(c.event_type, 4), c.min_individual_age or 0, c.code))

    # Payments count
    payments_stmt = select(func.count(PaymentSubmission.id)).where(PaymentSubmission.tournament_id == tournament.id)
    total_payments = (await db.execute(payments_stmt)).scalar() or 0

    primary_upi = tournament.upi_ids[0] if tournament.upi_ids else "badminton@upi"
    ref_seed = f"BM-{uuid.uuid4().hex[:6].upper()}"
    upi_deep = generate_upi_payment_link(
        upi_id=primary_upi,
        payee_name=tournament.title[:30],
        amount=1500.0,
        transaction_note=f"{tournament.title[:20]} Fee",
        transaction_ref=ref_seed
    )

    resp = TournamentDetailResponse(
        id=tournament.id,
        organizer_id=tournament.organizer_id,
        slug=tournament.slug,
        title=tournament.title,
        venue=tournament.venue,
        city=getattr(tournament, "city", "") or "",
        venue_name=getattr(tournament, "venue_name", "") or "",
        venue_address=getattr(tournament, "venue_address", "") or "",
        latitude=getattr(tournament, "latitude", None),
        longitude=getattr(tournament, "longitude", None),
        google_maps_url=getattr(tournament, "google_maps_url", None),
        start_date=tournament.start_date,
        end_date=tournament.end_date,
        registration_deadline=tournament.registration_deadline,
        age_cutoff_date=tournament.age_cutoff_date,
        upi_ids=tournament.upi_ids,
        max_non_mixed_events=tournament.max_non_mixed_events,
        max_mixed_events=tournament.max_mixed_events,
        format=getattr(tournament, "format", None) or TournamentFormat.KNOCKOUT.value,
        league_mode=getattr(tournament, "league_mode", None),
        pool_size=getattr(tournament, "pool_size", None),
        status=tournament.status,
        created_at=tournament.created_at,
        categories=categories_augmented,
        total_entries=total_entries_count,
        total_payments=total_payments,
        primary_upi_id=primary_upi,
        upi_deep_link=upi_deep
    )
    return resp


# ---------------------------------------------------------------------------
# GET /tournaments/{slug}/qr-code - Dynamic UPI QR code for custom amounts
# ---------------------------------------------------------------------------
@router.get("/{slug}/qr-code")
async def get_tournament_qr_code(
    slug: str,
    amount: float = 1500.0,
    upi_id: Optional[str] = None,
    db: AsyncSession = Depends(get_db)
):
    """
    Returns a dynamic UPI payment deep link and base64 QR code image data URI
    for the specified tournament and cart amount.
    """
    tourney_stmt = select(Tournament).where(Tournament.slug == slug)
    tournament = (await db.execute(tourney_stmt)).scalar_one_or_none()

    if not tournament:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Tournament with slug '{slug}' not found."
        )

    chosen_upi = upi_id or (tournament.upi_ids[0] if tournament.upi_ids else "badminton@upi")
    ref_seed = f"BM-{uuid.uuid4().hex[:6].upper()}"
    upi_link = generate_upi_payment_link(
        upi_id=chosen_upi,
        payee_name=tournament.title[:30],
        amount=amount,
        transaction_note=f"{tournament.title[:20]} Fee",
        transaction_ref=ref_seed
    )
    qr_data_uri = generate_upi_qr_data_uri(upi_link)

    return {
        "tournament_slug": slug,
        "amount": amount,
        "upi_id": chosen_upi,
        "upi_link": upi_link,
        "qr_code_data_uri": qr_data_uri
    }


# ---------------------------------------------------------------------------
# POST /tournaments/{slug}/register - Multi-Category Storefront Checkout
# ---------------------------------------------------------------------------
@router.post(
    "/{slug}/register",
    response_model=TournamentRegistrationResponse,
    status_code=status.HTTP_201_CREATED,
    dependencies=[Depends(register_rate_limiter)]
)
async def register_for_tournament(
    slug: str,
    request: Request,
    db: AsyncSession = Depends(get_db)
):
    """
    Public Multi-Category Tournament Registration Endpoint:
    - Accepts application/json or multipart/form-data (with screenshot file upload).
    - Enforces:
        1. Exact player age calculation on age_cutoff_date.
        2. Blocks ineligible age categories (p1 < min_individual_age).
        3. Doubles/Mixed individual min age + combined team age checks.
        4. Max 3 non-mixed + 1 mixed categories per player phone (including existing entries).
        5. Strict duplicate (tournament_id, utr_number) rejection.
        6. Saves uploaded payment screenshot to /backend/uploads (served statically).
        7. Returns dynamic upi://pay deep links and registration confirmation.
    """
    # 1. Parse incoming payload (supports JSON or multipart/form-data)
    content_type = request.headers.get("content-type", "")
    uploaded_screenshot = None
    payload_data: Dict[str, Any] = {}

    if "multipart/form-data" in content_type:
        form = await request.form()
        # Form could send individual fields or a JSON string in 'data'
        if "data" in form and isinstance(form["data"], str):
            try:
                payload_data = json.loads(form["data"])
            except Exception as e:
                raise HTTPException(status_code=400, detail=f"Invalid JSON in form field 'data': {e}")
        else:
            payload_data = dict(form)
            # Parse categories if sent as string
            if "categories" in payload_data and isinstance(payload_data["categories"], str):
                try:
                    payload_data["categories"] = json.loads(payload_data["categories"])
                except Exception:
                    pass

        # Handle uploaded screenshot file
        screenshot_file = form.get("screenshot")
        if screenshot_file and hasattr(screenshot_file, "filename") and screenshot_file.filename:
            uploaded_screenshot = screenshot_file
    else:
        try:
            payload_data = await request.json()
        except Exception:
            raise HTTPException(status_code=400, detail="Invalid JSON request body.")

    # Validate against Pydantic schema
    try:
        reg_req = TournamentRegistrationRequest.model_validate(payload_data)
    except Exception as ve:
        raise HTTPException(status_code=422, detail=f"Registration validation error: {ve}")

    # 2. Lookup Tournament
    stmt = (
        select(Tournament)
        .options(selectinload(Tournament.categories))
        .where(Tournament.slug == slug)
    )
    result = await db.execute(stmt)
    tournament = result.scalar_one_or_none()

    if not tournament:
        raise HTTPException(status_code=404, detail=f"Tournament '{slug}' not found.")

    if tournament.status not in [TournamentStatus.OPEN.value, TournamentStatus.DRAWS_LIVE.value]:
        raise HTTPException(
            status_code=400,
            detail=f"Registrations are currently closed for this tournament (Status: {tournament.status})."
        )

    # 3. Clean and Validate UTR Number (skip when pay_later=True)
    is_pay_later = bool(getattr(reg_req, "pay_later", False))
    clean_upi = (reg_req.upi_id_used or "").strip() or (
        tournament.upi_ids[0] if getattr(tournament, "upi_ids", None) else "badminton@upi"
    )
    clean_utr = ""

    if not is_pay_later:
        if len(clean_upi) < 5:
            raise HTTPException(
                status_code=400,
                detail="Organizer UPI ID is required when paying now.",
            )
        clean_utr = (reg_req.utr_number or "").strip().upper()
        if len(clean_utr) < 6:
            raise HTTPException(
                status_code=400,
                detail="UTR / Reference Number is too short (must be at least 6 characters).",
            )

        # Strict Duplicate (tournament_id, utr_number) Check
        utr_exists_stmt = select(PaymentSubmission).where(
            and_(
                PaymentSubmission.tournament_id == tournament.id,
                func.upper(PaymentSubmission.utr_number) == clean_utr
            )
        )
        existing_utr = (await db.execute(utr_exists_stmt)).scalar_one_or_none()

        if existing_utr:
            raise HTTPException(
                status_code=400,
                detail=f"UTR reference number '{clean_utr}' has already been submitted for this tournament. Duplicate payment submissions are not allowed."
            )

    # 4. Lookup and Validate Selected Categories
    cat_by_id = {str(c.id): c for c in tournament.categories}
    cat_by_code = {c.code.upper(): c for c in tournament.categories}

    selected_categories: List[Category] = []
    category_inputs: List[Any] = []

    for item in reg_req.categories:
        cat = None
        if item.category_id:
            cat = cat_by_id.get(str(item.category_id))
        if not cat and item.category_code:
            cat = cat_by_code.get(item.category_code.upper())
        if not cat:
            raise HTTPException(
                status_code=400,
                detail=f"Category '{item.category_code or item.category_id}' does not belong to tournament '{tournament.title}'."
            )
        selected_categories.append(cat)
        category_inputs.append((item, cat))

    # Check for duplicate category selection in the same checkout
    cat_ids = [c.id for c in selected_categories]
    if len(cat_ids) != len(set(cat_ids)):
        raise HTTPException(status_code=400, detail="Cannot select the same category multiple times in one checkout.")

    # 5. Enforce Category Limits (Max 3 Non-Mixed + Max 1 Mixed per player phone)
    submitted_non_mixed = [c for c in selected_categories if not is_mixed_category(c)]
    submitted_mixed = [c for c in selected_categories if is_mixed_category(c)]

    if len(submitted_non_mixed) > tournament.max_non_mixed_events:
        raise HTTPException(
            status_code=400,
            detail=(
                f"Exceeded non-mixed events limit. You selected {len(submitted_non_mixed)} non-mixed events "
                f"(Maximum allowed: {tournament.max_non_mixed_events})."
            )
        )

    if len(submitted_mixed) > tournament.max_mixed_events:
        raise HTTPException(
            status_code=400,
            detail=(
                f"Exceeded mixed events limit. You selected {len(submitted_mixed)} mixed events "
                f"(Maximum allowed: {tournament.max_mixed_events})."
            )
        )

    # Check player's existing confirmed/pending entries in this tournament for phone limit
    clean_phone = reg_req.primary_phone.strip().replace(" ", "").replace("-", "")
    existing_entries_stmt = (
        select(Category)
        .join(Entry, Entry.category_id == Category.id)
        .where(
            and_(
                Entry.tournament_id == tournament.id,
                func.replace(func.replace(Entry.player1_phone, " ", ""), "-", "") == clean_phone,
                Entry.status != EntryStatus.CANCELLED.value
            )
        )
    )
    existing_cats = []
    try:
        existing_cats_res = await db.execute(existing_entries_stmt)
        existing_cats = existing_cats_res.scalars().all()
    except Exception as e:
        print(f"Notice: db query existing entries: {e}")

    existing_non_mixed = sum(1 for c in existing_cats if not is_mixed_category(c))
    existing_mixed = sum(1 for c in existing_cats if is_mixed_category(c))

    if existing_non_mixed + len(submitted_non_mixed) > tournament.max_non_mixed_events:
        raise HTTPException(
            status_code=400,
            detail=(
                f"Phone '{clean_phone}' already has {existing_non_mixed} non-mixed event(s) registered. "
                f"Adding {len(submitted_non_mixed)} would exceed tournament limit of {tournament.max_non_mixed_events}."
            )
        )

    if existing_mixed + len(submitted_mixed) > tournament.max_mixed_events:
        raise HTTPException(
            status_code=400,
            detail=(
                f"Phone '{clean_phone}' already has {existing_mixed} mixed doubles event registered. "
                f"Adding {len(submitted_mixed)} would exceed tournament limit of {tournament.max_mixed_events}."
            )
        )

    # 6. Exact Player Age & Category Eligibility Validation
    p1_dob = reg_req.primary_dob
    cutoff = tournament.age_cutoff_date
    p1_age = calculate_age_on_cutoff(p1_dob, cutoff)

    registered_cats_info: List[RegisteredCategoryInfo] = []
    total_amount = Decimal("0.00")
    pending_partner_plans: List[Dict[str, Any]] = []

    for item, cat in category_inputs:
        is_doubles = cat.event_type in ["DOUBLES", "MIXED_DOUBLES"]
        category_label = f"{cat.name} ({cat.code})"

        if not is_doubles:
            eligible, reason = validate_category_eligibility(
                cutoff=cutoff,
                event_type=cat.event_type,
                min_individual_age=cat.min_individual_age,
                max_individual_age=getattr(cat, "max_individual_age", None),
                min_combined_age=cat.min_combined_age,
                p1_dob=p1_dob,
                p2_dob=None,
            )
            if not eligible:
                raise HTTPException(
                    status_code=400,
                    detail=f"Age eligibility failed for category '{cat.name}' ({cat.code}): {reason}",
                )
            plan = {
                "is_doubles": False,
                "partner_confirmed": True,
                "partner_data": None,
                "p2_name": None,
                "p2_dob": None,
            }
        elif not item.partner_confirmed:
            # Partner Not Confirmed: validate only Player 1's min/max individual age and assign placeholder
            eligible, reason = validate_category_eligibility(
                cutoff=cutoff,
                event_type="SINGLES",
                min_individual_age=cat.min_individual_age,
                max_individual_age=getattr(cat, "max_individual_age", None),
                min_combined_age=None,
                p1_dob=p1_dob,
                p2_dob=None,
            )
            if not eligible:
                raise HTTPException(
                    status_code=400,
                    detail=f"Age eligibility failed for category '{cat.name}' ({cat.code}): {reason}",
                )
            placeholder_name = f"Partner of {reg_req.primary_player_name.strip()}"
            plan = {
                "is_doubles": True,
                "partner_confirmed": False,
                "partner_data": None,
                "p2_name": placeholder_name,
                "p2_dob": None,
            }
        else:
            # Confirmed doubles partner: validate full partner fields + per-category combined age
            partner_data = extract_partner_fields(item)
            p2_name, _p2_email, _p2_phone, p2_dob, _p2_gender, _p2_state, _p2_city = validate_required_partner_fields(
                partner_data, category_label
            )
            eligible, reason = validate_category_eligibility(
                cutoff=cutoff,
                event_type=cat.event_type,
                min_individual_age=cat.min_individual_age,
                max_individual_age=getattr(cat, "max_individual_age", None),
                min_combined_age=cat.min_combined_age,
                p1_dob=p1_dob,
                p2_dob=p2_dob,
            )
            if not eligible:
                raise HTTPException(
                    status_code=400,
                    detail=f"Age eligibility failed for category '{cat.name}' ({cat.code}): {reason}",
                )
            plan = {
                "is_doubles": True,
                "partner_confirmed": True,
                "partner_data": partner_data,
                "p2_name": p2_name,
                "p2_dob": p2_dob,
                "category_label": category_label,
            }

        pending_partner_plans.append(plan)
        total_amount += cat.entry_fee
        registered_cats_info.append(
            RegisteredCategoryInfo(
                category_id=cat.id,
                category_code=cat.code,
                category_name=cat.name,
                event_type=cat.event_type,
                entry_fee=cat.entry_fee,
                partner_confirmed=plan["partner_confirmed"],
                player2_name=plan["p2_name"],
                player2_dob=plan["p2_dob"],
            )
        )

    # 7. Compress & Upload Payment Screenshot (only when not pay_later)
    screenshot_url = ""
    if not is_pay_later:
        candidate_url = (reg_req.screenshot_url or "").strip()
        if candidate_url.lower().startswith("data:") or (
            candidate_url and not (candidate_url.startswith("http://") or candidate_url.startswith("https://") or candidate_url.startswith("/uploads/"))
        ):
            candidate_url = ""

        screenshot_url = candidate_url
        if uploaded_screenshot is not None:
            screenshot_url = await compress_and_upload_receipt(uploaded_screenshot, slug)
        elif not screenshot_url:
            screenshot_url = ""

    # 8. Generate Dynamic UPI Deep Link & QR Code
    ref_id = f"BM-{uuid.uuid4().hex[:8].upper()}"
    upi_link = generate_upi_payment_link(
        upi_id=clean_upi,
        payee_name=tournament.title[:30],
        amount=float(total_amount),
        transaction_note=f"Reg {ref_id} {reg_req.primary_player_name[:12]}",
        transaction_ref=ref_id
    )
    qr_data_uri = generate_upi_qr_data_uri(upi_link)

    # 9. Resolve optional Player link & Atomically Save PaymentSubmission + Entries
    linked_player1_id: Optional[uuid.UUID] = None
    logged_in_player = await get_optional_current_player(request=request, db=db)
    if logged_in_player:
        p_check = await db.execute(select(Player.id).where(Player.id == logged_in_player.id))
        if p_check.scalar_one_or_none():
            linked_player1_id = logged_in_player.id
    else:
        p_by_phone = await db.execute(
            select(Player.id).where(
                func.replace(func.replace(Player.phone, " ", ""), "-", "") == clean_phone
            )
        )
        matched_pid = p_by_phone.scalar_one_or_none()
        if matched_pid:
            linked_player1_id = matched_pid

    # Resolve/create Player records for all confirmed doubles partners BEFORE creating PaymentSubmission/Entries
    partner_request_cache: Dict[str, Any] = {}
    for plan in pending_partner_plans:
        if plan["is_doubles"] and plan["partner_confirmed"] and plan["partner_data"]:
            db_p2_id, _mem_p2_id, clean_p2_name, clean_p2_phone, clean_p2_dob = await resolve_or_create_partner_player(
                db=db,
                partner_data=plan["partner_data"],
                category_label=plan["category_label"],
                request_cache=partner_request_cache,
            )
            plan["db_p2_id"] = db_p2_id
            plan["p2_name"] = clean_p2_name
            plan["p2_phone"] = clean_p2_phone
            plan["p2_dob"] = clean_p2_dob
        else:
            plan["db_p2_id"] = None
            plan["p2_phone"] = None

    now_utc = datetime.now(timezone.utc)
    payment: Optional[PaymentSubmission] = None
    if not is_pay_later:
        payment = PaymentSubmission(
            id=uuid.uuid4(),
            tournament_id=tournament.id,
            primary_player_name=reg_req.primary_player_name.strip(),
            primary_phone=clean_phone,
            upi_id_used=clean_upi,
            expected_amount=total_amount,
            utr_number=clean_utr,
            screenshot_url=screenshot_url,
            verification_status=PaymentVerificationStatus.PENDING.value,
            created_at=now_utc
        )

    entries_list = []
    for (item, cat), plan in zip(category_inputs, pending_partner_plans):
        entry_id = uuid.uuid4()
        entry = Entry(
            id=entry_id,
            tournament_id=tournament.id,
            category_id=cat.id,
            payment_id=payment.id if payment else None,
            player1_id=linked_player1_id,
            player1_name=reg_req.primary_player_name.strip(),
            player1_phone=clean_phone,
            player1_dob=p1_dob,
            player1_city=reg_req.primary_city.strip(),
            player2_id=plan["db_p2_id"],
            player2_name=plan["p2_name"],
            player2_phone=plan["p2_phone"],
            player2_dob=plan["p2_dob"],
            partner_confirmed=plan["partner_confirmed"],
            club_or_pool_group=reg_req.club_or_pool_group.strip() if reg_req.club_or_pool_group else None,
            entry_fee=int(round(float(cat.entry_fee or 0))),
            payment_status=(
                EntryPaymentStatus.PAYMENT_PENDING.value
                if is_pay_later
                else EntryPaymentStatus.PAYMENT_DONE.value
            ),
            rejection_comment=None,
            status=EntryStatus.REGISTERED.value,
            created_at=now_utc
        )
        entries_list.append(entry)

    try:
        if payment is not None:
            db.add(payment)
            await db.flush()

        for entry in entries_list:
            db.add(entry)

        await db.commit()
        if payment is not None:
            await db.refresh(payment)
    except Exception as e:
        logger.error(f"Database error during tournament registration commit: {e}", exc_info=True)
        try:
            await db.rollback()
        except Exception:
            pass

        err_str = str(e).lower()
        if isinstance(e, IntegrityError) or "unique constraint" in err_str or "duplicate key" in err_str or "utr" in err_str:
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail=f"Duplicate payment reference: UTR '{clean_utr}' has already been submitted or conflicts with an existing record."
            )
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=str(e)
        )

    return TournamentRegistrationResponse(
        success=True,
        pay_later=is_pay_later,
        registration_ref=ref_id,
        payment_id=payment.id if payment else None,
        primary_player_name=reg_req.primary_player_name.strip(),
        primary_phone=clean_phone,
        expected_amount=total_amount,
        utr_number=payment.utr_number if payment else "",
        screenshot_url=payment.screenshot_url if payment else "",
        verification_status=payment.verification_status if payment else EntryPaymentStatus.PAYMENT_PENDING.value,
        payment_status=EntryPaymentStatus.PAYMENT_PENDING.value if is_pay_later else EntryPaymentStatus.PAYMENT_DONE.value,
        registered_categories=registered_cats_info,
        upi_deep_link=upi_link,
        qr_code_data_uri=qr_data_uri,
        created_at=(payment.created_at if payment else now_utc) or now_utc,
        message=(
            (
                f"Spot reserved for {len(registered_cats_info)} event(s) in '{tournament.title}'! "
                f"Pending dues ₹{total_amount:.2f} can be paid anytime from your Player Dashboard."
            )
            if is_pay_later
            else (
                f"Successfully registered for {len(registered_cats_info)} event(s) in '{tournament.title}'. "
                f"Expected total fee ₹{total_amount:.2f}. Payment with UTR {clean_utr} is queued for verification."
            )
        )
    )


# ---------------------------------------------------------------------------
# GET /tournaments/{slug}/admin-dashboard - Organizer Live Analytics & Queue
# ---------------------------------------------------------------------------
@admin_router.get("/{slug}/dashboard")
@admin_router.get("/{slug}")
@admin_router.get("/{slug}/admin-dashboard")
@router.get("/{slug}/dashboard")
@router.get("/{slug}/admin-dashboard")
async def get_tournament_admin_dashboard(
    slug: str,
    request: Request,
    tournament: Tournament = Depends(get_owned_tournament),
    current_organizer: Organizer = Depends(get_current_organizer),
    db: AsyncSession = Depends(get_db)
):
    """
    Organizer Admin Live Dashboard API:
    1. Live Analytics Cards: Fees collected (Approved vs Pending), Confirmed players.
    2. Category-wise Entry Breakdown & Alert Badges (<4 cancellation risk, 8-15 Tier 1, 16+ Tier 2).
    3. Category Entries View: Full player list with cutoff ages, club/city, payment status.
    4. UPI Payment Verification Queue: Pending payments with 12-digit UTR, screenshot, 1-click approve/reject.
    5. Multi-Tournament Switcher Dropdown list strictly scoped to current organizer.
    """
    # 2. Fetch tournaments owned strictly by this organizer for header switcher dropdown
    all_tournaments = []
    all_tourneys_stmt = (
        select(Tournament)
        .where(Tournament.organizer_id == current_organizer.id)
        .order_by(Tournament.start_date.desc())
    )
    all_tourneys_res = await db.execute(all_tourneys_stmt)
    for t in all_tourneys_res.scalars().all():
        all_tournaments.append({
            "id": str(t.id),
            "title": t.title,
            "slug": t.slug,
            "status": t.status,
            "start_date": str(t.start_date)
        })

    cutoff = tournament.age_cutoff_date

    categories = getattr(tournament, "categories", []) or []
    cat_fees_by_code = {
        str(c.code).strip().upper(): int(c.entry_fee or 0)
        for c in categories
        if getattr(c, "code", None)
    }
    cat_fees_by_id = {
        str(c.id): int(c.entry_fee or 0)
        for c in categories
        if getattr(c, "id", None)
    }

    # 3. Query Entries & Payments strictly scoped to tournament.id
    entries = []
    payments = []

    entries_stmt = (
        select(Entry, Category)
        .join(Category, Entry.category_id == Category.id)
        .where(Entry.tournament_id == tournament.id)
        .order_by(Entry.created_at.desc())
    )
    entries_res = await db.execute(entries_stmt)
    for entry_row, cat_row in entries_res.all():
        p1_age = calculate_age_on_cutoff(entry_row.player1_dob, cutoff)
        p2_age = calculate_age_on_cutoff(entry_row.player2_dob, cutoff) if entry_row.player2_dob else None
        comb_age = (p1_age + p2_age) if p2_age is not None else None

        entries.append({
            "id": str(entry_row.id),
            "category_id": str(cat_row.id),
            "category_code": cat_row.code,
            "category_name": cat_row.name,
            "event_type": cat_row.event_type,
            "player1_name": entry_row.player1_name,
            "player1_phone": entry_row.player1_phone,
            "player1_dob": str(entry_row.player1_dob),
            "player1_age": p1_age,
            "player1_city": entry_row.player1_city,
            "player2_name": entry_row.player2_name,
            "player2_phone": getattr(entry_row, "player2_phone", None),
            "player2_dob": str(entry_row.player2_dob) if entry_row.player2_dob else None,
            "player2_age": p2_age,
            "partner_confirmed": bool(getattr(entry_row, "partner_confirmed", True)),
            "combined_age": comb_age,
            "club_or_pool_group": entry_row.club_or_pool_group,
            "seed_rank": entry_row.seed_rank,
            "entry_fee": int(
                getattr(entry_row, "entry_fee", 0)
                or cat_fees_by_id.get(str(entry_row.category_id))
                or cat_fees_by_code.get(str(getattr(cat_row, "code", "") or "").strip().upper(), 0)
                or int(getattr(cat_row, "entry_fee", 0) or 0)
            ),
            "payment_status": (
                EntryPaymentStatus.APPROVED.value
                if entry_row.status == EntryStatus.CONFIRMED.value
                else (getattr(entry_row, "payment_status", None) or EntryPaymentStatus.PAYMENT_DONE.value)
            ),
            "rejection_comment": getattr(entry_row, "rejection_comment", None),
            "status": entry_row.status,
            "payment_id": str(entry_row.payment_id) if entry_row.payment_id else None,
            "created_at": entry_row.created_at.isoformat() if entry_row.created_at else None
        })

    payments_stmt = (
        select(PaymentSubmission)
        .where(PaymentSubmission.tournament_id == tournament.id)
        .order_by(PaymentSubmission.created_at.desc())
    )
    payments_res = await db.execute(payments_stmt)
    for p in payments_res.scalars().all():
        payments.append({
            "id": str(p.id),
            "primary_player_name": p.primary_player_name,
            "primary_phone": p.primary_phone,
            "upi_id_used": p.upi_id_used,
            "expected_amount": float(p.expected_amount),
            "utr_number": p.utr_number,
            "screenshot_url": p.screenshot_url,
            "verification_status": p.verification_status,
            "reviewer_comment": getattr(p, "reviewer_comment", None),
            "created_at": p.created_at.isoformat() if p.created_at else None,
            "verified_at": p.verified_at.isoformat() if p.verified_at else None
        })

    # Attach linked categories list to each payment for dashboard clarity
    for p in payments:
        linked_entries = [e for e in entries if e.get("payment_id") == p["id"]]
        p["categories"] = [
            {
                "code": e.get("category_code", ""),
                "name": e.get("category_name", ""),
                "fee": float(cat_fees_by_code.get(str(e.get("category_code", "")).strip().upper(), 0)),
            }
            for e in linked_entries
        ]
        p["entries"] = [
            {
                "id": e.get("id"),
                "category_id": e.get("category_id"),
                "category_code": e.get("category_code", ""),
                "category_name": e.get("category_name", ""),
                "player1_name": e.get("player1_name", ""),
                "player2_name": e.get("player2_name"),
                "entry_fee": e.get("entry_fee", 0),
                "payment_status": e.get("payment_status", EntryPaymentStatus.PAYMENT_DONE.value),
                "rejection_comment": e.get("rejection_comment"),
                "status": e.get("status", EntryStatus.REGISTERED.value),
            }
            for e in linked_entries
        ]

    # 4. Compute Live Analytics (strictly zero when empty; respects per-entry partial approvals and Pay Later dues)
    def _is_entry_paid(e: Dict[str, Any]) -> bool:
        return e.get("payment_status") == EntryPaymentStatus.APPROVED.value or e.get("status") == "CONFIRMED"

    def _is_entry_rejected(e: Dict[str, Any]) -> bool:
        return e.get("payment_status") == EntryPaymentStatus.PAYMENT_PENDING.value and bool(e.get("rejection_comment"))

    def _is_entry_pay_later(e: Dict[str, Any]) -> bool:
        return e.get("payment_status") == EntryPaymentStatus.PAYMENT_PENDING.value and not e.get("rejection_comment")

    if entries:
        total_approved_fees = sum(float(e.get("entry_fee") or 0) for e in entries if _is_entry_paid(e))
        total_rejected_fees = sum(float(e.get("entry_fee") or 0) for e in entries if _is_entry_rejected(e))
        total_unpaid_dues = sum(float(e.get("entry_fee") or 0) for e in entries if _is_entry_pay_later(e))
        total_pending_fees = sum(
            float(e.get("entry_fee") or 0)
            for e in entries
            if not _is_entry_paid(e) and not _is_entry_rejected(e)
        )
    else:
        total_approved_fees = sum(p["expected_amount"] for p in payments if p["verification_status"] == "APPROVED")
        total_pending_fees = sum(p["expected_amount"] for p in payments if p["verification_status"] == "PENDING")
        total_rejected_fees = sum(p["expected_amount"] for p in payments if p["verification_status"] == "REJECTED")
        total_unpaid_dues = 0.0

    unpaid_dues_count = sum(1 for e in entries if _is_entry_pay_later(e))
    awaiting_verification_count = sum(
        1 for e in entries if e.get("payment_status") == EntryPaymentStatus.PAYMENT_DONE.value
    )

    # Confirmed (paid) entries and unique paid players
    confirmed_entries = [e for e in entries if _is_entry_paid(e)]
    pending_entries = [e for e in entries if not _is_entry_paid(e)]

    confirmed_players_set = set()
    for e in confirmed_entries:
        if e.get("player1_phone"):
            confirmed_players_set.add(f"P1-{e['player1_phone']}")
        if e.get("player2_name"):
            confirmed_players_set.add(f"P2-{e['player2_name'].strip().lower()}")

    # 5. Category-wise Breakdown & Alert Badges (strictly from this tournament's categories)
    categories_dict: Dict[str, Dict[str, Any]] = {}
    real_cats_by_code: Dict[str, Any] = {}
    if tournament and getattr(tournament, "categories", None):
        for rc in tournament.categories:
            if getattr(rc, "code", None):
                code_upper = rc.code.strip().upper()
                real_cats_by_code[code_upper] = rc
                categories_dict[rc.code] = {
                    "code": rc.code,
                    "name": rc.name,
                    "event_type": rc.event_type,
                    "gender_rule": rc.gender_rule,
                    "min_individual_age": rc.min_individual_age if rc.min_individual_age is not None else 0,
                    "max_individual_age": getattr(rc, "max_individual_age", None),
                    "min_combined_age": getattr(rc, "min_combined_age", None),
                    "entry_fee": float(rc.entry_fee),
                    "draw_size": getattr(rc, "draw_size", 16),
                    "min_entries_required": getattr(rc, "min_entries_required", 4) or 4,
                }

    # Count entries per category
    cat_counts_map: Dict[str, Dict[str, int]] = {}
    for e in entries:
        code = e.get("category_code") or "OTHER"
        if code not in cat_counts_map:
            cat_counts_map[code] = {"confirmed": 0, "pending": 0, "total": 0}
        if _is_entry_paid(e):
            cat_counts_map[code]["confirmed"] += 1
        elif e.get("status") != "CANCELLED":
            cat_counts_map[code]["pending"] += 1
        cat_counts_map[code]["total"] += 1

    category_breakdown = []
    risk_count = 0
    tier_1_count = 0
    tier_2_count = 0

    for code, cat_def in categories_dict.items():
        counts = cat_counts_map.get(code, {"confirmed": 0, "pending": 0, "total": 0})
        confirmed_count = counts["confirmed"]
        total = counts["total"]
        min_entries_req = int(cat_def.get("min_entries_required") or 4)

        draw_size = cat_def.get("draw_size", 16) or 16
        fill_pct = min(100, int((total / max(draw_size, 16)) * 100))

        # Alert Badge logic: flag categories where confirmed entries < min_entries_required
        if confirmed_count < min_entries_req:
            alert_badge = "RISK"
            alert_label = f"Below Minimum ({confirmed_count}/{min_entries_req} Confirmed)"
            risk_count += 1
        elif total >= 16:
            alert_badge = "TIER_2"
            alert_label = "16+ Prize Tier Unlocked"
            tier_2_count += 1
        elif total >= 8:
            alert_badge = "TIER_1"
            alert_label = "8-15 Prize Tier Unlocked"
            tier_1_count += 1
        else:
            alert_badge = "FORMING"
            alert_label = f"Minimum Met ({confirmed_count}/{min_entries_req} Confirmed)"

        real_cat = real_cats_by_code.get(code.strip().upper())
        cat_uuid = str(real_cat.id) if (real_cat and getattr(real_cat, "id", None)) else str(uuid.uuid5(uuid.NAMESPACE_DNS, f"category.{code}"))
        category_breakdown.append({
            "id": cat_uuid,
            "code": code,
            "name": cat_def["name"],
            "event_type": cat_def["event_type"],
            "gender_rule": cat_def["gender_rule"],
            "min_individual_age": cat_def["min_individual_age"],
            "max_individual_age": cat_def.get("max_individual_age"),
            "min_combined_age": cat_def.get("min_combined_age"),
            "entry_fee": float(cat_def["entry_fee"]),
            "draw_size": draw_size,
            "min_entries_required": min_entries_req,
            "confirmed_count": confirmed_count,
            "pending_count": counts["pending"],
            "total_count": total,
            "alert_badge": alert_badge,
            "alert_label": alert_label,
            "fill_percentage": fill_pct
        })

    # Sort categories: Risk first, then Tier 2, then Tier 1, then rest
    badge_sort = {"RISK": 1, "TIER_2": 2, "TIER_1": 3, "FORMING": 4}
    category_breakdown.sort(key=lambda c: (badge_sort.get(c["alert_badge"], 5), -c["total_count"]))

    return {
        "tournament": {
            "id": str(tournament.id) if tournament else "",
            "title": tournament.title if tournament else "",
            "slug": tournament.slug if tournament else slug,
            "venue": tournament.venue if tournament else "",
            "start_date": str(tournament.start_date) if tournament else "",
            "end_date": str(tournament.end_date) if tournament else "",
            "age_cutoff_date": str(cutoff),
            "format": getattr(tournament, "format", None) or TournamentFormat.KNOCKOUT.value if tournament else TournamentFormat.KNOCKOUT.value,
            "league_mode": getattr(tournament, "league_mode", None) if tournament else None,
            "pool_size": getattr(tournament, "pool_size", None) if tournament else None,
            "status": tournament.status if tournament else "OPEN",
            "max_non_mixed_events": tournament.max_non_mixed_events if tournament else 3,
            "max_mixed_events": tournament.max_mixed_events if tournament else 1,
            "categories": category_breakdown
        },
        "all_tournaments": all_tournaments,
        "analytics": {
            "total_approved_fees": total_approved_fees,
            "total_pending_fees": total_pending_fees,
            "total_rejected_fees": total_rejected_fees,
            "total_unpaid_dues": total_unpaid_dues,
            "unpaid_dues_count": unpaid_dues_count,
            "awaiting_verification_count": awaiting_verification_count,
            "total_confirmed_players": len(confirmed_players_set),
            "total_confirmed_entries": len(confirmed_entries),
            "total_pending_entries": len(pending_entries),
            "category_alerts": {
                "cancellation_risk_count": risk_count,
                "tier_1_unlocked_count": tier_1_count,
                "tier_2_unlocked_count": tier_2_count
            }
        },
        "categories": category_breakdown,
        "category_breakdown": category_breakdown,
        "entries": entries,
        "payments_queue": payments,
        "pending_payments": [p for p in payments if p.get("verification_status") == "PENDING"]
    }


# ---------------------------------------------------------------------------
# GET /admin/tournaments/{slug}/exports
# ---------------------------------------------------------------------------
@admin_router.get("/{slug}/exports")
@router.get("/admin/tournaments/{slug}/exports")
async def export_tournament_data(
    slug: str,
    request: Request,
    export_type: str = Query("player_audit", description="meals_and_refreshments, player_audit, financial"),
    format: str = Query("csv", description="csv or json"),
    tournament: Tournament = Depends(get_owned_tournament),
    current_organizer: Organizer = Depends(get_current_organizer),
    db: AsyncSession = Depends(get_db)
):
    """
    Generate downloadable CSV/Excel reports for:
    (a) Catering & Meal Count Summary
    (b) Confirmed Players & DOB Audit Sheet (for match-day ID verification)
    (c) Financial Reconciliation Sheet (UTR numbers, UPI IDs, approved fees)
    Enforces strict organizer ownership of the tournament before exporting.
    """
    dash_data = await get_tournament_admin_dashboard(
        slug=slug,
        tournament=tournament,
        current_organizer=current_organizer,
        db=db,
        request=request
    )
    tournament_info = dash_data["tournament"]
    title = tournament_info["title"]
    venue = tournament_info["venue"]
    cutoff = tournament_info["age_cutoff_date"]
    entries = dash_data["entries"]
    payments = dash_data["payments_queue"]
    analytics = dash_data["analytics"]

    if format == "json":
        return {
            "tournament": tournament_info,
            "export_type": export_type,
            "generated_at": datetime.now(timezone.utc).isoformat(),
            "data": {
                "entries": entries if export_type in ("meals_and_refreshments", "player_audit") else None,
                "payments": payments if export_type == "financial" else None,
                "analytics": analytics
            }
        }

    output = io.StringIO()
    writer = csv.writer(output)

    if export_type in ("meals_and_refreshments", "tshirt_and_meals"):
        writer.writerow(["SHUTTLEPRO BADMINTON TOURNAMENT - CATERING & MEAL INVENTORY REPORT"])
        writer.writerow(["Tournament Title", title])
        writer.writerow(["Venue", venue])
        writer.writerow(["Generated At", datetime.now(timezone.utc).strftime("%Y-%m-%d %H:%M:%S UTC")])
        writer.writerow([])
        writer.writerow(["=== CATERING & MEAL BADGES ==="])
        writer.writerow(["Catering Item", "Meal Slot", "Quantity", "Per Player Ratio", "Notes"])
        total_players = analytics.get("total_confirmed_players", 0)
        writer.writerow(["Packed Sports Lunch (Box)", "Day 1 (Saturday Lunch)", total_players, "1 Box per player", "Healthy carbs & protein"])
        writer.writerow(["Packed Sports Lunch (Box)", "Day 2 (Sunday Lunch)", total_players, "1 Box per player", "Healthy carbs & protein"])
        writer.writerow(["Energy Drink / Isotonic Station", "Court Coolers", total_players * 2, "2 Cans per player", "High electrolytes"])
        writer.writerow(["Mineral Water (500ml)", "Courtside Coolers", total_players * 4, "4 Bottles per player", "All-day hydration"])
        writer.writerow(["Yonex AS-2 Tournament Shuttles", "Umpire Box", len(entries) * 2, "Tubes", "Feather tournament grade"])
        writer.writerow([])
        writer.writerow(["=== CONFIRMED PLAYERS MEAL BADGE LOG ==="])
        writer.writerow(["Entry ID", "Category Code", "Player 1 Name", "Player 2 Name", "Meal Badge Assigned", "Status"])
        for e in entries:
            if e.get("payment_status") == "APPROVED" or e.get("status") == "CONFIRMED":
                writer.writerow([
                    e.get("id"),
                    e.get("category_code"),
                    e.get("player1_name"),
                    e.get("player2_name") or "N/A",
                    "Yes (2 Days)",
                    e.get("status")
                ])

    elif export_type == "financial":
        writer.writerow(["SHUTTLEPRO BADMINTON TOURNAMENT - FINANCIAL RECONCILIATION SHEET"])
        writer.writerow(["Tournament Title", title])
        writer.writerow(["Generated At", datetime.now(timezone.utc).strftime("%Y-%m-%d %H:%M:%S UTC")])
        writer.writerow([])
        writer.writerow([
            "Payment ID",
            "Primary Player Name",
            "Primary Phone",
            "12-Digit UTR Number",
            "UPI ID Used",
            "Expected Fee (INR)",
            "Verification Status",
            "Submission Date",
            "Verified Date",
            "Screenshot URL"
        ])
        for p in payments:
            writer.writerow([
                p.get("id"),
                p.get("primary_player_name"),
                p.get("primary_phone"),
                p.get("utr_number"),
                p.get("upi_id_used"),
                p.get("expected_amount"),
                p.get("verification_status"),
                p.get("created_at"),
                p.get("verified_at") or "Pending",
                p.get("screenshot_url")
            ])
        writer.writerow([])
        writer.writerow(["FINANCIAL TOTALS"])
        writer.writerow(["Total Approved Fees (INR)", analytics.get("total_approved_fees", 0)])
        writer.writerow(["Total Pending Fees (INR)", analytics.get("total_pending_fees", 0)])
        writer.writerow(["Total Rejected Fees (INR)", analytics.get("total_rejected_fees", 0)])

    else:  # player_audit
        writer.writerow(["SHUTTLEPRO BADMINTON TOURNAMENT - PLAYER & DOB MATCH-DAY AUDIT SHEET"])
        writer.writerow(["Tournament Title", title])
        writer.writerow(["Official Age Cutoff Date", str(cutoff)])
        writer.writerow(["Generated At", datetime.now(timezone.utc).strftime("%Y-%m-%d %H:%M:%S UTC")])
        writer.writerow([])
        writer.writerow([
            "Entry ID",
            "Category Code",
            "Category Name",
            "Player 1 Name",
            "Player 1 Phone",
            "Player 1 DOB",
            "Player 1 Age (Cutoff)",
            "Player 2 Name",
            "Player 2 Phone",
            "Player 2 DOB",
            "Player 2 Age (Cutoff)",
            "Combined Age",
            "City",
            "Club / Pool Group",
            "Seed Rank",
            "Entry Status",
            "Match-Day ID Verified (Sign-off)"
        ])
        for e in entries:
            writer.writerow([
                e.get("id"),
                e.get("category_code"),
                e.get("category_name"),
                e.get("player1_name"),
                e.get("player1_phone"),
                e.get("player1_dob"),
                e.get("player1_age"),
                e.get("player2_name") or "",
                e.get("player2_phone") or "",
                e.get("player2_dob") or "",
                e.get("player2_age") or "",
                e.get("combined_age") or "",
                e.get("player1_city"),
                e.get("club_or_pool_group") or "",
                f"#{e['seed_rank']}" if e.get("seed_rank") else "Unseeded",
                e.get("status"),
                "[   ] PASS - ID Verified"
            ])

    csv_content = "\ufeff" + output.getvalue()
    filename = f"{slug}_{export_type}.csv"

    return Response(
        content=csv_content,
        media_type="text/csv; charset=utf-8",
        headers={
            "Content-Disposition": f'attachment; filename="{filename}"',
            "Cache-Control": "no-cache",
            "Access-Control-Expose-Headers": "Content-Disposition"
        }
    )


@admin_router.get("/{slug}/players-roster")
@router.get("/{slug}/admin/players-roster")
async def get_admin_tournament_players_roster(
    slug: str,
    category_id: Optional[str] = None,
    payment_status: Optional[str] = None,
    search: Optional[str] = None,
    tournament: Tournament = Depends(get_owned_tournament),
    db: AsyncSession = Depends(get_db),
):
    """
    Dedicated Organizer Players & Fees Roster endpoint.
    Returns tournament-wide fee/player summary and per-entry roster filterable by category, payment_status, and search.
    """
    cats_res = await db.execute(
        select(Category).where(Category.tournament_id == tournament.id).order_by(Category.code.asc())
    )
    cat_rows = list(cats_res.scalars().all())
    cat_by_id = {c.id: c for c in cat_rows}

    entries_res = await db.execute(
        select(Entry)
        .where(
            Entry.tournament_id == tournament.id,
            Entry.status != EntryStatus.CANCELLED.value,
        )
        .order_by(Entry.created_at.desc())
    )
    entry_rows = list(entries_res.scalars().all())

    payments_res = await db.execute(
        select(PaymentSubmission).where(PaymentSubmission.tournament_id == tournament.id)
    )
    payment_by_id = {p.id: p for p in payments_res.scalars().all()}

    all_rows: List[Dict[str, Any]] = []
    unique_players_set = set()
    total_collected_fees = 0
    total_pending_fees = 0
    approved_entries_count = 0
    payment_done_entries_count = 0
    payment_pending_entries_count = 0
    unpaid_pay_later_count = 0
    rejected_entries_count = 0
    total_unpaid_dues = 0

    for entry_row in entry_rows:
        cat = cat_by_id.get(entry_row.category_id)
        cat_code = cat.code if cat else ""
        cat_name = cat.name if cat else ""
        event_type = cat.event_type if cat else "SINGLES"
        eff_fee = int(getattr(entry_row, "entry_fee", 0) or (float(cat.entry_fee or 0) if cat else 0))

        eff_payment_status = (
            EntryPaymentStatus.APPROVED.value
            if entry_row.status == EntryStatus.CONFIRMED.value
            else (getattr(entry_row, "payment_status", None) or EntryPaymentStatus.PAYMENT_DONE.value)
        )

        pay = payment_by_id.get(entry_row.payment_id) if entry_row.payment_id else None

        if eff_payment_status == EntryPaymentStatus.APPROVED.value:
            total_collected_fees += eff_fee
            approved_entries_count += 1
        elif eff_payment_status == EntryPaymentStatus.PAYMENT_PENDING.value:
            total_pending_fees += eff_fee
            payment_pending_entries_count += 1
            if getattr(entry_row, "rejection_comment", None):
                rejected_entries_count += 1
            else:
                unpaid_pay_later_count += 1
                total_unpaid_dues += eff_fee
        else:
            total_pending_fees += eff_fee
            payment_done_entries_count += 1

        if entry_row.player1_phone:
            unique_players_set.add(f"phone:{entry_row.player1_phone.strip()}")
        elif entry_row.player1_name:
            unique_players_set.add(f"name:{entry_row.player1_name.strip().lower()}")

        partner_confirmed = bool(getattr(entry_row, "partner_confirmed", True))
        if partner_confirmed and entry_row.player2_name:
            p2_phone = getattr(entry_row, "player2_phone", None)
            if p2_phone:
                unique_players_set.add(f"phone:{p2_phone.strip()}")
            else:
                unique_players_set.add(f"name:{entry_row.player2_name.strip().lower()}")

        all_rows.append({
            "entry_id": str(entry_row.id),
            "category_id": str(entry_row.category_id),
            "category_code": cat_code,
            "category_name": cat_name,
            "event_type": event_type,
            "player1_id": str(entry_row.player1_id) if entry_row.player1_id else None,
            "player1_name": entry_row.player1_name,
            "player1_phone": entry_row.player1_phone,
            "player1_city": entry_row.player1_city,
            "player2_id": str(entry_row.player2_id) if entry_row.player2_id else None,
            "player2_name": entry_row.player2_name,
            "player2_phone": getattr(entry_row, "player2_phone", None),
            "partner_confirmed": partner_confirmed,
            "entry_fee": eff_fee,
            "entry_status": entry_row.status,
            "payment_status": eff_payment_status,
            "rejection_comment": getattr(entry_row, "rejection_comment", None),
            "payment_id": str(entry_row.payment_id) if entry_row.payment_id else None,
            "utr_number": pay.utr_number if pay else None,
            "upi_id_used": pay.upi_id_used if pay else None,
            "screenshot_url": pay.screenshot_url if pay else None,
            "payment_verification_status": pay.verification_status if pay else None,
            "created_at": entry_row.created_at.isoformat() if entry_row.created_at else None,
        })

    filtered = all_rows
    if category_id and category_id.strip():
        cat_filter = category_id.strip().lower()
        filtered = [
            r for r in filtered
            if r["category_id"].lower() == cat_filter or r["category_code"].lower() == cat_filter
        ]

    if payment_status and payment_status.strip() and payment_status.strip().upper() != "ALL":
        ps_filter = payment_status.strip().upper()
        if ps_filter == "PAY_LATER":
            filtered = [
                r for r in filtered
                if r["payment_status"].upper() == EntryPaymentStatus.PAYMENT_PENDING.value and not r.get("rejection_comment")
            ]
        elif ps_filter == "REJECTED":
            filtered = [
                r for r in filtered
                if r["payment_status"].upper() == EntryPaymentStatus.PAYMENT_PENDING.value and bool(r.get("rejection_comment"))
            ]
        else:
            filtered = [r for r in filtered if r["payment_status"].upper() == ps_filter]

    if search and search.strip():
        q = search.strip().lower()
        filtered = [
            r for r in filtered
            if (
                q in (r.get("player1_name") or "").lower()
                or q in (r.get("player1_phone") or "").lower()
                or q in (r.get("player2_name") or "").lower()
                or q in (r.get("player2_phone") or "").lower()
                or q in (r.get("utr_number") or "").lower()
                or q in (r.get("category_code") or "").lower()
                or q in (r.get("category_name") or "").lower()
            )
        ]

    return {
        "tournament": {
            "id": str(tournament.id),
            "title": tournament.title,
            "slug": tournament.slug,
            "upi_id": (tournament.upi_ids[0] if isinstance(getattr(tournament, "upi_ids", None), list) and tournament.upi_ids else None),
        },
        "categories": [
            {
                "id": str(c.id),
                "code": c.code,
                "name": c.name,
                "event_type": c.event_type,
                "entry_fee": int(round(float(c.entry_fee or 0))),
            }
            for c in cat_rows
        ],
        "summary": {
            "total_unique_players": len(unique_players_set),
            "total_entries": len(all_rows),
            "filtered_entries": len(filtered),
            "total_collected_fees": total_collected_fees,
            "total_pending_fees": total_pending_fees,
            "total_unpaid_dues": total_unpaid_dues,
            "approved_entries_count": approved_entries_count,
            "payment_done_entries_count": payment_done_entries_count,
            "payment_pending_entries_count": payment_pending_entries_count,
            "unpaid_pay_later_count": unpaid_pay_later_count,
            "rejected_entries_count": rejected_entries_count,
        },
        "entries": filtered,
    }


