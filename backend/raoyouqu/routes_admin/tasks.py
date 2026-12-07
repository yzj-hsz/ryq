"""管理端：扶残帮残（任务展示管理）。"""
from __future__ import annotations

from flask import jsonify, request

from ._common import _apply_fields, _body_sort_order, admin_bp
from ..models import TaskShowcase, UserTask, db
from ..routes_auth import require_admin_token


def _task_dict(row: TaskShowcase) -> dict:
    return {
        "id": row.id,
        "name": row.name,
        "category": row.category,
        "cover_url": row.cover_url,
        "difficulty": row.difficulty,
        "deadline_note": row.deadline_note,
        "status_label": row.status_label,
        "description": row.description,
        "requirement": row.requirement,
        "process_text": row.process_text,
        "materials": row.materials,
        "reference_image_url": row.reference_image_url,
        "sort_order": row.sort_order,
        "is_active": row.is_active,
    }


@admin_bp.get("/task-showcases")
def admin_get_task_showcases():
    admin, err = require_admin_token()
    if err:
        return err
    q = TaskShowcase.query
    category = request.args.get("category")
    if category:
        q = q.filter_by(category=category)
    rows = q.order_by(TaskShowcase.sort_order).all()
    return jsonify({"items": [_task_dict(t) for t in rows]})


@admin_bp.post("/task-showcases")
def admin_create_task_showcase():
    admin, err = require_admin_token()
    if err:
        return err
    body = request.get_json(silent=True) or {}
    row = TaskShowcase(
        name=body.get("name", ""),
        category=body.get("category", "teadye"),
        cover_url=body.get("cover_url", ""),
        difficulty=body.get("difficulty"),
        deadline_note=body.get("deadline_note"),
        status_label=body.get("status_label"),
        description=body.get("description"),
        requirement=body.get("requirement"),
        process_text=body.get("process_text"),
        materials=body.get("materials"),
        reference_image_url=body.get("reference_image_url"),
        sort_order=_body_sort_order(body, TaskShowcase),
        is_active=body.get("is_active", True),
    )
    db.session.add(row)
    db.session.commit()
    return jsonify({"id": row.id})


@admin_bp.get("/task-showcases/<int:tid>")
def admin_get_task_showcase(tid: int):
    admin, err = require_admin_token()
    if err:
        return err
    row = TaskShowcase.query.get_or_404(tid)
    return jsonify(_task_dict(row))


@admin_bp.patch("/task-showcases/<int:tid>")
def admin_update_task_showcase(tid: int):
    admin, err = require_admin_token()
    if err:
        return err
    row = TaskShowcase.query.get_or_404(tid)
    body = request.get_json(silent=True) or {}
    _apply_fields(
        row,
        body,
        [
            "name", "category", "cover_url", "difficulty", "deadline_note",
            "status_label", "description", "requirement", "process_text",
            "materials", "reference_image_url", "sort_order", "is_active",
        ],
    )
    db.session.commit()
    return jsonify({"ok": True})


@admin_bp.delete("/task-showcases/<int:tid>")
def admin_delete_task_showcase(tid: int):
    admin, err = require_admin_token()
    if err:
        return err
    row = TaskShowcase.query.get_or_404(tid)
    UserTask.query.filter_by(task_id=row.id).delete(synchronize_session=False)
    db.session.delete(row)
    db.session.commit()
    return jsonify({"ok": True})
