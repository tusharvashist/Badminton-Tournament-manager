import uuid
import enum
from sqlalchemy import (
    Column, String, Text, DateTime,
    Numeric, ForeignKey, UniqueConstraint, func
)
from sqlalchemy.dialects.postgresql import UUID
from sqlalchemy.orm import relationship
from app.core.database import Base


class PaymentVerificationStatus(str, enum.Enum):
    PENDING = "PENDING"
    APPROVED = "APPROVED"
    REJECTED = "REJECTED"
    PARTIALLY_APPROVED = "PARTIALLY_APPROVED"


class PaymentSubmission(Base):
    __tablename__ = "payment_submissions"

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
    primary_player_name = Column(String(120), nullable=False)
    primary_phone = Column(String(20), nullable=False, index=True)
    upi_id_used = Column(String(100), nullable=False)
    expected_amount = Column(Numeric(10, 2), nullable=False)
    utr_number = Column(String(20), nullable=False, index=True)
    screenshot_url = Column(Text, nullable=False)
    verification_status = Column(
        String(30),
        default=PaymentVerificationStatus.PENDING.value,
        nullable=False,
        index=True
    )
    reviewer_comment = Column(Text, nullable=True)
    verified_at = Column(DateTime(timezone=True), nullable=True)
    created_at = Column(
        DateTime(timezone=True),
        server_default=func.now(),
        nullable=False
    )

    __table_args__ = (
        UniqueConstraint("tournament_id", "utr_number", name="uq_payment_tournament_utr"),
    )

    tournament = relationship("Tournament", back_populates="payment_submissions")
    entries = relationship(
        "Entry",
        back_populates="payment",
        cascade="all, delete-orphan",
        order_by="Entry.created_at"
    )
