import io
import os
import uuid
import httpx
import pytest
from fastapi import HTTPException, UploadFile
from PIL import Image
from starlette.datastructures import Headers

from app.services import storage as storage_mod


def _make_upload_file(raw: bytes, filename: str, content_type: str) -> UploadFile:
    return UploadFile(
        file=io.BytesIO(raw),
        filename=filename,
        headers=Headers({"content-type": content_type}),
    )


@pytest.mark.asyncio
async def test_compress_and_upload_to_supabase_storage(monkeypatch):
    """Compresses oversized RGBA PNG -> max 1000px RGB JPEG and supports both eyJ* and sb_secret_* keys."""
    monkeypatch.setattr(storage_mod.settings, "SUPABASE_URL", "https://demo-proj.supabase.co/ ")
    monkeypatch.setattr(storage_mod.settings, "SUPABASE_SERVICE_ROLE_KEY", "eyJlegacyjwt.secret.token ")
    monkeypatch.setattr(storage_mod.settings, "SUPABASE_STORAGE_BUCKET", "payment-receipts")

    captured = {}

    class _FakeResp:
        status_code = 200
        text = '{"Key":"payment-receipts/ok.jpg"}'

    class _FakeAsyncClient:
        def __init__(self, *args, **kwargs):
            pass

        async def __aenter__(self):
            return self

        async def __aexit__(self, exc_type, exc, tb):
            return False

        async def post(self, url, content, headers):
            captured["url"] = url
            captured["content"] = content
            captured["headers"] = headers
            return _FakeResp()

    monkeypatch.setattr(httpx, "AsyncClient", _FakeAsyncClient)

    buf = io.BytesIO()
    Image.new("RGBA", (2400, 1200), (15, 118, 110, 200)).save(buf, format="PNG")
    upload = _make_upload_file(buf.getvalue(), "mobile_screenshot.png", "image/png")

    public_url = await storage_mod.compress_and_upload_receipt(upload, "beast-mode-2026")

    assert public_url.startswith(
        "https://demo-proj.supabase.co/storage/v1/object/public/payment-receipts/beast-mode-2026/"
    )
    assert public_url.endswith(".jpg")

    assert captured["url"].startswith(
        "https://demo-proj.supabase.co/storage/v1/object/payment-receipts/beast-mode-2026/"
    )
    assert captured["headers"]["apikey"] == "eyJlegacyjwt.secret.token"
    assert captured["headers"]["Authorization"] == "Bearer eyJlegacyjwt.secret.token"
    assert captured["headers"]["Content-Type"] == "image/jpeg"

    out_img = Image.open(io.BytesIO(captured["content"]))
    assert out_img.format == "JPEG"
    assert out_img.mode == "RGB"
    assert out_img.size == (1000, 500)

    # Verify sb_secret_* key omits Bearer Authorization and relies on apikey header
    captured.clear()
    monkeypatch.setattr(storage_mod.settings, "SUPABASE_SERVICE_ROLE_KEY", "sb_secret_test123")
    upload2 = _make_upload_file(buf.getvalue(), "mobile_screenshot.png", "image/png")
    await storage_mod.compress_and_upload_receipt(upload2, "beast-mode-2026")
    assert captured["headers"]["apikey"] == "sb_secret_test123"
    assert "Authorization" not in captured["headers"]


@pytest.mark.asyncio
async def test_supabase_upload_failure_falls_back_to_local_storage(monkeypatch, tmp_path):
    """If Supabase returns HTTP 400/403, do not return a dead Supabase URL — fall back to local /uploads/receipts/."""
    monkeypatch.setattr(storage_mod.settings, "SUPABASE_URL", "https://demo-proj.supabase.co")
    monkeypatch.setattr(storage_mod.settings, "SUPABASE_SERVICE_ROLE_KEY", "sb_secret_bad")
    monkeypatch.setattr(storage_mod.settings, "SUPABASE_STORAGE_BUCKET", "payment-receipts")
    monkeypatch.setattr(storage_mod, "LOCAL_RECEIPTS_DIR", str(tmp_path))

    class _FakeFailResp:
        status_code = 403
        text = '{"statusCode":"403","error":"Unauthorized"}'

    class _FakeAsyncClient:
        def __init__(self, *args, **kwargs):
            pass

        async def __aenter__(self):
            return self

        async def __aexit__(self, exc_type, exc, tb):
            return False

        async def post(self, url, content, headers):
            return _FakeFailResp()

    monkeypatch.setattr(httpx, "AsyncClient", _FakeAsyncClient)

    buf = io.BytesIO()
    Image.new("RGB", (600, 600), (15, 118, 110)).save(buf, format="PNG")
    upload = _make_upload_file(buf.getvalue(), "failed_cloud.png", "image/png")

    fallback_url = await storage_mod.compress_and_upload_receipt(upload, "fallback-cup")
    assert fallback_url.startswith("/uploads/receipts/fallback-cup/")
    assert not fallback_url.startswith("https://demo-proj.supabase.co")
    saved_file = tmp_path / "fallback-cup" / os.path.basename(fallback_url)
    assert saved_file.exists()


