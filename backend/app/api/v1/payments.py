import uuid
from datetime import datetime, timezone
from typing import List, Optional
from fastapi import APIRouter, Body, Depends, HTTPException, status
from sqlalchemy import select, update
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.deps import get_current_organizer, get_owned_payment, get_owned_tournament_by_id
from app.core.database import get_db
from app.models.entry import Entry, EntryPaymentStatus, EntryStatus
from app.models.organizer import Organizer
from app.models.payment import PaymentSubmission, PaymentVerificationStatus
from app.models.tournament import Tournament
from app.schemas.payment import (
    BulkApproveEntriesRequest,
    PaymentReviewRequest,
    PaymentSubmissionResponse,
    PaymentVerificationUpdate,
)

router = APIRouter(tags=["Payments & Verification"])


@router.get("/tournaments/{tournament_id}/payments", response_model=List[PaymentSubmissionResponse])
@router.get("/admin/tournaments/{tournament_id}/payments", response_model=List[PaymentSubmissionResponse])
async def list_tournament_payments(
    tournament_id: uuid.UUID,
    status_filter: Optional[str] = None,
    tournament: Tournament = Depends(get_owned_tournament_by_id),
    db: AsyncSession = Depends(get_db),
):
    stmt = select(PaymentSubmission).where(PaymentSubmission.tournament_id == tournament_id)
    if status_filter:
        stmt = stmt.where(PaymentSubmission.verification_status == status_filter)
    stmt = stmt.order_by(PaymentSubmission.created_at.desc())
    result = await db.execute(stmt)
    return result.scalars().all()


@router.patch("/payments/{payment_id}/verify", response_model=PaymentSubmissionResponse)
@router.patch("/admin/payments/{payment_id}/verify", response_model=PaymentSubmissionResponse)
async def verify_payment(
    payment_id: uuid.UUID,
    payload: PaymentVerificationUpdate,
    payment: PaymentSubmission = Depends(get_owned_payment),
    db: AsyncSession = Depends(get_db),
):
    try:
        payment.verification_status = payload.verification_status
        payment.verified_at = datetime.now(timezone.utc)
        if not payment.created_at:
            payment.created_at = datetime.now(timezone.utc)

        clean_comment = payload.comment.strip() if payload.comment and payload.comment.strip() else None

        if payload.verification_status == PaymentVerificationStatus.APPROVED.value:
            payment.reviewer_comment = clean_comment
            await db.execute(
                update(Entry)
                .where(Entry.payment_id == payment_id)
                .values(
                    status=EntryStatus.REGISTERED.value,
                    payment_status=EntryPaymentStatus.APPROVED.value,
                    rejection_comment=None,
                )
            )
        else:
            if clean_comment is not None:
                payment.reviewer_comment = clean_comment
            rejection_reason = clean_comment or "Payment incomplete / rejected by organizer"
            await db.execute(
                update(Entry)
                .where(Entry.payment_id == payment_id)
                .values(
                    status=EntryStatus.REGISTERED.value,
                    payment_status=EntryPaymentStatus.PAYMENT_PENDING.value,
                    rejection_comment=rejection_reason,
                )
            )

        await db.commit()
        await db.refresh(payment)
        return payment
    except Exception as e:
        await db.rollback()
        raise HTTPException(status_code=400, detail=f"Failed to verify payment: {e}")


@router.post("/payments/{payment_id}/review", response_model=PaymentSubmissionResponse)
@router.post("/admin/payments/{payment_id}/review", response_model=PaymentSubmissionResponse)
async def review_payment_entries(
    payment_id: uuid.UUID,
    payload: PaymentReviewRequest,
    payment: PaymentSubmission = Depends(get_owned_payment),
    db: AsyncSession = Depends(get_db),
):
    """Granularly approve or reject individual category entries bundled under one payment submission."""
    res = await db.execute(select(Entry).where(Entry.payment_id == payment_id))
    linked_entries = list(res.scalars().all())
    linked_map = {e.id: e for e in linked_entries}

    if payload.approve_all:
        approved_set = set(linked_map.keys())
        rejected_set = set()
    else:
        approved_set = set(payload.approved_entry_ids or [])
        rejected_set = set(payload.rejected_entry_ids or [])

        if approved_set & rejected_set:
            raise HTTPException(
                status_code=400,
                detail="An entry cannot be both approved and rejected in the same review request.",
            )

        if not approved_set and not rejected_set:
            raise HTTPException(
                status_code=400,
                detail="Provide at least one entry in approved_entry_ids or rejected_entry_ids.",
            )

        unknown_ids = (approved_set | rejected_set) - set(linked_map.keys())
        if unknown_ids:
            raise HTTPException(
                status_code=400,
                detail="One or more specified entry IDs do not belong to this payment submission.",
            )

    clean_comment = payload.comment.strip() if payload.comment and payload.comment.strip() else None
    rejection_reason = clean_comment or "Payment incomplete / rejected by organizer"

    try:
        for entry_id in approved_set:
            entry = linked_map[entry_id]
            entry.status = EntryStatus.REGISTERED.value
            entry.payment_status = EntryPaymentStatus.APPROVED.value
            entry.rejection_comment = None

        for entry_id in rejected_set:
            entry = linked_map[entry_id]
            entry.status = EntryStatus.REGISTERED.value
            entry.payment_status = EntryPaymentStatus.PAYMENT_PENDING.value
            entry.rejection_comment = rejection_reason

        all_statuses = {e.payment_status for e in linked_entries}
        if all_statuses == {EntryPaymentStatus.APPROVED.value} or not linked_entries:
            payment.verification_status = PaymentVerificationStatus.APPROVED.value
            payment.reviewer_comment = clean_comment
        elif EntryPaymentStatus.APPROVED.value in all_statuses:
            payment.verification_status = PaymentVerificationStatus.PARTIALLY_APPROVED.value
            payment.reviewer_comment = clean_comment
        else:
            payment.verification_status = PaymentVerificationStatus.REJECTED.value
            payment.reviewer_comment = clean_comment

        payment.verified_at = datetime.now(timezone.utc)
        if not payment.created_at:
            payment.created_at = datetime.now(timezone.utc)

        await db.commit()
        await db.refresh(payment)
        return payment
    except HTTPException:
        await db.rollback()
        raise
    except Exception as e:
        await db.rollback()
        raise HTTPException(status_code=400, detail=f"Failed to review payment: {e}")


