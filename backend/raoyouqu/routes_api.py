from __future__ import annotations

import json
import random
from datetime import date, datetime, timedelta, timezone
from pathlib import Path

from flask import Blueprint, current_app, jsonify, request

from .helpers import resolve_want_qrcode, stable_detail_html, stable_media_url
from .models import (
    AnalyticsEvent,
    ColorCardDimension,
    ColorCardOption,
    ColorCardPreset,
    CultureArticle,
    CulturePromo,
    DailyCardCopy,
    DailyCardIssue,
    Experience,
    ExperienceDiyChoice,
    ExperienceDiySchema,
    GiftBox,
    GiftBoxGoods,
    HomeBanner,
    HomeHighlight,
    HomeVideo,
    HomePPT,
    HomeIntroText,
    Notice,
    TaskShowcase,
    Product,
    ProductFlowStep,
    ProductGallery,
    UserDiyRecord,
    UserFavorite,
    UserFootprint,
    UserGiftBox,
    UserTask,
    db,
)
from .routes_auth import _user_payload, require_admin_token, require_user_token
from .rate_limit import check_rate_limit, client_ip
from .time_utils import utc_now
from .upload_security import (
    USER_UPLOAD_POLICY,
    UploadValidationError,
    store_validated_upload,
)

bp = Blueprint("api", __name__)
TASK_TEMP_COVER = "/static/uploads/task_teadye_cover.jpg"
TASK_TEMP_REFERENCE = "/static/uploads/task_teadye_detail.jpg"

DEFAULT_PAGE_SIZE = 20
MAX_PAGE_SIZE = 100


def _pagination_args(default_page_size: int = DEFAULT_PAGE_SIZE, max_page_size: int = MAX_PAGE_SIZE):
    """解析分页参数：page 从 1 开始，page_size 限制上限。"""
    page = max(request.args.get("page", 1, type=int) or 1, 1)
    page_size = request.args.get("page_size", default_page_size, type=int) or default_page_size
    page_size = min(max(page_size, 1), max_page_size)
    return page, page_size


def _pagination_meta(total: int, page: int, page_size: int) -> dict:
    return {
        "total": total,
        "page": page,
        "page_size": page_size,
        "total_pages": (total + page_size - 1) // page_size,
    }


def _target_brief(target_type: str, target_id: int) -> dict:
    """收藏/足迹列表项的内容摘要（标题/封面/是否仍在线）。
    当前 target_type 仅 'product' 有实体映射；未知类型返回空摘要，前端展示兜底文案。"""
    if target_type == "product":
        p = db.session.get(Product, target_id)
        if p:
            return {
                "title": p.name,
                "cover_url": stable_media_url(p.cover_url),
                "exists": True,
            }
    if target_type == "daily":
        c = db.session.get(DailyCardCopy, target_id)
        if c:
            return {"title": c.title, "cover_url": stable_media_url(c.image_url) if c.image_url else None, "exists": True}
    return {"title": None, "cover_url": None, "exists": False}


def _publisher_payload(publisher) -> dict | None:
    if not publisher:
        return None
    return {
        "id": publisher.id,
        "username": publisher.username,
        "avatar_url": None,
        "email": publisher.email,
        "created_at": publisher.created_at.isoformat() if publisher.created_at else None,
    }


def _published_products_query():
    return Product.query.filter_by(status="published")


@bp.get("/home")
def home():
    banners = (
        HomeBanner.query.filter_by(is_active=True)
        .order_by(HomeBanner.sort_order)
        .all()
    )
    highlights = (
        HomeHighlight.query.filter_by(is_active=True)
        .order_by(HomeHighlight.sort_order)
        .all()
    )
    
    # 获取视频轮播
    videos = HomeVideo.query.filter_by(is_active=True).order_by(HomeVideo.sort_order).all()
    # 获取PPT轮播
    ppts = HomePPT.query.filter_by(is_active=True).order_by(HomePPT.sort_order).all()
    # 获取图文
    intro_text = HomeIntroText.query.first()

    return jsonify(
        {
            "intro": {
                "videos": [
                    {"id": v.id, "video_url": v.video_url, "cover_url": v.cover_url, "title": v.title}
                    for v in videos
                ],
                "ppts": [
                    {"id": p.id, "image_url": p.image_url, "title": p.title}
                    for p in ppts
                ],
                "text_html": intro_text.html if intro_text else "",
                # --- 兼容旧版前端字段，防止 length of undefined 错误 ---
                "video_cover": videos[0].cover_url if videos else "",
                "ppt_slides": [p.image_url for p in ppts]
            },
            "banners": [
                {
                    "id": b.id, 
                    "title": b.title, 
                    "image_url": stable_media_url(b.image_url),
                    "link_type": b.link_type,
                    "link_value": b.link_value,
                    "has_detail": bool(b.detail_html)
                } for b in banners
            ],
            "highlights": [
                {
                    "id": h.id, 
                    "icon": h.icon, 
                    "title": h.title, 
                    "summary": h.summary,
                    "image_url": stable_media_url(h.image_url),
                }
                for h in highlights
            ],
        }
    )


