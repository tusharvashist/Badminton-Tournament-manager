import uuid
from datetime import datetime
from decimal import Decimal
from typing import Optional, List
from pydantic import BaseModel, Field


class PaymentSubmissionBase(BaseModel):
    primary_player_name: str = Field(..., max_length=120)
    primary_phone: str = Field(..., max_length=20)
    upi_id_used: str = Field(..., max_length=100)
    expected_amount: Decimal = Field(..., ge=0)
    utr_number: str = Field(..., max_length=20, min_length=6)
    screenshot_url: str


class PaymentSubmissionCreate(PaymentSubmissionBase):
    tournament_id: uuid.UUID


class PaymentVerificationUpdate(BaseModel):
    verification_status: str = Field(..., example="APPROVED")  # PENDING, APPROVED, REJECTED, PARTIALLY_APPROVED
    comment: Optional[str] = None


class PaymentReviewRequest(BaseModel):
    approved_entry_ids: List[uuid.UUID] = []
    rejected_entry_ids: List[uuid.UUID] = []
    approve_all: bool = False
    comment: Optional[str] = None


class BulkApproveEntriesRequest(BaseModel):
    entry_ids: List[uuid.UUID]


class PaymentSubmissionResponse(PaymentSubmissionBase):
    id: uuid.UUID
    tournament_id: uuid.UUID
    verification_status: str
    reviewer_comment: Optional[str] = None
    verified_at: Optional[datetime] = None
    created_at: datetime

    class Config:
        from_attributes = True
