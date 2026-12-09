"""公告模块测试：用户端列表/详情可见性 + admin CRUD（E-C）。"""
from __future__ import annotations

import pytest

from raoyouqu import db
from raoyouqu.models import Notice
from .conftest import admin_token, create_admin


def _auth_headers(app, admin_id: int):
    return {"Authorization": f"Bearer {admin_token(app, admin_id)}"}


def test_notices_list_only_published(app, client):
    with app.app_context():
        from raoyouqu import db as _db
        _db.session.add_all(
            [
                Notice(title="普通公告", body_html="<p>内容</p>", status="published", pinned=False),
                Notice(title="置顶公告", body_html="<p>置顶</p>", status="published", pinned=True),
                Notice(title="草稿公告", body_html="", status="draft"),
            ]
        )
        _db.session.commit()

    items = client.get("/api/v1/notices").get_json()["items"]
    titles = [i["title"] for i in items]
    assert "草稿公告" not in titles
    assert set(titles) == {"普通公告", "置顶公告"}
    # 置顶排最前
    assert items[0]["pinned"] is True


def test_notice_detail_published_only(app, client):
    with app.app_context():
        from raoyouqu import db as _db
        row = Notice(title="详情公告", body_html="<p>正文</p>", status="published")
        draft = Notice(title="草稿详情", body_html="", status="draft")
        _db.session.add_all([row, draft])
        _db.session.commit()
        pid, did = row.id, draft.id

    res = client.get(f"/api/v1/notices/{pid}")
    assert res.status_code == 200
    assert res.get_json()["body_html"]

    # 草稿详情 404
    assert client.get(f"/api/v1/notices/{did}").status_code == 404


def test_admin_notice_crud_and_publish_flow(app, client):
    aid = create_admin(app)
    headers = _auth_headers(app, aid)

    # create draft
    res = client.post("/api/v1/admin/notices", json={"title": "新公告", "body_text": "第一段\n\n第二段", "status": "draft"}, headers=headers)
    assert res.status_code == 200
    nid = res.get_json()["id"]

    with app.app_context():
        row = db.session.get(Notice, nid)
        assert row.status == "draft"
        assert row.published_at is None
        assert row.body_html  # 纯文本已转为样式化 HTML

    # 草稿不出现在用户端
    assert client.get("/api/v1/notices").get_json()["items"] == []

    # publish
    assert client.patch(f"/api/v1/admin/notices/{nid}", json={"status": "published"}, headers=headers).status_code == 200
    with app.app_context():
        row = db.session.get(Notice, nid)
        assert row.published_at is not None

    items = client.get("/api/v1/notices").get_json()["items"]
    assert len(items) == 1 and items[0]["title"] == "新公告"

    # unpublish → 用户端再次不可见
    assert client.patch(f"/api/v1/admin/notices/{nid}", json={"status": "draft"}, headers=headers).status_code == 200
    assert client.get("/api/v1/notices").get_json()["items"] == []

    # delete
    assert client.delete(f"/api/v1/admin/notices/{nid}", headers=headers).status_code == 200
    with app.app_context():
        assert Notice.query.count() == 0


def test_admin_notice_create_requires_title(app, client):
    aid = create_admin(app)
    headers = _auth_headers(app, aid)
    assert client.post("/api/v1/admin/notices", json={"body_text": "无标题"}, headers=headers).status_code == 400


def test_admin_notices_requires_auth(client):
    assert client.get("/api/v1/admin/notices").status_code == 401
    assert client.post("/api/v1/admin/notices", json={"title": "x"}).status_code == 401
