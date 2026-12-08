"""收藏/足迹列表功能测试：摘要序列化增强 + 足迹记录（去重/裁剪）。"""
from __future__ import annotations

import pytest

from raoyouqu.models import Product, UserFootprint

from .conftest import create_user, user_token


@pytest.fixture()
def seeded_product(app):
    from raoyouqu import db as _db

    with app.app_context():
        p = Product(
            name="测试茶染丝巾",
            cover_url="/static/uploads/test_cover.jpg",
            product_type="匠心",
            status="published",
        )
        _db.session.add(p)
        _db.session.commit()
        return p.id


def _auth(client, token: str):
    client.environ_base["HTTP_AUTHORIZATION"] = f"Bearer {token}"
    return client


def test_footprint_record_and_dedupe(app, client, seeded_product):
    uid = create_user(app)
    tok = user_token(app, uid)
    headers = {"Authorization": f"Bearer {tok}"}

    # 记录两次同一目标：应只留一条且 visited_at 更新
    assert client.post("/api/v1/me/footprints", json={"target_type": "product", "target_id": seeded_product}, headers=headers).status_code == 200
    assert client.post("/api/v1/me/footprints", json={"target_type": "product", "target_id": seeded_product}, headers=headers).status_code == 200

    with app.app_context():
        assert UserFootprint.query.filter_by(user_id=uid).count() == 1

    res = client.get("/api/v1/me/footprints", headers=headers)
    item = res.get_json()["items"][0]
    assert item["target_type"] == "product"
    assert item["title"] == "测试茶染丝巾"
    assert item["exists"] is True


def test_footprint_prune_keeps_recent(app, client, seeded_product):
    uid = create_user(app)
    tok = user_token(app, uid)
    headers = {"Authorization": f"Bearer {tok}"}

    # 记录 60 条不同目标，应裁剪到 50 条
    for tid in range(1, 61):
        res = client.post("/api/v1/me/footprints", json={"target_type": "product", "target_id": tid}, headers=headers)
        assert res.status_code == 200

    with app.app_context():
        assert UserFootprint.query.filter_by(user_id=uid).count() == 50


def test_footprint_requires_auth(client):
    res = client.post("/api/v1/me/footprints", json={"target_type": "product", "target_id": 1})
    assert res.status_code == 401


def test_favorites_enriched_with_product_brief(app, client, seeded_product):
    uid = create_user(app)
    tok = user_token(app, uid)
    headers = {"Authorization": f"Bearer {tok}"}

    assert client.post("/api/v1/me/favorites", json={"target_type": "product", "target_id": seeded_product}, headers=headers).status_code == 200

    res = client.get("/api/v1/me/favorites?target_type=product", headers=headers)
    item = res.get_json()["items"][0]
    assert item["title"] == "测试茶染丝巾"
    assert item["cover_url"]
    assert item["exists"] is True


def test_target_brief_missing_product(app, client):
    uid = create_user(app)
    tok = user_token(app, uid)
    headers = {"Authorization": f"Bearer {tok}"}

    # 收藏一个不存在的商品（脏数据兜底）：exists=False，前端展示下线文案
    client.post("/api/v1/me/favorites", json={"target_type": "product", "target_id": 99999}, headers=headers)
    res = client.get("/api/v1/me/favorites", headers=headers)
    item = res.get_json()["items"][0]
    assert item["exists"] is False
    assert item["title"] is None
