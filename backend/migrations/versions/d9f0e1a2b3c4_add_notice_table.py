"""add notice table (E-C 公告模块)

Revision ID: d9f0e1a2b3c4
Revises: c8e9f0a1b2c3
Create Date: 2026-12-09 00:00:00.000000

"""

from alembic import op
import sqlalchemy as sa


# revision identifiers, used by Alembic.
revision = 'd9f0e1a2b3c4'
down_revision = 'c8e9f0a1b2c3'
branch_labels = None
depends_on = None


def upgrade():
    bind = op.get_bind()
    inspector = sa.inspect(bind)
    tables = inspector.get_table_names()

    if 'notice' not in tables:
        op.create_table(
            'notice',
            sa.Column('id', sa.Integer(), primary_key=True),
            sa.Column('title', sa.String(length=128), nullable=False),
            sa.Column('body_html', sa.Text(), nullable=True),
            sa.Column('pinned', sa.Boolean(), nullable=False),
            sa.Column('published_at', sa.DateTime(), nullable=True),
            sa.Column('status', sa.String(length=16), nullable=True),
            sa.Column('created_at', sa.DateTime(), nullable=True),
        )


def downgrade():
    bind = op.get_bind()
    inspector = sa.inspect(bind)
    if 'notice' in inspector.get_table_names():
        op.drop_table('notice')
