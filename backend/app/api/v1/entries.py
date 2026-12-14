import uuid
import json
import re
from datetime import datetime, timezone
from decimal import Decimal
from typing import List, Optional
from fastapi import APIRouter, Depends, HTTPException, Request, status
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.deps import get_current_player, get_owned_entry, get_owned_tournament_by_id
from app.core.database import get_db
from app.core.security import get_current_user
from app.models.entry import Entry, EntryPaymentStatus, EntryStatus
from app.models.payment import PaymentSubmission, PaymentVerificationStatus
from app.models.player import Player
from app.models.tournament import Category, Tournament
from app.schemas.entry import (
    EntryPartnerConfirmRequest,
    EntryResponse,
    EntrySeedingUpdate,
    MultiEntryCheckoutRequest,
)
from app.schemas.payment import PaymentSubmissionResponse
from app.services.age_validator import validate_category_eligibility
from app.services.partner_service import normalize_phone, resolve_or_create_partner_player
from app.services.storage import compress_and_upload_receipt

router = APIRouter(tags=["Entries & Checkout"])


@router.post(
    "/tournaments/{tournament_id}/checkout",
    response_model=PaymentSubmissionResponse,
    status_code=status.HTTP_201_CREATED,
)
async def checkout_and_register(
    tournament_id: uuid.UUID,
    payload: MultiEntryCheckoutRequest,
    db: AsyncSession = Depends(get_db),
):
    tourney_stmt = select(Tournament).where(Tournament.id == tournament_id)
    tournament = (await db.execute(tourney_stmt)).scalar_one_or_none()
    if not tournament:
        raise HTTPException(status_code=404, detail="Tournament not found.")

    utr_check_stmt = select(PaymentSubmission).where(
        PaymentSubmission.tournament_id == tournament_id,
        PaymentSubmission.utr_number == payload.utr_number.strip(),
    )
    if (await db.execute(utr_check_stmt)).scalar_one_or_none():
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Duplicate payment reference: UTR '{payload.utr_number}' has already been submitted for this tournament.",
        )

    cat_ids = [e.category_id for e in payload.entries]
    cat_stmt = select(Category).where(Category.id.in_(cat_ids), Category.tournament_id == tournament_id)
    categories_map = {c.id: c for c in (await db.execute(cat_stmt)).scalars().all()}

    if len(categories_map) != len(set(cat_ids)):
        raise HTTPException(
            status_code=400,
            detail="One or more selected categories do not belong to this tournament.",
        )

    total_fee = Decimal("0.00")
    for entry_req in payload.entries:
        cat = categories_map[entry_req.category_id]
        eligible, reason = validate_category_eligibility(
            cutoff=tournament.age_cutoff_date,
            event_type=cat.event_type,
            min_individual_age=cat.min_individual_age,
            max_individual_age=getattr(cat, "max_individual_age", None),
            min_combined_age=cat.min_combined_age,
            p1_dob=entry_req.player1_dob,
            p2_dob=entry_req.player2_dob,
        )
        if not eligible:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=f"Category {cat.code} eligibility failed: {reason}",
            )
        total_fee += cat.entry_fee

    try:
        payment = PaymentSubmission(
            tournament_id=tournament_id,
            primary_player_name=payload.primary_player_name,
            primary_phone=payload.primary_phone,
            upi_id_used=payload.upi_id_used,
            expected_amount=total_fee,
            utr_number=payload.utr_number.strip(),
            screenshot_url=payload.screenshot_url,
            verification_status=PaymentVerificationStatus.PENDING.value,
        )
        db.add(payment)
        await db.flush()

        for entry_req in payload.entries:
            new_entry = Entry(
                tournament_id=tournament_id,
                category_id=entry_req.category_id,
                payment_id=payment.id,
                player1_name=entry_req.player1_name,
                player1_phone=entry_req.player1_phone,
                player1_dob=entry_req.player1_dob,
                player1_city=entry_req.player1_city,
                player2_name=entry_req.player2_name,
                player2_phone=entry_req.player2_phone,
                player2_dob=entry_req.player2_dob,
                partner_confirmed=entry_req.partner_confirmed,
                club_or_pool_group=entry_req.club_or_pool_group,
                seed_rank=entry_req.seed_rank,
                entry_fee=int(round(float(categories_map[entry_req.category_id].entry_fee or 0))),
                payment_status=EntryPaymentStatus.PAYMENT_DONE.value,
                rejection_comment=None,
                status=EntryStatus.REGISTERED.value,
            )
            db.add(new_entry)

        await db.commit()
        await db.refresh(payment)
        return payment
    except IntegrityError as e:
        await db.rollback()
        raise HTTPException(status_code=409, detail=f"Registration conflict: {str(e)}")
    except Exception as e:
        await db.rollback()
        raise HTTPException(status_code=500, detail=f"Registration transaction error: {str(e)}")


