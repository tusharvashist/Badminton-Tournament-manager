import importlib.util
import os
import sys
import uuid
from datetime import date, datetime, timezone
import httpx
from httpx import ASGITransport
import pytest
import pytest_asyncio
from sqlalchemy import create_engine, event
from sqlalchemy.dialects.postgresql import JSONB, UUID as PG_UUID
from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker, create_async_engine
from sqlalchemy.ext.compiler import compiles
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool
from starlette.testclient import TestClient

# Ensure backend root is in sys.path
backend_dir = os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))
if backend_dir not in sys.path:
    sys.path.insert(0, backend_dir)

from app.core.database import Base, get_db
from app.core.security import create_access_token, get_password_hash
from app.core.rate_limit import login_rate_limiter, register_rate_limiter
import app.models  # noqa: F401
from app.models.organizer import Organizer
from app.models.player import Player
from app.main import app


@compiles(PG_UUID, "sqlite")
def _compile_pg_uuid_sqlite(_type, _compiler, **_kw):
    return "CHAR(36)"


@compiles(JSONB, "sqlite")
def _compile_jsonb_sqlite(_type, _compiler, **_kw):
    return "JSON"


class SQLiteTestAsyncSession:
    """AsyncSession-compatible wrapper backed by a real relational SQLite ORM Session for tests."""

    def __init__(self, sync_session):
        self._sync = sync_session

    async def execute(self, *args, **kwargs):
        return self._sync.execute(*args, **kwargs)

    async def scalar(self, *args, **kwargs):
        return self._sync.scalar(*args, **kwargs)

    async def scalars(self, *args, **kwargs):
        return self._sync.scalars(*args, **kwargs)

    def add(self, instance):
        return self._sync.add(instance)

    def add_all(self, instances):
        return self._sync.add_all(instances)

    async def flush(self, objects=None):
        return self._sync.flush(objects=objects)

    async def commit(self):
        return self._sync.commit()

    async def rollback(self):
        return self._sync.rollback()

    async def refresh(self, instance, attribute_names=None):
        return self._sync.refresh(instance, attribute_names=attribute_names)

    async def delete(self, instance):
        return self._sync.delete(instance)

    async def close(self):
        return self._sync.close()

    async def __aenter__(self):
        return self

    async def __aexit__(self, exc_type, exc, tb):
        if exc_type is not None:
            self._sync.rollback()
        self._sync.close()
        return False


@pytest.fixture(autouse=True)
def setup_test_environment(request):
    """Create a fresh isolated in-memory SQLite ORM database per sync test and clear rate limiters."""
    async_markers = {"async_db_session_factory", "async_client", "organizer_auth", "player_auth", "sample_tournament"}
    if async_markers & set(request.fixturenames):
        yield
        return

    engine = create_engine(
        "sqlite:///:memory:",
        connect_args={"check_same_thread": False},
        poolclass=StaticPool,
    )

    @event.listens_for(engine, "connect")
    def _register_sqlite_funcs(dbapi_conn, _conn_record):
        dbapi_conn.create_function("gen_random_uuid", 0, lambda: str(uuid.uuid4()))
        dbapi_conn.create_function(
            "now", 0, lambda: datetime.now(timezone.utc).strftime("%Y-%m-%d %H:%M:%S")
        )

    Base.metadata.create_all(engine)
    SessionLocal = sessionmaker(bind=engine, expire_on_commit=False)

    async def override_get_db():
        sync_sess = SessionLocal()
        async_sess = SQLiteTestAsyncSession(sync_sess)
        try:
            yield async_sess
        except Exception:
            await async_sess.rollback()
            raise
        finally:
            await async_sess.close()

    request.node._test_session_factory = SessionLocal
    app.dependency_overrides[get_db] = override_get_db
    login_rate_limiter.clear()
    register_rate_limiter.clear()
    yield
    app.dependency_overrides.pop(get_db, None)
    login_rate_limiter.clear()
    register_rate_limiter.clear()
    engine.dispose()


@pytest.fixture
def db_session_factory(request):
    return request.node._test_session_factory


@pytest.fixture
def client():
    """FastAPI TestClient fixture."""
    return TestClient(app)


