import uuid
from datetime import date, datetime
from decimal import Decimal
from typing import Any, Dict, List, Optional
from pydantic import BaseModel, Field


class CategoryBase(BaseModel):
    code: str = Field(..., max_length=30, example="MD80+")
    name: str = Field(..., max_length=100, example="Men's Doubles 80+ (min age 35)")
    event_type: str = Field(..., example="DOUBLES")  # SINGLES, DOUBLES, MIXED_DOUBLES
    gender_rule: str = Field(..., example="MALE")    # MALE, FEMALE, MIXED
    min_individual_age: Optional[int] = Field(default=0, ge=0, example=35)
    max_individual_age: Optional[int] = Field(default=None, ge=0, example=55)
    min_combined_age: Optional[int] = Field(None, ge=0, example=80)
    entry_fee: Decimal = Field(..., ge=0, example=3000.00)
    draw_size: int = Field(default=16, ge=4, le=128)
    min_entries_required: int = Field(default=4, ge=1, le=128, example=4)
    prize_tiers: Optional[Dict[str, Any]] = Field(
        default=None,
        example={"8-15": {"1st": 3000, "2nd": 2000}, "16+": {"1st": 5000, "2nd": 4000}}
    )


class CategoryCreate(CategoryBase):
    pass


class CategoryResponse(CategoryBase):
    id: uuid.UUID
    tournament_id: uuid.UUID
    entry_count: int = 0
    unlocked_prize_tier: Optional[str] = "Below 8 (Tier 1 Locked)"
    prize_summary: Optional[Dict[str, Any]] = None
    next_tier_remaining: Optional[int] = 8

    class Config:
        from_attributes = True


class TournamentBase(BaseModel):
    slug: str = Field(..., max_length=150, example="city-open-badminton-championship")
    title: str = Field(..., max_length=200, example="City Open Badminton Championship")
    venue: Optional[str] = Field(default="", example="Central Indoor Stadium")
    city: Optional[str] = Field(default="", max_length=100, example="New Delhi")
    venue_name: Optional[str] = Field(default="", max_length=200, example="Central Indoor Stadium")
    venue_address: Optional[str] = Field(default="", example="Sports Complex, New Delhi")
    latitude: Optional[float] = Field(default=None, example=28.6139)
    longitude: Optional[float] = Field(default=None, example=77.2090)
    google_maps_url: Optional[str] = Field(
        default=None,
        example="https://www.google.com/maps/search/?api=1&query=28.6139,77.2090"
    )
    start_date: date
    end_date: date
    registration_deadline: datetime
    age_cutoff_date: date = Field(..., example="2026-12-31")
    upi_ids: List[str] = Field(..., example=["organizer@upi"])
    max_non_mixed_events: int = Field(default=3, ge=1, le=10)
    max_mixed_events: int = Field(default=1, ge=0, le=5)
    format: str = Field(default="KNOCKOUT", max_length=30, example="KNOCKOUT")
    league_mode: Optional[str] = Field(default=None, max_length=30, example="POOL_TEAMS")
    pool_size: Optional[int] = Field(default=None, ge=6, le=8, example=6)
    status: str = Field(default="OPEN", max_length=30)


class TournamentCreate(TournamentBase):
    categories: Optional[List[CategoryCreate]] = None
    preset_template: Optional[str] = None  # e.g., "VETERANS_37", "OPEN_JUNIOR_SENIOR"


class TournamentCloneRequest(BaseModel):
    new_slug: str = Field(..., max_length=150, example="city-open-2027")
    new_title: str = Field(..., max_length=200, example="City Open Badminton Championship 2027")
    start_date: Optional[date] = None
    end_date: Optional[date] = None
    registration_deadline: Optional[datetime] = None
    age_cutoff_date: Optional[date] = None
    venue: Optional[str] = None
    city: Optional[str] = None
    venue_name: Optional[str] = None
    venue_address: Optional[str] = None
    latitude: Optional[float] = None
    longitude: Optional[float] = None
    google_maps_url: Optional[str] = None
    upi_ids: Optional[List[str]] = None


class TournamentStatusUpdate(BaseModel):
    status: str = Field(..., max_length=30, example="CLOSED")


