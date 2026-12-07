"""管理端：用户管理、用户内容监控、角色令牌。"""
from __future__ import annotations

import json
import secrets
from datetime import timedelta

from flask import jsonify, request
from sqlalchemy import or_
from werkzeug.security import generate_password_hash

from ._common import ROLE_LABELS, admin_bp, pagination_args, pagination_meta
from ..admin_account_sync import deactivate_linked_admin_user, ensure_admin_account
from ..models import MiniappUser, RoleAccessToken, UserDiyRecord, UserTask, db
from ..routes_auth import require_admin_token
from ..time_utils import utc_now


def _generate_role_token_value(role: str) -> str:
    prefix = "RYQ-ADMIN" if role == "admin" else "RYQ-WORKER"
    random_part = secrets.token_urlsafe(12).replace("_", "").replace("-", "").upper()
    return f"{prefix}-{random_part}"


# --- 用户提交内容监控 ---

@admin_bp.get("/user-diy-records")
def admin_get_user_diy_records():
    admin, err = require_admin_token()
    if err: return err

    source_type = request.args.get("source_type")
    q = UserDiyRecord.query
    if source_type:
        q = q.filter_by(source_type=source_type)

    page, page_size = pagination_args()
    total = q.count()
    rows = (
        q.order_by(UserDiyRecord.created_at.desc())
        .offset((page - 1) * page_size)
        .limit(page_size)
        .all()
    )
    return jsonify({
        "items": [
            {
                "id": r.id,
                "user": {
                    "id": r.user_id,
                    "username": r.user.username,
                    "avatar_url": r.user.avatar_url
                },
                "source_type": r.source_type,
                "source_id": r.source_id,
                "payload": json.loads(r.payload_json or "{}"),
                "preview_image_url": r.preview_image_url,
                "title": r.title,
                "created_at": r.created_at.isoformat()
            } for r in rows
        ],
        **pagination_meta(total, page, page_size),
    })


@admin_bp.get("/user-tasks")
def admin_get_user_tasks():
    admin, err = require_admin_token()
    if err: return err

    status = request.args.get("status")
    q = UserTask.query
    if status:
        q = q.filter_by(status=status)

    page, page_size = pagination_args()
    total = q.count()
    rows = (
        q.order_by(UserTask.accepted_at.desc())
        .offset((page - 1) * page_size)
        .limit(page_size)
        .all()
    )
    return jsonify({
        "items": [
            {
                "id": r.id,
                "user": {
                    "id": r.user_id,
                    "username": r.user.username,
                    "avatar_url": r.user.avatar_url
                },
                "task": {
                    "id": r.task_id,
                    "name": r.task.name,
                    "category": r.task.category
                },
                "status": r.status,
                "submit_image_url": r.submit_image_url,
                "submit_description": r.submit_description,
                "accepted_at": r.accepted_at.isoformat() if r.accepted_at else None,
                "submitted_at": r.submitted_at.isoformat() if r.submitted_at else None,
                "completed_at": r.completed_at.isoformat() if r.completed_at else None,
            } for r in rows
        ],
        **pagination_meta(total, page, page_size),
    })


@admin_bp.patch("/user-tasks/<int:utid>")
def admin_update_user_task(utid: int):
    admin, err = require_admin_token()
    if err: return err

    ut = UserTask.query.get_or_404(utid)
    body = request.get_json(silent=True) or {}

    if "status" in body:
        ut.status = body["status"]
        if body["status"] == "completed":
            ut.completed_at = utc_now()

    db.session.commit()
    return jsonify({"ok": True})


# --- 角色令牌 ---

@admin_bp.post("/role-tokens")
def admin_create_role_token():
    admin, err = require_admin_token()
    if err:
        return err

    body = request.get_json(silent=True) or {}
    role = (body.get("role") or "").strip()
    max_uses_raw = body.get("max_uses", None)
    if role not in ("worker", "admin"):
        return jsonify({"error": "invalid_role", "message": "令牌类型仅支持工作人员或管理员"}), 400
    if max_uses_raw in ("", None):
        max_uses = None
    else:
        try:
            max_uses = int(max_uses_raw)
        except Exception:
            return jsonify({"error": "invalid_max_uses", "message": "可用次数必须是正整数或留空"}), 400
        if max_uses <= 0:
            return jsonify({"error": "invalid_max_uses", "message": "可用次数必须是正整数或留空"}), 400

    now = utc_now()
    row = RoleAccessToken(
        token=_generate_role_token_value(role),
        role=role,
        created_by_admin_id=getattr(admin, "id", None),
        created_at=now,
        expired_at=now + timedelta(hours=10),
        max_uses=max_uses,
        used_count=0,
    )
    db.session.add(row)
    db.session.commit()
    return jsonify(
        {
            "id": row.id,
            "token": row.token,
            "role": row.role,
            "role_label": ROLE_LABELS.get(row.role, row.role),
            "created_at": row.created_at.isoformat() if row.created_at else None,
            "expired_at": row.expired_at.isoformat() if row.expired_at else None,
            "max_uses": row.max_uses,
            "used_count": row.used_count,
            "created_by_admin_id": row.created_by_admin_id,
        }
    )


