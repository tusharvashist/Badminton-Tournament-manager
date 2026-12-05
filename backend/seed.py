"""
Seed Script for ShuttlePro Multi-Tournament Badminton Platform
Populates:
1. 1 Demo Organizer ("Beast Mode Sports India", organizer@beastmode.org)
2. 1 Sample Tournament ("15th Beast Mode Badminton Tournament")
   - Cutoff Date: 2026-12-31
   - UPI IDs: ["9711100612@ptsbi", "8377979200@pthdfc"]
   - Dates: 2026-12-18 to 2026-12-20
   - Venue: Surjit Badminton Academy, Sector 49, Gurgaon
3. All 37 Veteran Categories:
   - 14 Singles Categories (Rs. 1500)
   - 15 Men's Doubles Categories (Rs. 3000)
   - 4 Women's Doubles Categories (Rs. 3000)
   - 4 Mixed Doubles Categories (Rs. 3000)
"""

import asyncio
import os
import socket
import sys
import uuid
from datetime import date, datetime, timezone
from decimal import Decimal
from urllib.parse import urlparse

# Ensure backend directory is prioritized on sys.path
backend_dir = os.path.abspath(os.path.dirname(__file__))
if backend_dir not in sys.path:
    sys.path.insert(0, backend_dir)

if __name__ == "__main__":
    # Evict any cached 'app' module loaded from outside backend
    for mod in list(sys.modules.keys()):
        if mod == "app" or mod.startswith("app."):
            sys.modules.pop(mod, None)

from sqlalchemy import select, text
from app.core.database import async_engine, AsyncSessionLocal, Base
from app.core.security import get_password_hash
from app.models.organizer import Organizer
from app.models.tournament import Tournament, Category, TournamentStatus