@bp.get("/home/highlights/<int:hid>")
def highlight_detail(hid: int):
    h = HomeHighlight.query.filter_by(id=hid, is_active=True).first_or_404()
    return jsonify({
        "id": h.id,
        "icon": h.icon,
        "title": h.title,
        "summary": h.summary,
        "image_url": stable_media_url(h.image_url),
        "detail_html": stable_detail_html(h.detail_html)
    })


@bp.get("/home/banners/<int:bid>")
def banner_detail(bid: int):
    b = HomeBanner.query.filter_by(id=bid, is_active=True).first_or_404()
    return jsonify({
        "id": b.id,
        "title": b.title,
        "image_url": stable_media_url(b.image_url),
        "detail_html": stable_detail_html(b.detail_html)
    })


@bp.get("/color-card/options")
def color_options():
    dims = (
        ColorCardDimension.query.order_by(ColorCardDimension.sort_order).all()
    )
    # 一次性查出全部选项，按维度分组，避免 N+1 查询
    all_options = (
        ColorCardOption.query.order_by(ColorCardOption.sort_order).all()
    )
    options_by_dim: dict[int, list[ColorCardOption]] = {}
    for o in all_options:
        options_by_dim.setdefault(o.dimension_id, []).append(o)

    result = []
    for d in dims:
        result.append(
            {
                "code": d.code,
                "name": d.name,
                "options": [
                    {"id": o.id, "dimension_code": d.code, "name": o.name}
                    for o in options_by_dim.get(d.id, [])
                ],
            }
        )
    return jsonify({"dimensions": result})


@bp.get("/color-card/preset")
def color_preset():
    fid = request.args.get("fabric_id", type=int)
    pid = request.args.get("pattern_id", type=int)
    mid = request.args.get("mordant_id", type=int)
    tid = request.args.get("time_id", type=int)
    if not all([fid, pid, mid, tid]):
        return jsonify({"image_url": None})
    row = ColorCardPreset.query.filter_by(
        fabric_option_id=fid,
        pattern_option_id=pid,
        mordant_option_id=mid,
        time_option_id=tid,
    ).first()
    return jsonify({"image_url": stable_media_url(row.image_url) if row else None})


@bp.get("/experiences")
def experiences():
    region = request.args.get("region", "shenzhen")
    rows = (
        Experience.query.filter_by(region=region, status="published")
        .order_by(Experience.sort_order)
        .all()
    )
    return jsonify(
        {
            "items": [
                {
                    "id": e.id,
                    "name": e.name,
                    "cover_url": stable_media_url(e.cover_url),
                    "region": e.region,
                    "location": e.location or "",
                    "time_note": e.time_note or "",
                    "duration_note": e.duration_note or "",
                    "badge": e.badge,
                    "badge_color": e.badge_color,
                    "summary": e.summary or "",
                }
                for e in rows
            ]
        }
    )


@bp.get("/experiences/<int:eid>")
def experience_detail(eid: int):
    e = Experience.query.filter_by(id=eid, status="published").first_or_404()
    return jsonify(
        {
            "id": e.id,
            "name": e.name,
            "cover_url": stable_media_url(e.cover_url),
            "region": e.region,
            "location": e.location,
            "time_note": e.time_note,
            "duration_note": e.duration_note,
            "badge": e.badge,
            "badge_color": e.badge_color,
            "summary": e.summary,
            "flow_text": e.flow_text,
            "value_text": e.value_text,
            "notice_html": e.notice_html,
            "diy_schemas": [
                {
                    "id": s.id,
                    "group_key": s.group_key,
                    "group_label": s.group_label,
                    "choices": [
                        {"id": c.id, "label": c.label}
                        for c in sorted(s.choices, key=lambda x: x.sort_order)
                    ]
                }
                for s in sorted(e.diy_schemas, key=lambda x: x.sort_order)
            ]
        }
    )


@bp.get("/culture/promo")
def culture_promo():
    row = CulturePromo.query.order_by(CulturePromo.id).first()
    if not row:
        return jsonify({"title": "", "subtitle": "", "cover_url": "", "video_url": None})
    return jsonify(
        {
            "id": row.id,
            "title": row.title,
            "subtitle": row.subtitle or "",
            "cover_url": stable_media_url(row.cover_url),
            "video_url": row.video_url,
        }
    )