@pytest.fixture
def auth_headers(db_session_factory):
    """Create a real organizer row in the test DB and return valid Bearer Authorization headers."""
    org_id = uuid.uuid4()
    org_email = f"organizer_{org_id.hex[:6]}@example.com"
    with db_session_factory() as db:
        db.add(
            Organizer(
                id=org_id,
                full_name="Test Tournament Organizer",
                email=org_email,
                phone="+919800000001",
                password_hash=get_password_hash("TestPass2026!"),
                created_at=datetime.now(timezone.utc),
            )
        )
        db.commit()

    token = create_access_token(
        subject=str(org_id),
        claims={"email": org_email, "name": "Test Tournament Organizer", "role": "organizer"},
    )
    return {"Authorization": f"Bearer {token}"}


# ---------------------------------------------------------------------------
# Async Test Infrastructure (TEST_DATABASE_URL or isolated aiosqlite :memory:)
# ---------------------------------------------------------------------------
@pytest_asyncio.fixture
async def async_db_session_factory():
    """
    Create an isolated async database engine (TEST_DATABASE_URL if set, else sqlite+aiosqlite:///:memory:)
    with expire_on_commit=False and override FastAPI's get_db dependency.
    """
    test_db_url = os.environ.get("TEST_DATABASE_URL") or "sqlite+aiosqlite:///:memory:"
    use_sync_sqlite_fallback = (
        test_db_url.startswith("sqlite+aiosqlite") and importlib.util.find_spec("aiosqlite") is None
    )

    if use_sync_sqlite_fallback:
        sync_engine = create_engine(
            "sqlite:///:memory:",
            connect_args={"check_same_thread": False},
            poolclass=StaticPool,
        )

        @event.listens_for(sync_engine, "connect")
        def _register_fallback_sqlite_funcs(dbapi_conn, _conn_record):
            dbapi_conn.create_function("gen_random_uuid", 0, lambda: str(uuid.uuid4()))
            dbapi_conn.create_function(
                "now", 0, lambda: datetime.now(timezone.utc).strftime("%Y-%m-%d %H:%M:%S")
            )

        Base.metadata.create_all(sync_engine)
        SyncSessionLocal = sessionmaker(bind=sync_engine, expire_on_commit=False)

        def session_factory():
            return SQLiteTestAsyncSession(SyncSessionLocal())

        async def override_fallback_get_db():
            async with session_factory() as session:
                try:
                    yield session
                except Exception:
                    await session.rollback()
                    raise

        app.dependency_overrides[get_db] = override_fallback_get_db
        login_rate_limiter.clear()
        register_rate_limiter.clear()
        try:
            yield session_factory
        finally:
            app.dependency_overrides.pop(get_db, None)
            login_rate_limiter.clear()
            register_rate_limiter.clear()
            sync_engine.dispose()
        return

    engine_kwargs = {"echo": False, "pool_pre_ping": True}
    if test_db_url.startswith("sqlite"):
        engine_kwargs["connect_args"] = {"check_same_thread": False}
        engine_kwargs["poolclass"] = StaticPool
    elif "asyncpg" in test_db_url:
        engine_kwargs["connect_args"] = {
            "statement_cache_size": 0,
            "prepared_statement_cache_size": 0,
        }

    async_engine = create_async_engine(test_db_url, **engine_kwargs)

    if test_db_url.startswith("sqlite"):
        @event.listens_for(async_engine.sync_engine, "connect")
        def _register_async_sqlite_funcs(dbapi_conn, _conn_record):
            dbapi_conn.create_function("gen_random_uuid", 0, lambda: str(uuid.uuid4()))
            dbapi_conn.create_function(
                "now", 0, lambda: datetime.now(timezone.utc).strftime("%Y-%m-%d %H:%M:%S")
            )

    async with async_engine.begin() as conn:
        await conn.run_sync(Base.metadata.create_all)

    session_factory = async_sessionmaker(
        bind=async_engine,
        class_=AsyncSession,
        expire_on_commit=False,
    )

    async def override_async_get_db():
        async with session_factory() as session:
            try:
                yield session
            except Exception:
                await session.rollback()
                raise

    app.dependency_overrides[get_db] = override_async_get_db
    login_rate_limiter.clear()
    register_rate_limiter.clear()

    try:
        yield session_factory
    finally:
        app.dependency_overrides.pop(get_db, None)
        login_rate_limiter.clear()
        register_rate_limiter.clear()
        if not test_db_url.startswith("sqlite"):
            async with async_engine.begin() as conn:
                await conn.run_sync(Base.metadata.drop_all)
        await async_engine.dispose()


@pytest_asyncio.fixture
async def async_client(async_db_session_factory):
    """Async httpx client backed by ASGITransport(app=app) and isolated async DB."""
    async with httpx.AsyncClient(
        transport=ASGITransport(app=app),
        base_url="http://test",
    ) as ac:
        yield ac