class TournamentUpdate(BaseModel):
    title: Optional[str] = Field(None, min_length=1, max_length=200)
    venue: Optional[str] = None
    city: Optional[str] = Field(None, max_length=100)
    venue_name: Optional[str] = Field(None, max_length=200)
    venue_address: Optional[str] = None
    latitude: Optional[float] = None
    longitude: Optional[float] = None
    google_maps_url: Optional[str] = None
    start_date: Optional[date] = None
    end_date: Optional[date] = None
    registration_deadline: Optional[datetime] = None
    age_cutoff_date: Optional[date] = None
    upi_ids: Optional[List[str]] = None
    max_non_mixed_events: Optional[int] = Field(None, ge=1, le=10)
    max_mixed_events: Optional[int] = Field(None, ge=0, le=5)
    format: Optional[str] = Field(None, max_length=30)
    league_mode: Optional[str] = Field(None, max_length=30)
    pool_size: Optional[int] = Field(None, ge=6, le=8)
    status: Optional[str] = Field(None, max_length=30)


class TournamentResponse(TournamentBase):
    id: uuid.UUID
    organizer_id: uuid.UUID
    created_at: Optional[datetime] = None
    categories: List[CategoryResponse] = []

    class Config:
        from_attributes = True


class TournamentDetailResponse(TournamentResponse):
    total_entries: int = 0
    total_payments: int = 0
    primary_upi_id: Optional[str] = None
    upi_deep_link: Optional[str] = None


# ---------------------------------------------------------------------------
# Multi-Category Storefront Registration Schemas
# ---------------------------------------------------------------------------

class RegistrationPartnerDetails(BaseModel):
    full_name: Optional[str] = Field(None, max_length=150)
    email: Optional[str] = Field(None, max_length=255)
    phone: Optional[str] = Field(None, max_length=20)
    password: Optional[str] = Field(None, max_length=128)
    dob: Optional[date] = None
    gender: Optional[str] = Field(None, max_length=20)
    state: Optional[str] = Field(None, max_length=100)
    city: Optional[str] = Field(None, max_length=100)
    club_name: Optional[str] = Field(None, max_length=150)


class TournamentRegistrationCategoryItem(BaseModel):
    category_id: Optional[uuid.UUID] = None
    category_code: Optional[str] = None
    partner_confirmed: bool = True
    player2_name: Optional[str] = Field(None, max_length=120)
    player2_email: Optional[str] = Field(None, max_length=255)
    player2_phone: Optional[str] = Field(None, max_length=20)
    player2_password: Optional[str] = Field(None, max_length=128)
    player2_dob: Optional[date] = None
    player2_gender: Optional[str] = Field(None, max_length=20)
    player2_state: Optional[str] = Field(None, max_length=100)
    player2_city: Optional[str] = Field(None, max_length=100)
    player2_club_name: Optional[str] = Field(None, max_length=150)
    partner: Optional[RegistrationPartnerDetails] = None


class TournamentRegistrationRequest(BaseModel):
    primary_player_name: str = Field(..., min_length=2, max_length=120)
    primary_phone: str = Field(..., min_length=10, max_length=20)
    primary_dob: date
    primary_city: str = Field(..., min_length=2, max_length=100)
    primary_gender: Optional[str] = Field("MALE", example="MALE")  # MALE, FEMALE
    club_or_pool_group: Optional[str] = Field(None, max_length=100)
    pay_later: bool = Field(default=False)
    upi_id_used: Optional[str] = Field(default=None, max_length=100)
    utr_number: Optional[str] = Field(default=None, max_length=30)
    screenshot_url: Optional[str] = None
    categories: List[TournamentRegistrationCategoryItem] = Field(..., min_items=1)


class RegisteredCategoryInfo(BaseModel):
    category_id: uuid.UUID
    category_code: str
    category_name: str
    event_type: str
    entry_fee: Decimal
    partner_confirmed: bool = True
    player2_name: Optional[str] = None
    player2_dob: Optional[date] = None


class TournamentRegistrationResponse(BaseModel):
    success: bool = True
    pay_later: bool = False
    registration_ref: str
    payment_id: Optional[uuid.UUID] = None
    primary_player_name: str
    primary_phone: str
    expected_amount: Decimal
    utr_number: str = ""
    screenshot_url: str = ""
    verification_status: str = "PENDING"
    payment_status: str = "PAYMENT_DONE"
    registered_categories: List[RegisteredCategoryInfo]
    upi_deep_link: str
    qr_code_data_uri: str
    created_at: datetime
    message: str = "Registration submitted successfully! UTR payment verification pending."