@bp.get("/culture/articles")
def culture_articles():
    q = CultureArticle.query.filter_by(status="published")
    category = request.args.get("category")
    if category:
        q = q.filter_by(category=category)
    rows = q.order_by(CultureArticle.sort_order).all()
    return jsonify(
        {
            "items": [
                {
                    "id": a.id,
                    "title": a.title,
                    "category": a.category,
                    "cover_url": stable_media_url(a.cover_url),
                    "summary": a.summary or "",
                    "list_no": a.list_no,
                }
                for a in rows
            ]
        }
    )


@bp.get("/culture/articles/<int:aid>")
def culture_article_detail(aid: int):
    a = CultureArticle.query.filter_by(id=aid, status="published").first_or_404()
    return jsonify(
        {
            "id": a.id,
            "title": a.title,
            "category": a.category,
            "cover_url": stable_media_url(a.cover_url),
            "summary": a.summary,
            "body_html": stable_detail_html(a.body_html),
        }
    )


# --- 文创日签（E-B） ---

DAILY_CARD_REPEAT_GAP_DAYS = 3  # 近 N 天用过的文案不优先，降低连日重复


def _daily_card_today() -> date:
    """按中国时区取「业务日期」，全用户同日一致。"""
    tz_cn = timezone(timedelta(hours=8))
    return datetime.now(tz_cn).date()


def _parse_daily_card_date(raw: str | None) -> date | None:
    if not raw:
        return None
    try:
        parsed = datetime.strptime(raw, "%Y-%m-%d").date()
    except ValueError:
        return None
    if parsed > _daily_card_today():
        return None  # 不允许预支未来日期
    return parsed


def _daily_card_dict(copy: DailyCardCopy, issue_date: date) -> dict:
    return {
        "date": issue_date.isoformat(),
        "copy_id": copy.id,
        "title": copy.title,
        "content": copy.content,
        "image_url": stable_media_url(copy.image_url) if copy.image_url else None,
    }


@bp.get("/daily-card")
def daily_card():
    """当日日签：同一天所有用户拿到同一张（发放记录落库，文案池变更不影响当日）。"""
    issue_date = _parse_daily_card_date(request.args.get("date")) or _daily_card_today()

    issue = DailyCardIssue.query.filter_by(issue_date=issue_date).first()
    if issue:
        copy = db.session.get(DailyCardCopy, issue.copy_id)
        if copy:
            return jsonify(_daily_card_dict(copy, issue_date))
        # 文案被删除的兜底：清除失效发放记录后重新选取
        db.session.delete(issue)
        db.session.commit()

    pool = DailyCardCopy.query.filter_by(is_active=True).order_by(DailyCardCopy.id).all()
    if not pool:
        return jsonify({"date": issue_date.isoformat(), "copy_id": None, "title": "", "content": "", "image_url": None})

    # 优先选取近期未用过的文案（确定性：同一天、同池子 → 同一结果）
    stale = [c for c in pool if not c.last_used_date or (issue_date - c.last_used_date).days >= DAILY_CARD_REPEAT_GAP_DAYS]
    candidates = stale or pool
    rng = random.Random(f"daily-card-{issue_date.isoformat()}-{len(pool)}")
    chosen = rng.choice(candidates)

    chosen.last_used_date = issue_date
    db.session.add(DailyCardIssue(issue_date=issue_date, copy_id=chosen.id))
    db.session.commit()
    return jsonify(_daily_card_dict(chosen, issue_date))


# --- 平台公告（E-C） ---

def _notice_brief(n: Notice) -> dict:
    return {
        "id": n.id,
        "title": n.title,
        "pinned": bool(n.pinned),
        "published_at": n.published_at.isoformat() if n.published_at else None,
    }


@bp.get("/notices")
def notices():
    """公告列表：仅已发布；置顶优先，其余按发布时间倒序。"""
    rows = (
        Notice.query.filter_by(status="published")
        .order_by(Notice.pinned.desc(), Notice.published_at.desc(), Notice.id.desc())
        .all()
    )
    return jsonify({"items": [_notice_brief(n) for n in rows]})


@bp.get("/notices/<int:nid>")
def notice_detail(nid: int):
    n = Notice.query.filter_by(id=nid, status="published").first_or_404()
    return jsonify(
        {
            "id": n.id,
            "title": n.title,
            "pinned": bool(n.pinned),
            "published_at": n.published_at.isoformat() if n.published_at else None,
            "body_html": stable_detail_html(n.body_html),
        }
    )


@bp.get("/task-showcases")
def task_showcases():
    rows = (
        TaskShowcase.query.filter_by(is_active=True)
        .order_by(TaskShowcase.sort_order)
        .all()
    )
    cat = request.args.get("category")
    if cat:
        rows = [r for r in rows if r.category == cat]
    return jsonify({"items": [_task_brief(r) for r in rows]})


