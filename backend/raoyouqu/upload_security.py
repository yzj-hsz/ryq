from __future__ import annotations

import io
import mimetypes
import os
import uuid
from dataclasses import dataclass
from pathlib import Path

from PIL import Image, UnidentifiedImageError
from werkzeug.datastructures import FileStorage
from werkzeug.utils import secure_filename


IMAGE_EXTENSIONS = {
    ".jpg": "image/jpeg",
    ".jpeg": "image/jpeg",
    ".png": "image/png",
    ".gif": "image/gif",
    ".webp": "image/webp",
}

VIDEO_EXTENSIONS = {
    ".mp4": "video/mp4",
    ".mov": "video/quicktime",
    ".webm": "video/webm",
}

PILLOW_FORMAT_EXTENSIONS = {
    "jpeg": {".jpg", ".jpeg"},
    "png": {".png"},
    "gif": {".gif"},
    "webp": {".webp"},
}

_CHUNK_SIZE = 1024 * 1024  # 1MB 流式写入块大小

# 图片压缩参数：小程序端按原图加载，超尺寸图会显著拖慢首屏（E-10）
MAX_IMAGE_EDGE = 1600   # 最长边超过则等比缩小
JPEG_QUALITY = 85       # JPEG 重编码质量
# 动图不做压缩：Pillow 重编码会丢帧（GIF/WebP 均可能为动图）
ANIMATED_RISK_EXTENSIONS = {".gif", ".webp"}


class UploadValidationError(Exception):
    def __init__(self, error: str, message: str, status_code: int = 400):
        super().__init__(message)
        self.error = error
        self.message = message
        self.status_code = status_code


@dataclass(frozen=True)
class UploadPolicy:
    allow_images: bool
    allow_videos: bool
    max_image_bytes: int
    max_video_bytes: int


USER_UPLOAD_POLICY = UploadPolicy(
    allow_images=True,
    allow_videos=False,
    max_image_bytes=10 * 1024 * 1024,
    max_video_bytes=0,
)

ADMIN_UPLOAD_POLICY = UploadPolicy(
    allow_images=True,
    allow_videos=True,
    max_image_bytes=20 * 1024 * 1024,
    max_video_bytes=100 * 1024 * 1024,
)


def _stream_size(file: FileStorage) -> int:
    stream = file.stream
    current_pos = stream.tell()
    stream.seek(0, os.SEEK_END)
    size = stream.tell()
    stream.seek(current_pos)
    return size


def _detect_kind(extension: str, policy: UploadPolicy) -> str:
    if extension in IMAGE_EXTENSIONS and policy.allow_images:
        return "image"
    if extension in VIDEO_EXTENSIONS and policy.allow_videos:
        return "video"
    raise UploadValidationError("unsupported_file_type", "不支持的文件类型")


def _validate_image_content(data: bytes, extension: str) -> str:
    try:
        with Image.open(io.BytesIO(data)) as img:
            img.verify()
        with Image.open(io.BytesIO(data)) as img:
            image_format = (img.format or "").lower()
    except (UnidentifiedImageError, OSError) as exc:
        raise UploadValidationError("invalid_file_content", "文件内容不是有效图片") from exc

    allowed_extensions = PILLOW_FORMAT_EXTENSIONS.get(image_format)
    if not allowed_extensions or extension not in allowed_extensions:
        raise UploadValidationError("mime_extension_mismatch", "图片格式与文件后缀不一致")
    return IMAGE_EXTENSIONS[extension]


def _validate_image_file(path: Path, extension: str) -> str:
    """从磁盘文件校验图片内容（流式上传路径使用）。"""
    try:
        with Image.open(path) as img:
            img.verify()
        with Image.open(path) as img:
            image_format = (img.format or "").lower()
    except (UnidentifiedImageError, OSError) as exc:
        raise UploadValidationError("invalid_file_content", "文件内容不是有效图片") from exc

    allowed_extensions = PILLOW_FORMAT_EXTENSIONS.get(image_format)
    if not allowed_extensions or extension not in allowed_extensions:
        raise UploadValidationError("mime_extension_mismatch", "图片格式与文件后缀不一致")
    return IMAGE_EXTENSIONS[extension]


def _validate_video_file(path: Path, extension: str) -> str:
    """从磁盘文件头部校验视频内容（流式上传路径使用）。"""
    with path.open("rb") as f:
        head = f.read(64)
    if extension in {".mp4", ".mov"} and len(head) >= 12 and head[4:8] == b"ftyp":
        return VIDEO_EXTENSIONS[extension]
    if (
        extension == ".webm"
        and len(head) >= 4
        and head[:4] == b"\x1a\x45\xdf\xa3"
        and b"webm" in head[:64].lower()
    ):
        return VIDEO_EXTENSIONS[extension]
    raise UploadValidationError("invalid_file_content", "文件内容不是有效视频")


