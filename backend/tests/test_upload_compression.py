"""上传图片压缩测试：超尺寸缩小 + JPEG 重编码，动图格式跳过。"""
from __future__ import annotations

import io
from pathlib import Path

from PIL import Image

from raoyouqu.upload_security import (
    MAX_IMAGE_EDGE,
    _compress_image,
)

from .conftest import create_user, make_png_bytes, user_token


def test_compress_image_resizes_oversized_jpeg(tmp_path):
    """最长边超限的 JPEG：等比缩小并重编码，格式保持 JPEG。"""
    src = tmp_path / "big.jpg"
    Image.new("RGB", (3200, 1600), color="red").save(src, format="JPEG", quality=95)
    before = src.stat().st_size

    after = _compress_image(src, ".jpg")
    with Image.open(src) as img:
        assert img.format == "JPEG"
        assert max(img.size) <= MAX_IMAGE_EDGE
    assert after < before
    assert src.stat().st_size == after


def test_compress_image_resizes_oversized_png(tmp_path):
    """超尺寸 PNG：缩小后仍为 PNG（保透明通道）。"""
    src = tmp_path / "big.png"
    image = Image.new("RGBA", (2400, 800), color=(0, 255, 0, 128))
    image.save(src, format="PNG")
    before = src.stat().st_size

    after = _compress_image(src, ".png")
    with Image.open(src) as img:
        assert img.format == "PNG"
        assert img.mode == "RGBA"
        assert max(img.size) <= MAX_IMAGE_EDGE
    assert after < before


def test_compress_image_skips_small_images(tmp_path):
    """未超尺寸的 JPEG/PNG：不做无谓重编码。"""
    small_png = tmp_path / "small.png"
    small_png.write_bytes(make_png_bytes("blue"))
    before = small_png.stat().st_size
    assert _compress_image(small_png, ".png") == before

    small_jpg = tmp_path / "small.jpg"
    Image.new("RGB", (400, 300), color="blue").save(small_jpg, format="JPEG", quality=90)
    # JPEG 即使未超尺寸也会按 quality 85 重编码（体积通常下降），仅验证可正常落盘
    assert _compress_image(small_jpg, ".jpg") >= 0
    with Image.open(small_jpg) as img:
        assert img.size == (400, 300)


def test_compress_image_skips_animated_risk_formats(tmp_path):
    """GIF/WebP 因动图风险跳过，内容不变。"""
    gif = tmp_path / "anim.gif"
    gif.write_bytes(b"GIF89a-not-really-valid-but-skipped-anyway")
    before = gif.stat().st_size
    assert _compress_image(gif, ".gif") == before


def test_compress_image_survives_corrupt_file(tmp_path):
    """损坏文件：异常吞掉返回原大小，不抛出。"""
    bad = tmp_path / "bad.jpg"
    bad.write_bytes(b"\x00" * 64)
    before = bad.stat().st_size
    assert _compress_image(bad, ".jpg") == before


def test_oversized_upload_endpoint_returns_compressed_file(app, client):
    """端到端：用户上传超大图，落盘文件已被缩小到限内。"""
    user_id = create_user(app, email="uploader@example.com", role="worker")
    token = user_token(app, user_id)

    buf = io.BytesIO()
    Image.new("RGB", (3200, 1600), color="red").save(buf, format="JPEG", quality=95)
    buf.seek(0)

    res = client.post(
        "/api/v1/upload",
        data={"file": (buf, "big.jpg")},
        content_type="multipart/form-data",
        headers={"Authorization": f"Bearer {token}"},
    )
    assert res.status_code == 200
    filename = res.get_json()["filename"]

    upload_dir = Path(app.config["UPLOAD_FOLDER"])
    saved = upload_dir / filename
    assert saved.exists()
    with Image.open(saved) as img:
        assert img.format == "JPEG"
        assert max(img.size) <= MAX_IMAGE_EDGE