# ---------------------------------------------------------------------------
# The 37 Veteran Categories Definition (Singles: Rs 1500, Doubles: Rs 3000)
# ---------------------------------------------------------------------------
CATEGORIES_37 = [
    # 1-8: Men's Singles (8 categories)
    {"code": "MS35+", "name": "Men's Singles 35+", "event_type": "SINGLES", "gender_rule": "MALE", "min_individual_age": 35, "min_combined_age": None, "entry_fee": 1500.00, "draw_size": 32},
    {"code": "MS40+", "name": "Men's Singles 40+", "event_type": "SINGLES", "gender_rule": "MALE", "min_individual_age": 40, "min_combined_age": None, "entry_fee": 1500.00, "draw_size": 32},
    {"code": "MS45+", "name": "Men's Singles 45+", "event_type": "SINGLES", "gender_rule": "MALE", "min_individual_age": 45, "min_combined_age": None, "entry_fee": 1500.00, "draw_size": 32},
    {"code": "MS50+", "name": "Men's Singles 50+", "event_type": "SINGLES", "gender_rule": "MALE", "min_individual_age": 50, "min_combined_age": None, "entry_fee": 1500.00, "draw_size": 32},
    {"code": "MS55+", "name": "Men's Singles 55+", "event_type": "SINGLES", "gender_rule": "MALE", "min_individual_age": 55, "min_combined_age": None, "entry_fee": 1500.00, "draw_size": 16},
    {"code": "MS60+", "name": "Men's Singles 60+", "event_type": "SINGLES", "gender_rule": "MALE", "min_individual_age": 60, "min_combined_age": None, "entry_fee": 1500.00, "draw_size": 16},
    {"code": "MS65+", "name": "Men's Singles 65+", "event_type": "SINGLES", "gender_rule": "MALE", "min_individual_age": 65, "min_combined_age": None, "entry_fee": 1500.00, "draw_size": 16},
    {"code": "MS70+", "name": "Men's Singles 70+", "event_type": "SINGLES", "gender_rule": "MALE", "min_individual_age": 70, "min_combined_age": None, "entry_fee": 1500.00, "draw_size": 16},

    # 9-14: Women's Singles (6 categories)
    {"code": "WS35+", "name": "Women's Singles 35+", "event_type": "SINGLES", "gender_rule": "FEMALE", "min_individual_age": 35, "min_combined_age": None, "entry_fee": 1500.00, "draw_size": 16},
    {"code": "WS40+", "name": "Women's Singles 40+", "event_type": "SINGLES", "gender_rule": "FEMALE", "min_individual_age": 40, "min_combined_age": None, "entry_fee": 1500.00, "draw_size": 16},
    {"code": "WS45+", "name": "Women's Singles 45+", "event_type": "SINGLES", "gender_rule": "FEMALE", "min_individual_age": 45, "min_combined_age": None, "entry_fee": 1500.00, "draw_size": 16},
    {"code": "WS50+", "name": "Women's Singles 50+", "event_type": "SINGLES", "gender_rule": "FEMALE", "min_individual_age": 50, "min_combined_age": None, "entry_fee": 1500.00, "draw_size": 16},
    {"code": "WS55+", "name": "Women's Singles 55+", "event_type": "SINGLES", "gender_rule": "FEMALE", "min_individual_age": 55, "min_combined_age": None, "entry_fee": 1500.00, "draw_size": 16},
    {"code": "WS60+", "name": "Women's Singles 60+", "event_type": "SINGLES", "gender_rule": "FEMALE", "min_individual_age": 60, "min_combined_age": None, "entry_fee": 1500.00, "draw_size": 16},

    # 15-21: Men's Doubles Standard Age (7 categories)
    {"code": "MD35+", "name": "Men's Doubles 35+", "event_type": "DOUBLES", "gender_rule": "MALE", "min_individual_age": 35, "min_combined_age": None, "entry_fee": 3000.00, "draw_size": 32},
    {"code": "MD40+", "name": "Men's Doubles 40+", "event_type": "DOUBLES", "gender_rule": "MALE", "min_individual_age": 40, "min_combined_age": None, "entry_fee": 3000.00, "draw_size": 32},
    {"code": "MD45+", "name": "Men's Doubles 45+", "event_type": "DOUBLES", "gender_rule": "MALE", "min_individual_age": 45, "min_combined_age": None, "entry_fee": 3000.00, "draw_size": 32},
    {"code": "MD50+", "name": "Men's Doubles 50+", "event_type": "DOUBLES", "gender_rule": "MALE", "min_individual_age": 50, "min_combined_age": None, "entry_fee": 3000.00, "draw_size": 32},
    {"code": "MD55+", "name": "Men's Doubles 55+", "event_type": "DOUBLES", "gender_rule": "MALE", "min_individual_age": 55, "min_combined_age": None, "entry_fee": 3000.00, "draw_size": 16},
    {"code": "MD60+", "name": "Men's Doubles 60+", "event_type": "DOUBLES", "gender_rule": "MALE", "min_individual_age": 60, "min_combined_age": None, "entry_fee": 3000.00, "draw_size": 16},
    {"code": "MD65+", "name": "Men's Doubles 65+", "event_type": "DOUBLES", "gender_rule": "MALE", "min_individual_age": 65, "min_combined_age": None, "entry_fee": 3000.00, "draw_size": 16},

    # 22-29: Men's Doubles Combined Age (8 categories, min individual age 35)
    {"code": "MD75+", "name": "Men's Doubles Combined 75+ (min age 35)", "event_type": "DOUBLES", "gender_rule": "MALE", "min_individual_age": 35, "min_combined_age": 75, "entry_fee": 3000.00, "draw_size": 32},
    {"code": "MD80+", "name": "Men's Doubles Combined 80+ (min age 35)", "event_type": "DOUBLES", "gender_rule": "MALE", "min_individual_age": 35, "min_combined_age": 80, "entry_fee": 3000.00, "draw_size": 32},
    {"code": "MD85+", "name": "Men's Doubles Combined 85+ (min age 35)", "event_type": "DOUBLES", "gender_rule": "MALE", "min_individual_age": 35, "min_combined_age": 85, "entry_fee": 3000.00, "draw_size": 32},
    {"code": "MD90+", "name": "Men's Doubles Combined 90+ (min age 35)", "event_type": "DOUBLES", "gender_rule": "MALE", "min_individual_age": 35, "min_combined_age": 90, "entry_fee": 3000.00, "draw_size": 32},
    {"code": "MD95+", "name": "Men's Doubles Combined 95+ (min age 35)", "event_type": "DOUBLES", "gender_rule": "MALE", "min_individual_age": 35, "min_combined_age": 95, "entry_fee": 3000.00, "draw_size": 16},
    {"code": "MD100+", "name": "Men's Doubles Combined 100+ (min age 35)", "event_type": "DOUBLES", "gender_rule": "MALE", "min_individual_age": 35, "min_combined_age": 100, "entry_fee": 3000.00, "draw_size": 16},
    {"code": "MD105+", "name": "Men's Doubles Combined 105+ (min age 35)", "event_type": "DOUBLES", "gender_rule": "MALE", "min_individual_age": 35, "min_combined_age": 105, "entry_fee": 3000.00, "draw_size": 16},
    {"code": "MD110+", "name": "Men's Doubles Combined 110+ (min age 35)", "event_type": "DOUBLES", "gender_rule": "MALE", "min_individual_age": 35, "min_combined_age": 110, "entry_fee": 3000.00, "draw_size": 16},

    # 30-33: Women's Doubles (4 categories)
    {"code": "WD35+", "name": "Women's Doubles 35+", "event_type": "DOUBLES", "gender_rule": "FEMALE", "min_individual_age": 35, "min_combined_age": None, "entry_fee": 3000.00, "draw_size": 16},
    {"code": "WD40+", "name": "Women's Doubles 40+", "event_type": "DOUBLES", "gender_rule": "FEMALE", "min_individual_age": 40, "min_combined_age": None, "entry_fee": 3000.00, "draw_size": 16},
    {"code": "WD45+", "name": "Women's Doubles 45+", "event_type": "DOUBLES", "gender_rule": "FEMALE", "min_individual_age": 45, "min_combined_age": None, "entry_fee": 3000.00, "draw_size": 16},
    {"code": "WD75+", "name": "Women's Doubles Combined 75+ (min age 35)", "event_type": "DOUBLES", "gender_rule": "FEMALE", "min_individual_age": 35, "min_combined_age": 75, "entry_fee": 3000.00, "draw_size": 16},

    # 34-37: Mixed Doubles (4 categories)
    {"code": "XD35+", "name": "Mixed Doubles 35+", "event_type": "MIXED_DOUBLES", "gender_rule": "MIXED", "min_individual_age": 35, "min_combined_age": None, "entry_fee": 3000.00, "draw_size": 16},
    {"code": "XD40+", "name": "Mixed Doubles 40+", "event_type": "MIXED_DOUBLES", "gender_rule": "MIXED", "min_individual_age": 40, "min_combined_age": None, "entry_fee": 3000.00, "draw_size": 16},
    {"code": "XD80+", "name": "Mixed Doubles Combined 80+ (min age 35)", "event_type": "MIXED_DOUBLES", "gender_rule": "MIXED", "min_individual_age": 35, "min_combined_age": 80, "entry_fee": 3000.00, "draw_size": 16},
    {"code": "XD90+", "name": "Mixed Doubles Combined 90+ (min age 35)", "event_type": "MIXED_DOUBLES", "gender_rule": "MIXED", "min_individual_age": 35, "min_combined_age": 90, "entry_fee": 3000.00, "draw_size": 16},
]


