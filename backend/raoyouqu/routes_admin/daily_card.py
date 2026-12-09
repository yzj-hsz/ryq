"""管理端：文创日签文案池 CRUD（E-B）。"""
from __future__ import annotations

from flask import jsonify, request

from ._common import _apply_fields, admin_bp
from ..models import DailyCardCopy, db
from ..routes_auth import require_admin_token


def _daily_card_dict(row: DailyCardCopy) -> dict:
    return {
        "id": row.id,
        "title": row.title,
        "content": row.content,
        "image_url": row.image_url,
        "sort_order": row.sort_order,
        "is_active": row.is_active,
        "last_used_date": row.last_used_date.isoformat() if row.last_used_date else None,
    }


@admin_bp.get("/daily-card")
def admin_list_daily_cards():
    admin, err = require_admin_token()
    if err:
        return err
    q = DailyCardCopy.query
    status = request.args.get("status")
    if status:
        q = q.filter_by(is_active=status == "active")
    rows = q.order_by(DailyCardCopy.sort_order, DailyCardCopy.id).all()
    return jsonify({"items": [_daily_card_dict(r) for r in rows]})


@admin_bp.post("/daily-card")
def admin_create_daily_card():
    admin, err = require_admin_token()
    if err:
        return err
    body = request.get_json(silent=True) or {}
    if not body.get("title") or not body.get("content"):
        return jsonify({"error": "title_and_content_required", "message": "标题与文案不能为空"}), 400
    row = DailyCardCopy(
        title=body["title"],
        content=body["content"],
        image_url=body.get("image_url"),
        sort_order=body.get("sort_order", 0),
        is_active=body.get("is_active", True),
    )
    db.session.add(row)
    db.session.commit()
    return jsonify({"id": row.id})


@admin_bp.patch("/daily-card/<int:cid>")
def admin_update_daily_card(cid: int):
    admin, err = require_admin_token()
    if err:
        return err
    row = DailyCardCopy.query.get_or_404(cid)
    body = request.get_json(silent=True) or {}
    _apply_fields(row, body, ["title", "content", "image_url", "sort_order", "is_active"])
    db.session.commit()
    return jsonify({"ok": True})


@admin_bp.delete("/daily-card/<int:cid>")
def admin_delete_daily_card(cid: int):
    admin, err = require_admin_token()
    if err:
        return err
    row = DailyCardCopy.query.get_or_404(cid)
    db.session.delete(row)
    db.session.commit()
    return jsonify({"ok": True})