@bp.get("/task-showcases/<int:tid>")
def task_detail(tid: int):
    t = TaskShowcase.query.filter_by(id=tid, is_active=True).first_or_404()
    return jsonify(_task_full(t))


def _task_brief(t: TaskShowcase):
    return {
        "id": t.id,
        "name": t.name,
        "category": t.category,
        "cover_url": stable_media_url(t.cover_url or TASK_TEMP_COVER),
        "difficulty": t.difficulty,
        "deadline_note": t.deadline_note,
        "status_label": t.status_label,
        "summary": (t.description or "")[:120],
    }


def _task_full(t: TaskShowcase):
    return {
        "id": t.id,
        "name": t.name,
        "category": t.category,
        "cover_url": stable_media_url(t.cover_url or TASK_TEMP_COVER),
        "difficulty": t.difficulty,
        "deadline_note": t.deadline_note,
        "status_label": t.status_label,
        "description": t.description,
        "requirement": t.requirement,
        "process_text": t.process_text,
        "materials": t.materials,
        "reference_image_url": stable_media_url(t.reference_image_url or TASK_TEMP_REFERENCE),
    }


@bp.post("/analytics/events")
def analytics():
    user, err = require_user_token()
    # 统计接口允许匿名，如果有 token 错误（非缺失）则忽略或记录
    # 这里我们只在没有错误时获取 user_id
    user_id = user.id if not err and user else None
    
    body = request.get_json(silent=True) or {}
    event_type = body.get("event_type")
    if not event_type:
        return jsonify({"error": "event_type_required"}), 400

    # 防刷：同身份（登录用户或 IP）每分钟最多 60 条埋点
    identity = f"u{user.id}" if user_id else f"ip:{client_ip()}"
    ok, _ = check_rate_limit(f"analytics:{identity}", 60, 60)
    if not ok:
        return jsonify({"error": "rate_limited", "message": "事件上报过于频繁"}), 429

    event = AnalyticsEvent(
        user_id=user_id,
        event_type=event_type,
        page_path=body.get("page_path"),
        target_type=body.get("target_type"),
        target_id=body.get("target_id"),
        meta_json=json.dumps(body.get("meta", {}))
    )
    db.session.add(event)
    db.session.commit()
    return jsonify({"ok": True})


# --- 商品接口 ---

@bp.get("/products")
def products():
    cat = request.args.get("list_category")
    p_cat = request.args.get("primary_category")
    p_type = request.args.get("product_type")
    keyword = (request.args.get("keyword") or "").strip()

    q = _published_products_query()
    if cat:
        q = q.filter_by(list_category=cat)
    if p_cat:
        q = q.filter_by(primary_category=p_cat)
    if p_type:
        q = q.filter_by(product_type=p_type)
    if keyword:
        like = f"%{keyword}%"
        q = q.filter(
            db.or_(
                Product.name.ilike(like),
                Product.summary.ilike(like),
            )
        )

    rows = q.order_by(Product.sort_order).all()
    return jsonify({
        "items": [
            {
                "id": p.id,
                "name": p.name,
                "summary": p.summary or "",
                "cover_url": stable_media_url(p.cover_url),
                "product_type": p.product_type,
                "list_category": p.list_category,
                "primary_category": p.primary_category,
                "producer": p.producer,
                "sort_order": p.sort_order,
                "created_at": p.created_at.isoformat(),
                "publisher": _publisher_payload(p.publisher),
                "tags": [p.product_type] if p.product_type else []
            } for p in rows
        ]
    })

@bp.get("/products/<int:pid>")
def product_detail(pid: int):
    p = _published_products_query().filter_by(id=pid).first_or_404()
    return jsonify({
        "id": p.id,
        "name": p.name,
        "summary": p.summary or "",
        "cover_url": stable_media_url(p.cover_url),
        "product_type": p.product_type,
        "list_category": p.list_category,
        "primary_category": p.primary_category,
        "producer": p.producer,
        "origin": p.origin,
        "process_text": p.process_text,
        "detail_html": stable_detail_html(p.detail_html),
        "sort_order": p.sort_order,
        "created_at": p.created_at.isoformat(),
        "publisher": _publisher_payload(p.publisher),
        "tags": [p.product_type] if p.product_type else [],
        "flow_steps": [
            {
                "step_order": s.step_order,
                "image_url": stable_media_url(s.image_url),
                "caption": s.caption
            } for s in sorted(p.flow_steps, key=lambda x: x.step_order)
        ],
        "gallery": [
            {
                "url": stable_media_url(g.url),
                "sort_order": g.sort_order
            } for g in sorted(p.gallery, key=lambda x: x.sort_order)
        ]
    })

@bp.get("/products/<int:pid>/want-qrcode")
def product_want_qrcode(pid: int):
    p = _published_products_query().filter_by(id=pid).first_or_404()
    return jsonify({
        "qrcode_url": resolve_want_qrcode(p.qr_code_url),
        "is_default": not bool(p.qr_code_url),
    })


