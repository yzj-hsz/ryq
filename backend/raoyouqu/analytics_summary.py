"""AnalyticsDailySummary 日聚合落地。

从 analytics_event 原始事件表聚合出日指标（PV/UV/点击/色卡使用）写入
analytics_daily_summary 表，供看板快速读取与历史趋势分析。

触发方式：
- 管理端 dashboard/summary 接口在查询时顺带刷新今日/昨日聚合；
- 独立脚本 scripts/update_daily_summary.py 可补齐任意历史区间。
"""
from __future__ import annotations

from datetime import date, datetime, time, timedelta

from sqlalchemy import func

from .models import AnalyticsDailySummary, AnalyticsEvent, db
from .time_utils import utc_now


def update_daily_summary(stat_date: date | None = None) -> AnalyticsDailySummary | None:
    """聚合指定日期（默认今天，按 UTC）的埋点指标并写入聚合表（upsert）。"""
    if stat_date is None:
        now = utc_now()
        stat_date = date(now.year, now.month, now.day)

    day_start = datetime.combine(stat_date, time.min)
    day_end = day_start + timedelta(days=1)

    def _count(event_type: str | None = None) -> int:
        q = db.session.query(func.count(AnalyticsEvent.id)).filter(
            AnalyticsEvent.created_at >= day_start,
            AnalyticsEvent.created_at < day_end,
        )
        if event_type:
            q = q.filter(AnalyticsEvent.event_type == event_type)
        return q.scalar() or 0

    def _distinct_users(*extra_filters) -> int:
        q = db.session.query(func.count(func.distinct(AnalyticsEvent.user_id))).filter(
            AnalyticsEvent.created_at >= day_start,
            AnalyticsEvent.created_at < day_end,
            AnalyticsEvent.user_id.isnot(None),
            *extra_filters,
        )
        return q.scalar() or 0

    dau = _distinct_users()
    # MAU：截至该日的近 30 天活跃用户数
    mau_start = day_start - timedelta(days=30)
    mau_q = db.session.query(func.count(func.distinct(AnalyticsEvent.user_id))).filter(
        AnalyticsEvent.created_at >= mau_start,
        AnalyticsEvent.created_at < day_end,
        AnalyticsEvent.user_id.isnot(None),
    )
    mau = mau_q.scalar() or 0

    row = AnalyticsDailySummary.query.filter_by(stat_date=stat_date).first()
    if not row:
        row = AnalyticsDailySummary(stat_date=stat_date)
        db.session.add(row)
    row.dau = dau
    row.mau = mau
    row.pv_home = _count("page_view")
    row.want_clicks = _count("want_click")
    row.color_card_uses = _count("color_card_use")
    db.session.commit()
    return row
