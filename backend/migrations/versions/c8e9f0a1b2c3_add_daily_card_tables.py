"""add daily card tables (E-B 文创日签)

Revision ID: c8e9f0a1b2c3
Revises: b5e6f7a8c9d0
Create Date: 2026-12-09 00:00:00.000000

"""

from alembic import op
import sqlalchemy as sa


# revision identifiers, used by Alembic.
revision = 'c8e9f0a1b2c3'
down_revision = 'b5e6f7a8c9d0'
branch_labels = None
depends_on = None


def upgrade():
    bind = op.get_bind()
    inspector = sa.inspect(bind)
    tables = inspector.get_table_names()

    if 'daily_card_copy' not in tables:
        op.create_table(
            'daily_card_copy',
            sa.Column('id', sa.Integer(), primary_key=True),
            sa.Column('title', sa.String(length=64), nullable=False),
            sa.Column('content', sa.String(length=256), nullable=False),
            sa.Column('image_url', sa.String(length=512), nullable=True),
            sa.Column('sort_order', sa.Integer(), nullable=True),
            sa.Column('is_active', sa.Boolean(), nullable=True),
            sa.Column('last_used_date', sa.Date(), nullable=True),
            sa.Column('created_at', sa.DateTime(), nullable=True),
        )

    if 'daily_card_issue' not in tables:
        op.create_table(
            'daily_card_issue',
            sa.Column('id', sa.Integer(), primary_key=True),
            sa.Column('issue_date', sa.Date(), nullable=False),
            sa.Column('copy_id', sa.Integer(), sa.ForeignKey('daily_card_copy.id'), nullable=False),
            sa.Column('created_at', sa.DateTime(), nullable=True),
        )
        op.create_unique_constraint('uq_daily_card_issue_date', 'daily_card_issue', ['issue_date'])


def downgrade():
    bind = op.get_bind()
    inspector = sa.inspect(bind)
    tables = inspector.get_table_names()

    if 'daily_card_issue' in tables:
        op.drop_table('daily_card_issue')
    if 'daily_card_copy' in tables:
        op.drop_table('daily_card_copy')
