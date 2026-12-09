"""管理端路由包：按业务域拆分的子模块在此聚合注册。

外部只需 `from .routes_admin import admin_bp`（与应用工厂保持原有引用方式）。
"""
from __future__ import annotations

from ._common import admin_bp

# 导入子模块以完成路由注册（import 顺序无关）
from . import (  # noqa: F401
    analytics,
    color_card,
    culture,
    daily_card,
    experiences,
    giftbox,
    home,
    media,
    notices,
    products,
    site_config,
    tasks,
    users,
)

__all__ = ["admin_bp"]
