import uuid
from typing import Optional
from fastapi import Depends, HTTPException, Query, Request, status
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from app.core.database import get_db
from app.core.security import decode_access_token, get_current_user
from app.models.draw_match import DrawMatch
from app.models.entry import Entry
from app.models.organizer import Organizer
from app.models.payment import PaymentSubmission
from app.models.player import Player
from app.models.tournament import Category, Tournament


async def get_current_organizer(
    current_user: dict = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> Organizer:
    """
    Extracts the authenticated Organizer from PostgreSQL via Bearer JWT token.
    Raises HTTPException(403) if the token belongs to a player, or HTTPException(401) if not found.
    """
    if current_user.get("role") == "player":
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Organizer account required to access administrative endpoints.",
        )

    sub = current_user.get("sub")
    if not sub:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid authentication credentials",
            headers={"WWW-Authenticate": "Bearer"},
        )

    try:
        user_id = uuid.UUID(sub)
    except (ValueError, TypeError):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid user identifier in token",
            headers={"WWW-Authenticate": "Bearer"},
        )

    stmt = select(Organizer).where(Organizer.id == user_id)
    organizer = (await db.execute(stmt)).scalar_one_or_none()
    if not organizer:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Organizer account not found",
            headers={"WWW-Authenticate": "Bearer"},
        )
    return organizer


async def get_current_player(
    current_user: dict = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> Player:
    """
    Extracts the authenticated Player from PostgreSQL via Bearer JWT token.
    Strictly forbids organizer tokens from accessing player-only routes.
    """
    if current_user.get("role") != "player":
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Player account required for this endpoint.",
        )

    sub = current_user.get("sub")
    if not sub:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid authentication credentials",
            headers={"WWW-Authenticate": "Bearer"},
        )

    try:
        player_id = uuid.UUID(str(sub))
    except (ValueError, TypeError):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid player identifier in token",
            headers={"WWW-Authenticate": "Bearer"},
        )

    stmt = select(Player).where(Player.id == player_id)
    player = (await db.execute(stmt)).scalar_one_or_none()
    if not player:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Player account not found",
            headers={"WWW-Authenticate": "Bearer"},
        )
    return player


async def get_optional_current_player(
    request: Request,
    db: AsyncSession = Depends(get_db),
) -> Optional[Player]:
    """
    Optional dependency for public storefront endpoints.
    Returns the authenticated Player if a valid player Bearer token is present, otherwise None.
    """
    auth_header = request.headers.get("authorization") or request.headers.get("Authorization")
    if not auth_header or not auth_header.lower().startswith("bearer "):
        return None
    token = auth_header.split(" ", 1)[1].strip()
    if not token:
        return None
    try:
        payload = decode_access_token(token)
        if payload.get("role") != "player":
            return None
        player_id = uuid.UUID(payload["sub"])
    except Exception:
        return None

    stmt = select(Player).where(Player.id == player_id)
    return (await db.execute(stmt)).scalar_one_or_none()


async def get_owned_tournament(
    slug: str,
    current_organizer: Organizer = Depends(get_current_organizer),
    db: AsyncSession = Depends(get_db),
) -> Tournament:
    """Fetches a PostgreSQL Tournament by slug and verifies ownership by current_organizer."""
    stmt = (
        select(Tournament)
        .options(
            selectinload(Tournament.categories),
            selectinload(Tournament.payment_submissions),
            selectinload(Tournament.entries),
        )
        .where(Tournament.slug == slug)
    )
    tournament = (await db.execute(stmt)).scalar_one_or_none()

    if not tournament or str(tournament.organizer_id) != str(current_organizer.id):
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Tournament not found")

    return tournament