@bp.post("/products/<int:pid>/want-click")
def product_want_click(pid: int):
    if not _published_products_query().filter_by(id=pid).first():
        return jsonify({"error": "product_not_found"}), 404

    user, err = require_user_token()
    user_id = user.id if not err and user else None

    event = AnalyticsEvent(
        user_id=user_id,
        event_type="want_click",
        target_type="product",
        target_id=pid
    )
    db.session.add(event)
    db.session.commit()
    return jsonify({"ok": True})


# --- 用户个人中心接口 ---

@bp.get("/me")
def me():
    user, err = require_user_token()
    if err:
        return err

    diy_count = UserDiyRecord.query.filter_by(user_id=user.id).count()
    favorite_count = UserFavorite.query.filter_by(user_id=user.id).count()

    return jsonify(
        {
            **_user_payload(user),
            "stats": {
                "diy_count": diy_count,
                "favorite_count": favorite_count,
            },
        }
    )


@bp.patch("/me")
def update_me():
    user, err = require_user_token()
    if err:
        return err

    body = request.get_json(silent=True) or {}
    if "username" in body:
        user.username = body["username"]
    if "avatar_url" in body:
        user.avatar_url = body["avatar_url"]

    db.session.commit()
    return jsonify({"ok": True})


@bp.get("/me/diy-records")
def get_diy_records():
    user, err = require_user_token()
    if err: return err

    page, page_size = _pagination_args()
    q = UserDiyRecord.query.filter_by(user_id=user.id)
    total = q.count()
    records = (
        q.order_by(UserDiyRecord.created_at.desc())
        .offset((page - 1) * page_size)
        .limit(page_size)
        .all()
    )
    return jsonify({
        "items": [
            {
                "id": r.id,
                "source_type": r.source_type,
                "source_id": r.source_id,
                "payload": json.loads(r.payload_json or "{}"),
                "preview_image_url": r.preview_image_url,
                "title": r.title,
                "created_at": r.created_at.isoformat()
            } for r in records
        ],
        **_pagination_meta(total, page, page_size),
    })


@bp.post("/me/diy-records")
def create_diy_record():
    user, err = require_user_token()
    if err: return err
    
    body = request.get_json(silent=True) or {}
    record = UserDiyRecord(
        user_id=user.id,
        source_type=body.get("source_type"),
        source_id=body.get("source_id"),
        payload_json=json.dumps(body.get("payload", {})),
        preview_image_url=body.get("preview_image_url"),
        title=body.get("title")
    )
    db.session.add(record)
    db.session.commit()
    return jsonify({"id": record.id})


@bp.delete("/me/diy-records/<int:rid>")
def delete_diy_record(rid: int):
    user, err = require_user_token()
    if err: return err
    
    record = UserDiyRecord.query.filter_by(id=rid, user_id=user.id).first_or_404()
    db.session.delete(record)
    db.session.commit()
    return jsonify({"ok": True})


@bp.get("/me/favorites")
def get_favorites():
    user, err = require_user_token()
    if err: return err

    target_type = request.args.get("target_type")
    q = UserFavorite.query.filter_by(user_id=user.id)
    if target_type:
        q = q.filter_by(target_type=target_type)

    page, page_size = _pagination_args()
    total = q.count()
    favs = (
        q.order_by(UserFavorite.created_at.desc())
        .offset((page - 1) * page_size)
        .limit(page_size)
        .all()
    )
    return jsonify({
        "items": [
            {
                "id": f.id,
                "target_type": f.target_type,
                "target_id": f.target_id,
                "created_at": f.created_at.isoformat(),
                **_target_brief(f.target_type, f.target_id),
            } for f in favs
        ],
        **_pagination_meta(total, page, page_size),
    })


@bp.post("/me/favorites")
def add_favorite():
    user, err = require_user_token()
    if err: return err
    
    body = request.get_json(silent=True) or {}
    target_type = body.get("target_type")
    target_id = body.get("target_id")
    
    if not target_type or not target_id:
        return jsonify({"error": "target_type_and_id_required"}), 400
        
    # 检查是否已存在
    existing = UserFavorite.query.filter_by(
        user_id=user.id, target_type=target_type, target_id=target_id
    ).first()
    if existing:
        return jsonify({"id": existing.id, "msg": "already_favorited"})
        
    fav = UserFavorite(user_id=user.id, target_type=target_type, target_id=target_id)
    db.session.add(fav)
    db.session.commit()
    return jsonify({"id": fav.id})


