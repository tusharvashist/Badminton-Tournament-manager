"""add partner_confirmed and player2_phone to entries

Revision ID: 0005_partner_conf_p2_phone
Revises: 0004_players_table_entry_links
Create Date: 2026-12-04 16:25:00.000000

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


# revision identifiers, used by Alembic.
revision: str = '0005_partner_conf_p2_phone'
down_revision: Union[str, None] = '0004_players_table_entry_links'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.add_column('entries', sa.Column('player2_phone', sa.String(length=20), nullable=True))
    op.add_column(
        'entries',
        sa.Column('partner_confirmed', sa.Boolean(), server_default=sa.text('true'), nullable=False),
    )
    op.create_index('ix_entries_player2_phone', 'entries', ['player2_phone'], unique=False)


def downgrade() -> None:
    op.drop_index('ix_entries_player2_phone', table_name='entries')
    op.drop_column('entries', 'partner_confirmed')
    op.drop_column('entries', 'player2_phone')
