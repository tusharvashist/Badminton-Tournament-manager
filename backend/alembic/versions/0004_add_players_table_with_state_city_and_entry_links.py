"""add players table with state city and entry links

Revision ID: 0004_players_table_entry_links
Revises: 0003_remove_player_tshirt_fields
Create Date: 2026-12-03 13:06:00.000000

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects import postgresql


# revision identifiers, used by Alembic.
revision: str = '0004_players_table_entry_links'
down_revision: Union[str, None] = '0003_remove_player_tshirt_fields'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.create_table(
        'players',
        sa.Column('id', postgresql.UUID(as_uuid=True), server_default=sa.text('gen_random_uuid()'), nullable=False),
        sa.Column('full_name', sa.String(length=150), nullable=False),
        sa.Column('email', sa.String(length=255), nullable=False),
        sa.Column('phone', sa.String(length=20), nullable=False),
        sa.Column('password_hash', sa.Text(), nullable=False),
        sa.Column('dob', sa.Date(), nullable=False),
        sa.Column('gender', sa.String(length=20), nullable=False),
        sa.Column('state', sa.String(length=100), nullable=False),
        sa.Column('city', sa.String(length=100), nullable=False),
        sa.Column('club_name', sa.String(length=150), nullable=True),
        sa.Column('created_at', sa.DateTime(timezone=True), server_default=sa.text('now()'), nullable=False),
        sa.PrimaryKeyConstraint('id'),
        sa.UniqueConstraint('email'),
        sa.UniqueConstraint('phone')
    )
    op.create_index('ix_players_id', 'players', ['id'], unique=False)
    op.create_index('ix_players_email', 'players', ['email'], unique=True)
    op.create_index('ix_players_phone', 'players', ['phone'], unique=True)
    op.create_index('ix_players_state', 'players', ['state'], unique=False)
    op.create_index('ix_players_city', 'players', ['city'], unique=False)
    op.create_index('ix_players_state_city', 'players', ['state', 'city'], unique=False)

    op.add_column('entries', sa.Column('player1_id', postgresql.UUID(as_uuid=True), nullable=True))
    op.add_column('entries', sa.Column('player2_id', postgresql.UUID(as_uuid=True), nullable=True))
    op.create_index('ix_entries_player1_id', 'entries', ['player1_id'], unique=False)
    op.create_index('ix_entries_player2_id', 'entries', ['player2_id'], unique=False)
    op.create_foreign_key(
        'fk_entries_player1_id_players', 'entries', 'players', ['player1_id'], ['id'], ondelete='SET NULL'
    )
    op.create_foreign_key(
        'fk_entries_player2_id_players', 'entries', 'players', ['player2_id'], ['id'], ondelete='SET NULL'
    )


def downgrade() -> None:
    op.drop_constraint('fk_entries_player2_id_players', 'entries', type_='foreignkey')
    op.drop_constraint('fk_entries_player1_id_players', 'entries', type_='foreignkey')
    op.drop_index('ix_entries_player2_id', table_name='entries')
    op.drop_index('ix_entries_player1_id', table_name='entries')
    op.drop_column('entries', 'player2_id')
    op.drop_column('entries', 'player1_id')

    op.drop_index('ix_players_state_city', table_name='players')
    op.drop_index('ix_players_city', table_name='players')
    op.drop_index('ix_players_state', table_name='players')
    op.drop_index('ix_players_phone', table_name='players')
    op.drop_index('ix_players_email', table_name='players')
    op.drop_index('ix_players_id', table_name='players')
    op.drop_table('players')
