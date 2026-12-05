import uuid
from datetime import datetime, timezone
from typing import Optional
from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import func, or_, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.database import get_db
from app.core.rate_limit import login_rate_limiter, register_rate_limiter
from app.core.security import (
    create_access_token,
    get_current_user,
    get_password_hash,
    verify_password,
)
from app.models.organizer import Organizer
from app.models.player import Player
from app.schemas.auth import (
    LoginRequest,
    OrganizerResponse,
    RegisterResponse,
    Token,
    UnifiedRegisterRequest,
)
from app.schemas.player import PlayerCreate, PlayerResponse

router = APIRouter(prefix="/auth", tags=["Authentication"])


def _normalize_phone(phone: str) -> str:
    return phone.strip().replace(" ", "").replace("-", "")


def _build_organizer_user_dict(org: Organizer) -> dict:
    return {
        "id": str(org.id),
        "full_name": org.full_name,
        "email": org.email,
        "phone": org.phone,
        "role": "organizer",
        "created_at": org.created_at.isoformat() if org.created_at else None,
    }


def _build_player_user_dict(p: Player) -> dict:
    return {
        "id": str(p.id),
        "full_name": p.full_name,
        "email": p.email,
        "phone": p.phone,
        "dob": str(p.dob),
        "gender": p.gender,
        "state": p.state,
        "city": p.city,
        "club_name": p.club_name,
        "role": "player",
        "created_at": p.created_at.isoformat() if p.created_at else None,
    }


async def _register_organizer_internal(payload: UnifiedRegisterRequest, db: AsyncSession) -> RegisterResponse:
    clean_email = payload.email.strip().lower()
    clean_phone = _normalize_phone(payload.phone)

    stmt = select(Organizer).where(func.lower(Organizer.email) == clean_email)
    existing = (await db.execute(stmt)).scalar_one_or_none()
    if existing:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="An organizer with this email is already registered.",
        )

    organizer = Organizer(
        id=uuid.uuid4(),
        full_name=payload.full_name.strip(),
        email=clean_email,
        phone=clean_phone,
        password_hash=get_password_hash(payload.password),
        created_at=datetime.now(timezone.utc),
    )
    try:
        db.add(organizer)
        await db.commit()
        await db.refresh(organizer)
    except IntegrityError:
        await db.rollback()
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="An organizer with this email is already registered.",
        )

    org_resp = OrganizerResponse.model_validate(organizer)
    token = create_access_token(
        subject=str(organizer.id),
        claims={"email": organizer.email, "name": organizer.full_name, "role": "organizer"},
    )
    return RegisterResponse(
        access_token=token,
        role="organizer",
        user=_build_organizer_user_dict(organizer),
        organizer=org_resp,
        id=organizer.id,
        full_name=organizer.full_name,
        email=organizer.email,
        phone=organizer.phone,
        created_at=organizer.created_at,
    )


async def _register_player_internal(payload: UnifiedRegisterRequest, db: AsyncSession) -> RegisterResponse:
    clean_email = payload.email.strip().lower()
    clean_phone = _normalize_phone(payload.phone)
    clean_gender = (payload.gender or "MALE").strip().upper()
    clean_state = (payload.state or "").strip()
    clean_city = (payload.city or "").strip()
    clean_club = payload.club_name.strip() if payload.club_name and payload.club_name.strip() else None

    stmt = select(Player).where(
        or_(
            func.lower(Player.email) == clean_email,
            func.replace(func.replace(Player.phone, " ", ""), "-", "") == clean_phone,
        )
    )
    existing = (await db.execute(stmt)).scalars().first()
    if existing:
        detail_msg = (
            "A player with this email is already registered."
            if existing.email.lower() == clean_email
            else "A player with this phone number is already registered."
        )
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=detail_msg)

    player = Player(
        id=uuid.uuid4(),
        full_name=payload.full_name.strip(),
        email=clean_email,
        phone=clean_phone,
        password_hash=get_password_hash(payload.password),
        dob=payload.dob,
        gender=clean_gender,
        state=clean_state,
        city=clean_city,
        club_name=clean_club,
        created_at=datetime.now(timezone.utc),
    )
    try:
        db.add(player)
        await db.commit()
        await db.refresh(player)
    except IntegrityError:
        await db.rollback()
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="A player with this email or phone number is already registered.",
        )

    p_resp = PlayerResponse.model_validate(player)
    token = create_access_token(
        subject=str(player.id),
        claims={"email": player.email, "name": player.full_name, "role": "player"},
    )
    return RegisterResponse(
        access_token=token,
        role="player",
        user=_build_player_user_dict(player),
        player=p_resp,
        id=player.id,
        full_name=player.full_name,
        email=player.email,
        phone=player.phone,
        created_at=player.created_at,
    )