@admin_bp.get("/role-tokens")
def admin_list_role_tokens():
    admin, err = require_admin_token()
    if err:
        return err

    now = utc_now()
    rows = RoleAccessToken.query.order_by(RoleAccessToken.created_at.desc()).all()
    items = []
    for row in rows:
        is_revoked = getattr(row, "revoked_at", None) is not None
        is_expired_time = row.expired_at and row.expired_at < now
        max_uses = getattr(row, "max_uses", None)
        used_count = getattr(row, "used_count", 0) or 0
        is_exhausted = max_uses is not None and used_count >= max_uses
        is_expired = bool(is_revoked or is_expired_time or is_exhausted)
        items.append(
            {
                "id": row.id,
                "token": row.token,
                "role": row.role,
                "role_label": ROLE_LABELS.get(row.role, row.role),
                "is_expired": is_expired,
                "is_revoked": is_revoked,
                "max_uses": max_uses,
                "used_count": used_count,
                "created_at": row.created_at.isoformat() if row.created_at else None,
                "expired_at": row.expired_at.isoformat() if row.expired_at else None,
                "created_by_admin_id": row.created_by_admin_id,
            }
        )
    return jsonify({"items": items})


@admin_bp.delete("/role-tokens/<int:tid>")
def admin_revoke_role_token(tid: int):
    admin, err = require_admin_token()
    if err:
        return err

    row = RoleAccessToken.query.get_or_404(tid)
    if getattr(row, "revoked_at", None) is None:
        row.revoked_at = utc_now()
    db.session.commit()
    return jsonify({"ok": True})


# --- 用户管理 ---

@admin_bp.get("/users")
def admin_get_users():
    admin, err = require_admin_token()
    if err: return err

    # 过滤掉既没有邮箱又是游客的账号（即：访客快速登录账号）
    user_filter = or_(MiniappUser.email.isnot(None), MiniappUser.role != "tourist")
    q = MiniappUser.query.filter(user_filter)
    page, page_size = pagination_args()
    total = q.count()
    users = (
        q.order_by(MiniappUser.created_at.desc())
        .offset((page - 1) * page_size)
        .limit(page_size)
        .all()
    )
    return jsonify({
        "items": [
            {
                "id": u.id,
                "openid": u.openid,
                "username": u.username,
                "avatar_url": u.avatar_url,
                "email": u.email,
                "role": u.role,
                "has_password": bool(u.password_hash),
                "created_at": u.created_at.isoformat() if u.created_at else None,
                "last_visit_at": u.last_visit_at.isoformat() if u.last_visit_at else None,
            } for u in users
        ],
        **pagination_meta(total, page, page_size),
    })

@admin_bp.delete("/users/<int:uid>")
def admin_delete_user(uid: int):
    admin, err = require_admin_token()
    if err: return err

    user = MiniappUser.query.get_or_404(uid)
    db.session.delete(user)
    db.session.commit()
    return jsonify({"ok": True})

@admin_bp.patch("/users/<int:uid>/role")
def admin_update_user_role(uid: int):
    admin, err = require_admin_token()
    if err: return err

    user = MiniappUser.query.get_or_404(uid)
    body = request.get_json(silent=True) or {}
    previous_role = user.role

    role = body.get("role")
    if role and role not in ["tourist", "worker", "admin"]:
        return jsonify({"error": "invalid_role"}), 400

    if role:
        user.role = role

    password = body.get("password")
    if password and user.role != "admin":
        return jsonify({
            "error": "password_only_for_admin",
            "message": "只有管理员账号可以设置后台登录密码。",
        }), 400

    if password:
        user.password_hash = generate_password_hash(password)

    if user.role == "admin":
        _, sync_err = ensure_admin_account(
            user,
            password_hash=user.password_hash if password else None,
        )
        if sync_err:
            return sync_err
    elif previous_role == "admin":
        deactivate_linked_admin_user(user)

    db.session.commit()
    return jsonify({"ok": True, "role": user.role})
