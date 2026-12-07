"""管理端：通用文件上传与已上传文件列表。"""
from __future__ import annotations

import mimetypes
from datetime import datetime, timezone
from pathlib import Path

from flask import current_app, jsonify, request

from . import admin_bp
from ..routes_auth import require_admin_token
from ..upload_security import ADMIN_UPLOAD_POLICY, UploadValidationError, store_validated_upload


# --- 通用文件上传 ---

@admin_bp.post("/upload")
def admin_upload_file():
    admin, err = require_admin_token()
    if err: return err

    if 'file' not in request.files:
        return jsonify({"error": "no_file"}), 400

    file = request.files['file']
    if file.filename == '':
        return jsonify({"error": "empty_filename"}), 400

    try:
        result = store_validated_upload(
            file,
            Path(current_app.config["UPLOAD_FOLDER"]),
            ADMIN_UPLOAD_POLICY,
        )
    except UploadValidationError as exc:
        return jsonify({"error": exc.error, "message": exc.message}), exc.status_code

    return jsonify(result)


# --- 已上传文件列表 ---

@admin_bp.get("/uploads")
def admin_list_uploads():
    admin, err = require_admin_token()
    if err:
        return err

    file_type = (request.args.get("type") or "").strip().lower()
    keyword = (request.args.get("keyword") or "").strip().lower()
    ext = (request.args.get("ext") or "").strip().lower()
    limit = min(request.args.get("limit", 50, type=int), 500)
    offset = max(request.args.get("offset", 0, type=int), 0)

    upload_dir = Path(current_app.config["UPLOAD_FOLDER"])
    if not upload_dir.exists():
        return jsonify({"total": 0, "items": []})

    rows = []
    for p in upload_dir.iterdir():
        if not p.is_file():
            continue
        name = p.name
        if keyword and keyword not in name.lower():
            continue
        if ext:
            want = ext if ext.startswith(".") else f".{ext}"
            if p.suffix.lower() != want:
                continue

        mime = mimetypes.guess_type(name)[0] or "application/octet-stream"
        if mime.startswith("image/"):
            kind = "image"
        elif mime.startswith("video/"):
            kind = "video"
        else:
            kind = "other"

        if file_type in ("image", "video", "other") and kind != file_type:
            continue

        stat = p.stat()
        rows.append(
            {
                "filename": name,
                "url": f"/static/uploads/{name}",
                "mime_type": mime,
                "file_type": kind,
                "size_bytes": stat.st_size,
                "updated_at": datetime.fromtimestamp(stat.st_mtime, tz=timezone.utc)
                .replace(tzinfo=None)
                .isoformat(),
            }
        )

    rows.sort(key=lambda x: x["updated_at"], reverse=True)
    total = len(rows)
    items = rows[offset : offset + limit]
    return jsonify({"total": total, "items": items})
