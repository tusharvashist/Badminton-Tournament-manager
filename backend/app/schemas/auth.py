import uuid
from datetime import date, datetime
from typing import Optional, Literal, Dict, Any
from pydantic import BaseModel, EmailStr, Field, model_validator
from app.schemas.player import PlayerResponse


class OrganizerBase(BaseModel):
    full_name: str = Field(..., max_length=120)
    email: EmailStr
    phone: str = Field(..., max_length=20)


class OrganizerCreate(OrganizerBase):
    password: str = Field(..., min_length=6)


class OrganizerResponse(OrganizerBase):
    id: uuid.UUID
    role: str = "organizer"
    created_at: datetime

    class Config:
        from_attributes = True


class UnifiedRegisterRequest(BaseModel):
    role: Literal["organizer", "player"] = "organizer"
    full_name: str = Field(..., min_length=1, max_length=150)
    email: EmailStr
    phone: str = Field(..., min_length=6, max_length=20)
    password: str = Field(..., min_length=6)

    # Player-specific fields (required when role == "player")
    dob: Optional[date] = None
    gender: Optional[str] = Field(None, max_length=20)
    state: Optional[str] = Field(None, max_length=100)
    city: Optional[str] = Field(None, max_length=100)
    club_name: Optional[str] = Field(None, max_length=150)

    @model_validator(mode="after")
    def validate_player_fields(self):
        if self.role == "player":
            missing = []
            if self.dob is None:
                missing.append("dob")
            if not self.gender or not self.gender.strip():
                missing.append("gender")
            if not self.state or not self.state.strip():
                missing.append("state")
            if not self.city or not self.city.strip():
                missing.append("city")
            if missing:
                raise ValueError(f"Missing required player registration fields: {', '.join(missing)}")
        return self


class LoginRequest(BaseModel):
    email: EmailStr
    password: str
    role: Optional[Literal["organizer", "player"]] = None


class Token(BaseModel):
    access_token: str
    token_type: str = "bearer"
    role: str = "organizer"
    user: Optional[Dict[str, Any]] = None
    organizer: Optional[OrganizerResponse] = None
    player: Optional[PlayerResponse] = None


class RegisterResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"
    role: str
    user: Dict[str, Any]
    organizer: Optional[OrganizerResponse] = None
    player: Optional[PlayerResponse] = None
    # Backward-compatible top-level attributes
    id: uuid.UUID
    full_name: str
    email: EmailStr
    phone: str
    created_at: Optional[datetime] = None


class TokenData(BaseModel):
    sub: Optional[str] = None
    email: Optional[str] = None
    role: Optional[str] = None
