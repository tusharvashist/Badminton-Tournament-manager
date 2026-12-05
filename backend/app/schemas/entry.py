import uuid
from datetime import date, datetime
from decimal import Decimal
from typing import List, Optional
from pydantic import BaseModel, Field


class EntryBase(BaseModel):
    player1_name: str = Field(..., max_length=120)
    player1_phone: str = Field(..., max_length=20)
    player1_dob: date
    player1_city: str = Field(..., max_length=100)

    player2_name: Optional[str] = Field(None, max_length=120)
    player2_phone: Optional[str] = Field(None, max_length=20)
    player2_dob: Optional[date] = None
    partner_confirmed: bool = True

    club_or_pool_group: Optional[str] = Field(None, max_length=100, example="Gurgaon-Academy-A")
    seed_rank: Optional[int] = Field(None, ge=1, le=16)


class EntryCreate(EntryBase):
    category_id: uuid.UUID


class EntryResponse(EntryBase):
    id: uuid.UUID
    tournament_id: uuid.UUID
    category_id: uuid.UUID
    payment_id: Optional[uuid.UUID] = None
    player1_id: Optional[uuid.UUID] = None
    player2_id: Optional[uuid.UUID] = None
    entry_fee: int = 0
    payment_status: str = "PAYMENT_DONE"
    rejection_comment: Optional[str] = None
    status: str
    created_at: Optional[datetime] = None
    display_name: Optional[str] = None

    class Config:
        from_attributes = True


class MultiEntryCheckoutRequest(BaseModel):
    tournament_id: uuid.UUID
    primary_player_name: str = Field(..., max_length=120)
    primary_phone: str = Field(..., max_length=20)
    upi_id_used: str = Field(..., max_length=100)
    utr_number: str = Field(..., max_length=20, min_length=6)
    screenshot_url: str = Field(default="https://placehold.co/400x600/png?text=Payment+Screenshot")
    entries: List[EntryCreate]


class EntrySeedingUpdate(BaseModel):
    seed_rank: Optional[int] = Field(None, ge=1, le=4)
    club_or_pool_group: Optional[str] = Field(None, max_length=100)


class EntryPartnerConfirmRequest(BaseModel):
    full_name: str = Field(..., min_length=1, max_length=150)
    email: str = Field(..., min_length=3, max_length=255)
    phone: str = Field(..., min_length=6, max_length=20)
    password: Optional[str] = Field(None, min_length=6)
    dob: date
    gender: str = Field(..., max_length=20)
    state: str = Field(..., min_length=1, max_length=100)
    city: str = Field(..., min_length=1, max_length=100)
    club_name: Optional[str] = Field(None, max_length=150)

