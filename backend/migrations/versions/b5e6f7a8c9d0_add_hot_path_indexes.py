"""add hot-path indexes for user records and analytics

Revision ID: b5e6f7a8c9d0
Revises: a1b2c3d4e5f6
Create Date: 2026-12-07 09:40:00.000000

"""
from alembic import op
import sqlalchemy as sa


# revision identifiers, used by Alembic.
revision = 'b5e6f7a8c9d0'
down_revision = 'a1b2c3d4e5f6'
branch_labels = None
depends_on = None


def upgrade():
    op.create_index('ix_user_task_user_id', 'user_task', ['user_id'])
    op.create_index('ix_user_task_task_id', 'user_task', ['task_id'])
    op.create_index('ix_user_diy_record_user_id', 'user_diy_record', ['user_id'])
    op.create_index('ix_user_gift_box_user_id', 'user_gift_box', ['user_id'])
    op.create_index('ix_user_footprint_user_id', 'user_footprint', ['user_id'])
    op.create_index('ix_analytics_event_user_id', 'analytics_event', ['user_id'])
    op.create_index('ix_analytics_event_created_at', 'analytics_event', ['created_at'])
    op.create_index('ix_analytics_event_type_created', 'analytics_event', ['event_type', 'created_at'])


def downgrade():
    op.drop_index('ix_analytics_event_type_created', table_name='analytics_event')
    op.drop_index('ix_analytics_event_created_at', table_name='analytics_event')
    op.drop_index('ix_analytics_event_user_id', table_name='analytics_event')
    op.drop_index('ix_user_footprint_user_id', table_name='user_footprint')
    op.drop_index('ix_user_gift_box_user_id', table_name='user_gift_box')
    op.drop_index('ix_user_diy_record_user_id', table_name='user_diy_record')
    op.drop_index('ix_user_task_task_id', table_name='user_task')
    op.drop_index('ix_user_task_user_id', table_name='user_task')
