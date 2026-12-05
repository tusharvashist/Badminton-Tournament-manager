import uuid
from sqlalchemy import (
    Column, String, Text, Date, DateTime,
    Index, func
)
from sqlalchemy.dialects.postgresql import UUID
from sqlalchemy.orm import relationship
from app.core.database import Base


class Player(Base):
    __tablename__ = "players"

    id = Column(
        UUID(as_uuid=True),
        primary_key=True,
        default=uuid.uuid4,
        server_default=func.gen_random_uuid(),
        index=True
    )
    full_name = Column(String(150), nullable=False)
    email = Column(String(255), unique=True, nullable=False, index=True)
    phone = Column(String(20), unique=True, nullable=False, index=True)
    password_hash = Column(Text, nullable=False)
    dob = Column(Date, nullable=False)
    gender = Column(String(20), nullable=False)
    state = Column(String(100), nullable=False, index=True)
    city = Column(String(100), nullable=False, index=True)
    club_name = Column(String(150), nullable=True)
    created_at = Column(
        DateTime(timezone=True),
        server_default=func.now(),
        nullable=False
    )

    __table_args__ = (
        Index("ix_players_state_city", "state", "city"),
    )

    entries_as_player1 = relationship(
        "Entry",
        foreign_keys="Entry.player1_id",
        back_populates="player1"
    )
    entries_as_player2 = relationship(
        "Entry",
        foreign_keys="Entry.player2_id",
        back_populates="player2"
    )
