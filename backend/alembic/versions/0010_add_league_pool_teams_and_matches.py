"""add league_mode, pool_size, and league pool/team/match tables

Revision ID: 0010_league_pool_teams
Revises: 0009_entry_payment_nullable
Create Date: 2026-12-14 14:10:00.000000

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects import postgresql


# revision identifiers, used by Alembic.
revision: str = '0010_league_pool_teams'
down_revision: Union[str, None] = '0009_entry_payment_nullable'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.execute(sa.text("ALTER TABLE tournaments ADD COLUMN IF NOT EXISTS league_mode VARCHAR(30)"))
    op.execute(sa.text("ALTER TABLE tournaments ADD COLUMN IF NOT EXISTS pool_size INTEGER"))

    op.create_table(
        'league_pool_players',
        sa.Column('id', postgresql.UUID(as_uuid=True), server_default=sa.text('gen_random_uuid()'), nullable=False),
        sa.Column('tournament_id', postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column('player_id', postgresql.UUID(as_uuid=True), nullable=True),
        sa.Column('player_name', sa.String(length=120), nullable=False),
        sa.Column('phone', sa.String(length=20), nullable=True),
        sa.Column('city', sa.String(length=100), nullable=True),
        sa.Column('pool', sa.String(length=10), nullable=False),
        sa.Column('sub_group', sa.String(length=10), nullable=True),
        sa.Column('assigned_team_id', postgresql.UUID(as_uuid=True), nullable=True),
        sa.Column('created_at', sa.DateTime(timezone=True), server_default=sa.text('now()'), nullable=False),
        sa.ForeignKeyConstraint(['tournament_id'], ['tournaments.id'], ondelete='CASCADE'),
        sa.ForeignKeyConstraint(['player_id'], ['players.id'], ondelete='SET NULL'),
        sa.PrimaryKeyConstraint('id'),
    )
    op.create_index('ix_league_pool_players_tournament_id', 'league_pool_players', ['tournament_id'])
    op.create_index('ix_league_pool_players_pool', 'league_pool_players', ['pool'])

    op.create_table(
        'league_teams',
        sa.Column('id', postgresql.UUID(as_uuid=True), server_default=sa.text('gen_random_uuid()'), nullable=False),
        sa.Column('tournament_id', postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column('team_number', sa.Integer(), nullable=False),
        sa.Column('team_name', sa.String(length=150), nullable=False),
        sa.Column('captain_pool_player_id', postgresql.UUID(as_uuid=True), nullable=True),
        sa.Column('pool_b_player_id', postgresql.UUID(as_uuid=True), nullable=True),
        sa.Column('pool_c_player_id', postgresql.UUID(as_uuid=True), nullable=True),
        sa.Column('group_name', sa.String(length=20), nullable=True),
        sa.Column('created_at', sa.DateTime(timezone=True), server_default=sa.text('now()'), nullable=False),
        sa.ForeignKeyConstraint(['tournament_id'], ['tournaments.id'], ondelete='CASCADE'),
        sa.ForeignKeyConstraint(['captain_pool_player_id'], ['league_pool_players.id'], ondelete='SET NULL'),
        sa.ForeignKeyConstraint(['pool_b_player_id'], ['league_pool_players.id'], ondelete='SET NULL'),
        sa.ForeignKeyConstraint(['pool_c_player_id'], ['league_pool_players.id'], ondelete='SET NULL'),
        sa.PrimaryKeyConstraint('id'),
    )
    op.create_index('ix_league_teams_tournament_id', 'league_teams', ['tournament_id'])
    op.create_index('ix_league_teams_group_name', 'league_teams', ['group_name'])

    op.create_foreign_key(
        'fk_league_pool_player_team',
        'league_pool_players',
        'league_teams',
        ['assigned_team_id'],
        ['id'],
        ondelete='SET NULL',
    )

    op.create_table(
        'league_matches',
        sa.Column('id', postgresql.UUID(as_uuid=True), server_default=sa.text('gen_random_uuid()'), nullable=False),
        sa.Column('tournament_id', postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column('stage', sa.String(length=30), nullable=False),
        sa.Column('round_number', sa.Integer(), server_default='1', nullable=False),
        sa.Column('match_number', sa.Integer(), server_default='1', nullable=False),
        sa.Column('team_a_id', postgresql.UUID(as_uuid=True), nullable=True),
        sa.Column('team_b_id', postgresql.UUID(as_uuid=True), nullable=True),
        sa.Column('sets_json', postgresql.JSONB(astext_type=sa.Text()), nullable=True),
        sa.Column('score_text', sa.String(length=100), nullable=True),
        sa.Column('team_a_sets_won', sa.Integer(), server_default='0', nullable=False),
        sa.Column('team_b_sets_won', sa.Integer(), server_default='0', nullable=False),
        sa.Column('team_a_points_won', sa.Integer(), server_default='0', nullable=False),
        sa.Column('team_b_points_won', sa.Integer(), server_default='0', nullable=False),
        sa.Column('winner_team_id', postgresql.UUID(as_uuid=True), nullable=True),
        sa.Column('status', sa.String(length=30), server_default='SCHEDULED', nullable=False),
        sa.Column('court_number', sa.String(length=30), nullable=True),
        sa.Column('created_at', sa.DateTime(timezone=True), server_default=sa.text('now()'), nullable=False),
        sa.ForeignKeyConstraint(['tournament_id'], ['tournaments.id'], ondelete='CASCADE'),
        sa.ForeignKeyConstraint(['team_a_id'], ['league_teams.id'], ondelete='SET NULL'),
        sa.ForeignKeyConstraint(['team_b_id'], ['league_teams.id'], ondelete='SET NULL'),
        sa.ForeignKeyConstraint(['winner_team_id'], ['league_teams.id'], ondelete='SET NULL'),
        sa.PrimaryKeyConstraint('id'),
    )
    op.create_index('ix_league_matches_tournament_id', 'league_matches', ['tournament_id'])
    op.create_index('ix_league_matches_stage', 'league_matches', ['stage'])


def downgrade() -> None:
    op.drop_table('league_matches')
    op.drop_constraint('fk_league_pool_player_team', 'league_pool_players', type_='foreignkey')
    op.drop_table('league_teams')
    op.drop_table('league_pool_players')
    op.drop_column('tournaments', 'pool_size')
    op.drop_column('tournaments', 'league_mode')
