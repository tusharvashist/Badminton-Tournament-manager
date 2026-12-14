import uuid
import enum
from sqlalchemy import (
    Column, Integer, Float, String, Text, Date, DateTime,
    Numeric, ForeignKey, UniqueConstraint, func
)
from sqlalchemy.dialects.postgresql import UUID, JSONB
from sqlalchemy.orm import relationship
from app.core.database import Base


class TournamentStatus(str, enum.Enum):
    DRAFT = "DRAFT"
    OPEN = "OPEN"
    CLOSED = "CLOSED"
    DRAWS_LIVE = "DRAWS_LIVE"
    COMPLETED = "COMPLETED"


class TournamentFormat(str, enum.Enum):
    KNOCKOUT = "KNOCKOUT"
    LEAGUE = "LEAGUE"


class EventType(str, enum.Enum):
    SINGLES = "SINGLES"
    DOUBLES = "DOUBLES"
    MIXED_DOUBLES = "MIXED_DOUBLES"


class GenderRule(str, enum.Enum):
    MALE = "MALE"
    FEMALE = "FEMALE"
    MIXED = "MIXED"


class Tournament(Base):
    __tablename__ = "tournaments"

    id = Column(
        UUID(as_uuid=True),
        primary_key=True,
        default=uuid.uuid4,
        server_default=func.gen_random_uuid(),
        index=True
    )
    organizer_id = Column(
        UUID(as_uuid=True),
        ForeignKey("organizers.id", ondelete="CASCADE"),
        nullable=False,
        index=True
    )
    slug = Column(String(150), unique=True, nullable=False, index=True)
    title = Column(String(200), nullable=False)
    venue = Column(Text, nullable=False)
    city = Column(String(100), nullable=True, default="", index=True)
    venue_name = Column(String(200), nullable=True, default="")
    venue_address = Column(Text, nullable=True, default="")
    latitude = Column(Float, nullable=True)
    longitude = Column(Float, nullable=True)
    google_maps_url = Column(Text, nullable=True)
    start_date = Column(Date, nullable=False)
    end_date = Column(Date, nullable=False)
    registration_deadline = Column(DateTime(timezone=True), nullable=False)
    age_cutoff_date = Column(Date, nullable=False)
    upi_ids = Column(JSONB, nullable=False)
    max_non_mixed_events = Column(Integer, default=3, nullable=False)
    max_mixed_events = Column(Integer, default=1, nullable=False)
    format = Column(String(30), default=TournamentFormat.KNOCKOUT.value, server_default="KNOCKOUT", nullable=False)
    league_mode = Column(String(30), nullable=True)  # AGE_CATEGORIES or POOL_TEAMS
    pool_size = Column(Integer, nullable=True)       # 6, 7, or 8 players per pool (18, 21, 24 total)
    status = Column(String(30), default=TournamentStatus.OPEN.value, nullable=False, index=True)
    created_at = Column(
        DateTime(timezone=True),
        server_default=func.now(),
        nullable=False
    )

    organizer = relationship("Organizer", back_populates="tournaments")
    categories = relationship(
        "Category",
        back_populates="tournament",
        cascade="all, delete-orphan",
        order_by="Category.code"
    )
    payment_submissions = relationship(
        "PaymentSubmission",
        back_populates="tournament",
        cascade="all, delete-orphan",
        order_by="PaymentSubmission.created_at.desc()"
    )
    entries = relationship(
        "Entry",
        back_populates="tournament",
        cascade="all, delete-orphan",
        order_by="Entry.created_at.desc()"
    )
    league_pool_players = relationship(
        "LeaguePoolPlayer",
        back_populates="tournament",
        cascade="all, delete-orphan",
        order_by="LeaguePoolPlayer.created_at"
    )
    league_teams = relationship(
        "LeagueTeam",
        back_populates="tournament",
        cascade="all, delete-orphan",
        order_by="LeagueTeam.team_number"
    )
    league_matches = relationship(
        "LeagueMatch",
        back_populates="tournament",
        cascade="all, delete-orphan",
        order_by="LeagueMatch.match_number"
    )


class Category(Base):
    __tablename__ = "categories"

    id = Column(
        UUID(as_uuid=True),
        primary_key=True,
        default=uuid.uuid4,
        server_default=func.gen_random_uuid(),
        index=True
    )
    tournament_id = Column(
        UUID(as_uuid=True),
        ForeignKey("tournaments.id", ondelete="CASCADE"),
        nullable=False,
        index=True
    )
    code = Column(String(30), nullable=False)
    name = Column(String(100), nullable=False)
    event_type = Column(String(20), nullable=False)
    gender_rule = Column(String(20), nullable=False)
    min_individual_age = Column(Integer, nullable=True, default=0)
    max_individual_age = Column(Integer, nullable=True)
    min_combined_age = Column(Integer, nullable=True)
    entry_fee = Column(Numeric(10, 2), nullable=False)
    draw_size = Column(Integer, default=16, nullable=False)
    min_entries_required = Column(Integer, default=4, server_default="4", nullable=False)
    prize_tiers = Column(JSONB, nullable=True)

    __table_args__ = (
        UniqueConstraint("tournament_id", "code", name="uq_categories_tournament_code"),
    )

    tournament = relationship("Tournament", back_populates="categories")
    entries = relationship(
        "Entry",
        back_populates="category",
        cascade="all, delete-orphan",
        order_by="Entry.created_at.desc()"
    )
    draw_matches = relationship(
        "DrawMatch",
        back_populates="category",
        cascade="all, delete-orphan",
        order_by="DrawMatch.round_number, DrawMatch.match_number"
    )
