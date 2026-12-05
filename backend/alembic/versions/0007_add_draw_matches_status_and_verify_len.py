"""add draw_matches.status and widen payment verification_status

Revision ID: 0007_draw_status_and_pay_len
Revises: 0006_entry_payment_status
Create Date: 2026-12-05 15:01:00.000000

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


# revision identifiers, used by Alembic.
revision: str = '0007_draw_status_and_pay_len'
down_revision: Union[str, None] = '0006_entry_payment_status'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.execute(
        sa.text(
            "ALTER TABLE draw_matches ADD COLUMN IF NOT EXISTS status VARCHAR(30) DEFAULT 'SCHEDULED'"
        )
    )
    op.alter_column(
        'payment_submissions',
        'verification_status',
        existing_type=sa.String(length=20),
        type_=sa.String(length=30),
        existing_nullable=False,
    )


def downgrade() -> None:
    op.alter_column(
        'payment_submissions',
        'verification_status',
        existing_type=sa.String(length=30),
        type_=sa.String(length=20),
        existing_nullable=False,
    )
    op.drop_column('draw_matches', 'status')
