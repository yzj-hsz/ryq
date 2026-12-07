"""管理端：站点配置（默认「我想要」二维码等）。"""
from __future__ import annotations

from flask import jsonify, request

from . import admin_bp
from ..models import SiteConfig, db
from ..routes_auth import require_admin_token


@admin_bp.get("/site-config")
def admin_get_site_config():
    admin, err = require_admin_token()
    if err:
        return err
    rows = SiteConfig.query.all()
    return jsonify({
        "items": [{"key": r.config_key, "value": r.config_value} for r in rows]
    })


@admin_bp.patch("/site-config")
def admin_patch_site_config():
    admin, err = require_admin_token()
    if err:
        return err
    body = request.get_json(silent=True) or {}
    items = body.get("items") or []
    if not items and "key" in body:
        items = [{"key": body["key"], "value": body.get("value", "")}]

    for item in items:
        key = (item.get("key") or "").strip()
        if not key:
            continue
        row = SiteConfig.query.filter_by(config_key=key).first()
        if not row:
            row = SiteConfig(config_key=key, config_value=item.get("value", ""))
            db.session.add(row)
        else:
            row.config_value = item.get("value", "")
    db.session.commit()
    return jsonify({"ok": True})