@bp.delete("/me/favorites")
def remove_favorite():
    user, err = require_user_token()
    if err: return err

    # 支持两种删除方式：通过 ID 或通过 target_type+target_id
    fid = request.args.get("id", type=int)
    if fid:
        fav = UserFavorite.query.filter_by(id=fid, user_id=user.id).first_or_404()
    else:
        target_type = request.args.get("target_type")
        target_id = request.args.get("target_id", type=int)
        if not target_type or not target_id:
            return jsonify({"error": "id_or_target_required"}), 400
        fav = UserFavorite.query.filter_by(
            user_id=user.id, target_type=target_type, target_id=target_id
        ).first_or_404()

    db.session.delete(fav)
    db.session.commit()
    return jsonify({"ok": True})


# --- 礼盒选配（用户端） ---

GIFTBOX_GRID = 3


def _gift_box_dict(b: GiftBox) -> dict:
    return {
        "id": b.id,
        "name": b.name,
        "box_type": b.box_type,
        "packing_fee": round(float(b.packing_fee or 0), 2),
        "min_price": round(float(b.min_price or 0), 2),
        "sort_order": b.sort_order,
        "is_active": b.is_active,
    }


def _gift_box_goods_dict(g: GiftBoxGoods, product_map: dict[int, Product] | None = None) -> dict:
    # 关联商品介绍：有 product_id 则带出商品摘要/封面，前端可展示“介绍”并跳转商品详情
    product_summary = ""
    product_cover = ""
    product_name = ""
    if g.product_id:
        p = (product_map or {}).get(g.product_id) or Product.query.get(g.product_id)
        if p:
            product_summary = p.summary or ""
            product_cover = p.cover_url or ""
            product_name = p.name or ""
    return {
        "id": g.id,
        "name": g.name,
        "summary": g.summary or "",
        "spec": getattr(g, "spec", None) or "",
        "material": getattr(g, "material", None) or "",
        "w": g.w or 1,
        "h": g.h or 1,
        "cells": (g.w or 1) * (g.h or 1),
        "price": round(float(g.price or 0), 2),
        "color": g.color,
        "product_id": g.product_id,
        "product_name": product_name,
        "product_summary": product_summary,
        "product_cover_url": product_cover,
        "sort_order": g.sort_order,
    }


def _user_gift_box_dict(row: UserGiftBox) -> dict:
    try:
        items = json.loads(row.items_json) if row.items_json else []
    except (TypeError, ValueError):
        items = []
    return {
        "id": row.id,
        "gift_box_id": row.gift_box_id,
        "box_name": row.box_name,
        "box_type": row.box_type,
        "packing_fee": round(float(row.packing_fee or 0), 2),
        "items": items,
        "total_price": round(float(row.total_price or 0), 2),
        "created_at": row.created_at.isoformat() if row.created_at else None,
    }


def _validate_gift_layout(items: list[dict]) -> str | None:
    """校验 3x3 网格摆放：越界 / 重叠返回错误信息，无问题返回 None。"""
    grid = [[False] * GIFTBOX_GRID for _ in range(GIFTBOX_GRID)]
    for item in items:
        try:
            x, y = int(item["x"]), int(item["y"])
            w, h = int(item["w"]), int(item["h"])
        except (KeyError, TypeError, ValueError):
            return "invalid_item_geometry"
        if w <= 0 or h <= 0 or x < 0 or y < 0 or x + w > GIFTBOX_GRID or y + h > GIFTBOX_GRID:
            return "item_out_of_bounds"
        for dy in range(h):
            for dx in range(w):
                if grid[y + dy][x + dx]:
                    return "items_overlapped"
                grid[y + dy][x + dx] = True
    return None


@bp.get("/giftboxes")
def giftbox_list():
    boxes = GiftBox.query.filter_by(is_active=True).order_by(GiftBox.sort_order).all()
    return jsonify({"items": [_gift_box_dict(b) for b in boxes]})


@bp.get("/giftbox-goods")
def giftbox_goods_list():
    goods = GiftBoxGoods.query.filter_by(is_active=True).order_by(GiftBoxGoods.sort_order).all()
    # 一次性查出关联商品，避免逐条 N+1 查询
    product_ids = {g.product_id for g in goods if g.product_id}
    product_map = {}
    if product_ids:
        product_map = {
            p.id: p for p in Product.query.filter(Product.id.in_(product_ids)).all()
        }
    return jsonify({"items": [_gift_box_goods_dict(g, product_map) for g in goods]})


