"""add tournament format and category age/min_entries limits

Revision ID: 0008_format_cat_limits
Revises: 0007_draw_status_and_pay_len
Create Date: 2026-12-12 22:55:00.000000

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


# revision identifiers, used by Alembic.
revision: str = '0008_format_cat_limits'
down_revision: Union[str, None] = '0007_draw_status_and_pay_len'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.execute(
        sa.text(
            "ALTER TABLE tournaments ADD COLUMN IF NOT EXISTS format VARCHAR(30) NOT NULL DEFAULT 'KNOCKOUT'"
        )
    )
    op.alter_column(
        'categories',
        'min_individual_age',
        existing_type=sa.Integer(),
        nullable=True,
    )
    op.execute(
        sa.text(
            "ALTER TABLE categories ADD COLUMN IF NOT EXISTS max_individual_age INTEGER"
        )
    )
    op.execute(
        sa.text(
            "ALTER TABLE categories ADD COLUMN IF NOT EXISTS min_entries_required INTEGER NOT NULL DEFAULT 4"
        )
    )


def downgrade() -> None:
    op.drop_column('categories', 'min_entries_required')
    op.drop_column('categories', 'max_individual_age')
    op.execute(
        sa.text("UPDATE categories SET min_individual_age = 0 WHERE min_individual_age IS NULL")
    )
    op.alter_column(
        'categories',
        'min_individual_age',
        existing_type=sa.Integer(),
        nullable=False,
    )
    op.drop_column('tournaments', 'format')