@router.get("/tournaments/{tournament_id}/entries", response_model=List[EntryResponse])
@router.get("/admin/tournaments/{tournament_id}/entries", response_model=List[EntryResponse])
async def list_tournament_entries(
    tournament_id: uuid.UUID,
    category_id: Optional[uuid.UUID] = None,
    tournament: Tournament = Depends(get_owned_tournament_by_id),
    db: AsyncSession = Depends(get_db),
):
    stmt = select(Entry).where(Entry.tournament_id == tournament_id)
    if category_id:
        stmt = stmt.where(Entry.category_id == category_id)
    stmt = stmt.order_by(Entry.created_at.desc())
    result = await db.execute(stmt)
    return result.scalars().all()


@router.patch("/entries/{entry_id}/seeding", response_model=EntryResponse)
@router.patch("/admin/entries/{entry_id}/seeding", response_model=EntryResponse)
async def update_entry_seeding(
    entry_id: uuid.UUID,
    payload: EntrySeedingUpdate,
    entry: Entry = Depends(get_owned_entry),
    db: AsyncSession = Depends(get_db),
):
    """Assign Seed Rank (1-4 or None) and Club/Pool Group to an Entry in PostgreSQL."""
    try:
        if payload.seed_rank is not None:
            conflict_stmt = select(Entry).where(
                Entry.category_id == entry.category_id,
                Entry.seed_rank == payload.seed_rank,
                Entry.id != entry_id,
            )
            for conflicting in (await db.execute(conflict_stmt)).scalars().all():
                conflicting.seed_rank = None

        entry.seed_rank = payload.seed_rank
        if payload.club_or_pool_group is not None:
            clean_club = payload.club_or_pool_group.strip()
            entry.club_or_pool_group = clean_club if clean_club else entry.player1_city

        await db.commit()
        await db.refresh(entry)
        return entry
    except Exception as e:
        await db.rollback()
        raise HTTPException(status_code=400, detail=f"Failed to update seeding: {e}")


@router.patch("/entries/{entry_id}/partner", response_model=EntryResponse)
@router.patch("/admin/entries/{entry_id}/partner", response_model=EntryResponse)
async def confirm_or_update_entry_partner(
    entry_id: uuid.UUID,
    payload: EntryPartnerConfirmRequest,
    current_user: dict = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """
    Confirm or replace a doubles partner on an existing Entry in PostgreSQL.
    Accessible strictly by the entry's player1 (by player1_id or verified phone) OR the owning Organizer.
    """
    user_sub = str(current_user.get("sub") or "")
    user_role = (current_user.get("role") or "organizer").lower()

    stmt = (
        select(Entry, Category, Tournament)
        .join(Category, Entry.category_id == Category.id)
        .join(Tournament, Entry.tournament_id == Tournament.id)
        .where(Entry.id == entry_id)
    )
    row = (await db.execute(stmt)).first()
    if not row:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Entry not found")

    entry, category, tournament = row

    if user_role == "player":
        authorized_player = False
        if entry.player1_id and str(entry.player1_id) == user_sub:
            authorized_player = True
        else:
            try:
                p_row = (await db.execute(select(Player).where(Player.id == uuid.UUID(user_sub)))).scalar_one_or_none()
                if p_row and normalize_phone(entry.player1_phone) == normalize_phone(p_row.phone):
                    authorized_player = True
            except (ValueError, TypeError):
                pass
        if not authorized_player:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Only the registering primary player or tournament organizer can update this partner.",
            )
    else:
        if str(tournament.organizer_id) != user_sub:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Only the tournament organizer or registering player can update this partner.",
            )

    if category.event_type not in ["DOUBLES", "MIXED_DOUBLES"]:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Category '{category.code}' is not a doubles event.",
        )

    eligible, reason = validate_category_eligibility(
        cutoff=tournament.age_cutoff_date,
        event_type=category.event_type,
        min_individual_age=category.min_individual_age,
        max_individual_age=getattr(category, "max_individual_age", None),
        min_combined_age=getattr(category, "min_combined_age", None),
        p1_dob=entry.player1_dob,
        p2_dob=payload.dob,
    )
    if not eligible:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Partner eligibility failed for '{category.name}' ({category.code}): {reason}",
        )

    db_p2_id, _mem_p2_id, clean_name, clean_phone, clean_dob = await resolve_or_create_partner_player(
        db=db,
        partner_data=payload.model_dump(),
        category_label=f"{category.name} ({category.code})",
    )

    entry.player2_id = db_p2_id
    entry.player2_name = clean_name
    entry.player2_phone = clean_phone
    entry.player2_dob = clean_dob
    entry.partner_confirmed = True

    try:
        await db.commit()
        await db.refresh(entry)
        return entry
    except Exception as exc:
        await db.rollback()
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Failed to save confirmed partner: {exc}",
        )


