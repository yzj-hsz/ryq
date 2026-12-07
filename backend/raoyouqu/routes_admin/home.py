"""管理端：首页内容管理（视频、PPT、图文、精选推荐、项目亮点）。"""
from __future__ import annotations

from flask import jsonify, request

from ._common import _admin_plain_text, _admin_text_payload, _apply_fields, _body_sort_order, admin_bp
from ..models import HomeBanner, HomeHighlight, HomeIntroText, HomePPT, HomeVideo, db
from ..routes_auth import require_admin_token


# --- 首页视频管理 ---

@admin_bp.get("/home/videos")
def admin_get_videos():
    admin, err = require_admin_token()
    if err: return err
    videos = HomeVideo.query.order_by(HomeVideo.sort_order).all()
    return jsonify({
        "items": [
            {
                "id": v.id,
                "video_url": v.video_url,
                "cover_url": v.cover_url,
                "title": v.title,
                "sort_order": v.sort_order,
                "is_active": v.is_active
            } for v in videos
        ]
    })

@admin_bp.post("/home/videos")
def admin_create_video():
    admin, err = require_admin_token()
    if err: return err
    body = request.get_json(silent=True) or {}
    v = HomeVideo(
        video_url=body.get("video_url"),
        cover_url=body.get("cover_url"),
        title=body.get("title"),
        sort_order=_body_sort_order(body, HomeVideo),
        is_active=body.get("is_active", True)
    )
    db.session.add(v)
    db.session.commit()
    return jsonify({"id": v.id})

@admin_bp.patch("/home/videos/<int:vid>")
def admin_update_video(vid: int):
    admin, err = require_admin_token()
    if err: return err
    v = HomeVideo.query.get_or_404(vid)
    body = request.get_json(silent=True) or {}
    fields = ["video_url", "cover_url", "title", "sort_order", "is_active"]
    for f in fields:
        if f in body:
            setattr(v, f, body[f])
    db.session.commit()
    return jsonify({"ok": True})

@admin_bp.delete("/home/videos/<int:vid>")
def admin_delete_video(vid: int):
    admin, err = require_admin_token()
    if err: return err
    v = HomeVideo.query.get_or_404(vid)
    db.session.delete(v)
    db.session.commit()
    return jsonify({"ok": True})


# --- 首页PPT管理 ---

@admin_bp.get("/home/ppts")
def admin_get_ppts():
    admin, err = require_admin_token()
    if err: return err
    ppts = HomePPT.query.order_by(HomePPT.sort_order).all()
    return jsonify({
        "items": [
            {
                "id": p.id,
                "image_url": p.image_url,
                "title": p.title,
                "sort_order": p.sort_order,
                "is_active": p.is_active
            } for p in ppts
        ]
    })

@admin_bp.post("/home/ppts")
def admin_create_ppt():
    admin, err = require_admin_token()
    if err: return err
    body = request.get_json(silent=True) or {}
    p = HomePPT(
        image_url=body.get("image_url"),
        title=body.get("title"),
        sort_order=_body_sort_order(body, HomePPT),
        is_active=body.get("is_active", True)
    )
    db.session.add(p)
    db.session.commit()
    return jsonify({"id": p.id})

@admin_bp.patch("/home/ppts/<int:pid>")
def admin_update_ppt(pid: int):
    admin, err = require_admin_token()
    if err: return err
    p = HomePPT.query.get_or_404(pid)
    body = request.get_json(silent=True) or {}
    fields = ["image_url", "title", "sort_order", "is_active"]
    for f in fields:
        if f in body:
            setattr(p, f, body[f])
    db.session.commit()
    return jsonify({"ok": True})

@admin_bp.delete("/home/ppts/<int:pid>")
def admin_delete_ppt(pid: int):
    admin, err = require_admin_token()
    if err: return err
    p = HomePPT.query.get_or_404(pid)
    db.session.delete(p)
    db.session.commit()
    return jsonify({"ok": True})


# --- 首页图文管理 ---

@admin_bp.get("/home/intro-text")
def admin_get_intro_text():
    admin, err = require_admin_token()
    if err: return err
    text = HomeIntroText.query.first()
    return jsonify({
        "text": _admin_plain_text(text.html if text else ""),
        "html": text.html if text else "",
    })

