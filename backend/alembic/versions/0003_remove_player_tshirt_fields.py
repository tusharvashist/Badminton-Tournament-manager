"""remove_player_tshirt_fields

Revision ID: 0003_remove_player_tshirt_fields
Revises: 0002_add_venue_and_city_fields
Create Date: 2026-11-27 19:35:00.000000

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


# revision identifiers, used by Alembic.
revision: str = '0003_remove_player_tshirt_fields'
down_revision: Union[str, None] = '0002_add_venue_and_city_fields'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.drop_column('entries', 'player1_tshirt')
    op.drop_column('entries', 'player2_tshirt')


def downgrade() -> None:
    op.add_column('entries', sa.Column('player2_tshirt', sa.String(length=10), nullable=True))
    op.add_column('entries', sa.Column('player1_tshirt', sa.String(length=10), nullable=True))
