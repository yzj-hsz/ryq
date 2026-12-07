"""管理端：数据概览与埋点查询。"""
from __future__ import annotations

import json
from collections import defaultdict
from datetime import date, datetime, timedelta

from flask import jsonify, request
from sqlalchemy import or_

from ._common import ROLE_LABELS, admin_bp
from ..models import (
    AnalyticsEvent,
    ColorCardOption,
    CultureArticle,
    Experience,
    HomeBanner,
    HomeHighlight,
    MiniappUser,
    Product,
    TaskShowcase,
    db,
)
from ..routes_auth import require_admin_token
from ..analytics_summary import update_daily_summary
from ..time_utils import utc_now

EVENT_LABELS = {
    "page_view": "页面浏览事件",
    "want_click": "我想要事件",
    "color_card_use": "色卡使用事件",
}

EVENT_ACTION_LABELS = {
    "page_view": "浏览",
    "want_click": "点击我想要",
    "color_card_use": "使用色卡",
}

TARGET_TYPE_LABELS = {
    "product": "商品",
    "experience": "体验项目",
    "culture_article": "文化图文",
    "task_showcase": "茶染任务",
    "home_banner": "精选推荐",
    "home_highlight": "项目亮点",
    "color_card": "色卡工具",
}

PAGE_PATH_LABELS = {
    "/pages/index/index": "首页",
    "/pages/product/detail": "商品详情页",
    "/pages/tools/color-card": "色卡工具页",
    "/pages/culture/detail": "文化图文详情页",
    "/pages/experience/detail": "体验项目详情页",
    "/pages/assist/task-detail": "茶染任务详情页",
}

COLOR_CARD_META_LABELS = {
    "fabric_id": "布料",
    "pattern_id": "纹样",
    "mordant_id": "媒染",
    "time_id": "染时",
}

TARGET_MODELS = {
    "product": (Product, "name"),
    "experience": (Experience, "name"),
    "culture_article": (CultureArticle, "title"),
    "task_showcase": (TaskShowcase, "name"),
    "home_banner": (HomeBanner, "title"),
    "home_highlight": (HomeHighlight, "title"),
}


def _safe_int(value):
    try:
        return int(value)
    except (TypeError, ValueError):
        return None


def _parse_event_meta(meta_json: str | None) -> dict:
    if not meta_json:
        return {}
    try:
        data = json.loads(meta_json)
    except (TypeError, ValueError):
        return {}
    return data if isinstance(data, dict) else {}


def _build_user_identity(user_info: dict | None):
    if not user_info:
        return "游客"
    name = user_info.get("username") or f"用户{user_info.get('id')}"
    extras = []
    if user_info.get("email"):
        extras.append(f"邮箱：{user_info['email']}")
    role = user_info.get("role")
    if role:
        extras.append(f"角色：{ROLE_LABELS.get(role, role)}")
    return f"{name}（{'，'.join(extras)}）" if extras else name


def _build_user_summary_identity(user_info: dict | None, fallback_name: str):
    if not user_info:
        return fallback_name
    role = user_info.get("role")
    role_label = ROLE_LABELS.get(role, role) if role else None
    return f"{fallback_name}（{role_label}）" if role_label else fallback_name


def _build_analytics_context(rows):
    user_ids = set()
    target_ids_by_type = defaultdict(set)
    color_option_ids = set()

    for row in rows:
        if row.user_id:
            user_ids.add(row.user_id)
        target_id = _safe_int(row.target_id)
        if row.target_type and target_id is not None:
            target_ids_by_type[row.target_type].add(target_id)

        meta = _parse_event_meta(row.meta_json)
        for key in COLOR_CARD_META_LABELS:
            option_id = _safe_int(meta.get(key))
            if option_id is not None:
                color_option_ids.add(option_id)

    user_info_map = {}
    if user_ids:
        users = MiniappUser.query.filter(MiniappUser.id.in_(user_ids)).all()
        user_info_map = {
            user.id: {
                "id": user.id,
                "username": user.username,
                "email": user.email,
                "role": user.role,
            }
            for user in users
        }

    target_name_map = {}
    for target_type, target_ids in target_ids_by_type.items():
        model_info = TARGET_MODELS.get(target_type)
        if not model_info or not target_ids:
            continue
        model, name_field = model_info
        targets = model.query.filter(model.id.in_(target_ids)).all()
        for target in targets:
            target_name_map[(target_type, target.id)] = getattr(target, name_field, None)

    color_option_name_map = {}
    if color_option_ids:
        options = ColorCardOption.query.filter(ColorCardOption.id.in_(color_option_ids)).all()
        color_option_name_map = {option.id: option.name for option in options}

    return user_info_map, target_name_map, color_option_name_map


def _build_event_object(target_label: str, target_name: str | None, page_name: str | None):
    if target_name and target_label:
        return f"{target_name}{target_label}"
    if target_name:
        return target_name
    if target_label:
        return target_label
    if page_name:
        return page_name
    return "-"


def _build_meta_summary(meta: dict, color_option_name_map: dict[int, str]):
    parts = []
    for key, label in COLOR_CARD_META_LABELS.items():
        option_id = _safe_int(meta.get(key))
        if option_id is None:
            continue
        option_name = color_option_name_map.get(option_id)
        parts.append(f"{label}：{option_name or option_id}")
    return "，".join(parts)


