import uuid
from datetime import date, datetime, timezone
from typing import Any, Dict, Optional, Tuple

from fastapi import HTTPException, status
from sqlalchemy import func, or_, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.security import get_password_hash
from app.models.player import Player


def normalize_phone(phone: str) -> str:
    return (phone or "").strip().replace(" ", "").replace("-", "")


def normalize_email(email: str) -> str:
    return (email or "").strip().lower()


def extract_partner_fields(item: Any) -> Dict[str, Any]:
    """Extract confirmed partner details from either nested `partner` or flat `player2_*` fields."""
    nested = getattr(item, "partner", None)
    return {
        "full_name": (getattr(nested, "full_name", None) if nested else None) or getattr(item, "player2_name", None),
        "email": (getattr(nested, "email", None) if nested else None) or getattr(item, "player2_email", None),
        "phone": (getattr(nested, "phone", None) if nested else None) or getattr(item, "player2_phone", None),
        "password": (getattr(nested, "password", None) if nested else None) or getattr(item, "player2_password", None),
        "dob": (getattr(nested, "dob", None) if nested else None) or getattr(item, "player2_dob", None),
        "gender": (getattr(nested, "gender", None) if nested else None) or getattr(item, "player2_gender", None),
        "state": (getattr(nested, "state", None) if nested else None) or getattr(item, "player2_state", None),
        "city": (getattr(nested, "city", None) if nested else None) or getattr(item, "player2_city", None),
        "club_name": (getattr(nested, "club_name", None) if nested else None) or getattr(item, "player2_club_name", None),
    }


def validate_required_partner_fields(
    partner_data: Dict[str, Any],
    category_label: str,
) -> Tuple[str, str, str, date, str, str, str]:
    """Validate required confirmed partner profile fields and return normalized core fields."""
    missing = []
    full_name = (partner_data.get("full_name") or "").strip()
    email = normalize_email(partner_data.get("email") or "")
    phone = normalize_phone(partner_data.get("phone") or "")
    dob = partner_data.get("dob")
    gender = (partner_data.get("gender") or "").strip().upper()
    state = (partner_data.get("state") or "").strip()
    city = (partner_data.get("city") or "").strip()

    if not full_name:
        missing.append("partner full_name")
    if not email or "@" not in email:
        missing.append("partner email")
    if not phone or len(phone) < 6:
        missing.append("partner phone")
    if dob is None:
        missing.append("partner dob")
    if not gender:
        missing.append("partner gender")
    if not state:
        missing.append("partner state")
    if not city:
        missing.append("partner city")

    if missing:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Missing required confirmed partner fields for '{category_label}': {', '.join(missing)}.",
        )

    return full_name, email, phone, dob, gender, state, city


async def resolve_or_create_partner_player(
    db: AsyncSession,
    partner_data: Dict[str, Any],
    category_label: str,
    request_cache: Optional[Dict[str, Tuple[Optional[uuid.UUID], uuid.UUID]]] = None,
) -> Tuple[Optional[uuid.UUID], uuid.UUID, str, str, date]:
    """
    Resolve an existing Player in PostgreSQL by normalized email or phone, or insert a new Player
    account (requiring a password >= 6 chars).
    Returns (player_id, player_id, full_name, phone, dob).
    """
    full_name, clean_email, clean_phone, dob, gender, state, city = validate_required_partner_fields(
        partner_data, category_label
    )
    password = partner_data.get("password")
    club_name = (partner_data.get("club_name") or "").strip() or None

    if request_cache is not None:
        cached = request_cache.get(f"email:{clean_email}") or request_cache.get(f"phone:{clean_phone}")
        if cached:
            db_pid, mem_pid = cached
            return db_pid, mem_pid, full_name, clean_phone, dob

    existing_stmt = select(Player).where(
        or_(
            func.lower(Player.email) == clean_email,
            func.replace(func.replace(Player.phone, " ", ""), "-", "") == clean_phone,
        )
    )
    existing_player = (await db.execute(existing_stmt)).scalars().first()
    if existing_player:
        if request_cache is not None:
            request_cache[f"email:{clean_email}"] = (existing_player.id, existing_player.id)
            request_cache[f"phone:{clean_phone}"] = (existing_player.id, existing_player.id)
        return existing_player.id, existing_player.id, full_name, clean_phone, dob

    if not password or len(str(password)) < 6:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=(
                f"Partner password (at least 6 characters) is required to create a new player account "
                f"for '{full_name}' in '{category_label}'."
            ),
        )

    new_pid = uuid.uuid4()
    new_player = Player(
        id=new_pid,
        full_name=full_name,
        email=clean_email,
        phone=clean_phone,
        password_hash=get_password_hash(str(password)),
        dob=dob,
        gender=gender,
        state=state,
        city=city,
        club_name=club_name,
        created_at=datetime.now(timezone.utc),
    )
    try:
        db.add(new_player)
        await db.flush()
    except IntegrityError:
        await db.rollback()
        retry_res = await db.execute(
            select(Player).where(
                or_(
                    func.lower(Player.email) == clean_email,
                    func.replace(func.replace(Player.phone, " ", ""), "-", "") == clean_phone,
                )
            )
        )
        existing_retry = retry_res.scalars().first()
        if existing_retry:
            new_pid = existing_retry.id
        else:
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail=f"Could not create partner account for '{clean_email}': duplicate email or phone.",
            )

    if request_cache is not None:
        request_cache[f"email:{clean_email}"] = (new_pid, new_pid)
        request_cache[f"phone:{clean_phone}"] = (new_pid, new_pid)

    return new_pid, new_pid, full_name, clean_phone, dob