@bp.post("/me/giftboxes")
def save_user_giftbox():
    user, err = require_user_token()
    if err: return err

    body = request.get_json(silent=True) or {}
    gift_box_id = body.get("gift_box_id")
    raw_items = body.get("items") or []
    if not isinstance(raw_items, list) or not raw_items:
        return jsonify({"error": "items_required", "message": "请至少选择一件商品"}), 400

    box = GiftBox.query.filter_by(id=gift_box_id, is_active=True).first() if gift_box_id else None
    # 直进固定礼盒：前端不再传 box_id 时，自动使用唯一启用的方形礼盒
    if not box and not gift_box_id:
        box = GiftBox.query.filter_by(is_active=True, box_type="square").first()
        if not box:
            box = GiftBox.query.filter_by(is_active=True).order_by(GiftBox.sort_order).first()
    if gift_box_id and not box:
        return jsonify({"error": "gift_box_not_found"}), 404
    packing_fee = float(box.packing_fee or 0) if box else 0.0
    min_price = float(box.min_price or 0) if box else 0.0

    # 服务端按库内单价重算，不信任客户端传来的金额
    snapshot_items = []
    goods_total = 0.0
    for raw in raw_items:
        if not isinstance(raw, dict) or not raw.get("goods_id"):
            return jsonify({"error": "goods_id_required"}), 400
        try:
            x, y = int(raw["x"]), int(raw["y"])
        except (KeyError, TypeError, ValueError):
            return jsonify({"error": "invalid_item_position"}), 400
        goods = GiftBoxGoods.query.filter_by(id=raw["goods_id"], is_active=True).first()
        if not goods:
            return jsonify({"error": f"goods_{raw['goods_id']}_not_found"}), 404
        price = float(goods.price or 0)
        goods_total += price
        snapshot_items.append({
            "goods_id": goods.id,
            "name": goods.name,
            "w": goods.w or 1,
            "h": goods.h or 1,
            "x": x,
            "y": y,
            "price": round(price, 2),
        })

    layout_error = _validate_gift_layout(snapshot_items)
    if layout_error:
        return jsonify({"error": layout_error, "message": "商品摆放超出礼盒或相互重叠"}), 400

    total = round(packing_fee + goods_total, 2)
    if total < min_price:
        return jsonify({
            "error": "below_min_price",
            "message": f"未达到起售价{min_price}元",
            "min_price": min_price,
            "total_price": total,
        }), 400

    row = UserGiftBox(
        user_id=user.id,
        gift_box_id=box.id if box else None,
        box_name=box.name if box else (body.get("box_name") or ""),
        box_type=box.box_type if box else (body.get("box_type") or "square"),
        packing_fee=round(packing_fee, 2),
        items_json=json.dumps(snapshot_items, ensure_ascii=False),
        total_price=total,
    )
    db.session.add(row)
    db.session.commit()
    return jsonify({"id": row.id, "total_price": total})


@bp.get("/me/giftboxes")
def my_giftboxes():
    user, err = require_user_token()
    if err: return err
    page, page_size = _pagination_args()
    q = UserGiftBox.query.filter_by(user_id=user.id)
    total = q.count()
    rows = (
        q.order_by(UserGiftBox.created_at.desc())
        .offset((page - 1) * page_size)
        .limit(page_size)
        .all()
    )
    return jsonify({"items": [_user_gift_box_dict(r) for r in rows], **_pagination_meta(total, page, page_size)})


@bp.get("/me/giftboxes/<int:gid>")
def my_giftbox_detail(gid: int):
    user, err = require_user_token()
    if err: return err
    row = UserGiftBox.query.filter_by(id=gid, user_id=user.id).first_or_404()
    return jsonify(_user_gift_box_dict(row))


@bp.delete("/me/giftboxes/<int:gid>")
def delete_my_giftbox(gid: int):
    user, err = require_user_token()
    if err: return err
    row = UserGiftBox.query.filter_by(id=gid, user_id=user.id).first_or_404()
    db.session.delete(row)
    db.session.commit()
    return jsonify({"ok": True})


@bp.patch("/me/diy-records/<int:rid>")
def update_diy_record(rid: int):
    user, err = require_user_token()
    if err: return err
    
    record = UserDiyRecord.query.filter_by(id=rid, user_id=user.id).first_or_404()
    body = request.get_json(silent=True) or {}
    
    if "title" in body:
        record.title = body["title"]
    if "payload" in body:
        record.payload_json = json.dumps(body["payload"])
    if "preview_image_url" in body:
        record.preview_image_url = body["preview_image_url"]
        
    db.session.commit()
    return jsonify({"ok": True})


# --- 任务互动接口 ---

@bp.post("/task-showcases/<int:tid>/accept")
def accept_task(tid: int):
    user, err = require_user_token()
    if err: return err
    
    if user.role not in ["worker", "admin"]:
        return jsonify({"error": "permission_denied", "message": "仅工作者或管理员可接取任务"}), 403
    
    # 检查任务是否存在且激活
    task = TaskShowcase.query.filter_by(id=tid, is_active=True).first_or_404()
    
    # 检查是否已接取
    existing = UserTask.query.filter_by(user_id=user.id, task_id=tid).first()
    if existing:
        return jsonify({"msg": "already_accepted", "status": existing.status})
        
    ut = UserTask(user_id=user.id, task_id=tid, status="accepted")
    db.session.add(ut)
    db.session.commit()
    return jsonify({"id": ut.id, "status": ut.status})