@router.post("/admin/entries/bulk-approve")
@router.post("/entries/bulk-approve")
async def bulk_approve_entries(
    payload: BulkApproveEntriesRequest,
    current_organizer: Organizer = Depends(get_current_organizer),
    db: AsyncSession = Depends(get_db),
):
    """
    Allows an authenticated organizer to select and approve 1 or more entries (including
    resubmitted PAYMENT_DONE or previously rejected PAYMENT_PENDING entries) in one click,
    recomputing parent PaymentSubmission verification statuses cleanly.
    """
    unique_ids = list(dict.fromkeys(payload.entry_ids or []))
    if not unique_ids:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Provide at least one entry_id in entry_ids.",
        )

    res = await db.execute(
        select(Entry, Tournament)
        .join(Tournament, Entry.tournament_id == Tournament.id)
        .where(Entry.id.in_(unique_ids))
    )
    rows = res.all()
    if len(rows) != len(unique_ids):
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="One or more entries not found")

    for _, tourney in rows:
        if str(tourney.organizer_id) != str(current_organizer.id):
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="One or more entries not found")

    now_utc = datetime.now(timezone.utc)
    affected_payment_ids = set()
    try:
        for entry, _ in rows:
            entry.payment_status = EntryPaymentStatus.APPROVED.value
            entry.rejection_comment = None
            entry.status = EntryStatus.REGISTERED.value
            if entry.payment_id:
                affected_payment_ids.add(entry.payment_id)

        await db.flush()

        for pid in affected_payment_ids:
            pay = (
                await db.execute(select(PaymentSubmission).where(PaymentSubmission.id == pid))
            ).scalar_one_or_none()
            if not pay:
                continue
            sib_res = await db.execute(select(Entry).where(Entry.payment_id == pid))
            siblings = list(sib_res.scalars().all())
            sib_statuses = {s.payment_status for s in siblings}
            if sib_statuses == {EntryPaymentStatus.APPROVED.value}:
                pay.verification_status = PaymentVerificationStatus.APPROVED.value
                pay.reviewer_comment = None
                pay.verified_at = now_utc
            elif EntryPaymentStatus.APPROVED.value in sib_statuses:
                pay.verification_status = PaymentVerificationStatus.PARTIALLY_APPROVED.value
                pay.verified_at = now_utc

        await db.commit()
        return {
            "status": "success",
            "approved_count": len(rows),
            "approved_entry_ids": [str(e.id) for e, _ in rows],
        }
    except HTTPException:
        await db.rollback()
        raise
    except Exception as exc:
        await db.rollback()
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Bulk entry approval failed: {exc}",
        ) from exc


@router.post("/payments/{payment_id}/approve", response_model=PaymentSubmissionResponse)
@router.post("/admin/payments/{payment_id}/approve", response_model=PaymentSubmissionResponse)
async def approve_payment(
    payment_id: uuid.UUID,
    payload: Optional[PaymentVerificationUpdate] = Body(default=None),
    payment: PaymentSubmission = Depends(get_owned_payment),
    db: AsyncSession = Depends(get_db),
):
    """1-Click Payment Approval: Flips payment to APPROVED and linked entries to payment_status=APPROVED (status remains REGISTERED)."""
    return await verify_payment(
        payment_id=payment_id,
        payload=PaymentVerificationUpdate(
            verification_status="APPROVED",
            comment=payload.comment if payload else None,
        ),
        payment=payment,
        db=db,
    )


@router.post("/payments/{payment_id}/reject", response_model=PaymentSubmissionResponse)
@router.post("/admin/payments/{payment_id}/reject", response_model=PaymentSubmissionResponse)
async def reject_payment(
    payment_id: uuid.UUID,
    payload: Optional[PaymentVerificationUpdate] = Body(default=None),
    payment: PaymentSubmission = Depends(get_owned_payment),
    db: AsyncSession = Depends(get_db),
):
    """1-Click Payment Rejection: Flips payment to REJECTED and linked entries to PAYMENT_PENDING without cancelling registration."""
    return await verify_payment(
        payment_id=payment_id,
        payload=PaymentVerificationUpdate(
            verification_status="REJECTED",
            comment=payload.comment if payload else None,
        ),
        payment=payment,
        db=db,
    )
