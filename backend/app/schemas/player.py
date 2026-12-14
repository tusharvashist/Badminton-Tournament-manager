import uuid
from datetime import date, datetime
from typing import List, Optional, Dict, Any
from pydantic import BaseModel, EmailStr, Field


class PlayerBase(BaseModel):
    full_name: str = Field(..., min_length=1, max_length=150)
    email: EmailStr
    phone: str = Field(..., min_length=6, max_length=20)
    dob: date
    gender: str = Field(..., max_length=20)
    state: str = Field(..., min_length=1, max_length=100)
    city: str = Field(..., min_length=1, max_length=100)
    club_name: Optional[str] = Field(None, max_length=150)


class PlayerCreate(PlayerBase):
    password: str = Field(..., min_length=6)


class PlayerUpdate(BaseModel):
    full_name: Optional[str] = Field(None, min_length=1, max_length=150)
    phone: Optional[str] = Field(None, min_length=6, max_length=20)
    dob: Optional[date] = None
    gender: Optional[str] = Field(None, max_length=20)
    state: Optional[str] = Field(None, min_length=1, max_length=100)
    city: Optional[str] = Field(None, min_length=1, max_length=100)
    club_name: Optional[str] = Field(None, max_length=150)


class PlayerResponse(BaseModel):
    id: uuid.UUID
    full_name: str
    email: EmailStr
    phone: str
    dob: date
    gender: str
    state: str
    city: str
    club_name: Optional[str] = None
    role: str = "player"
    created_at: Optional[datetime] = None

    class Config:
        from_attributes = True


class StateCountItem(BaseModel):
    state: str
    count: int


class CityCountItem(BaseModel):
    state: str
    city: str
    count: int


class PlayerDirectoryResponse(BaseModel):
    players: List[PlayerResponse]
    total: int
    state_counts: List[StateCountItem] = []
    city_counts: List[CityCountItem] = []


class PlayerRegistrationItem(BaseModel):
    entry_id: uuid.UUID
    tournament_id: uuid.UUID
    tournament_slug: str
    tournament_title: str
    tournament_venue: Optional[str] = None
    tournament_start_date: Optional[str] = None
    tournament_upi_ids: List[str] = []
    primary_upi_id: Optional[str] = None
    category_id: uuid.UUID
    category_code: str
    category_name: str
    event_type: str
    entry_fee: float
    entry_status: str
    partner_confirmed: bool = True
    player2_id: Optional[uuid.UUID] = None
    player2_name: Optional[str] = None
    player2_phone: Optional[str] = None
    player2_dob: Optional[str] = None
    player1_dob: Optional[str] = None
    tournament_age_cutoff_date: Optional[str] = None
    min_individual_age: Optional[int] = 0
    max_individual_age: Optional[int] = None
    min_combined_age: Optional[int] = None
    club_or_pool_group: Optional[str] = None
    seed_rank: Optional[int] = None
    payment_id: Optional[uuid.UUID] = None
    utr_number: Optional[str] = None
    verification_status: str = "PENDING"
    payment_status: str = "PAYMENT_DONE"
    rejection_comment: Optional[str] = None
    screenshot_url: Optional[str] = None
    expected_amount: float = 0.0
    created_at: Optional[str] = None


class PlayerUpcomingMatchItem(BaseModel):
    match_id: uuid.UUID
    tournament_slug: Optional[str] = None
    tournament_title: Optional[str] = None
    category_id: uuid.UUID
    category_code: Optional[str] = None
    category_name: Optional[str] = None
    round_number: int
    match_number: int
    court_number: Optional[str] = None
    status: str = "SCHEDULED"
    score_text: Optional[str] = None
    opponent_name: str = "TBD"
    partner_name: Optional[str] = None
    is_bye: bool = False


class PlayerMeDashboardResponse(BaseModel):
    player: PlayerResponse
    registrations: List[PlayerRegistrationItem] = []
    entries: List[PlayerRegistrationItem] = []
    upcoming_matches: List[PlayerUpcomingMatchItem] = []
