import json
import uuid
import pytest
from app.core.uploads import validate_file_bytes, sanitize_filename
from fastapi import HTTPException


def test_sanitize_filename():
    """Verify filename sanitization prevents path traversal and removes malicious characters."""
    assert sanitize_filename("../../../etc/passwd.jpg") == "passwd.jpg"
    assert sanitize_filename("..\\..\\windows\\system32.png") == "system32.png"
    assert sanitize_filename("screenshot !@#$%.png") == "screenshot______.png"
    assert sanitize_filename(".hidden.jpg") == "hidden.jpg"


def test_upload_file_validations():
    """Test file size, extension, and magic header validation."""
    # 1. Valid PNG
    png_bytes = b"\x89PNG\r\n\x1a\n" + b"\x00" * 100
    ext = validate_file_bytes(png_bytes, "receipt.png", "image/png")
    assert ext == ".png"

    # 2. Valid JPEG
    jpg_bytes = b"\xff\xd8\xff\xe0" + b"\x00" * 100
    ext = validate_file_bytes(jpg_bytes, "receipt.jpeg", "image/jpeg")
    assert ext == ".jpg"

    # 3. Valid PDF
    pdf_bytes = b"%PDF-1.4" + b"\x00" * 100
    ext = validate_file_bytes(pdf_bytes, "bank_slip.pdf", "application/pdf")
    assert ext == ".pdf"

    # 4. Invalid extension (.exe)
    with pytest.raises(HTTPException) as exc_info:
        validate_file_bytes(b"\x00" * 100, "malicious.exe")
    assert exc_info.value.status_code == 400
    assert "Unsupported file format" in exc_info.value.detail

    # 5. Invalid extension (.sh)
    with pytest.raises(HTTPException) as exc_info:
        validate_file_bytes(b"#!/bin/bash", "script.sh")
    assert exc_info.value.status_code == 400

    # 6. File size exceeding 10 MB
    oversized = b"0" * (10 * 1024 * 1024 + 1)
    with pytest.raises(HTTPException) as exc_info:
        validate_file_bytes(oversized, "huge.jpg")
    assert exc_info.value.status_code == 400
    assert "exceeds maximum size limit" in exc_info.value.detail


def _create_test_tournament(client, auth_headers):
    slug = f"reg-test-{uuid.uuid4().hex[:6]}"
    res = client.post(
        "/api/v1/admin/tournaments",
        json={
            "title": "Registration Test Open",
            "slug": slug,
            "venue": "National Badminton Court",
            "city": "Gurgaon",
            "start_date": "2026-12-10",
            "end_date": "2026-12-12",
            "registration_deadline": "2026-12-05T23:59:59Z",
            "age_cutoff_date": "2026-12-31",
            "upi_ids": ["9711100612@ptsbi"],
        },
        headers=auth_headers,
    )
    assert res.status_code == 201, res.text
    return slug


def test_registration_duplicate_utr_rejection(client, auth_headers):
    """Verify duplicate UTR submissions are strictly rejected with 400."""
    slug = _create_test_tournament(client, auth_headers)
    unique_utr = f"UTR{uuid.uuid4().hex[:8].upper()}"

    reg_payload = {
        "primary_player_name": "Rohan Deshmukh",
        "primary_phone": "+919988776655",
        "primary_dob": "1988-06-15",
        "primary_city": "Gurgaon",
        "upi_id_used": "9711100612@ptsbi",
        "utr_number": unique_utr,
        "categories": [
            {"category_code": "MS35+"}
        ]
    }

    # First registration -> 201 Created
    res1 = client.post(
        f"/api/v1/tournaments/{slug}/register",
        json=reg_payload,
        headers={"x-skip-rate-limit": "true"}
    )
    assert res1.status_code == 201, f"Failed first reg: {res1.text}"
    data1 = res1.json()
    assert data1["success"] is True
    assert data1["utr_number"] == unique_utr

    # Duplicate submission with same UTR -> 400 Bad Request
    res2 = client.post(
        f"/api/v1/tournaments/{slug}/register",
        json=reg_payload,
        headers={"x-skip-rate-limit": "true"}
    )
    assert res2.status_code == 400
    assert "already been submitted" in res2.json()["detail"]


def test_registration_with_screenshot_upload(client, auth_headers, monkeypatch):
    """Verify multipart form registration compresses & uploads image screenshots and rejects invalid files."""
    import io
    from PIL import Image
    from app.services import storage as storage_mod

    monkeypatch.setattr(storage_mod.settings, "SUPABASE_URL", "")
    monkeypatch.setattr(storage_mod.settings, "SUPABASE_SERVICE_ROLE_KEY", "")

    slug = _create_test_tournament(client, auth_headers)
    clean_utr = f"UTR{uuid.uuid4().hex[:8].upper()}"

    reg_data = {
        "primary_player_name": "Pooja Hegde",
        "primary_phone": "+919988112233",
        "primary_dob": "1989-08-10",
        "primary_city": "Delhi",
        "upi_id_used": "9711100612@ptsbi",
        "utr_number": clean_utr,
        "categories": [{"category_code": "WS35+"}]
    }

    # 1. Valid PNG upload -> compressed to JPEG under /uploads/receipts/ fallback
    img_buf = io.BytesIO()
    Image.new("RGBA", (1400, 900), (16, 185, 129, 255)).save(img_buf, format="PNG")
    valid_png_bytes = img_buf.getvalue()
    files = {
        "screenshot": ("my_payment.png", valid_png_bytes, "image/png")
    }
    data = {"data": json.dumps(reg_data)}

    res = client.post(
        f"/api/v1/tournaments/{slug}/register",
        data=data,
        files=files,
        headers={"x-skip-rate-limit": "true"}
    )
    assert res.status_code == 201, res.text
    assert "screenshot_url" in res.json()
    assert res.json()["screenshot_url"].startswith(f"/uploads/receipts/{slug}/")
    assert res.json()["screenshot_url"].endswith(".jpg")

    # 2. Invalid file type (.exe)
    invalid_utr = f"UTR{uuid.uuid4().hex[:8].upper()}"
    reg_data["utr_number"] = invalid_utr
    data = {"data": json.dumps(reg_data)}
    files_bad = {
        "screenshot": ("hack.exe", b"\x00" * 100, "application/octet-stream")
    }

    res_bad = client.post(
        f"/api/v1/tournaments/{slug}/register",
        data=data,
        files=files_bad,
        headers={"x-skip-rate-limit": "true"}
    )
    assert res_bad.status_code == 400
    assert "Unsupported file format" in res_bad.json()["detail"]


def test_rate_limiting_on_login(client):
    """Verify rate-limiting triggers HTTP 429 when threshold exceeded."""
    from app.core.rate_limit import login_rate_limiter
    orig_limit = login_rate_limiter.requests_per_minute
    login_rate_limiter.requests_per_minute = 3
    try:
        status_codes = []
        for _ in range(5):
            res = client.post(
                "/api/v1/auth/login",
                json={"email": "nonexistent@example.com", "password": "wrongpassword"}
            )
            status_codes.append(res.status_code)

        # The 4th and 5th requests must be 429 Too Many Requests
        assert 429 in status_codes, f"Expected 429 in responses, got: {status_codes}"
    finally:
        login_rate_limiter.requests_per_minute = orig_limit
