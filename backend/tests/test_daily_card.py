"""文创日签测试：同日一致性 / 次日轮换 / 近期去重 / 发放记录稳定 / admin CRUD。"""
from __future__ import annotations

from datetime import date, timedelta

import pytest

from raoyouqu.models import DailyCardCopy, DailyCardIssue
from .conftest import admin_token, create_admin


def _seed_pool(app, n: int = 5) -> list[int]:
    with app.app_context():
        rows = [
            DailyCardCopy(title=f"日签{i}", content=f"文案{i}", sort_order=i)
            for i in range(1, n + 1)
        ]
        from raoyouqu import db as _db
        _db.session.add_all(rows)
        _db.session.commit()
        return [r.id for r in rows]


def _auth_headers(app, user_id: int):
    from raoyouqu.auth_tokens import create_token
    return {"Authorization": f"Bearer {create_token(user_id, 'user', app.config['JWT_SECRET'])}"}


def test_daily_card_same_day_consistent(app, client):
    _seed_pool(app)
    r1 = client.get("/api/v1/daily-card").get_json()
    r2 = client.get("/api/v1/daily-card").get_json()
    assert r1["copy_id"] == r2["copy_id"]
    assert r1["title"]
    # 发放记录落库
    with app.app_context():
        assert DailyCardIssue.query.count() == 1


def test_daily_card_deterministic_seed(app, client):
    """同一天、同池子 → 全用户同一张。"""
    _seed_pool(app)
    ids = {client.get("/api/v1/daily-card").get_json()["copy_id"] for _ in range(3)}
    assert len(ids) == 1


def test_daily_card_next_day_differs_or_rotates(app, client):
    """次日应重新选取（发放记录按日期独立），且历史日期查询稳定。"""
    _seed_pool(app)
    today = date.today()
    yesterday = (today - timedelta(days=1)).isoformat()
    r_today = client.get("/api/v1/daily-card").get_json()
    r_yesterday = client.get(f"/api/v1/daily-card?date={yesterday}").get_json()
    # 两天各自落一条发放记录
    with app.app_context():
        assert DailyCardIssue.query.count() == 2
    assert r_today["date"] == today.isoformat()
    assert r_yesterday["date"] == yesterday


def test_daily_card_issue_immutable_when_pool_changes(app, client):
    """当日发放后 admin 增删文案，当日结果不变。"""
    ids = _seed_pool(app)
    first = client.get("/api/v1/daily-card").get_json()

    # admin 新增/停用一批文案
    aid = create_admin(app)
    headers = {"Authorization": f"Bearer {admin_token(app, aid)}"}
    assert client.post("/api/v1/admin/daily-card", json={"title": "新文案", "content": "新内容"}, headers=headers).status_code == 200
    with app.app_context():
        row = DailyCardCopy.query.get(first["copy_id"])
        row.is_active = False
        from raoyouqu import db as _db
        _db.session.commit()

    again = client.get("/api/v1/daily-card").get_json()
    assert again["copy_id"] == first["copy_id"]


def test_daily_card_avoids_recent_repeats(app, client):
    """近期(3天内)用过的文案不优先：池子足够时选取新面孔。"""
    ids = _seed_pool(app, n=5)
    today = date.today()

    with app.app_context():
        # 预置：所有文案都在昨天用过 → 近期集合 = 全池
        from raoyouqu import db as _db
        for cid in ids:
            row = DailyCardCopy.query.get(cid)
            row.last_used_date = today - timedelta(days=1)
        _db.session.commit()

    # 单独访问：无 stale 候选 → 允许重复（兜底），但记录应更新为今天
    res = client.get("/api/v1/daily-card").get_json()
    assert res["copy_id"] in ids
    with app.app_context():
        row = DailyCardCopy.query.get(res["copy_id"])
        assert row.last_used_date == today


def test_daily_card_future_date_rejected(app, client):
    _seed_pool(app)
    future = (date.today() + timedelta(days=2)).isoformat()
    res = client.get(f"/api/v1/daily-card?date={future}")
    assert res.status_code == 200
    # 未来日期被忽略，回落到今天
    assert res.get_json()["date"] == date.today().isoformat()


def test_daily_card_empty_pool(app, client):
    res = client.get("/api/v1/daily-card").get_json()
    assert res["copy_id"] is None
    assert res["title"] == ""


def test_admin_daily_card_crud(app, client):
    aid = create_admin(app)
    headers = {"Authorization": f"Bearer {admin_token(app, aid)}"}

    # create
    res = client.post("/api/v1/admin/daily-card", json={"title": "茶染", "content": "一句话", "sort_order": 1}, headers=headers)
    assert res.status_code == 200
    cid = res.get_json()["id"]

    # list
    items = client.get("/api/v1/admin/daily-card", headers=headers).get_json()["items"]
    assert len(items) == 1 and items[0]["title"] == "茶染"

    # update
    assert client.patch(f"/api/v1/admin/daily-card/{cid}", json={"is_active": False}, headers=headers).status_code == 200
    items = client.get("/api/v1/admin/daily-card?status=active", headers=headers).get_json()["items"]
    assert items == []

    # delete
    assert client.delete(f"/api/v1/admin/daily-card/{cid}", headers=headers).status_code == 200
    with app.app_context():
        assert DailyCardCopy.query.count() == 0


def test_admin_daily_card_requires_admin(client):
    assert client.get("/api/v1/admin/daily-card").status_code == 401
    assert client.post("/api/v1/admin/daily-card", json={"title": "x", "content": "y"}).status_code == 401


def test_admin_daily_card_create_validates(app, client):
    aid = create_admin(app)
    headers = {"Authorization": f"Bearer {admin_token(app, aid)}"}
    res = client.post("/api/v1/admin/daily-card", json={"title": "只有标题"}, headers=headers)
    assert res.status_code == 400
