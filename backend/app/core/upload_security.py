from io import BytesIO
from pathlib import Path
from typing import Tuple

from PIL import Image

ALLOWED_IMAGE_TYPES = {"image/jpeg", "image/png", "image/webp", "image/jpg"}
ALLOWED_EXTENSIONS = {".jpg", ".jpeg", ".png", ".webp"}


def validate_image_upload(filename: str, content_type: str, raw_bytes: bytes, max_mb: int = 5) -> Tuple[str, bytes]:
    """
    Validates extension, MIME type, file size, magic header bytes, and Pillow image integrity.
    Returns normalized lowercase extension and validated bytes.
    """
    ext = Path(filename or "").suffix.lower()
    if ext not in ALLOWED_EXTENSIONS:
        raise ValueError("Invalid image file extension. Allowed: .jpg, .jpeg, .png, .webp.")

    if content_type and content_type.lower() not in ALLOWED_IMAGE_TYPES:
        raise ValueError("Invalid image MIME type. Allowed: JPEG, PNG, WEBP.")

    max_bytes = max_mb * 1024 * 1024
    if not raw_bytes or len(raw_bytes) > max_bytes:
        raise ValueError(f"Image must be between 1 byte and {max_mb} MB.")

    # Verify magic bytes
    is_jpeg = raw_bytes.startswith(b"\xff\xd8\xff")
    is_png = raw_bytes.startswith(b"\x89PNG\r\n\x1a\n")
    is_webp = len(raw_bytes) >= 12 and raw_bytes[:4] == b"RIFF" and raw_bytes[8:12] == b"WEBP"
    if not (is_jpeg or is_png or is_webp):
        raise ValueError("Uploaded file content does not match JPEG, PNG, or WEBP signature.")

    # Verify image actually decodes cleanly without corruption
    try:
        with Image.open(BytesIO(raw_bytes)) as img:
            img.verify()
    except Exception as exc:
        raise ValueError("Uploaded image file appears corrupted or invalid.") from exc

    return ext, raw_bytes
