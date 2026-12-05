"""add_venue_and_city_fields

Revision ID: 0002_add_venue_and_city_fields
Revises: 0001_initial_postgresql_schema
Create Date: 2026-11-25 14:48:00.000000

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


# revision identifiers, used by Alembic.
revision: str = '0002_add_venue_and_city_fields'
down_revision: Union[str, None] = '0001_initial_postgresql_schema'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.add_column('tournaments', sa.Column('city', sa.String(length=100), nullable=True))
    op.create_index('ix_tournaments_city', 'tournaments', ['city'], unique=False)
    op.add_column('tournaments', sa.Column('venue_name', sa.String(length=200), nullable=True))
    op.add_column('tournaments', sa.Column('venue_address', sa.Text(), nullable=True))
    op.add_column('tournaments', sa.Column('latitude', sa.Float(), nullable=True))
    op.add_column('tournaments', sa.Column('longitude', sa.Float(), nullable=True))
    op.add_column('tournaments', sa.Column('google_maps_url', sa.Text(), nullable=True))


def downgrade() -> None:
    op.drop_column('tournaments', 'google_maps_url')
    op.drop_column('tournaments', 'longitude')
    op.drop_column('tournaments', 'latitude')
    op.drop_column('tournaments', 'venue_address')
    op.drop_column('tournaments', 'venue_name')
    op.drop_index('ix_tournaments_city', table_name='tournaments')
    op.drop_column('tournaments', 'city')