def generate_prize_tiers(fee: float) -> dict:
    return {
        "8-15": {"1st": int(fee * 2.5), "2nd": int(fee * 1.5)},
        "16+": {"1st": int(fee * 4.0), "2nd": int(fee * 2.5)}
    }


def is_postgres_reachable(db_url: str) -> bool:
    try:
        # e.g. postgresql+asyncpg://postgres:postgres@localhost:5432/shuttlepro
        clean_url = db_url.replace("postgresql+asyncpg://", "http://").replace("postgresql://", "http://")
        parsed = urlparse(clean_url)
        host = parsed.hostname or "localhost"
        port = parsed.port or 5432
        with socket.create_connection((host, port), timeout=0.5):
            return True
    except (socket.timeout, ConnectionRefusedError, OSError):
        return False


async def seed_database():
    print("=" * 70)
    print("🏸 ShuttlePro: Seeding Demo Organizer, Tournament & 37 Categories")
    print("=" * 70)

    # Always generate the seed.sql script for direct reference/execution
    write_sql_seed_file()

    from app.core.config import settings
    if not is_postgres_reachable(settings.DATABASE_URL):
        print("ℹ PostgreSQL server is not actively running at host/port.")
        print("✓ Standalone SQL seed script backend/seed.sql is generated and ready to run.")
        print("  Run via: psql -U postgres -d shuttlepro -f backend/seed.sql")
        print("  Or start PostgreSQL container: docker compose up -d db")
        return

    try:
        async with async_engine.connect() as conn:
            await conn.execute(text('CREATE EXTENSION IF NOT EXISTS "pgcrypto";'))
            await conn.run_sync(Base.metadata.create_all)
            print("✓ PostgreSQL 16 schema confirmed and pgcrypto active.")
    except Exception as e:
        print(f"⚠️ Notice: PostgreSQL live connection check: {e}")
        return

    async with AsyncSessionLocal() as session:
        # 1. Seed Organizer
        org_email = "organizer@beastmode.org"
        stmt = select(Organizer).where(Organizer.email == org_email)
        res = await session.execute(stmt)
        organizer = res.scalar_one_or_none()

        if not organizer:
            organizer = Organizer(
                id=uuid.uuid4(),
                full_name="Beast Mode Sports India",
                email=org_email,
                phone="+919876543210",
                password_hash=get_password_hash("BeastMode2026!")
            )
            session.add(organizer)
            await session.flush()
            print(f"✓ Created Demo Organizer: {organizer.full_name} ({organizer.email})")
        else:
            print(f"ℹ Demo Organizer already exists: {organizer.full_name} ({organizer.email})")

        # 2. Seed Tournament
        tourney_slug = "15th-beast-mode-badminton-tournament"
        tourney_stmt = select(Tournament).where(Tournament.slug == tourney_slug)
        res = await session.execute(tourney_stmt)
        tournament = res.scalar_one_or_none()

        if not tournament:
            tournament = Tournament(
                id=uuid.uuid4(),
                organizer_id=organizer.id,
                slug=tourney_slug,
                title="15th Beast Mode Badminton Tournament",
                venue="Surjit Badminton Academy, Sector 49, Gurgaon, Haryana",
                city="Gurgaon",
                venue_name="Surjit Badminton Academy",
                venue_address="Sector 49, Gurgaon, Haryana",
                latitude=28.4138,
                longitude=77.0505,
                google_maps_url="https://www.google.com/maps/search/?api=1&query=28.4138,77.0505",
                start_date=date(2026, 12, 18),
                end_date=date(2026, 12, 20),
                registration_deadline=datetime(2026, 12, 15, 23, 59, 59, tzinfo=timezone.utc),
                age_cutoff_date=date(2026, 12, 31),
                upi_ids=["9711100612@ptsbi", "8377979200@pthdfc"],
                max_non_mixed_events=3,
                max_mixed_events=1,
                status=TournamentStatus.OPEN.value
            )
            session.add(tournament)
            await session.flush()
            print(f"✓ Created Tournament: '{tournament.title}' (Cutoff: {tournament.age_cutoff_date})")
        else:
            tournament.city = tournament.city or "Gurgaon"
            tournament.venue_name = tournament.venue_name or "Surjit Badminton Academy"
            tournament.venue_address = tournament.venue_address or "Sector 49, Gurgaon, Haryana"
            tournament.latitude = tournament.latitude or 28.4138
            tournament.longitude = tournament.longitude or 77.0505
            tournament.google_maps_url = tournament.google_maps_url or "https://www.google.com/maps/search/?api=1&query=28.4138,77.0505"
            await session.flush()
            print(f"ℹ Tournament already exists: '{tournament.title}'")

        # 3. Seed All 37 Categories
        existing_cats_stmt = select(Category.code).where(Category.tournament_id == tournament.id)
        existing_codes = set((await session.execute(existing_cats_stmt)).scalars().all())

        new_count = 0
        for cat_def in CATEGORIES_37:
            if cat_def["code"] in existing_codes:
                continue

            category = Category(
                id=uuid.uuid4(),
                tournament_id=tournament.id,
                code=cat_def["code"],
                name=cat_def["name"],
                event_type=cat_def["event_type"],
                gender_rule=cat_def["gender_rule"],
                min_individual_age=cat_def["min_individual_age"],
                min_combined_age=cat_def["min_combined_age"],
                entry_fee=Decimal(str(cat_def["entry_fee"])),
                draw_size=cat_def["draw_size"],
                prize_tiers=generate_prize_tiers(cat_def["entry_fee"])
            )
            session.add(category)
            new_count += 1

        await session.commit()
        print(f"✓ Seeded {new_count} new categories (Total 37 categories active).")
        print("\nBreakdown of 37 Categories:")
        print(" - 14 Singles Categories (Rs. 1500.00): MS35+, MS40+..MS70+ & WS35+..WS60+")
        print(" - 15 Men's Doubles Categories (Rs. 3000.00): MD35+..MD65+ & Combined MD75+..MD110+")
        print(" - 4 Women's Doubles Categories (Rs. 3000.00): WD35+, WD40+, WD45+, WD75+")
        print(" - 4 Mixed Doubles Categories (Rs. 3000.00): XD35+, XD40+, XD80+, XD90+")
        print("=" * 70)