@pytest_asyncio.fixture
async def organizer_auth(async_db_session_factory):
    """Create a real Organizer row in the async test DB and return Bearer headers + metadata."""
    org_id = uuid.uuid4()
    org_email = f"org_{org_id.hex[:6]}@example.com"
    org_phone = f"91{int(org_id.hex[:8], 16) % 100000000:08d}"
    async with async_db_session_factory() as session:
        session.add(
            Organizer(
                id=org_id,
                full_name="Test Organizer",
                email=org_email,
                phone=org_phone,
                password_hash=get_password_hash("OrgPass2026!"),
                created_at=datetime.now(timezone.utc),
            )
        )
        await session.commit()

    token = create_access_token(
        subject=str(org_id),
        claims={"email": org_email, "name": "Test Organizer", "role": "organizer"},
    )
    return {
        "id": org_id,
        "email": org_email,
        "phone": org_phone,
        "token": token,
        "headers": {"Authorization": f"Bearer {token}"},
    }


@pytest_asyncio.fixture
async def player_auth(async_db_session_factory):
    """Create a Haryana/Faridabad Player row (dob=1992-06-15, gender=MALE) and return Bearer headers."""
    player_id = uuid.uuid4()
    player_email = f"player_{player_id.hex[:6]}@example.com"
    player_phone = f"98{int(player_id.hex[:8], 16) % 100000000:08d}"
    async with async_db_session_factory() as session:
        session.add(
            Player(
                id=player_id,
                full_name="Arjun Haryana",
                email=player_email,
                phone=player_phone,
                password_hash=get_password_hash("PlayerPass2026!"),
                dob=date(1992, 6, 15),
                gender="MALE",
                state="Haryana",
                city="Faridabad",
                club_name="Faridabad Smashers",
                created_at=datetime.now(timezone.utc),
            )
        )
        await session.commit()

    token = create_access_token(
        subject=str(player_id),
        claims={"email": player_email, "name": "Arjun Haryana", "role": "player"},
    )
    return {
        "id": player_id,
        "full_name": "Arjun Haryana",
        "email": player_email,
        "phone": player_phone,
        "dob": "1992-06-15",
        "gender": "MALE",
        "state": "Haryana",
        "city": "Faridabad",
        "club_name": "Faridabad Smashers",
        "token": token,
        "headers": {"Authorization": f"Bearer {token}"},
    }


@pytest_asyncio.fixture
async def sample_tournament(async_client, organizer_auth):
    """Create a sample tournament with MS35+ (1500), MD100+ (3000, min_combined=100), XD35+ (3000, min_combined=70)."""
    tag = uuid.uuid4().hex[:6]
    slug = f"sample-cup-{tag}"
    res = await async_client.post(
        "/api/v1/admin/tournaments",
        json={
            "title": f"Sample Veterans Cup {tag}",
            "slug": slug,
            "venue": "Nahar Singh Indoor Complex",
            "city": "Faridabad",
            "venue_name": "Nahar Singh Indoor Complex",
            "venue_address": "Sector 12, Faridabad",
            "start_date": "2027-08-15",
            "end_date": "2027-08-17",
            "registration_deadline": "2027-08-10T23:59:59Z",
            "age_cutoff_date": "2027-12-31",
            "upi_ids": ["sampleorg@upi"],
            "categories": [
                {
                    "code": "MS35+",
                    "name": "Men's Singles 35+",
                    "event_type": "SINGLES",
                    "gender_rule": "MALE",
                    "min_individual_age": 35,
                    "entry_fee": 1500.0,
                },
                {
                    "code": "MD100+",
                    "name": "Men's Doubles 100+ Combined",
                    "event_type": "DOUBLES",
                    "gender_rule": "MALE",
                    "min_individual_age": 35,
                    "min_combined_age": 100,
                    "entry_fee": 3000.0,
                },
                {
                    "code": "XD35+",
                    "name": "Mixed Doubles 35+",
                    "event_type": "MIXED_DOUBLES",
                    "gender_rule": "MIXED",
                    "min_individual_age": 35,
                    "min_combined_age": 70,
                    "entry_fee": 3000.0,
                },
            ],
        },
        headers=organizer_auth["headers"],
    )
    assert res.status_code == 201, f"Failed creating sample_tournament: {res.text}"
    t_data = res.json()
    t_data["categories_by_code"] = {c["code"]: c for c in t_data["categories"]}
    return t_data
