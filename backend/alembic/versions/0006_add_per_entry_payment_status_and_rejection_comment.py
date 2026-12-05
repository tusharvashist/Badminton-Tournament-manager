"""add per-entry payment_status and rejection_comment

Revision ID: 0006_entry_payment_status
Revises: 0005_partner_conf_p2_phone
Create Date: 2026-12-05 14:40:00.000000

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


# revision identifiers, used by Alembic.
revision: str = '0006_entry_payment_status'
down_revision: Union[str, None] = '0005_partner_conf_p2_phone'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.add_column('entries', sa.Column('entry_fee', sa.Integer(), server_default='0', nullable=False))
    op.add_column('entries', sa.Column('payment_status', sa.String(length=30), server_default='PAYMENT_DONE', nullable=False))
    op.add_column('entries', sa.Column('rejection_comment', sa.Text(), nullable=True))
    op.create_index('ix_entries_payment_status', 'entries', ['payment_status'], unique=False)

    op.add_column('payment_submissions', sa.Column('reviewer_comment', sa.Text(), nullable=True))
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
    op.drop_column('payment_submissions', 'reviewer_comment')

    op.drop_index('ix_entries_payment_status', table_name='entries')
    op.drop_column('entries', 'rejection_comment')
    op.drop_column('entries', 'payment_status')
    op.drop_column('entries', 'entry_fee')
