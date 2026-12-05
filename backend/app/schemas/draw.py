import uuid
from typing import List, Optional, Dict, Any
from pydantic import BaseModel, Field, model_validator, ConfigDict
from app.schemas.entry import EntryResponse


class DrawMatchBase(BaseModel):
    round_number: int = Field(..., ge=1, example=1)
    match_number: int = Field(..., ge=1, example=1)
    slot_a_entry_id: Optional[uuid.UUID] = None
    slot_b_entry_id: Optional[uuid.UUID] = None
    is_bye: bool = False
    winner_entry_id: Optional[uuid.UUID] = None
    score_text: Optional[str] = Field(None, max_length=100, example="15-12, 13-15, 15-11")
    court_number: Optional[str] = Field(None, max_length=20, example="Court 1")
    status: str = Field(default="SCHEDULED", example="SCHEDULED")


class DrawMatchCreate(DrawMatchBase):
    category_id: uuid.UUID


class DrawMatchScoreUpdate(BaseModel):
    score_text: Optional[str] = Field(None, example="15-12, 13-15, 15-11")
    winner_entry_id: Optional[uuid.UUID] = None
    court_number: Optional[str] = Field(None, example="Court 1")
    status: Optional[str] = Field(None, example="COMPLETED")


class MatchAdminUpdateRequest(BaseModel):
    court_number: Optional[str] = Field(None, max_length=20, example="Court 1")
    score_text: Optional[str] = Field(None, max_length=100, example="15-12, 13-15, 15-11")
    status: Optional[str] = Field(None, example="COMPLETED")
    winner_entry_id: Optional[uuid.UUID] = None


class DrawMatchResponse(DrawMatchBase):
    id: uuid.UUID
    category_id: uuid.UUID
    slot_a_entry: Optional[EntryResponse] = None
    slot_b_entry: Optional[EntryResponse] = None
    winner_entry: Optional[EntryResponse] = None

    class Config:
        from_attributes = True


class BracketRound(BaseModel):
    round_number: int
    round_name: str
    matches: List[DrawMatchResponse]


class DrawBracketResponse(BaseModel):
    category_id: uuid.UUID
    category_code: str
    category_name: str
    bracket_size: int
    rounds: List[BracketRound]
    is_published: bool = True


class DrawSlotSwapRequest(BaseModel):
    model_config = ConfigDict(extra="ignore")

    slot_index_a: Optional[int] = Field(None, ge=0, description="0-based or 1-based slot index in Round 1")
    slot_index_b: Optional[int] = Field(None, ge=0, description="0-based or 1-based slot index in Round 1")
    slot_a: Optional[int] = Field(None, ge=0, description="Alias for slot_index_a")
    slot_b: Optional[int] = Field(None, ge=0, description="Alias for slot_index_b")
    is_one_based: Optional[bool] = Field(None, description="Explicit flag if indices are 1-based")

    @model_validator(mode="after")
    def populate_indices(self):
        if self.slot_index_a is None and self.slot_a is not None:
            self.slot_index_a = self.slot_a
        if self.slot_index_b is None and self.slot_b is not None:
            self.slot_index_b = self.slot_b
        if self.slot_a is None and self.slot_index_a is not None:
            self.slot_a = self.slot_index_a
        if self.slot_b is None and self.slot_index_b is not None:
            self.slot_b = self.slot_index_b
        if self.slot_index_a is None or self.slot_index_b is None:
            raise ValueError("Both slot_index_a (or slot_a) and slot_index_b (or slot_b) must be provided.")
        return self


class DrawPublishRequest(BaseModel):
    is_live: bool = Field(default=True, description="Publish or unpublish draw to public view")


class PodiumEntryInfo(BaseModel):
    entry_id: uuid.UUID
    display_name: str
    player1_name: str
    player2_name: Optional[str] = None
    club_or_pool_group: Optional[str] = None
    city: Optional[str] = None
    prize_amount: int = 0
    medal: str = "GOLD"  # GOLD, SILVER, BRONZE


class CategoryPodiumResponse(BaseModel):
    category_id: uuid.UUID
    category_code: str
    category_name: str
    is_completed: bool = False
    status_label: str = "In Progress"
    unlocked_tier: str = "Tier 1"
    total_entries: int = 0
    first_place: Optional[PodiumEntryInfo] = None
    second_place: Optional[PodiumEntryInfo] = None
    third_place: List[PodiumEntryInfo] = []
    final_score: Optional[str] = None
    prize_summary: Dict[str, Any] = {}


class MatchListItemResponse(BaseModel):
    id: uuid.UUID
    category_id: uuid.UUID
    category_code: str
    category_name: str
    round_number: int
    round_name: str
    match_number: int
    court_number: Optional[str] = None
    status: str = "SCHEDULED"
    score_text: Optional[str] = None
    is_bye: bool = False
    slot_a_entry: Optional[EntryResponse] = None
    slot_b_entry: Optional[EntryResponse] = None
    winner_entry: Optional[EntryResponse] = None
