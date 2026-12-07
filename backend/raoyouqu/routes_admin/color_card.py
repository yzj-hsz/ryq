"""管理端：色卡预设库（维度选项、四维组合预设）。"""
from __future__ import annotations

from flask import jsonify, request

from ._common import _apply_fields, _body_sort_order, admin_bp
from ..models import ColorCardDimension, ColorCardOption, ColorCardPreset, db
from ..routes_auth import require_admin_token


def _color_card_preset_key(body: dict) -> tuple[int, int, int, int] | None:
    required_keys = (
        "fabric_option_id",
        "pattern_option_id",
        "mordant_option_id",
        "time_option_id",
    )
    values: list[int] = []
    for key in required_keys:
        value = body.get(key)
        if value is None:
            return None
        values.append(int(value))
    return values[0], values[1], values[2], values[3]


def _find_duplicate_color_card_preset(
    body: dict, *, exclude_id: int | None = None
) -> ColorCardPreset | None:
    preset_key = _color_card_preset_key(body)
    if not preset_key:
        return None
    query = ColorCardPreset.query.filter_by(
        fabric_option_id=preset_key[0],
        pattern_option_id=preset_key[1],
        mordant_option_id=preset_key[2],
        time_option_id=preset_key[3],
    )
    if exclude_id is not None:
        query = query.filter(ColorCardPreset.id != exclude_id)
    return query.first()


def _validate_color_card_option_ids(option_ids: list[int]):
    existing_ids = {
        row.id for row in ColorCardOption.query.filter(ColorCardOption.id.in_(option_ids)).all()
    }
    for oid in option_ids:
        if oid not in existing_ids:
            return jsonify({"error": f"option_id_{oid}_not_found"}), 404
    return None


@admin_bp.get("/color-card/options")
def admin_color_card_options():
    admin, err = require_admin_token()
    if err:
        return err
    dims = ColorCardDimension.query.order_by(ColorCardDimension.sort_order).all()
    # 一次性查出全部选项，按维度分组，避免 N+1 查询
    all_options = ColorCardOption.query.order_by(ColorCardOption.sort_order).all()
    options_by_dim: dict[int, list[ColorCardOption]] = {}
    for o in all_options:
        options_by_dim.setdefault(o.dimension_id, []).append(o)
    result = []
    for d in dims:
        result.append({
            "id": d.id,
            "code": d.code,
            "name": d.name,
            "options": [
                {"id": o.id, "name": o.name, "sort_order": o.sort_order}
                for o in options_by_dim.get(d.id, [])
            ],
        })
    return jsonify({"dimensions": result})


@admin_bp.post("/color-card/options")
def admin_create_color_card_option():
    admin, err = require_admin_token()
    if err:
        return err
    body = request.get_json(silent=True) or {}
    dimension_id = body.get("dimension_id")
    if not dimension_id:
        return jsonify({"error": "dimension_id_required"}), 400

    # 检查维度是否存在，避免外键约束错误导致的 500
    dim = ColorCardDimension.query.get(dimension_id)
    if not dim:
        return jsonify({"error": "dimension_not_found"}), 404

    row = ColorCardOption(
        dimension_id=dimension_id,
        name=body.get("name", ""),
        sort_order=_body_sort_order(
            body, ColorCardOption, ColorCardOption.dimension_id == dimension_id
        ),
    )
    db.session.add(row)
    db.session.commit()
    return jsonify({"id": row.id})


@admin_bp.patch("/color-card/options/<int:oid>")
def admin_update_color_card_option(oid: int):
    admin, err = require_admin_token()
    if err:
        return err
    row = ColorCardOption.query.get_or_404(oid)
    body = request.get_json(silent=True) or {}
    _apply_fields(row, body, ["name", "sort_order"])
    db.session.commit()
    return jsonify({"ok": True})


@admin_bp.delete("/color-card/options/<int:oid>")
def admin_delete_color_card_option(oid: int):
    admin, err = require_admin_token()
    if err:
        return err
    row = ColorCardOption.query.get_or_404(oid)
    db.session.delete(row)
    db.session.commit()
    return jsonify({"ok": True})


@admin_bp.get("/color-card/presets")
def admin_color_card_presets():
    admin, err = require_admin_token()
    if err:
        return err
    rows = ColorCardPreset.query.all()
    return jsonify({
        "items": [
            {
                "id": r.id,
                "fabric_option_id": r.fabric_option_id,
                "pattern_option_id": r.pattern_option_id,
                "mordant_option_id": r.mordant_option_id,
                "time_option_id": r.time_option_id,
                "image_url": r.image_url,
            }
            for r in rows
        ]
    })


@admin_bp.post("/color-card/presets")
def admin_create_color_card_preset():
    admin, err = require_admin_token()
    if err:
        return err
    body = request.get_json(silent=True) or {}
    required = ["fabric_option_id", "pattern_option_id", "mordant_option_id", "time_option_id", "image_url"]
    if not all(body.get(k) for k in required):
        return jsonify({"error": "preset_fields_required"}), 400

    # 验证所有选项 ID 是否真实存在
    option_ids = [
        body["fabric_option_id"],
        body["pattern_option_id"],
        body["mordant_option_id"],
        body["time_option_id"]
    ]
    option_err = _validate_color_card_option_ids(option_ids)
    if option_err:
        return option_err

    duplicate = _find_duplicate_color_card_preset(body)
    if duplicate:
        return jsonify({"error": "preset_already_exists", "id": duplicate.id}), 409

    row = ColorCardPreset(
        fabric_option_id=body["fabric_option_id"],
        pattern_option_id=body["pattern_option_id"],
        mordant_option_id=body["mordant_option_id"],
        time_option_id=body["time_option_id"],
        image_url=body["image_url"],
    )
    db.session.add(row)
    db.session.commit()
    return jsonify({"id": row.id})


@admin_bp.patch("/color-card/presets/<int:pid>")
def admin_update_color_card_preset(pid: int):
    admin, err = require_admin_token()
    if err:
        return err
    row = ColorCardPreset.query.get_or_404(pid)
    body = request.get_json(silent=True) or {}
    _apply_fields(
        row,
        body,
        [
            "fabric_option_id", "pattern_option_id", "mordant_option_id",
            "time_option_id", "image_url",
        ],
    )

    option_err = _validate_color_card_option_ids(
        [
            row.fabric_option_id,
            row.pattern_option_id,
            row.mordant_option_id,
            row.time_option_id,
        ]
    )
    if option_err:
        return option_err

    duplicate = _find_duplicate_color_card_preset(
        {
            "fabric_option_id": row.fabric_option_id,
            "pattern_option_id": row.pattern_option_id,
            "mordant_option_id": row.mordant_option_id,
            "time_option_id": row.time_option_id,
        },
        exclude_id=row.id,
    )
    if duplicate:
        return jsonify({"error": "preset_already_exists", "id": duplicate.id}), 409

    db.session.commit()
    return jsonify({"ok": True})


@admin_bp.delete("/color-card/presets/<int:pid>")
def admin_delete_color_card_preset(pid: int):
    admin, err = require_admin_token()
    if err:
        return err
    row = ColorCardPreset.query.get_or_404(pid)
    db.session.delete(row)
    db.session.commit()
    return jsonify({"ok": True})
