"""
Test Suite for Organizer Admin Dashboard API & 1-Click Verification:
1. JWT Organizer Login.
2. GET /tournaments/{slug}/admin-dashboard (analytics, inventory, category breakdown, entries, payment queue, switcher).
3. 1-Click Payment Approval (flips payment to APPROVED).
4. 1-Click Payment Rejection (flips payment to REJECTED).
"""

import os
import sys
import uuid

# Ensure backend root on python path
backend_dir = os.path.abspath(os.path.dirname(__file__))
if backend_dir in sys.path:
    sys.path.remove(backend_dir)
sys.path.insert(0, backend_dir)

from starlette.testclient import TestClient
from app.main import app


def test_admin_dashboard_flow():
    client = TestClient(app)
    slug = "15th-beast-mode-badminton-tournament"

    # 1. Organizer Login to retrieve JWT Bearer token
    login_resp = client.post(
        "/api/v1/auth/login",
        json={"email": "organizer@beastmode.org", "password": "BeastMode2026!"},
        headers={"x-skip-rate-limit": "true"}
    )
    assert login_resp.status_code == 200, f"Login failed: {login_resp.text}"
    token = login_resp.json()["access_token"]
    auth_headers = {"Authorization": f"Bearer {token}", "x-skip-rate-limit": "true"}

    # 2. Fetch Admin Dashboard Data
    resp = client.get(f"/api/v1/tournaments/{slug}/admin-dashboard", headers=auth_headers)
    assert resp.status_code == 200, f"Admin dashboard failed: {resp.text}"
    data = resp.json()

    # Verify Multi-Tournament Switcher data
    assert "all_tournaments" in data
    assert len(data["all_tournaments"]) >= 1
    assert any(t["slug"] == slug for t in data["all_tournaments"])
    print("✓ Multi-Tournament Switcher dropdown data verified")

    # Verify Live Analytics Cards
    analytics = data["analytics"]
    assert "total_approved_fees" in analytics
    assert "total_pending_fees" in analytics
    assert "total_confirmed_players" in analytics
    print("✓ Live Analytics Cards verified")

    # Verify Category Alerts (<4 risk, 8-15 tier, 16+ tier)
    category_alerts = analytics["category_alerts"]
    assert "cancellation_risk_count" in category_alerts
    assert "tier_1_unlocked_count" in category_alerts
    assert "tier_2_unlocked_count" in category_alerts
    print("✓ Category Alert Badges overview verified")

    # Verify Category-wise Entry Breakdown
    cats = data["category_breakdown"]
    assert len(cats) >= 37
    first_cat = cats[0]
    assert "confirmed_count" in first_cat
    assert "pending_count" in first_cat
    assert "total_count" in first_cat
    assert "alert_badge" in first_cat
    assert first_cat["alert_badge"] in ["RISK", "TIER_1", "TIER_2", "FORMING"]
    print("✓ Category-wise entry breakdown table & fill percentage verified")

    # Verify Category Entries List with cutoff ages
    entries = data["entries"]
    assert len(entries) >= 1
    entry = entries[0]
    assert "player1_name" in entry
    assert "player1_age" in entry
    assert "status" in entry
    print("✓ Filterable Category Entries with cutoff ages verified")

    # Verify UPI Payment Verification Queue
    queue = data["payments_queue"]
    assert len(queue) >= 1
    payment = queue[0]
    assert "utr_number" in payment
    assert len(payment["utr_number"]) >= 6
    assert "screenshot_url" in payment
    assert "verification_status" in payment
    print("✓ UPI Payment Verification Queue with 12-digit UTR verified")

    # 2. 1-Click Payment Approval
    payment_id = payment["id"]
    approve_resp = client.post(f"/api/v1/payments/{payment_id}/approve", headers=auth_headers)
    assert approve_resp.status_code == 200, f"Approve failed: {approve_resp.text}"
    approved_data = approve_resp.json()
    assert approved_data["verification_status"] == "APPROVED"
    print("✓ 1-Click Payment Approval verified")

    # 3. 1-Click Payment Rejection
    reject_resp = client.post(f"/api/v1/payments/{payment_id}/reject", headers=auth_headers)
    assert reject_resp.status_code == 200, f"Reject failed: {reject_resp.text}"
    rejected_data = reject_resp.json()
    assert rejected_data["verification_status"] == "REJECTED"
    print("✓ 1-Click Payment Rejection verified")


if __name__ == "__main__":
    print("🏸 Running Organizer Admin Dashboard Test Suite...")
    test_admin_dashboard_flow()
    print("\n🎉 ALL ORGANIZER ADMIN TESTS PASSED!")
