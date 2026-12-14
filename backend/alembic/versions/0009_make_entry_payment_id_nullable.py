"""make entries.payment_id nullable for pay_later registrations

Revision ID: 0009_entry_payment_nullable
Revises: 0008_format_cat_limits
Create Date: 2026-12-14 13:35:00.000000

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects import postgresql


# revision identifiers, used by Alembic.
revision: str = '0009_entry_payment_nullable'
down_revision: Union[str, None] = '0008_format_cat_limits'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.alter_column(
        'entries',
        'payment_id',
        existing_type=postgresql.UUID(as_uuid=True),
        nullable=True,
    )


def downgrade() -> None:
    op.alter_column(
        'entries',
        'payment_id',
        existing_type=postgresql.UUID(as_uuid=True),
        nullable=False,
    )