@admin_bp.post("/home/intro-text")
def admin_save_intro_text():
    admin, err = require_admin_token()
    if err: return err
    body = request.get_json(silent=True) or {}
    text = HomeIntroText.query.first()
    html_value = _admin_text_payload(body, "text", "html")
    if html_value is None:
        html_value = ""
    if not text:
        text = HomeIntroText(html=html_value)
        db.session.add(text)
    else:
        text.html = html_value
    db.session.commit()
    return jsonify({"ok": True})

# --- 首页轮播图 (精选推荐) ---

@admin_bp.get("/home/banners")
def admin_banners():
    admin, err = require_admin_token()
    if err: return err
    banners = HomeBanner.query.order_by(HomeBanner.sort_order).all()
    return jsonify({
        "items": [
            {
                "id": b.id,
                "title": b.title,
                "image_url": b.image_url,
                "detail_html": _admin_plain_text(b.detail_html),
                "link_type": b.link_type,
                "link_value": b.link_value,
                "sort_order": b.sort_order,
                "is_active": b.is_active
            } for b in banners
        ]
    })

@admin_bp.post("/home/banners")
def admin_create_banner():
    admin, err = require_admin_token()
    if err: return err
    body = request.get_json(silent=True) or {}
    b = HomeBanner(
        title=body.get("title"),
        image_url=body.get("image_url"),
        detail_html=_admin_text_payload(body, "detail_text", "detail_html"),
        link_type=body.get("link_type", "none"),
        link_value=body.get("link_value"),
        sort_order=_body_sort_order(body, HomeBanner),
        is_active=body.get("is_active", True)
    )
    db.session.add(b)
    db.session.commit()
    return jsonify({"id": b.id})

@admin_bp.patch("/home/banners/<int:bid>")
def admin_update_banner(bid: int):
    admin, err = require_admin_token()
    if err: return err
    b = HomeBanner.query.get_or_404(bid)
    body = request.get_json(silent=True) or {}
    _apply_fields(b, body, ["title", "image_url", "link_type", "link_value", "sort_order", "is_active"])
    detail_html = _admin_text_payload(body, "detail_text", "detail_html")
    if detail_html is not None:
        b.detail_html = detail_html
    db.session.commit()
    return jsonify({"ok": True})

@admin_bp.delete("/home/banners/<int:bid>")
def admin_delete_banner(bid: int):
    admin, err = require_admin_token()
    if err: return err
    b = HomeBanner.query.get_or_404(bid)
    db.session.delete(b)
    db.session.commit()
    return jsonify({"ok": True})

# --- 项目亮点 ---

@admin_bp.get("/home/highlights")
def admin_highlights():
    admin, err = require_admin_token()
    if err: return err
    highlights = HomeHighlight.query.order_by(HomeHighlight.sort_order).all()
    return jsonify({
        "items": [
            {
                "id": h.id,
                "icon": h.icon,
                "title": h.title,
                "summary": h.summary,
                "image_url": h.image_url,
                "detail_html": _admin_plain_text(h.detail_html),
                "sort_order": h.sort_order,
                "is_active": h.is_active
            } for h in highlights
        ]
    })

@admin_bp.post("/home/highlights")
def admin_create_highlight():
    admin, err = require_admin_token()
    if err: return err
    body = request.get_json(silent=True) or {}
    h = HomeHighlight(
        icon=body.get("icon"),
        title=body.get("title"),
        summary=body.get("summary"),
        image_url=body.get("image_url"),
        detail_html=_admin_text_payload(body, "detail_text", "detail_html"),
        sort_order=_body_sort_order(body, HomeHighlight),
        is_active=body.get("is_active", True)
    )
    db.session.add(h)
    db.session.commit()
    return jsonify({"id": h.id})

@admin_bp.patch("/home/highlights/<int:hid>")
def admin_update_highlight(hid: int):
    admin, err = require_admin_token()
    if err: return err
    h = HomeHighlight.query.get_or_404(hid)
    body = request.get_json(silent=True) or {}
    fields = ["icon", "title", "summary", "image_url", "sort_order", "is_active"]
    for f in fields:
        if f in body:
            setattr(h, f, body[f])
    detail_html = _admin_text_payload(body, "detail_text", "detail_html")
    if detail_html is not None:
        h.detail_html = detail_html
    db.session.commit()
    return jsonify({"ok": True})

@admin_bp.delete("/home/highlights/<int:hid>")
def admin_delete_highlight(hid: int):
    admin, err = require_admin_token()
    if err: return err
    h = HomeHighlight.query.get_or_404(hid)
    db.session.delete(h)
    db.session.commit()
    return jsonify({"ok": True})
