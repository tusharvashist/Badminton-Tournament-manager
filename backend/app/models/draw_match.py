import uuid
from sqlalchemy import (
    Column, Integer, String, Boolean,
    ForeignKey, UniqueConstraint, func
)
from sqlalchemy.dialects.postgresql import UUID
from sqlalchemy.orm import relationship
from app.core.database import Base


class DrawMatch(Base):
    __tablename__ = "draw_matches"

    id = Column(
        UUID(as_uuid=True),
        primary_key=True,
        default=uuid.uuid4,
        server_default=func.gen_random_uuid(),
        index=True
    )
    category_id = Column(
        UUID(as_uuid=True),
        ForeignKey("categories.id", ondelete="CASCADE"),
        nullable=False,
        index=True
    )
    round_number = Column(Integer, nullable=False)
    match_number = Column(Integer, nullable=False)
    slot_a_entry_id = Column(
        UUID(as_uuid=True),
        ForeignKey("entries.id", ondelete="SET NULL"),
        nullable=True,
        index=True
    )
    slot_b_entry_id = Column(
        UUID(as_uuid=True),
        ForeignKey("entries.id", ondelete="SET NULL"),
        nullable=True,
        index=True
    )
    is_bye = Column(Boolean, default=False, nullable=False)
    winner_entry_id = Column(
        UUID(as_uuid=True),
        ForeignKey("entries.id", ondelete="SET NULL"),
        nullable=True,
        index=True
    )
    score_text = Column(String(100), nullable=True)
    court_number = Column(String(20), nullable=True)
    status = Column(String(30), default="SCHEDULED", nullable=True)

    __table_args__ = (
        UniqueConstraint("category_id", "round_number", "match_number", name="uq_draw_matches_slot"),
    )

    category = relationship("Category", back_populates="draw_matches")
    slot_a_entry = relationship("Entry", foreign_keys=[slot_a_entry_id], back_populates="slot_a_matches")
    slot_b_entry = relationship("Entry", foreign_keys=[slot_b_entry_id], back_populates="slot_b_matches")
    winner_entry = relationship("Entry", foreign_keys=[winner_entry_id], back_populates="won_matches")