async def get_owned_tournament_by_id(
    tournament_id: uuid.UUID,
    current_organizer: Organizer = Depends(get_current_organizer),
    db: AsyncSession = Depends(get_db),
) -> Tournament:
    """Fetches a PostgreSQL Tournament by ID and verifies ownership by current_organizer."""
    stmt = (
        select(Tournament)
        .options(selectinload(Tournament.categories))
        .where(Tournament.id == tournament_id)
    )
    tournament = (await db.execute(stmt)).scalar_one_or_none()

    if not tournament or str(tournament.organizer_id) != str(current_organizer.id):
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Tournament not found")

    return tournament


async def get_owned_category(
    category_id: str,
    tournament_slug: Optional[str] = Query(None),
    current_organizer: Organizer = Depends(get_current_organizer),
    db: AsyncSession = Depends(get_db),
) -> Category:
    """
    Resolves a Category from PostgreSQL (by UUID or category code) and verifies
    its parent Tournament is owned by current_organizer.
    """
    parsed_uuid: Optional[uuid.UUID] = None
    try:
        parsed_uuid = uuid.UUID(category_id)
    except (ValueError, TypeError, AttributeError):
        parsed_uuid = None

    if parsed_uuid is not None:
        stmt = (
            select(Category, Tournament)
            .join(Tournament, Category.tournament_id == Tournament.id)
            .where(Category.id == parsed_uuid)
        )
        row = (await db.execute(stmt)).first()
        if row:
            category, tourney = row
            if str(tourney.organizer_id) != str(current_organizer.id):
                raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Category not found")
            return category

    clean_code = category_id.strip().upper()
    stmt_by_code = (
        select(Category, Tournament)
        .join(Tournament, Category.tournament_id == Tournament.id)
        .where(
            Category.code == clean_code,
            Tournament.organizer_id == current_organizer.id,
        )
    )
    if tournament_slug:
        stmt_by_code = stmt_by_code.where(Tournament.slug == tournament_slug)

    row_code = (await db.execute(stmt_by_code)).first()
    if row_code:
        return row_code[0]

    raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Category not found")


async def get_owned_payment(
    payment_id: uuid.UUID,
    current_organizer: Organizer = Depends(get_current_organizer),
    db: AsyncSession = Depends(get_db),
) -> PaymentSubmission:
    """Verifies PaymentSubmission belongs to a tournament owned by current_organizer."""
    stmt = (
        select(PaymentSubmission, Tournament)
        .join(Tournament, PaymentSubmission.tournament_id == Tournament.id)
        .where(PaymentSubmission.id == payment_id)
    )
    row = (await db.execute(stmt)).first()
    if not row:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Payment not found")

    payment, tourney = row
    if str(tourney.organizer_id) != str(current_organizer.id):
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Payment not found")
    return payment


async def get_owned_entry(
    entry_id: uuid.UUID,
    current_organizer: Organizer = Depends(get_current_organizer),
    db: AsyncSession = Depends(get_db),
) -> Entry:
    """Verifies Entry belongs to a tournament owned by current_organizer."""
    stmt = (
        select(Entry, Tournament)
        .join(Tournament, Entry.tournament_id == Tournament.id)
        .where(Entry.id == entry_id)
    )
    row = (await db.execute(stmt)).first()
    if not row:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Entry not found")

    entry, tourney = row
    if str(tourney.organizer_id) != str(current_organizer.id):
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Entry not found")
    return entry


async def get_owned_match(
    match_id: uuid.UUID,
    current_organizer: Organizer = Depends(get_current_organizer),
    db: AsyncSession = Depends(get_db),
) -> DrawMatch:
    """Verifies DrawMatch belongs to a tournament owned by current_organizer."""
    stmt = (
        select(DrawMatch, Tournament)
        .join(Category, DrawMatch.category_id == Category.id)
        .join(Tournament, Category.tournament_id == Tournament.id)
        .where(DrawMatch.id == match_id)
    )
    row = (await db.execute(stmt)).first()
    if not row:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Match not found")

    match, tourney = row
    if str(tourney.organizer_id) != str(current_organizer.id):
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Match not found")
    return match
