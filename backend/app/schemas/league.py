import uuid
from typing import List, Optional, Literal
from pydantic import BaseModel, Field


class LeaguePoolPlayerCreate(BaseModel):
    player_name: str = Field(..., min_length=1, max_length=120)
    phone: Optional[str] = Field(None, max_length=20)
    city: Optional[str] = Field(None, max_length=100)
    player_id: Optional[uuid.UUID] = None
    pool: Literal["A", "B", "C"]
    sub_group: Optional[Literal["1", "2"]] = None


class LeaguePoolPlayersBatchCreate(BaseModel):
    players: List[LeaguePoolPlayerCreate] = Field(..., min_length=1)


class LeagueDraftPickRequest(BaseModel):
    captain_id: Optional[uuid.UUID] = None
    team_id: Optional[uuid.UUID] = None
    pool: Literal["B", "C", "BOTH"] = "BOTH"


class LeagueGroupAssignRequest(BaseModel):
    team_id: uuid.UUID
    group_name: Optional[Literal["GROUP_1", "GROUP_2"]] = None


class LeagueSetScore(BaseModel):
    a: int = Field(..., ge=0, le=99)
    b: int = Field(..., ge=0, le=99)


class LeagueMatchScoreUpdate(BaseModel):
    sets: Optional[List[LeagueSetScore]] = None
    score_text: Optional[str] = Field(None, max_length=100)
    court_number: Optional[str] = Field(None, max_length=30)
    winner_team_id: Optional[uuid.UUID] = None
