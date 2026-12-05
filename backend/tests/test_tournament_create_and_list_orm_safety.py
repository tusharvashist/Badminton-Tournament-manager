import uuid
from sqlalchemy.exc import IntegrityError

from app.core.config import Settings
from app.core.database import AsyncSessionLocal, async_engine, build_async_engine_kwargs, get_db
from app.main import app


def test_async_session_factory_has_expire_on_commit_false():
    """Verify global AsyncSessionLocal sets expire_on_commit=False."""
    assert AsyncSessionLocal.kw.get("expire_on_commit") is False


def test_async_engine_disables_statement_cache_for_pgbouncer():
    """Verify asyncpg uses statement_cache_size=0 + pool_pre_ping=True and SQLite kwargs stay clean."""
    pg_kwargs = build_async_engine_kwargs("postgresql+asyncpg://user:pass@pooler.supabase.com:6543/postgres")
    assert pg_kwargs["pool_pre_ping"] is True
    assert pg_kwargs["connect_args"]["statement_cache_size"] == 0
    assert pg_kwargs["connect_args"]["prepared_statement_cache_size"] == 0

    sqlite_kwargs = build_async_engine_kwargs("sqlite+aiosqlite:///:memory:")
    assert sqlite_kwargs["pool_pre_ping"] is True
    assert sqlite_kwargs["connect_args"] == {"check_same_thread": False}
    assert "statement_cache_size" not in sqlite_kwargs["connect_args"]

    assert Settings.assemble_async_db_url("postgres://u:p@host:6543/db") == "postgresql+asyncpg://u:p@host:6543/db"
    assert Settings.assemble_async_db_url("postgresql://u:p@host:6543/db") == "postgresql+asyncpg://u:p@host:6543/db"
    assert async_engine.pool._pre_ping is True


def test_empty_database_returns_no_demo_tournaments_or_players(client, auth_headers):
    """Verify empty database returns empty lists and 404 for nonexistent slugs instead of hardcoded demo fixtures."""
    t_list = client.get("/api/v1/tournaments")
    assert t_list.status_code == 200
    assert t_list.json() == []

    for removed_slug in [
        "15th-beast-mode-badminton-tournament",
        "delhi-ncr-masters-badminton-cup-2027",
        "bangalore-open-shuttle-fest-2027",
    ]:
        detail = client.get(f"/api/v1/tournaments/{removed_slug}")
        assert detail.status_code == 404, f"Removed demo tournament {removed_slug} should return 404"

    admin_list = client.get("/api/v1/admin/tournaments", headers=auth_headers)
    assert admin_list.status_code == 200
    assert admin_list.json() == []

    players_list = client.get("/api/v1/players")
    assert players_list.status_code == 200
    assert players_list.json()["total"] == 0
    assert players_list.json()["players"] == []


def test_create_tournament_persists_to_db_and_lists_cleanly(client, auth_headers):
    """Verify created tournaments persist to database and list cleanly without DetachedInstanceError."""
    unique_slug = f"db-check-{uuid.uuid4().hex[:6]}"
    create_res = client.post(
        "/api/v1/admin/tournaments",
        json={
            "title": "PostgreSQL Persisted Open",
            "slug": unique_slug,
            "venue": "Indira Gandhi Indoor Stadium",
            "city": "New Delhi",
            "start_date": "2026-12-01",
            "end_date": "2026-12-03",
            "registration_deadline": "2026-11-28T23:59:59Z",
            "age_cutoff_date": "2026-12-31",
            "upi_ids": ["open@upi"],
        },
        headers=auth_headers,
    )
    assert create_res.status_code == 201, create_res.text

    list_res = client.get("/api/v1/admin/tournaments", headers=auth_headers)
    assert list_res.status_code == 200, list_res.text
    assert any(t["slug"] == unique_slug for t in list_res.json())

    # Public detail endpoints (both /api/v1/tournaments/{slug} and /api/tournaments/{slug}) work with 0 entries
    for pub_url in [f"/api/v1/tournaments/{unique_slug}", f"/api/tournaments/{unique_slug}"]:
        pub_res = client.get(pub_url)
        assert pub_res.status_code == 200, f"{pub_url} failed: {pub_res.text}"
        pub_data = pub_res.json()
        assert pub_data["slug"] == unique_slug
        assert pub_data["total_entries"] == 0
        assert len(pub_data["categories"]) > 0

    missing_res = client.get("/api/v1/tournaments/missing-slug-404")
    assert missing_res.status_code == 404