@bp.post("/task-showcases/<int:tid>/submit")
def submit_task_work(tid: int):
    user, err = require_user_token()
    if err: return err
    
    if user.role not in ["worker", "admin"]:
        return jsonify({"error": "permission_denied", "message": "仅工作者或管理员可提交任务"}), 403
    
    ut = UserTask.query.filter_by(user_id=user.id, task_id=tid).first_or_404()
    if ut.status == "completed":
        return jsonify({"error": "task_already_completed"}), 400
        
    body = request.get_json(silent=True) or {}
    image_url = body.get("image_url")
    description = body.get("description")
    
    if not image_url:
        return jsonify({"error": "image_url_required"}), 400
        
    ut.submit_image_url = image_url
    ut.submit_description = description
    ut.status = "submitted"
    ut.submitted_at = utc_now()
    
    db.session.commit()
    return jsonify({"ok": True, "status": ut.status})


@bp.get("/me/tasks")
def get_my_tasks():
    user, err = require_user_token()
    if err: return err

    page, page_size = _pagination_args()
    q = UserTask.query.filter_by(user_id=user.id)
    total = q.count()
    tasks = (
        q.order_by(UserTask.accepted_at.desc())
        .offset((page - 1) * page_size)
        .limit(page_size)
        .all()
    )
    return jsonify({
        "items": [
            {
                "id": ut.id,
                "task_id": ut.task_id,
                "task_name": ut.task.name,
                "task_cover": stable_media_url(ut.task.cover_url or TASK_TEMP_COVER),
                "status": ut.status,
                "submit_image_url": stable_media_url(ut.submit_image_url),
                "submit_description": ut.submit_description,
                "accepted_at": ut.accepted_at.isoformat() if ut.accepted_at else None,
                "submitted_at": ut.submitted_at.isoformat() if ut.submitted_at else None,
                "completed_at": ut.completed_at.isoformat() if ut.completed_at else None,
            } for ut in tasks
        ],
        **_pagination_meta(total, page, page_size),
    })


@bp.get("/me/footprints")
def get_footprints():
    user, err = require_user_token()
    if err: return err

    # 仅保留最近 20 条
    fps = UserFootprint.query.filter_by(user_id=user.id).order_by(UserFootprint.visited_at.desc()).limit(20).all()
    return jsonify({
        "items": [
            {
                "id": f.id,
                "target_type": f.target_type,
                "target_id": f.target_id,
                "visited_at": f.visited_at.isoformat(),
                **_target_brief(f.target_type, f.target_id),
            } for f in fps
        ]
    })


FOOTPRINT_KEEP_PER_USER = 50


@bp.post("/me/footprints")
def record_footprint():
    """记录浏览足迹：同目标去重（更新 visited_at 至最新），超出上限裁剪最旧记录。"""
    user, err = require_user_token()
    if err: return err

    body = request.get_json(silent=True) or {}
    target_type = body.get("target_type")
    target_id = body.get("target_id")
    if not target_type or not target_id:
        return jsonify({"error": "target_type_and_id_required"}), 400

    existing = UserFootprint.query.filter_by(
        user_id=user.id, target_type=target_type, target_id=target_id
    ).first()
    if existing:
        existing.visited_at = utc_now()
    else:
        db.session.add(UserFootprint(user_id=user.id, target_type=target_type, target_id=target_id))

    # 裁剪：保留最近 FOOTPRINT_KEEP_PER_USER 条
    keep_ids = [
        row.id
        for row in UserFootprint.query.filter_by(user_id=user.id)
        .order_by(UserFootprint.visited_at.desc())
        .limit(FOOTPRINT_KEEP_PER_USER)
        .all()
    ]
    if keep_ids:
        UserFootprint.query.filter(
            UserFootprint.user_id == user.id, ~UserFootprint.id.in_(keep_ids)
        ).delete(synchronize_session=False)

    db.session.commit()
    return jsonify({"ok": True})


@bp.post("/upload")
def upload_file():
    user, err = require_user_token()
    if err:
        admin, admin_err = require_admin_token()
        if admin_err:
            return err
    
    if 'file' not in request.files:
        return jsonify({"error": "no_file"}), 400
        
    file = request.files['file']
    if file.filename == '':
        return jsonify({"error": "empty_filename"}), 400

    try:
        result = store_validated_upload(
            file,
            Path(current_app.config["UPLOAD_FOLDER"]),
            USER_UPLOAD_POLICY,
        )
    except UploadValidationError as exc:
        return jsonify({"error": exc.error, "message": exc.message}), exc.status_code

    return jsonify(result)
