"""补齐/刷新 AnalyticsDailySummary 日聚合。

用法：
    py -3 scripts/update_daily_summary.py            # 刷新全部历史日期
    py -3 scripts/update_daily_summary.py --days 7   # 只刷新最近 7 天
"""
from __future__ import annotations

import argparse
import sys
from datetime import date, timedelta
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from run import app  # noqa: E402
from raoyouqu.analytics_summary import update_daily_summary  # noqa: E402
from raoyouqu.models import AnalyticsEvent, db  # noqa: E402
from raoyouqu.time_utils import utc_now  # noqa: E402


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--days", type=int, default=0, help="只刷新最近 N 天；0 表示全部历史")
    args = parser.parse_args()

    with app.app_context():
        first_row = db.session.query(AnalyticsEvent.created_at).order_by(
            AnalyticsEvent.created_at.asc()
        ).first()
        if not first_row or not first_row[0]:
            print("analytics_event 表为空，无需聚合。")
            return

        now = utc_now()
        today = date(now.year, now.month, now.day)
        start = first_row[0].date()
        if args.days > 0:
            start = max(start, today - timedelta(days=args.days - 1))

        current = start
        count = 0
        while current <= today:
            update_daily_summary(current)
            count += 1
            current += timedelta(days=1)
        print(f"已聚合 {count} 天的日汇总（{start} ~ {today}）。")


if __name__ == "__main__":
    main()
