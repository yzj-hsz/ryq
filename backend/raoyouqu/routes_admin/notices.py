"""管理端：平台公告 CRUD（E-C）。"""
from __future__ import annotations

from flask import jsonify, request

from ._common import _admin_plain_text, _admin_text_payload, _apply_fields, admin_bp
from ..models import Notice, db
from ..routes_auth import require_admin_token
from ..time_utils import utc_now


def _notice_dict(row: Notice) -> dict:
    return {
        "id": row.id,
        "title": row.title,
        "body_html": _admin_plain_text(row.body_html),
        "pinned": bool(row.pinned),
        "published_at": row.published_at.isoformat() if row.published_at else None,
        "status": row.status,
        "created_at": row.created_at.isoformat() if row.created_at else None,
    }


@admin_bp.get("/notices")
def admin_list_notices():
    admin, err = require_admin_token()
    if err:
        return err
    q = Notice.query
    status = request.args.get("status")
    if status:
        q = q.filter_by(status=status)
    rows = q.order_by(Notice.pinned.desc(), Notice.published_at.desc(), Notice.id.desc()).all()
    return jsonify({"items": [_notice_dict(n) for n in rows]})


@admin_bp.post("/notices")
def admin_create_notice():
    admin, err = require_admin_token()
    if err:
        return err
    body = request.get_json(silent=True) or {}
    if not body.get("title"):
        return jsonify({"error": "title_required", "message": "公告标题不能为空"}), 400
    status = body.get("status", "published")
    row = Notice(
        title=body["title"],
        body_html=_admin_text_payload(body, "body_text", "body_html"),
        pinned=bool(body.get("pinned", False)),
        published_at=utc_now() if status == "published" else None,
        status=status,
    )
    db.session.add(row)
    db.session.commit()
    return jsonify({"id": row.id})


@admin_bp.patch("/notices/<int:nid>")
def admin_update_notice(nid: int):
    admin, err = require_admin_token()
    if err:
        return err
    row = Notice.query.get_or_404(nid)
    body = request.get_json(silent=True) or {}
    _apply_fields(row, body, ["title", "pinned", "status"])

    body_html = _admin_text_payload(body, "body_text", "body_html")
    if body_html is not None:
        row.body_html = body_html

    # 转为发布时补发布时间；撤回草稿时清空
    if "status" in body:
        if body["status"] == "published" and not row.published_at:
            row.published_at = utc_now()
        elif body["status"] != "published":
            row.published_at = None

    db.session.commit()
    return jsonify({"ok": True})


@admin_bp.delete("/notices/<int:nid>")
def admin_delete_notice(nid: int):
    admin, err = require_admin_token()
    if err:
        return err
    row = Notice.query.get_or_404(nid)
    db.session.delete(row)
    db.session.commit()
    return jsonify({"ok": True})