def write_sql_seed_file():
    """Generates backend/seed.sql containing direct SQL INSERTs for all 37 categories."""
    org_id = "00000000-0000-0000-0000-000000000001"
    tourney_id = "00000000-0000-0000-0000-000000000002"
    lines = [
        "-- ShuttlePro Seed Script: 1 Organizer, 1 Tournament, 37 Veteran Categories",
        'CREATE EXTENSION IF NOT EXISTS "pgcrypto";',
        "",
        "-- 1. Organizer",
        f"INSERT INTO organizers (id, full_name, email, phone, password_hash) VALUES ('{org_id}', 'Beast Mode Sports India', 'organizer@beastmode.org', '+919876543210', '$2b$12$K8yR2u/p6mS.W0Z0V2c53ec4b1z.k4qD2l/pXkGqG2kC2F2a') ON CONFLICT (email) DO NOTHING;",
        "",
        "-- 2. Tournament",
        f"INSERT INTO tournaments (id, organizer_id, slug, title, venue, start_date, end_date, registration_deadline, age_cutoff_date, upi_ids, max_non_mixed_events, max_mixed_events, status) VALUES ('{tourney_id}', '{org_id}', '15th-beast-mode-badminton-tournament', '15th Beast Mode Badminton Tournament', 'Surjit Badminton Academy, Sector 49, Gurgaon, Haryana', '2026-12-18', '2026-12-20', '2026-12-15 23:59:59+00', '2026-12-31', '[\"9711100612@ptsbi\", \"8377979200@pthdfc\"]'::jsonb, 3, 1, 'OPEN') ON CONFLICT (slug) DO NOTHING;",
        "",
        "-- 3. 37 Veteran Categories (Rs. 1500 Singles, Rs. 3000 Doubles)",
    ]

    for cat in CATEGORIES_37:
        comb_val = cat['min_combined_age'] if cat['min_combined_age'] is not None else "NULL"
        p_tiers = str(generate_prize_tiers(cat['entry_fee'])).replace("'", '"')
        escaped_name = cat['name'].replace("'", "''")
        sql = (
            f"INSERT INTO categories (tournament_id, code, name, event_type, gender_rule, min_individual_age, min_combined_age, entry_fee, draw_size, prize_tiers) "
            f"VALUES ('{tourney_id}', '{cat['code']}', '{escaped_name}', '{cat['event_type']}', '{cat['gender_rule']}', {cat['min_individual_age']}, {comb_val}, {cat['entry_fee']:.2f}, {cat['draw_size']}, '{p_tiers}'::jsonb) "
            f"ON CONFLICT (tournament_id, code) DO NOTHING;"
        )
        lines.append(sql)

    sql_path = os.path.join(os.path.abspath(os.path.dirname(__file__)), "seed.sql")
    with open(sql_path, "w", encoding="utf-8") as f:
        f.write("\n".join(lines) + "\n")
    print(f"✓ Standalone SQL seed script generated at {sql_path}")


if __name__ == "__main__":
    asyncio.run(seed_database())
