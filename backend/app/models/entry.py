import uuid
import enum
from sqlalchemy import (
    Column, Integer, String, Text, Date, DateTime, Boolean,
    ForeignKey, func
)
from sqlalchemy.dialects.postgresql import UUID
from sqlalchemy.orm import relationship
from app.core.database import Base


class EntryStatus(str, enum.Enum):
    REGISTERED = "REGISTERED"
    PENDING = "PENDING"
    CONFIRMED = "CONFIRMED"
    CANCELLED = "CANCELLED"


class EntryPaymentStatus(str, enum.Enum):
    PAYMENT_DONE = "PAYMENT_DONE"
    APPROVED = "APPROVED"
    PAYMENT_PENDING = "PAYMENT_PENDING"


class Entry(Base):
    __tablename__ = "entries"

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
    category_id = Column(
        UUID(as_uuid=True),
        ForeignKey("categories.id", ondelete="CASCADE"),
        nullable=False,
        index=True
    )
    payment_id = Column(
        UUID(as_uuid=True),
        ForeignKey("payment_submissions.id", ondelete="CASCADE"),
        nullable=False,
        index=True
    )
    player1_id = Column(
        UUID(as_uuid=True),
        ForeignKey("players.id", ondelete="SET NULL"),
        nullable=True,
        index=True
    )
    player2_id = Column(
        UUID(as_uuid=True),
        ForeignKey("players.id", ondelete="SET NULL"),
        nullable=True,
        index=True
    )

    # Player 1 (Primary)
    player1_name = Column(String(120), nullable=False)
    player1_phone = Column(String(20), nullable=False, index=True)
    player1_dob = Column(Date, nullable=False)
    player1_city = Column(String(100), nullable=False)

    # Player 2 (Only for Doubles / Mixed Doubles)
    player2_name = Column(String(120), nullable=True)
    player2_phone = Column(String(20), nullable=True, index=True)
    player2_dob = Column(Date, nullable=True)
    partner_confirmed = Column(Boolean, default=True, server_default="true", nullable=False)

    # Seeding & Separation Controls
    club_or_pool_group = Column(String(100), nullable=True, index=True)
    seed_rank = Column(Integer, nullable=True, index=True)
    entry_fee = Column(Integer, default=0, server_default="0", nullable=False)
    payment_status = Column(
        String(30),
        default=EntryPaymentStatus.PAYMENT_DONE.value,
        server_default=EntryPaymentStatus.PAYMENT_DONE.value,
        nullable=False,
        index=True
    )
    rejection_comment = Column(Text, nullable=True)
    status = Column(
        String(20),
        default=EntryStatus.REGISTERED.value,
        nullable=False,
        index=True
    )
    created_at = Column(
        DateTime(timezone=True),
        server_default=func.now(),
        nullable=False
    )

    tournament = relationship("Tournament", back_populates="entries")
    category = relationship("Category", back_populates="entries")
    payment = relationship("PaymentSubmission", back_populates="entries")
    player1 = relationship("Player", foreign_keys=[player1_id], back_populates="entries_as_player1")
    player2 = relationship("Player", foreign_keys=[player2_id], back_populates="entries_as_player2")

    slot_a_matches = relationship(
        "DrawMatch",
        foreign_keys="DrawMatch.slot_a_entry_id",
        back_populates="slot_a_entry"
    )
    slot_b_matches = relationship(
        "DrawMatch",
        foreign_keys="DrawMatch.slot_b_entry_id",
        back_populates="slot_b_entry"
    )
    won_matches = relationship(
        "DrawMatch",
        foreign_keys="DrawMatch.winner_entry_id",
        back_populates="winner_entry"
    )

    @property
    def display_name(self) -> str:
        if self.player2_name:
            return f"{self.player1_name} & {self.player2_name}"
        return self.player1_name
