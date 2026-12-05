import io
import logging
import os
import re
import uuid
from typing import Optional

import httpx
from fastapi import HTTPException, UploadFile, status
from PIL import Image, ImageOps, UnidentifiedImageError

from app.core.config import settings

logger = logging.getLogger(__name__)

ALLOWED_RECEIPT_MIME_TYPES = {"image/jpeg", "image/jpg", "image/png", "image/webp"}
ALLOWED_RECEIPT_EXTENSIONS = {".jpg", ".jpeg", ".png", ".webp"}
MAX_RECEIPT_BYTES = settings.MAX_UPLOAD_SIZE_MB * 1024 * 1024
MAX_IMAGE_LONG_SIDE = 1000
JPEG_QUALITY = 75

BACKEND_ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
LOCAL_RECEIPTS_DIR = os.path.join(BACKEND_ROOT, "uploads", "receipts")


def _sanitize_slug(tournament_slug: str) -> str:
    clean = re.sub(r"[^a-zA-Z0-9_-]", "-", (tournament_slug or "").strip()).strip("-")
    return clean or "tournament"


def _validate_and_compress_receipt_bytes(
    raw_bytes: bytes,
    filename: Optional[str],
    content_type: Optional[str],
) -> bytes:
    """
    Validate size (<= 10 MB) and MIME/format (JPEG, PNG, WEBP), convert to RGB,
    proportionally resize so longest side <= 1000px using LANCZOS, and compress to JPEG.
    """
    if not raw_bytes:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Invalid or empty receipt image uploaded.",
        )

    if len(raw_bytes) > MAX_RECEIPT_BYTES:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Payment screenshot exceeds maximum size limit of {settings.MAX_UPLOAD_SIZE_MB} MB.",
        )

    ext = os.path.splitext((filename or "").strip())[1].lower()
    clean_mime = (content_type or "").split(";")[0].strip().lower()

    if ext and ext not in ALLOWED_RECEIPT_EXTENSIONS:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Unsupported file format '{ext}'. Allowed image formats: JPG, JPEG, PNG, WEBP.",
        )

    if clean_mime and clean_mime != "application/octet-stream" and clean_mime not in ALLOWED_RECEIPT_MIME_TYPES:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Unsupported MIME type '{clean_mime}'. Allowed image types: image/jpeg, image/png, image/webp.",
        )

    if not ext and (not clean_mime or clean_mime == "application/octet-stream"):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Unsupported file format. Allowed image formats: JPG, JPEG, PNG, WEBP.",
        )

    try:
        img = Image.open(io.BytesIO(raw_bytes))
        img.load()
    except (UnidentifiedImageError, OSError):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Invalid or corrupted image file. Please upload a valid JPG, PNG, or WEBP screenshot.",
        )

    if (img.format or "").upper() not in {"JPEG", "PNG", "WEBP"}:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Unsupported image format. Allowed formats: JPEG, PNG, WEBP.",
        )

    # Apply EXIF orientation and convert alpha/palette modes cleanly onto white background
    img = ImageOps.exif_transpose(img)
    if img.mode in ("RGBA", "LA") or (img.mode == "P" and "transparency" in img.info):
        rgba_img = img.convert("RGBA")
        background = Image.new("RGB", rgba_img.size, (255, 255, 255))
        background.paste(rgba_img, mask=rgba_img.split()[-1])
        img = background
    elif img.mode != "RGB":
        img = img.convert("RGB")

    # Resize proportionally so longest side is at most 1000px
    img.thumbnail((MAX_IMAGE_LONG_SIDE, MAX_IMAGE_LONG_SIDE), Image.Resampling.LANCZOS)

    out_buf = io.BytesIO()
    img.save(out_buf, format="JPEG", quality=JPEG_QUALITY, optimize=True)
    return out_buf.getvalue()


def _save_receipt_locally(compressed_bytes: bytes, safe_slug: str, filename: str) -> str:
    """Save compressed JPEG receipt bytes under /uploads/receipts/{slug}/{filename} and return relative URL."""
    target_dir = os.path.join(LOCAL_RECEIPTS_DIR, safe_slug)
    os.makedirs(target_dir, exist_ok=True)
    saved_path = os.path.join(target_dir, filename)
    with open(saved_path, "wb") as out_f:
        out_f.write(compressed_bytes)
    return f"/uploads/receipts/{safe_slug}/{filename}"


async def compress_and_upload_receipt(file: UploadFile, tournament_slug: str) -> str:
    """
    Validates, resizes (max 1000px), and JPEG-compresses an uploaded receipt image,
    then uploads it to Supabase Storage. Supports both sb_secret_* keys and legacy eyJ* JWT keys.
    Falls back to saving locally under /uploads/receipts/ if Supabase Storage is unconfigured or fails.
    """
    raw_bytes = await file.read(MAX_RECEIPT_BYTES + 1)
    compressed_bytes = _validate_and_compress_receipt_bytes(
        raw_bytes=raw_bytes,
        filename=file.filename,
        content_type=file.content_type,
    )

    safe_slug = _sanitize_slug(tournament_slug)
    filename = f"{uuid.uuid4()}.jpg"
    object_path = f"{safe_slug}/{filename}"

    supabase_url = (settings.SUPABASE_URL or "").strip().rstrip("/")
    service_key = (settings.SUPABASE_SERVICE_ROLE_KEY or "").strip()
    bucket = (settings.SUPABASE_STORAGE_BUCKET or "payment-receipts").strip()

    if supabase_url and service_key:
        upload_endpoint = f"{supabase_url}/storage/v1/object/{bucket}/{object_path}"
        headers = {
            "apikey": service_key,
            "Content-Type": "image/jpeg",
            "x-upsert": "true",
        }
        if service_key.startswith("eyJ"):
            headers["Authorization"] = f"Bearer {service_key}"

        try:
            async with httpx.AsyncClient(timeout=20.0) as client:
                resp = await client.post(upload_endpoint, content=compressed_bytes, headers=headers)
            if resp.status_code in (200, 201):
                return f"{supabase_url}/storage/v1/object/public/{bucket}/{object_path}"

            logger.error(
                f"Supabase storage upload failed ({resp.status_code}) for {object_path}: {resp.text}"
            )
        except httpx.HTTPError as exc:
            logger.error(f"Supabase storage network error for {object_path}: {exc}")

    # Local fallback when Supabase Storage is unconfigured or rejects/fails the upload
    return _save_receipt_locally(compressed_bytes, safe_slug, filename)