def _build_event_summary(
    event_type: str,
    user_name: str,
    page_name: str | None,
    event_object: str,
    event_action: str,
    meta_summary: str,
):
    if event_type == "page_view":
        if page_name and event_object != page_name and event_object != "-":
            return f"{user_name}在{page_name}浏览{event_object}"
        if page_name:
            return f"{user_name}浏览了{page_name}"
        if event_object != "-":
            return f"{user_name}浏览了{event_object}"
        return f"{user_name}触发了页面浏览"

    if event_type == "want_click":
        if event_object != "-":
            return f"{user_name}在{event_object}点击我想要"
        return f"{user_name}点击了我想要"

    if event_type == "color_card_use":
        base_text = f"{user_name}在{page_name or '色卡工具'}使用色卡"
        return f"{base_text}，{meta_summary}" if meta_summary else base_text

    if event_object != "-":
        return f"{user_name}对{event_object}{event_action}"
    return f"{user_name}触发了{EVENT_LABELS.get(event_type, event_type)}"


def _serialize_analytics_event(row, user_info_map, target_name_map, color_option_name_map):
    meta = _parse_event_meta(row.meta_json)
    page_name = PAGE_PATH_LABELS.get(row.page_path) if row.page_path else None
    target_label = TARGET_TYPE_LABELS.get(row.target_type, row.target_type or "")
    target_id = _safe_int(row.target_id)
    target_name = target_name_map.get((row.target_type, target_id)) if target_id is not None else None
    event_name = EVENT_LABELS.get(row.event_type, row.event_type)
    event_action = EVENT_ACTION_LABELS.get(row.event_type, "操作")
    user_info = user_info_map.get(row.user_id)
    user_name = user_info.get("username") if user_info else (f"用户{row.user_id}" if row.user_id else "游客")
    user_role = user_info.get("role") if user_info else ("tourist" if not row.user_id else None)
    user_email = user_info.get("email") if user_info else None
    user_identity = _build_user_identity(user_info)
    user_summary_identity = _build_user_summary_identity(user_info, user_name)
    event_object = _build_event_object(target_label, target_name, page_name)
    meta_summary = _build_meta_summary(meta, color_option_name_map)
    summary = _build_event_summary(row.event_type, user_summary_identity, page_name, event_object, event_action, meta_summary)

    return {
        "id": row.id,
        "user_id": row.user_id,
        "user_name": user_name,
        "user_email": user_email,
        "user_role": user_role,
        "user_role_label": ROLE_LABELS.get(user_role, user_role) if user_role else None,
        "user_identity": user_identity,
        "user_summary_identity": user_summary_identity,
        "event_type": row.event_type,
        "event_name": event_name,
        "event_action": event_action,
        "event_object": event_object,
        "summary": summary,
        "page_path": row.page_path,
        "page_name": page_name,
        "target_type": row.target_type,
        "target_label": target_label or None,
        "target_id": row.target_id,
        "target_name": target_name,
        "meta_json": row.meta_json,
        "meta_summary": meta_summary or None,
        "created_at": row.created_at.isoformat() if row.created_at else None,
    }


@admin_bp.get("/dashboard/summary")
def dashboard_summary():
    admin, err = require_admin_token()
    if err: return err

    now = utc_now()
    today_start = datetime(now.year, now.month, now.day)

    # 只要有邮箱，或者是工作者/管理员，都算入有效用户
    user_filter = or_(MiniappUser.email.isnot(None), MiniappUser.role != "tourist")

    total_users = MiniappUser.query.filter(user_filter).count()
    new_users_today = MiniappUser.query.filter(
        MiniappUser.created_at >= today_start,
        user_filter
    ).count()

    today_pv = AnalyticsEvent.query.filter(
        AnalyticsEvent.created_at >= today_start,
        AnalyticsEvent.event_type == 'page_view'
    ).count()

    today_uv = db.session.query(AnalyticsEvent.user_id).filter(
        AnalyticsEvent.created_at >= today_start,
        AnalyticsEvent.event_type == 'page_view'
    ).distinct().count()

    want_clicks = AnalyticsEvent.query.filter(
        AnalyticsEvent.event_type == 'want_click'
    ).count()

    color_card_uses = AnalyticsEvent.query.filter(
        AnalyticsEvent.event_type == 'color_card_use'
    ).count()

    # 顺带刷新今日/昨日日聚合表（失败不影响看板主流程）
    try:
        update_daily_summary(date(now.year, now.month, now.day))
        update_daily_summary(date(now.year, now.month, now.day) - timedelta(days=1))
    except Exception:
        pass

    return jsonify({
        "summary": {
            "total_users": total_users,
            "new_users_today": new_users_today,
            "today_pv": today_pv,
            "today_uv": today_uv,
            "total_want_clicks": want_clicks,
            "total_color_card_uses": color_card_uses,
        }
    })


@admin_bp.get("/analytics/events")
def admin_analytics_events():
    admin, err = require_admin_token()
    if err:
        return err
    q = AnalyticsEvent.query
    event_type = request.args.get("event_type")
    if event_type:
        q = q.filter_by(event_type=event_type)
    limit = min(request.args.get("limit", 100, type=int), 500)
    total = q.count()
    rows = q.order_by(AnalyticsEvent.created_at.desc()).limit(limit).all()
    user_info_map, target_name_map, color_option_name_map = _build_analytics_context(rows)
    return jsonify({
        "total": total,
        "event_type_label": EVENT_LABELS.get(event_type, "埋点事件") if event_type else "埋点事件",
        "items": [
            _serialize_analytics_event(r, user_info_map, target_name_map, color_option_name_map)
            for r in rows
        ]
    })
