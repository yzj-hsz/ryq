"""管理端：商品管理。"""
from __future__ import annotations

from flask import jsonify, request

from ._common import _admin_plain_text, _admin_text_payload, _apply_fields, _body_sort_order, admin_bp
from ..models import Product, ProductFlowStep, ProductGallery, db
from ..routes_auth import require_admin_token


@admin_bp.get("/products")
def admin_get_products():
    admin, err = require_admin_token()
    if err: return err

    cat = request.args.get("category") or request.args.get("product_type")
    list_category = request.args.get("list_category")
    status = request.args.get("status")
    q = Product.query
    if cat:
        q = q.filter_by(product_type=cat)
    if list_category:
        q = q.filter_by(list_category=list_category)
    if status:
        q = q.filter_by(status=status)

    products = q.order_by(Product.sort_order).all()
    return jsonify({
        "items": [
            {
                "id": p.id,
                "name": p.name,
                "product_type": p.product_type,
                "list_category": p.list_category,
                "primary_category": p.primary_category,
                "status": p.status,
                "cover_url": p.cover_url,
                "sort_order": p.sort_order,
                "created_at": p.created_at.isoformat()
            } for p in products
        ]
    })

@admin_bp.post("/products")
def admin_create_product():
    admin, err = require_admin_token()
    if err: return err

    body = request.get_json(silent=True) or {}
    required_fields = ("name", "cover_url", "product_type")
    missing_fields = [field for field in required_fields if not body.get(field)]
    if missing_fields:
        return jsonify({
            "error": "validation_error",
            "message": "缺少必填字段",
            "fields": missing_fields,
        }), 400

    p = Product(
        name=body.get("name"),
        summary=body.get("summary"),
        cover_url=body.get("cover_url"),
        product_type=body.get("product_type"),
        list_category=body.get("list_category"),
        primary_category=body.get("primary_category"),
        producer=body.get("producer"),
        origin=body.get("origin"),
        process_text=body.get("process_text"),
        detail_html=_admin_text_payload(body, "detail_text", "detail_html"),
        qr_code_url=body.get("qr_code_url"),
        status=body.get("status", "published"),
        sort_order=_body_sort_order(body, Product),
        publisher_id=admin.id
    )

    # 处理流程步骤
    if "flow_steps" in body:
        for s in body["flow_steps"]:
            step = ProductFlowStep(
                step_order=s.get("step_order", 0),
                image_url=s.get("image_url"),
                caption=s.get("caption")
            )
            p.flow_steps.append(step)

    # 处理图集
    if "gallery" in body:
        for g in body["gallery"]:
            img = ProductGallery(
                url=g.get("url"),
                sort_order=g.get("sort_order", 0)
            )
            p.gallery.append(img)

    db.session.add(p)
    db.session.commit()
    return jsonify({"id": p.id})

@admin_bp.get("/products/<int:pid>")
def admin_get_product_detail(pid: int):
    admin, err = require_admin_token()
    if err: return err
    p = Product.query.get_or_404(pid)
    return jsonify({
        "id": p.id,
        "name": p.name,
        "summary": p.summary,
        "cover_url": p.cover_url,
        "product_type": p.product_type,
        "list_category": p.list_category,
        "primary_category": p.primary_category,
        "producer": p.producer,
        "origin": p.origin,
        "process_text": p.process_text,
        "detail_html": _admin_plain_text(p.detail_html),
        "qr_code_url": p.qr_code_url,
        "status": p.status,
        "sort_order": p.sort_order,
        "flow_steps": [
            {
                "step_order": s.step_order,
                "image_url": s.image_url,
                "caption": s.caption
            } for s in sorted(p.flow_steps, key=lambda x: x.step_order)
        ],
        "gallery": [
            {
                "url": g.url,
                "sort_order": g.sort_order
            } for g in sorted(p.gallery, key=lambda x: x.sort_order)
        ]
    })

@admin_bp.patch("/products/<int:pid>")
def admin_update_product(pid: int):
    admin, err = require_admin_token()
    if err: return err
    p = Product.query.get_or_404(pid)
    body = request.get_json(silent=True) or {}

    _apply_fields(
        p,
        body,
        [
            "name", "summary", "cover_url", "product_type", "list_category",
            "primary_category", "producer", "origin", "process_text",
            "qr_code_url", "sort_order", "status",
        ],
    )
    detail_html = _admin_text_payload(body, "detail_text", "detail_html")
    if detail_html is not None:
        p.detail_html = detail_html

    if "flow_steps" in body:
        # 简单处理：全量替换
        ProductFlowStep.query.filter_by(product_id=p.id).delete()
        for s in body["flow_steps"]:
            step = ProductFlowStep(
                product_id=p.id,
                step_order=s.get("step_order", 0),
                image_url=s.get("image_url"),
                caption=s.get("caption")
            )
            db.session.add(step)

    if "gallery" in body:
        # 简单处理：全量替换
        ProductGallery.query.filter_by(product_id=p.id).delete()
        for g in body["gallery"]:
            img = ProductGallery(
                product_id=p.id,
                url=g.get("url"),
                sort_order=g.get("sort_order", 0)
            )
            db.session.add(img)

    db.session.commit()
    return jsonify({"ok": True})

@admin_bp.delete("/products/<int:pid>")
def admin_delete_product(pid: int):
    admin, err = require_admin_token()
    if err: return err
    p = Product.query.get_or_404(pid)
    db.session.delete(p)
    db.session.commit()
    return jsonify({"ok": True})
