"""管理端：玩转饶平（体验项目管理）。"""
from __future__ import annotations

from flask import jsonify, request

from ._common import _admin_plain_text, _admin_text_payload, _apply_fields, _body_sort_order, admin_bp
from ..models import Experience, db
from ..routes_auth import require_admin_token


def _experience_dict(row: Experience, full: bool = False) -> dict:
    data = {
        "id": row.id,
        "region": row.region,
        "name": row.name,
        "cover_url": row.cover_url,
        "location": row.location or "",
        "time_note": row.time_note or "",
        "duration_note": row.duration_note or "",
        "badge": row.badge,
        "badge_color": row.badge_color,
        "summary": row.summary or "",
        "sort_order": row.sort_order,
        "status": row.status,
    }
    if full:
        data.update(
            {
                "flow_text": row.flow_text,
                "value_text": row.value_text,
                "notice_html": _admin_plain_text(row.notice_html),
                "diy_schemas": [
                    {
                        "id": s.id,
                        "group_key": s.group_key,
                        "group_label": s.group_label,
                        "sort_order": s.sort_order,
                        "choices": [
                            {"id": c.id, "label": c.label, "sort_order": c.sort_order}
                            for c in sorted(s.choices, key=lambda x: x.sort_order)
                        ],
                    }
                    for s in sorted(row.diy_schemas, key=lambda x: x.sort_order)
                ],
            }
        )
    return data


@admin_bp.get("/experiences")
def admin_get_experiences():
    admin, err = require_admin_token()
    if err:
        return err
    q = Experience.query
    region = request.args.get("region")
    if region:
        q = q.filter_by(region=region)
    rows = q.order_by(Experience.sort_order).all()
    return jsonify({"items": [_experience_dict(e) for e in rows]})


@admin_bp.post("/experiences")
def admin_create_experience():
    admin, err = require_admin_token()
    if err:
        return err
    body = request.get_json(silent=True) or {}
    row = Experience(
        region=body.get("region", "shenzhen"),
        name=body.get("name", ""),
        cover_url=body.get("cover_url", ""),
        location=body.get("location"),
        time_note=body.get("time_note"),
        duration_note=body.get("duration_note"),
        badge=body.get("badge"),
        badge_color=body.get("badge_color"),
        summary=body.get("summary"),
        flow_text=body.get("flow_text"),
        value_text=body.get("value_text"),
        notice_html=_admin_text_payload(body, "notice_text", "notice_html"),
        sort_order=_body_sort_order(body, Experience),
        status=body.get("status", "published"),
    )
    db.session.add(row)
    db.session.commit()
    return jsonify({"id": row.id})


@admin_bp.get("/experiences/<int:eid>")
def admin_get_experience(eid: int):
    admin, err = require_admin_token()
    if err:
        return err
    row = Experience.query.get_or_404(eid)
    return jsonify(_experience_dict(row, full=True))


@admin_bp.patch("/experiences/<int:eid>")
def admin_update_experience(eid: int):
    admin, err = require_admin_token()
    if err:
        return err
    row = Experience.query.get_or_404(eid)
    body = request.get_json(silent=True) or {}
    _apply_fields(
        row,
        body,
        [
            "region", "name", "cover_url", "location", "time_note", "duration_note",
            "badge", "badge_color", "summary", "flow_text", "value_text",
            "sort_order", "status",
        ],
    )
    notice_html = _admin_text_payload(body, "notice_text", "notice_html")
    if notice_html is not None:
        row.notice_html = notice_html
    db.session.commit()
    return jsonify({"ok": True})


@admin_bp.delete("/experiences/<int:eid>")
def admin_delete_experience(eid: int):
    admin, err = require_admin_token()
    if err:
        return err
    row = Experience.query.get_or_404(eid)
    db.session.delete(row)
    db.session.commit()
    return jsonify({"ok": True})
