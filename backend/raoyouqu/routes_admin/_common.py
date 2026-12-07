"""管理端路由公共工具与蓝图定义。

admin_bp 定义在此处，各子模块从这里导入，避免循环导入；
routes_admin/__init__.py 负责聚合导入所有子模块以完成路由注册。
"""
from __future__ import annotations

from flask import Blueprint, jsonify, request

from ..helpers import rich_text_to_plain_text, text_to_styled_html
from ..models import db

admin_bp = Blueprint("admin", __name__)

ROLE_LABELS = {
    "tourist": "游客",
    "worker": "工作者",
    "admin": "管理员",
}


def _apply_fields(obj, body: dict, fields: list[str]) -> None:
    for f in fields:
        if f in body:
            setattr(obj, f, body[f])


def _next_sort_order(model, *filters) -> int:
    """新增内容默认排序：当前最大 sort_order + 1，空表返回 0。"""
    q = db.session.query(db.func.max(model.sort_order))
    for criterion in filters:
        q = q.filter(criterion)
    current_max = q.scalar()
    return 0 if current_max is None else current_max + 1


def _body_sort_order(body: dict, model, *filters) -> int:
    """解析新增请求的排序值：未填/非法时自动取最大值 + 1，编辑页手填数字则原样采用。"""
    raw = body.get("sort_order", None)
    if raw in (None, ""):
        return _next_sort_order(model, *filters)
    try:
        return int(raw)
    except (TypeError, ValueError):
        return _next_sort_order(model, *filters)


def _admin_plain_text(value: str | None) -> str:
    return rich_text_to_plain_text(value)


def _admin_text_payload(body: dict, text_key: str, html_key: str | None = None) -> str | None:
    if text_key in body:
        return text_to_styled_html(body.get(text_key))
    if html_key and html_key in body:
        return text_to_styled_html(body.get(html_key))
    return None


def _admin_error(error: str, message: str, status: int = 400):
    return jsonify({"error": error, "message": message}), status


ADMIN_DEFAULT_PAGE_SIZE = 50
ADMIN_MAX_PAGE_SIZE = 200


def pagination_args(default_page_size: int = ADMIN_DEFAULT_PAGE_SIZE, max_page_size: int = ADMIN_MAX_PAGE_SIZE):
    """解析分页参数：page 从 1 开始，page_size 限制上限。"""
    page = max(request.args.get("page", 1, type=int) or 1, 1)
    page_size = request.args.get("page_size", default_page_size, type=int) or default_page_size
    page_size = min(max(page_size, 1), max_page_size)
    return page, page_size


def pagination_meta(total: int, page: int, page_size: int) -> dict:
    return {
        "total": total,
        "page": page,
        "page_size": page_size,
        "total_pages": (total + page_size - 1) // page_size,
    }
