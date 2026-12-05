"""
Tests for Multi-Tournament Creation, 1-Click Cloning, and Strict Organizer Authorization.
"""
import asyncio
import os
import sys
import uuid
from datetime import date, datetime, timezone

backend_dir = os.path.abspath(os.path.dirname(__file__))
if backend_dir in sys.path:
    sys.path.remove(backend_dir)
sys.path.insert(0, backend_dir)

from app.schemas.auth import OrganizerCreate, LoginRequest
from app.schemas.tournament import TournamentCreate, TournamentCloneRequest
from app.api.v1.auth import register_organizer, login
from app.api.v1.tournaments import (
    create_tournament,
    clone_tournament,
    list_tournaments,
    get_tournament_admin_dashboard,
    _in_memory_tournaments
)
from app.core.security import decode_access_token
from fastapi import HTTPException

async def run_tests():
    print("🏸 Testing Multi-Tournament Creation & Organizer Self-Service...")

    # 1. Test Organizer Registration & Login
    unique_email = f"org_{uuid.uuid4().hex[:6]}@badminton.in"
    reg_payload = OrganizerCreate(
        full_name="Haryana Badminton Association",
        email=unique_email,
        phone="+919811122233",
        password="SecurePass2026!"
    )
    new_org = await register_organizer(payload=reg_payload, db=None)
    assert new_org.email == unique_email, "Organizer email must match"
    print(f"✓ Registered new organizer: {new_org.full_name} ({new_org.email})")

    login_payload = LoginRequest(email=unique_email, password="SecurePass2026!")
    token_resp = await login(payload=login_payload, db=None)
    assert token_resp.access_token is not None, "Token must be returned"
    decoded = decode_access_token(token_resp.access_token)
    assert decoded["sub"] == str(new_org.id), "Subject in JWT must match organizer ID"
    print("✓ Logged in organizer and received verified JWT access token.")

    # 2. Test Create Tournament via POST /admin/tournaments
    tourney_slug = f"gurgaon-open-championship-{uuid.uuid4().hex[:4]}"
    create_payload = TournamentCreate(
        slug=tourney_slug,
        title="Gurgaon Open Badminton Championship 2027",
        venue="Flow Badminton Arena, Sector 56, Gurgaon",
        start_date=date(2027, 4, 10),
        end_date=date(2027, 4, 12),
        registration_deadline=datetime(2027, 4, 5, 23, 59, 59, tzinfo=timezone.utc),
        age_cutoff_date=date(2027, 12, 31),
        upi_ids=["flowbadminton@upi"],
        max_non_mixed_events=3,
        max_mixed_events=1,
        status="OPEN",
        preset_template="VETERANS_37"
    )
    created_t = await create_tournament(
        payload=create_payload,
        current_user={"sub": str(new_org.id), "email": unique_email},
        db=None
    )
    assert created_t.slug == tourney_slug
    assert len(created_t.categories) == 37, f"Expected 37 categories from preset, got {len(created_t.categories)}"
    print(f"✓ Created tournament '{created_t.title}' with all 37 age categories.")

    # 3. Test 1-Click Tournament Cloning via POST /admin/tournaments/{slug}/clone
    cloned_slug = f"{tourney_slug}-edition-2"
    clone_payload = TournamentCloneRequest(
        new_slug=cloned_slug,
        new_title="Gurgaon Open Badminton Championship 2028 (2nd Edition)",
        start_date=date(2028, 4, 10),
        end_date=date(2028, 4, 12)
    )
    cloned_t = await clone_tournament(
        slug=tourney_slug,
        payload=clone_payload,
        current_user={"sub": str(new_org.id), "email": unique_email},
        db=None
    )
    assert cloned_t.slug == cloned_slug
    assert len(cloned_t.categories) == 37, "Cloned tournament must copy all 37 categories"
    print(f"✓ 1-Click Cloned tournament to '{cloned_t.title}' with all 37 categories copied.")

    # 4. Test Strict Authorization: Another organizer attempting to clone this tournament
    rogue_org_id = str(uuid.uuid4())
    unauthorized_clone_payload = TournamentCloneRequest(
        new_slug="stolen-tournament",
        new_title="Stolen Tournament"
    )
    try:
        await clone_tournament(
            slug=tourney_slug,
            payload=unauthorized_clone_payload,
            current_user={"sub": rogue_org_id, "email": "rogue@badminton.in"},
            db=None
        )
        assert False, "Unauthorized cloning should have been blocked with 403 Forbidden!"
    except HTTPException as e:
        assert e.status_code == 403, f"Expected 403 Forbidden, got {e.status_code}"
        print("✓ Strict Authorization: Blocked unauthorized organizer with 403 Forbidden.")

    # 5. Test List Tournaments (Discovery Homepage)
    all_tourneys = await list_tournaments(db=None)
    slugs = [t.slug for t in all_tourneys]
    assert tourney_slug in slugs, f"Created tournament {tourney_slug} must appear in list"
    assert cloned_slug in slugs, f"Cloned tournament {cloned_slug} must appear in list"
    print(f"✓ Discovery List API returns {len(all_tourneys)} tournaments including created & cloned events.")
    print("✓ All Backend Multi-Tournament & Organizer Self-Service Tests PASSED!")

if __name__ == "__main__":
    asyncio.run(run_tests())