def _looks_like_mp4_or_mov(data: bytes) -> bool:
    return len(data) >= 12 and data[4:8] == b"ftyp"


def _looks_like_webm(data: bytes) -> bool:
    return len(data) >= 4 and data[:4] == b"\x1a\x45\xdf\xa3" and b"webm" in data[:64].lower()


def _validate_video_content(data: bytes, extension: str) -> str:
    if extension in {".mp4", ".mov"} and _looks_like_mp4_or_mov(data):
        return VIDEO_EXTENSIONS[extension]
    if extension == ".webm" and _looks_like_webm(data):
        return VIDEO_EXTENSIONS[extension]
    raise UploadValidationError("invalid_file_content", "文件内容不是有效视频")


def _compress_image(path: Path, extension: str) -> int:
    """上传图片落盘压缩：超尺寸等比缩小 + JPEG 重编码。

    - 仅处理 .jpg/.jpeg/.png；GIF/WebP 因动图风险跳过
    - 格式不变（扩展名与 MIME 不变，URL 保持一致）
    - 任何异常都不阻断上传，保留原图内容
    返回压缩后的文件字节数。
    """
    current_size = path.stat().st_size
    if extension not in {".jpg", ".jpeg", ".png"}:
        return current_size
    try:
        with Image.open(path) as source:
            source.load()
            width, height = source.size
            resized = False
            if max(width, height) > MAX_IMAGE_EDGE:
                ratio = MAX_IMAGE_EDGE / max(width, height)
                source = source.resize(
                    (max(1, int(width * ratio)), max(1, int(height * ratio))),
                    Image.LANCZOS,
                )
                resized = True
            if extension in {".jpg", ".jpeg"}:
                if source.mode not in ("RGB", "L"):
                    source = source.convert("RGB")
                source.save(path, "JPEG", quality=JPEG_QUALITY, optimize=True)
            elif resized and extension == ".png":
                source.save(path, "PNG", optimize=True)
            else:
                return current_size
    except (OSError, UnidentifiedImageError, ValueError):
        # 压缩失败不阻断上传：保留已通过内容校验的原始文件
        return current_size
    return path.stat().st_size


def store_validated_upload(file: FileStorage, upload_dir: Path, policy: UploadPolicy) -> dict:
    filename = secure_filename(file.filename or "")
    if not filename:
        raise UploadValidationError("empty_filename", "文件名不能为空")

    extension = Path(filename).suffix.lower()
    kind = _detect_kind(extension, policy)
    size = _stream_size(file)
    max_bytes = policy.max_image_bytes if kind == "image" else policy.max_video_bytes
    if size <= 0:
        raise UploadValidationError("empty_file", "文件内容不能为空")
    if size > max_bytes:
        raise UploadValidationError("file_too_large", f"文件大小超过限制 ({max_bytes // 1024 // 1024}MB)")

    declared_mime = (file.mimetype or mimetypes.guess_type(filename)[0] or "").lower()
    if kind == "image" and declared_mime and not declared_mime.startswith("image/"):
        raise UploadValidationError("mime_type_invalid", "仅支持图片文件上传")
    if kind == "video" and declared_mime and not declared_mime.startswith("video/"):
        raise UploadValidationError("mime_type_invalid", "仅支持视频文件上传")

    upload_dir.mkdir(parents=True, exist_ok=True)

    # 流式写盘：先写入 .part 临时文件，校验通过后再重命名，避免大文件全量读入内存。
    # 分块读取时同样做大小校验，防止实际内容超出 _stream_size 报告的值。
    final_filename = f"{uuid.uuid4().hex}{extension}"
    final_path = upload_dir / final_filename
    part_path = upload_dir / f"{final_filename}.part"
    written = 0
    try:
        file.stream.seek(0)
        with part_path.open("wb") as out:
            while True:
                chunk = file.stream.read(_CHUNK_SIZE)
                if not chunk:
                    break
                written += len(chunk)
                if written > max_bytes:
                    raise UploadValidationError(
                        "file_too_large", f"文件大小超过限制 ({max_bytes // 1024 // 1024}MB)"
                    )
                out.write(chunk)

        if written == 0:
            raise UploadValidationError("empty_file", "文件内容不能为空")

        if kind == "image":
            validated_mime = _validate_image_file(part_path, extension)
            # 内容校验通过后再压缩：超尺寸缩小 + JPEG 重编码，失败保留原图
            final_size = _compress_image(part_path, extension)
        else:
            validated_mime = _validate_video_file(part_path, extension)
            final_size = written

        part_path.replace(final_path)
    finally:
        # 校验失败或写入中断时清理临时文件
        if part_path.exists():
            try:
                part_path.unlink()
            except OSError:
                pass

    return {
        "url": f"/static/uploads/{final_filename}",
        "filename": final_filename,
        "file_type": kind,
        "mime_type": validated_mime,
        "size_bytes": final_size,
    }