@pytest.mark.asyncio
async def test_compress_and_upload_local_fallback_when_unconfigured(monkeypatch, tmp_path):
    """Falls back to local /uploads/receipts/ only when SUPABASE_URL is not configured."""
    monkeypatch.setattr(storage_mod.settings, "SUPABASE_URL", "")
    monkeypatch.setattr(storage_mod.settings, "SUPABASE_SERVICE_ROLE_KEY", "")
    monkeypatch.setattr(storage_mod, "LOCAL_RECEIPTS_DIR", str(tmp_path))

    buf = io.BytesIO()
    Image.new("RGB", (800, 1600), (30, 41, 59)).save(buf, format="WEBP")
    upload = _make_upload_file(buf.getvalue(), "tall_receipt.webp", "image/webp")

    rel_url = await storage_mod.compress_and_upload_receipt(upload, "summer-cup")

    assert rel_url.startswith("/uploads/receipts/summer-cup/")
    assert rel_url.endswith(".jpg")
    filename = os.path.basename(rel_url)
    saved_file = tmp_path / "summer-cup" / filename
    assert saved_file.exists()

    saved_img = Image.open(saved_file)
    assert saved_img.format == "JPEG"
    assert saved_img.size == (500, 1000)


@pytest.mark.asyncio
async def test_receipt_upload_rejects_oversized_and_invalid_mime():
    """Rejects files > 10 MB and disallowed MIME types with 400 Bad Request."""
    oversized = _make_upload_file(b"\xff\xd8\xff" + b"\x00" * (10 * 1024 * 1024 + 5), "big.jpg", "image/jpeg")
    with pytest.raises(HTTPException) as exc_big:
        await storage_mod.compress_and_upload_receipt(oversized, "open-cup")
    assert exc_big.value.status_code == 400

    bad_mime = _make_upload_file(b"%PDF-1.4...", "slip.pdf", "application/pdf")
    with pytest.raises(HTTPException) as exc_pdf:
        await storage_mod.compress_and_upload_receipt(bad_mime, "open-cup")
    assert exc_pdf.value.status_code == 400


def test_registration_strips_base64_screenshot_url(client, auth_headers):
    """Registration JSON payload never persists base64 data URIs in PaymentSubmission.screenshot_url."""
    slug = f"receipt-test-{uuid.uuid4().hex[:6]}"
    t_res = client.post(
        "/api/v1/admin/tournaments",
        json={
            "title": "Receipt Test Open",
            "slug": slug,
            "venue": "Central Stadium",
            "city": "Delhi",
            "start_date": "2026-12-10",
            "end_date": "2026-12-12",
            "registration_deadline": "2026-12-05T23:59:59Z",
            "age_cutoff_date": "2026-12-31",
            "upi_ids": ["receipts@upi"],
        },
        headers=auth_headers,
    )
    assert t_res.status_code == 201, t_res.text

    utr = f"NOBASE64{uuid.uuid4().hex[:6].upper()}"
    res = client.post(
        f"/api/v1/tournaments/{slug}/register",
        json={
            "primary_player_name": "Neha Kapoor",
            "primary_phone": "+919871122334",
            "primary_dob": "1988-05-14",
            "primary_city": "Delhi",
            "upi_id_used": "receipts@upi",
            "utr_number": utr,
            "screenshot_url": "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAUA",
            "categories": [{"category_code": "WS35+"}],
        },
        headers={"x-skip-rate-limit": "true"},
    )
    assert res.status_code == 201, res.text
    assert res.json()["screenshot_url"] == ""
