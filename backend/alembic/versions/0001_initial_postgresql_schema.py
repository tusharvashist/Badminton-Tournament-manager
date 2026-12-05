"""initial_postgresql_schema

Revision ID: 0001_initial_postgresql_schema
Revises: 
Create Date: 2026-11-23 22:25:00.000000

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects import postgresql

# revision identifiers, used by Alembic.
revision: str = '0001_initial_postgresql_schema'
down_revision: Union[str, None] = None
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    # 0. Enable pgcrypto extension for gen_random_uuid()
    op.execute('CREATE EXTENSION IF NOT EXISTS "pgcrypto"')

    # 1. Organizers
    op.create_table(
        'organizers',
        sa.Column('id', postgresql.UUID(as_uuid=True), server_default=sa.text('gen_random_uuid()'), nullable=False),
        sa.Column('full_name', sa.String(length=120), nullable=False),
        sa.Column('email', sa.String(length=150), nullable=False),
        sa.Column('phone', sa.String(length=20), nullable=False),
        sa.Column('password_hash', sa.Text(), nullable=False),
        sa.Column('created_at', sa.DateTime(timezone=True), server_default=sa.text('NOW()'), nullable=True),
        sa.PrimaryKeyConstraint('id'),
        sa.UniqueConstraint('email')
    )
    op.create_index('idx_organizers_email', 'organizers', ['email'])

    # 2. Tournaments
    op.create_table(
        'tournaments',
        sa.Column('id', postgresql.UUID(as_uuid=True), server_default=sa.text('gen_random_uuid()'), nullable=False),
        sa.Column('organizer_id', postgresql.UUID(as_uuid=True), nullable=True),
        sa.Column('slug', sa.String(length=150), nullable=False),
        sa.Column('title', sa.String(length=200), nullable=False),
        sa.Column('venue', sa.Text(), nullable=False),
        sa.Column('start_date', sa.Date(), nullable=False),
        sa.Column('end_date', sa.Date(), nullable=False),
        sa.Column('registration_deadline', sa.DateTime(timezone=True), nullable=False),
        sa.Column('age_cutoff_date', sa.Date(), nullable=False),
        sa.Column('upi_ids', postgresql.JSONB(astext_type=sa.Text()), nullable=False),
        sa.Column('max_non_mixed_events', sa.Integer(), server_default='3', nullable=True),
        sa.Column('max_mixed_events', sa.Integer(), server_default='1', nullable=True),
        sa.Column('status', sa.String(length=30), server_default='OPEN', nullable=True),
        sa.Column('created_at', sa.DateTime(timezone=True), server_default=sa.text('NOW()'), nullable=True),
        sa.ForeignKeyConstraint(['organizer_id'], ['organizers.id'], ondelete='CASCADE'),
        sa.PrimaryKeyConstraint('id'),
        sa.UniqueConstraint('slug')
    )
    op.create_index('idx_tournaments_organizer_id', 'tournaments', ['organizer_id'])
    op.create_index('idx_tournaments_slug', 'tournaments', ['slug'])
    op.create_index('idx_tournaments_status', 'tournaments', ['status'])

    # 3. Categories
    op.create_table(
        'categories',
        sa.Column('id', postgresql.UUID(as_uuid=True), server_default=sa.text('gen_random_uuid()'), nullable=False),
        sa.Column('tournament_id', postgresql.UUID(as_uuid=True), nullable=True),
        sa.Column('code', sa.String(length=30), nullable=False),
        sa.Column('name', sa.String(length=100), nullable=False),
        sa.Column('event_type', sa.String(length=20), nullable=False),
        sa.Column('gender_rule', sa.String(length=20), nullable=False),
        sa.Column('min_individual_age', sa.Integer(), nullable=False),
        sa.Column('min_combined_age', sa.Integer(), nullable=True),
        sa.Column('entry_fee', sa.Numeric(precision=10, scale=2), nullable=False),
        sa.Column('draw_size', sa.Integer(), server_default='16', nullable=True),
        sa.Column('prize_tiers', postgresql.JSONB(astext_type=sa.Text()), nullable=True),
        sa.ForeignKeyConstraint(['tournament_id'], ['tournaments.id'], ondelete='CASCADE'),
        sa.PrimaryKeyConstraint('id'),
        sa.UniqueConstraint('tournament_id', 'code', name='uq_categories_tournament_code')
    )
    op.create_index('idx_categories_tournament_id', 'categories', ['tournament_id'])

    # 4. Payment Submissions
    op.create_table(
        'payment_submissions',
        sa.Column('id', postgresql.UUID(as_uuid=True), server_default=sa.text('gen_random_uuid()'), nullable=False),
        sa.Column('tournament_id', postgresql.UUID(as_uuid=True), nullable=True),
        sa.Column('primary_player_name', sa.String(length=120), nullable=False),
        sa.Column('primary_phone', sa.String(length=20), nullable=False),
        sa.Column('upi_id_used', sa.String(length=100), nullable=False),
        sa.Column('expected_amount', sa.Numeric(precision=10, scale=2), nullable=False),
        sa.Column('utr_number', sa.String(length=20), nullable=False),
        sa.Column('screenshot_url', sa.Text(), nullable=False),
        sa.Column('verification_status', sa.String(length=20), server_default='PENDING', nullable=True),
        sa.Column('verified_at', sa.DateTime(timezone=True), nullable=True),
        sa.Column('created_at', sa.DateTime(timezone=True), server_default=sa.text('NOW()'), nullable=True),
        sa.ForeignKeyConstraint(['tournament_id'], ['tournaments.id'], ondelete='CASCADE'),
        sa.PrimaryKeyConstraint('id'),
        sa.UniqueConstraint('tournament_id', 'utr_number', name='uq_payment_tournament_utr')
    )
    op.create_index('idx_payment_submissions_tournament_id', 'payment_submissions', ['tournament_id'])
    op.create_index('idx_payment_submissions_utr_number', 'payment_submissions', ['utr_number'])
    op.create_index('idx_payment_submissions_status', 'payment_submissions', ['verification_status'])

    # 5. Entries
    op.create_table(
        'entries',
        sa.Column('id', postgresql.UUID(as_uuid=True), server_default=sa.text('gen_random_uuid()'), nullable=False),
        sa.Column('tournament_id', postgresql.UUID(as_uuid=True), nullable=True),
        sa.Column('category_id', postgresql.UUID(as_uuid=True), nullable=True),
        sa.Column('payment_id', postgresql.UUID(as_uuid=True), nullable=True),
        sa.Column('player1_name', sa.String(length=120), nullable=False),
        sa.Column('player1_phone', sa.String(length=20), nullable=False),
        sa.Column('player1_dob', sa.Date(), nullable=False),
        sa.Column('player1_city', sa.String(length=100), nullable=False),
        sa.Column('player1_tshirt', sa.String(length=10), nullable=False),
        sa.Column('player2_name', sa.String(length=120), nullable=True),
        sa.Column('player2_dob', sa.Date(), nullable=True),
        sa.Column('player2_tshirt', sa.String(length=10), nullable=True),
        sa.Column('club_or_pool_group', sa.String(length=100), nullable=True),
        sa.Column('seed_rank', sa.Integer(), nullable=True),
        sa.Column('status', sa.String(length=20), server_default='PENDING', nullable=True),
        sa.Column('created_at', sa.DateTime(timezone=True), server_default=sa.text('NOW()'), nullable=True),
        sa.ForeignKeyConstraint(['category_id'], ['categories.id'], ondelete='CASCADE'),
        sa.ForeignKeyConstraint(['payment_id'], ['payment_submissions.id'], ondelete='CASCADE'),
        sa.ForeignKeyConstraint(['tournament_id'], ['tournaments.id'], ondelete='CASCADE'),
        sa.PrimaryKeyConstraint('id')
    )
    op.create_index('idx_entries_tournament_id', 'entries', ['tournament_id'])
    op.create_index('idx_entries_category_id', 'entries', ['category_id'])
    op.create_index('idx_entries_payment_id', 'entries', ['payment_id'])
    op.create_index('idx_entries_club_pool', 'entries', ['club_or_pool_group'])
    op.create_index('idx_entries_status', 'entries', ['status'])

    # 6. Draw Matches
    op.create_table(
        'draw_matches',
        sa.Column('id', postgresql.UUID(as_uuid=True), server_default=sa.text('gen_random_uuid()'), nullable=False),
        sa.Column('category_id', postgresql.UUID(as_uuid=True), nullable=True),
        sa.Column('round_number', sa.Integer(), nullable=False),
        sa.Column('match_number', sa.Integer(), nullable=False),
        sa.Column('slot_a_entry_id', postgresql.UUID(as_uuid=True), nullable=True),
        sa.Column('slot_b_entry_id', postgresql.UUID(as_uuid=True), nullable=True),
        sa.Column('is_bye', sa.Boolean(), server_default='false', nullable=True),
        sa.Column('winner_entry_id', postgresql.UUID(as_uuid=True), nullable=True),
        sa.Column('score_text', sa.String(length=100), nullable=True),
        sa.Column('court_number', sa.String(length=20), nullable=True),
        sa.ForeignKeyConstraint(['category_id'], ['categories.id'], ondelete='CASCADE'),
        sa.ForeignKeyConstraint(['slot_a_entry_id'], ['entries.id'], ondelete='SET NULL'),
        sa.ForeignKeyConstraint(['slot_b_entry_id'], ['entries.id'], ondelete='SET NULL'),
        sa.ForeignKeyConstraint(['winner_entry_id'], ['entries.id'], ondelete='SET NULL'),
        sa.PrimaryKeyConstraint('id'),
        sa.UniqueConstraint('category_id', 'round_number', 'match_number', name='uq_draw_matches_slot')
    )
    op.create_index('idx_draw_matches_category_id', 'draw_matches', ['category_id'])
    op.create_index('idx_draw_matches_slot_a', 'draw_matches', ['slot_a_entry_id'])
    op.create_index('idx_draw_matches_slot_b', 'draw_matches', ['slot_b_entry_id'])
    op.create_index('idx_draw_matches_winner', 'draw_matches', ['winner_entry_id'])


def downgrade() -> None:
    op.drop_table('draw_matches')
    op.drop_table('entries')
    op.drop_table('payment_submissions')
    op.drop_table('categories')
    op.drop_table('tournaments')
    op.drop_table('organizers')