def _normalize_phone_digits(raw: Optional[str]) -> str:
    digits = re.sub(r"\D+", "", raw or "")
    return digits[-10:] if len(digits) >= 10 else digits


async def _process_resubmit_payment(
    request: Request,
    current_player: Player,
    db: AsyncSession,
    path_entry_id: Optional[uuid.UUID] = None,
):
    """
    Shared handler for single-entry and multi-entry player payment retry.
    Accepts multipart/form-data (`data` JSON string + optional `screenshot` UploadFile) or JSON.
    """
    content_type = (request.headers.get("content-type") or "").lower()
    utr_raw = ""
    upi_raw = ""
    screenshot_url: Optional[str] = None
    uploaded_file = None
    raw_entry_ids: List[Any] = []

    if "multipart/form-data" in content_type or "application/x-www-form-urlencoded" in content_type:
        form = await request.form()
        data_field = form.get("data")
        parsed_data: dict = {}
        if isinstance(data_field, str) and data_field.strip():
            try:
                parsed_data = json.loads(data_field)
            except Exception as exc:
                raise HTTPException(
                    status_code=status.HTTP_400_BAD_REQUEST,
                    detail=f"Invalid JSON in form field 'data': {exc}",
                ) from exc

        utr_raw = str(parsed_data.get("utr_number") or form.get("utr_number") or "")
        upi_raw = str(parsed_data.get("upi_id_used") or form.get("upi_id_used") or "")
        if isinstance(parsed_data.get("entry_ids"), list):
            raw_entry_ids = parsed_data["entry_ids"]
        elif isinstance(form.get("entry_ids"), str) and form.get("entry_ids"):
            try:
                maybe_ids = json.loads(str(form.get("entry_ids")))
                if isinstance(maybe_ids, list):
                    raw_entry_ids = maybe_ids
            except Exception:
                raw_entry_ids = [s.strip() for s in str(form.get("entry_ids")).split(",") if s.strip()]

        maybe_file = form.get("screenshot")
        if maybe_file is not None and hasattr(maybe_file, "read") and getattr(maybe_file, "filename", None):
            uploaded_file = maybe_file
        elif isinstance(parsed_data.get("screenshot_url"), str) and parsed_data.get("screenshot_url"):
            screenshot_url = str(parsed_data["screenshot_url"]).strip()
        elif isinstance(form.get("screenshot_url"), str) and form.get("screenshot_url"):
            screenshot_url = str(form.get("screenshot_url")).strip()
    else:
        try:
            body = await request.json()
        except Exception:
            body = {}
        if isinstance(body, dict):
            utr_raw = str(body.get("utr_number") or "")
            upi_raw = str(body.get("upi_id_used") or "")
            if isinstance(body.get("entry_ids"), list):
                raw_entry_ids = body["entry_ids"]
            if isinstance(body.get("screenshot_url"), str) and body.get("screenshot_url"):
                screenshot_url = body["screenshot_url"].strip()

    if path_entry_id is not None and not raw_entry_ids:
        raw_entry_ids = [str(path_entry_id)]
    elif path_entry_id is not None and str(path_entry_id) not in [str(x) for x in raw_entry_ids]:
        raw_entry_ids = [str(path_entry_id), *raw_entry_ids]

    if not raw_entry_ids:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Please select at least one rejected category entry to resubmit payment.",
        )

    parsed_uuids: List[uuid.UUID] = []
    seen_uuids = set()
    for item in raw_entry_ids:
        try:
            uid = item if isinstance(item, uuid.UUID) else uuid.UUID(str(item).strip())
        except (ValueError, TypeError):
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=f"Invalid entry UUID '{item}'.",
            )
        if uid not in seen_uuids:
            seen_uuids.add(uid)
            parsed_uuids.append(uid)

    res = await db.execute(
        select(Entry, Category, Tournament)
        .join(Category, Entry.category_id == Category.id)
        .join(Tournament, Entry.tournament_id == Tournament.id)
        .where(Entry.id.in_(parsed_uuids))
    )
    rows = res.all()
    if len(rows) != len(parsed_uuids):
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="One or more entries were not found")

    tournament_ids = {t.id for _, _, t in rows}
    if len(tournament_ids) > 1:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="All entries in a single payment retry must belong to the same tournament.",
        )

    tournament = rows[0][2]
    p_phone = _normalize_phone_digits(current_player.phone)
    for entry, _, _ in rows:
        owns_entry = (
            entry.player1_id == current_player.id
            or entry.player2_id == current_player.id
            or (p_phone and p_phone == _normalize_phone_digits(entry.player1_phone))
            or (p_phone and p_phone == _normalize_phone_digits(getattr(entry, "player2_phone", None)))
        )
        if not owns_entry:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="You can only resubmit payment details for your own tournament entries.",
            )

        current_ps = getattr(entry, "payment_status", None) or EntryPaymentStatus.PAYMENT_DONE.value
        if current_ps != EntryPaymentStatus.PAYMENT_PENDING.value:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Payment resubmission is only allowed for entries with PAYMENT_PENDING status.",
            )

    clean_utr = utr_raw.strip().upper()
    if len(clean_utr) < 6 or len(clean_utr) > 64:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Please provide a valid UTR / UPI transaction reference (6-64 characters).",
        )

    dup_res = await db.execute(
        select(PaymentSubmission).where(
            PaymentSubmission.tournament_id == tournament.id,
            PaymentSubmission.utr_number == clean_utr,
        )
    )
    if dup_res.scalars().first():
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Duplicate payment reference: UTR '{clean_utr}' has already been submitted for this tournament.",
        )

    if uploaded_file is not None:
        screenshot_url = await compress_and_upload_receipt(uploaded_file, tournament.slug)

    upi_list = getattr(tournament, "upi_ids", None)
    fallback_upi = upi_list[0] if isinstance(upi_list, list) and upi_list else ""
    chosen_upi = upi_raw.strip() or fallback_upi

    total_fee = sum(
        int(getattr(entry, "entry_fee", 0) or round(float(category.entry_fee or 0)))
        for entry, category, _ in rows
    )
    first_entry = rows[0][0]
    new_payment = PaymentSubmission(
        id=uuid.uuid4(),
        tournament_id=tournament.id,
        primary_player_name=current_player.full_name or first_entry.player1_name,
        primary_phone=current_player.phone or first_entry.player1_phone,
        upi_id_used=chosen_upi,
        expected_amount=float(total_fee),
        utr_number=clean_utr,
        screenshot_url=screenshot_url or "",
        verification_status=PaymentVerificationStatus.PENDING.value,
        reviewer_comment=None,
        created_at=datetime.now(timezone.utc),
    )

    try:
        db.add(new_payment)
        await db.flush()

        updated_entry_ids: List[str] = []
        for entry, _, _ in rows:
            if entry.player1_id is None and p_phone and p_phone == _normalize_phone_digits(entry.player1_phone):
                entry.player1_id = current_player.id
            entry.payment_id = new_payment.id
            entry.payment_status = EntryPaymentStatus.PAYMENT_DONE.value
            entry.rejection_comment = None
            entry.status = EntryStatus.REGISTERED.value
            updated_entry_ids.append(str(entry.id))

        await db.commit()
        return {
            "status": "success",
            "entry_id": updated_entry_ids[0],
            "entry_ids": updated_entry_ids,
            "payment_id": str(new_payment.id),
            "payment_status": EntryPaymentStatus.PAYMENT_DONE.value,
            "entry_status": EntryStatus.REGISTERED.value,
            "utr_number": new_payment.utr_number,
            "upi_id_used": new_payment.upi_id_used,
            "screenshot_url": new_payment.screenshot_url,
            "expected_amount": total_fee,
        }
    except IntegrityError as exc:
        await db.rollback()
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=f"UTR resubmission conflict: {exc}") from exc
    except Exception as exc:
        await db.rollback()
        raise HTTPException(status_code=status.HTTP_500_INTERNAL_SERVER_ERROR, detail=f"Failed to resubmit payment: {exc}") from exc


@router.post("/entries/resubmit-payment")
async def resubmit_multiple_entry_payments(
    request: Request,
    current_player: Player = Depends(get_current_player),
    db: AsyncSession = Depends(get_db),
):
    """
    Allows an authenticated player to pay for 1 or multiple rejected (PAYMENT_PENDING) entries
    in a single UPI transfer and resubmit UTR + optional receipt screenshot.
    """
    return await _process_resubmit_payment(
        request=request,
        current_player=current_player,
        db=db,
        path_entry_id=None,
    )


@router.post("/entries/{entry_id}/resubmit-payment")
async def resubmit_entry_payment(
    entry_id: uuid.UUID,
    request: Request,
    current_player: Player = Depends(get_current_player),
    db: AsyncSession = Depends(get_db),
):
    """
    Allows an authenticated player to resubmit a corrected UTR / fresh receipt screenshot
    for a rejected entry (payment_status == PAYMENT_PENDING).
    """
    return await _process_resubmit_payment(
        request=request,
        current_player=current_player,
        db=db,
        path_entry_id=entry_id,
    )
