"""管理端：认识饶平（宣传视频、文化图文）。"""
from __future__ import annotations

from flask import jsonify, request

from ._common import _admin_plain_text, _admin_text_payload, _apply_fields, _body_sort_order, admin_bp
from ..models import CultureArticle, CulturePromo, db
from ..routes_auth import require_admin_token


def _culture_promo_dict(row: CulturePromo) -> dict:
    return {
        "id": row.id,
        "title": row.title,
        "subtitle": row.subtitle or "",
        "cover_url": row.cover_url,
        "video_url": row.video_url,
    }


def _culture_article_dict(row: CultureArticle) -> dict:
    return {
        "id": row.id,
        "category": row.category,
        "title": row.title,
        "cover_url": row.cover_url,
        "summary": row.summary or "",
        "body_html": _admin_plain_text(row.body_html),
        "list_no": row.list_no,
        "sort_order": row.sort_order,
        "status": row.status,
    }


# --- 认识饶平：宣传视频 ---

@admin_bp.get("/culture/promo")
def admin_get_culture_promo():
    admin, err = require_admin_token()
    if err:
        return err
    row = CulturePromo.query.order_by(CulturePromo.id).first()
    if not row:
        return jsonify({"title": "", "subtitle": "", "cover_url": "", "video_url": None})
    return jsonify(_culture_promo_dict(row))


@admin_bp.patch("/culture/promo")
def admin_update_culture_promo():
    admin, err = require_admin_token()
    if err:
        return err
    body = request.get_json(silent=True) or {}
    row = CulturePromo.query.order_by(CulturePromo.id).first()
    if not row:
        row = CulturePromo(title="", cover_url="")
        db.session.add(row)
    _apply_fields(row, body, ["title", "subtitle", "cover_url", "video_url"])
    db.session.commit()
    return jsonify(_culture_promo_dict(row))


# --- 认识饶平：文化图文 ---

@admin_bp.get("/culture/articles")
def admin_get_culture_articles():
    admin, err = require_admin_token()
    if err:
        return err
    q = CultureArticle.query
    category = request.args.get("category")
    status = request.args.get("status")
    if category:
        q = q.filter_by(category=category)
    if status:
        q = q.filter_by(status=status)
    rows = q.order_by(CultureArticle.sort_order).all()
    return jsonify({"items": [_culture_article_dict(a) for a in rows]})


@admin_bp.post("/culture/articles")
def admin_create_culture_article():
    admin, err = require_admin_token()
    if err:
        return err
    body = request.get_json(silent=True) or {}
    row = CultureArticle(
        category=body.get("category", "heritage"),
        title=body.get("title", ""),
        cover_url=body.get("cover_url", ""),
        summary=body.get("summary"),
        body_html=_admin_text_payload(body, "body_text", "body_html"),
        list_no=body.get("list_no"),
        sort_order=_body_sort_order(body, CultureArticle),
        status=body.get("status", "published"),
    )
    db.session.add(row)
    db.session.commit()
    return jsonify({"id": row.id})


@admin_bp.get("/culture/articles/<int:aid>")
def admin_get_culture_article(aid: int):
    admin, err = require_admin_token()
    if err:
        return err
    row = CultureArticle.query.get_or_404(aid)
    return jsonify(_culture_article_dict(row))


@admin_bp.patch("/culture/articles/<int:aid>")
def admin_update_culture_article(aid: int):
    admin, err = require_admin_token()
    if err:
        return err
    row = CultureArticle.query.get_or_404(aid)
    body = request.get_json(silent=True) or {}
    _apply_fields(
        row,
        body,
        ["category", "title", "cover_url", "summary", "list_no", "sort_order", "status"],
    )
    body_html = _admin_text_payload(body, "body_text", "body_html")
    if body_html is not None:
        row.body_html = body_html
    db.session.commit()
    return jsonify({"ok": True})


@admin_bp.delete("/culture/articles/<int:aid>")
def admin_delete_culture_article(aid: int):
    admin, err = require_admin_token()
    if err:
        return err
    row = CultureArticle.query.get_or_404(aid)
    db.session.delete(row)
    db.session.commit()
    return jsonify({"ok": True})