@router.post(
    "/register",
    response_model=RegisterResponse,
    status_code=status.HTTP_201_CREATED,
    dependencies=[Depends(register_rate_limiter)],
)
async def register(
    payload: UnifiedRegisterRequest,
    db: AsyncSession = Depends(get_db),
):
    if payload.role == "player":
        return await _register_player_internal(payload, db)
    return await _register_organizer_internal(payload, db)


@router.post(
    "/player/register",
    response_model=RegisterResponse,
    status_code=status.HTTP_201_CREATED,
    dependencies=[Depends(register_rate_limiter)],
)
async def register_player(
    payload: PlayerCreate,
    db: AsyncSession = Depends(get_db),
):
    unified = UnifiedRegisterRequest(
        role="player",
        full_name=payload.full_name,
        email=payload.email,
        phone=payload.phone,
        password=payload.password,
        dob=payload.dob,
        gender=payload.gender,
        state=payload.state,
        city=payload.city,
        club_name=payload.club_name,
    )
    return await _register_player_internal(unified, db)


async def _login_organizer(clean_email: str, password: str, db: AsyncSession) -> Optional[Token]:
    stmt = select(Organizer).where(func.lower(Organizer.email) == clean_email)
    organizer = (await db.execute(stmt)).scalar_one_or_none()
    if not organizer:
        return None
    if not verify_password(password, organizer.password_hash):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid email or password",
            headers={"WWW-Authenticate": "Bearer"},
        )
    access_token = create_access_token(
        subject=str(organizer.id),
        claims={"email": organizer.email, "name": organizer.full_name, "role": "organizer"},
    )
    return Token(
        access_token=access_token,
        token_type="bearer",
        role="organizer",
        user=_build_organizer_user_dict(organizer),
        organizer=OrganizerResponse.model_validate(organizer),
    )


async def _login_player(clean_email: str, password: str, db: AsyncSession) -> Optional[Token]:
    stmt = select(Player).where(func.lower(Player.email) == clean_email)
    player = (await db.execute(stmt)).scalar_one_or_none()
    if not player:
        return None
    if not verify_password(password, player.password_hash):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid email or password",
            headers={"WWW-Authenticate": "Bearer"},
        )
    access_token = create_access_token(
        subject=str(player.id),
        claims={"email": player.email, "name": player.full_name, "role": "player"},
    )
    return Token(
        access_token=access_token,
        token_type="bearer",
        role="player",
        user=_build_player_user_dict(player),
        player=PlayerResponse.model_validate(player),
    )


@router.post("/login", response_model=Token, dependencies=[Depends(login_rate_limiter)])
async def login(
    payload: LoginRequest,
    db: AsyncSession = Depends(get_db),
):
    clean_email = payload.email.strip().lower()

    if payload.role == "player":
        tok = await _login_player(clean_email, payload.password, db)
        if tok:
            return tok
    elif payload.role == "organizer":
        tok = await _login_organizer(clean_email, payload.password, db)
        if tok:
            return tok
    else:
        tok = await _login_organizer(clean_email, payload.password, db)
        if tok:
            return tok
        tok = await _login_player(clean_email, payload.password, db)
        if tok:
            return tok

    raise HTTPException(
        status_code=status.HTTP_401_UNAUTHORIZED,
        detail="Invalid email or password",
        headers={"WWW-Authenticate": "Bearer"},
    )


@router.post("/player/login", response_model=Token, dependencies=[Depends(login_rate_limiter)])
async def login_player(
    payload: LoginRequest,
    db: AsyncSession = Depends(get_db),
):
    clean_email = payload.email.strip().lower()
    tok = await _login_player(clean_email, payload.password, db)
    if tok:
        return tok
    raise HTTPException(
        status_code=status.HTTP_401_UNAUTHORIZED,
        detail="Invalid email or password",
        headers={"WWW-Authenticate": "Bearer"},
    )


@router.get("/me", response_model=OrganizerResponse)
async def get_current_organizer_me(
    current_user: dict = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    user_id = uuid.UUID(current_user["sub"])
    stmt = select(Organizer).where(Organizer.id == user_id)
    organizer = (await db.execute(stmt)).scalar_one_or_none()
    if not organizer:
        raise HTTPException(status_code=404, detail="Organizer profile not found.")
    return organizer