def test_create_tournament_commit_failure_rolls_back_without_missing_greenlet(client, auth_headers):
    """
    Simulate an async session where db.commit() fails and db.rollback() expires ORM objects.
    create_tournament must roll back cleanly and raise HTTP 500 without MissingGreenlet.
    """
    from app.api.deps import get_current_organizer
    from app.models.organizer import Organizer

    fake_org = Organizer(id=uuid.uuid4(), full_name="Test Org", email="org@test.com", phone="9999999999", password_hash="x")

    class ExpiringRollbackSession:
        def __init__(self):
            self.added = []
            self.rolled_back = False

        async def execute(self, *args, **kwargs):
            class _EmptyResult:
                def scalar_one_or_none(self_inner):
                    return None

                def scalars(self_inner):
                    class _Scalars:
                        def all(self_s):
                            return []
                    return _Scalars()

            return _EmptyResult()

        def add(self, obj):
            self.added.append(obj)

        async def flush(self):
            pass

        async def commit(self):
            raise RuntimeError("Simulated connection failure during commit")

        async def rollback(self):
            self.rolled_back = True
            self.added.clear()

        async def refresh(self, obj):
            raise AssertionError("refresh() should not be needed or called")

        async def close(self):
            pass

    session_inst = ExpiringRollbackSession()

    async def override_db():
        yield session_inst

    async def override_org():
        return fake_org

    prev_override = app.dependency_overrides.get(get_db)
    prev_org = app.dependency_overrides.get(get_current_organizer)
    app.dependency_overrides[get_db] = override_db
    app.dependency_overrides[get_current_organizer] = override_org
    slug = f"rollback-safe-{uuid.uuid4().hex[:6]}"
    try:
        res = client.post(
            "/api/admin/tournaments",
            json={
                "title": "Rollback Safe Tournament",
                "slug": slug,
                "venue": "Kanteerava Indoor Stadium",
                "city": "Bengaluru",
                "start_date": "2026-12-10",
                "end_date": "2026-12-12",
                "registration_deadline": "2026-12-05T23:59:59Z",
                "age_cutoff_date": "2026-12-31",
                "upi_ids": ["blr@upi"],
            },
            headers=auth_headers,
        )
        assert res.status_code == 500, res.text
        assert session_inst.rolled_back is True
    finally:
        if prev_override is not None:
            app.dependency_overrides[get_db] = prev_override
        else:
            app.dependency_overrides.pop(get_db, None)
        if prev_org is not None:
            app.dependency_overrides[get_current_organizer] = prev_org
        else:
            app.dependency_overrides.pop(get_current_organizer, None)


def test_create_tournament_integrity_error_returns_clean_409(client, auth_headers):
    """IntegrityError during commit rolls back cleanly and returns HTTP 409 instead of 500."""
    from app.api.deps import get_current_organizer
    from app.models.organizer import Organizer

    fake_org = Organizer(id=uuid.uuid4(), full_name="Test Org", email="org@test.com", phone="9999999999", password_hash="x")

    class IntegrityErrorSession:
        async def execute(self, *args, **kwargs):
            class _EmptyResult:
                def scalar_one_or_none(self_inner):
                    return None
            return _EmptyResult()

        def add(self, obj):
            pass

        async def flush(self):
            pass

        async def commit(self):
            raise IntegrityError("INSERT", {}, Exception("duplicate key value violates unique constraint"))

        async def rollback(self):
            pass

        async def close(self):
            pass

    async def override_db():
        yield IntegrityErrorSession()

    async def override_org():
        return fake_org

    prev_override = app.dependency_overrides.get(get_db)
    prev_org = app.dependency_overrides.get(get_current_organizer)
    app.dependency_overrides[get_db] = override_db
    app.dependency_overrides[get_current_organizer] = override_org
    slug = f"conflict-{uuid.uuid4().hex[:6]}"
    try:
        res = client.post(
            "/api/v1/admin/tournaments",
            json={
                "title": "Conflict Open",
                "slug": slug,
                "venue": "Venue X",
                "start_date": "2026-12-10",
                "end_date": "2026-12-12",
                "registration_deadline": "2026-12-05T23:59:59Z",
                "age_cutoff_date": "2026-12-31",
                "upi_ids": ["x@upi"],
            },
            headers=auth_headers,
        )
        assert res.status_code == 409, res.text
        assert "conflict" in res.json()["detail"].lower()
    finally:
        if prev_override is not None:
            app.dependency_overrides[get_db] = prev_override
        else:
            app.dependency_overrides.pop(get_db, None)
        if prev_org is not None:
            app.dependency_overrides[get_current_organizer] = prev_org
        else:
            app.dependency_overrides.pop(get_current_organizer, None)
