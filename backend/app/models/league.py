import uuid
from sqlalchemy import (
    Column, Integer, String, DateTime, ForeignKey, func
)
from sqlalchemy.dialects.postgresql import UUID, JSONB
from sqlalchemy.orm import relationship
from app.core.database import Base


class LeaguePoolPlayer(Base):
    __tablename__ = "league_pool_players"

    id = Column(
        UUID(as_uuid=True),
        primary_key=True,
        default=uuid.uuid4,
        server_default=func.gen_random_uuid(),
        index=True,
    )
    tournament_id = Column(
        UUID(as_uuid=True),
        ForeignKey("tournaments.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    player_id = Column(
        UUID(as_uuid=True),
        ForeignKey("players.id", ondelete="SET NULL"),
        nullable=True,
        index=True,
    )
    player_name = Column(String(120), nullable=False)
    phone = Column(String(20), nullable=True)
    city = Column(String(100), nullable=True)
    pool = Column(String(10), nullable=False, index=True)  # "A", "B", "C"
    sub_group = Column(String(10), nullable=True)          # "1" or "2" when pool_size == 8
    assigned_team_id = Column(
        UUID(as_uuid=True),
        ForeignKey(
            "league_teams.id",
            ondelete="SET NULL",
            use_alter=True,
            name="fk_league_pool_player_team",
        ),
        nullable=True,
        index=True,
    )
    created_at = Column(
        DateTime(timezone=True),
        server_default=func.now(),
        nullable=False,
    )

    tournament = relationship("Tournament", back_populates="league_pool_players")


class LeagueTeam(Base):
    __tablename__ = "league_teams"

    id = Column(
        UUID(as_uuid=True),
        primary_key=True,
        default=uuid.uuid4,
        server_default=func.gen_random_uuid(),
        index=True,
    )
    tournament_id = Column(
        UUID(as_uuid=True),
        ForeignKey("tournaments.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    team_number = Column(Integer, nullable=False)
    team_name = Column(String(150), nullable=False)
    captain_pool_player_id = Column(
        UUID(as_uuid=True),
        ForeignKey("league_pool_players.id", ondelete="SET NULL"),
        nullable=True,
    )
    pool_b_player_id = Column(
        UUID(as_uuid=True),
        ForeignKey("league_pool_players.id", ondelete="SET NULL"),
        nullable=True,
    )
    pool_c_player_id = Column(
        UUID(as_uuid=True),
        ForeignKey("league_pool_players.id", ondelete="SET NULL"),
        nullable=True,
    )
    group_name = Column(String(20), nullable=True, index=True)  # "GROUP_1" | "GROUP_2"
    created_at = Column(
        DateTime(timezone=True),
        server_default=func.now(),
        nullable=False,
    )

    tournament = relationship("Tournament", back_populates="league_teams")


class LeagueMatch(Base):
    __tablename__ = "league_matches"

    id = Column(
        UUID(as_uuid=True),
        primary_key=True,
        default=uuid.uuid4,
        server_default=func.gen_random_uuid(),
        index=True,
    )
    tournament_id = Column(
        UUID(as_uuid=True),
        ForeignKey("tournaments.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    stage = Column(String(30), nullable=False, index=True)  # GROUP_1, GROUP_2, SEMI_FINAL, FINAL
    round_number = Column(Integer, default=1, nullable=False)
    match_number = Column(Integer, default=1, nullable=False)
    team_a_id = Column(
        UUID(as_uuid=True),
        ForeignKey("league_teams.id", ondelete="SET NULL"),
        nullable=True,
    )
    team_b_id = Column(
        UUID(as_uuid=True),
        ForeignKey("league_teams.id", ondelete="SET NULL"),
        nullable=True,
    )
    sets_json = Column(JSONB, nullable=True)  # e.g. [{"a": 21, "b": 18}, ...]
    score_text = Column(String(100), nullable=True)
    team_a_sets_won = Column(Integer, default=0, nullable=False)
    team_b_sets_won = Column(Integer, default=0, nullable=False)
    team_a_points_won = Column(Integer, default=0, nullable=False)
    team_b_points_won = Column(Integer, default=0, nullable=False)
    winner_team_id = Column(
        UUID(as_uuid=True),
        ForeignKey("league_teams.id", ondelete="SET NULL"),
        nullable=True,
    )
    status = Column(String(30), default="SCHEDULED", nullable=False)  # SCHEDULED, COMPLETED
    court_number = Column(String(30), nullable=True)
    created_at = Column(
        DateTime(timezone=True),
        server_default=func.now(),
        nullable=False,
    )

    tournament = relationship("Tournament", back_populates="league_matches")
