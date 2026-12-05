import time
from typing import AsyncGenerator, Dict, Any
from sqlalchemy import text
from sqlalchemy.ext.asyncio import (
    create_async_engine,
    async_sessionmaker,
    AsyncSession,
    AsyncEngine
)
from sqlalchemy.orm import declarative_base
from app.core.config import settings

Base = declarative_base()

def build_async_engine_kwargs(db_url: str) -> Dict[str, Any]:
    """
    Build SQLAlchemy create_async_engine kwargs safely for PostgreSQL (asyncpg + Supabase
    Transaction Pooler port 6543) as well as local SQLite setups.
    """
    if db_url.startswith("sqlite"):
        return {
            "echo": False,
            "pool_pre_ping": True,
            "connect_args": {"check_same_thread": False},
        }

    connect_args: Dict[str, Any] = {}
    if "asyncpg" in db_url:
        connect_args["statement_cache_size"] = 0
        connect_args["prepared_statement_cache_size"] = 0

    return {
        "echo": False,
        "pool_pre_ping": True,
        "pool_size": 10,
        "max_overflow": 20,
        "connect_args": connect_args,
    }


# SQLAlchemy 2.0 Async Engine with asyncpg (statement_cache_size=0 for Supabase PgBouncer port 6543)
async_engine: AsyncEngine = create_async_engine(
    settings.DATABASE_URL,
    **build_async_engine_kwargs(settings.DATABASE_URL),
)

# Async session factory
AsyncSessionLocal = async_sessionmaker(
    bind=async_engine,
    class_=AsyncSession,
    expire_on_commit=False,
    autoflush=False
)


async def get_db() -> AsyncGenerator[AsyncSession, None]:
    """Dependency that yields an asynchronous database session."""
    async with AsyncSessionLocal() as session:
        try:
            yield session
        except Exception:
            await session.rollback()
            raise
        finally:
            await session.close()


async def check_db_connectivity() -> Dict[str, Any]:
    """
    Check connectivity to PostgreSQL using async engine.
    Returns connectivity status, latency in ms, database version, or error message.
    """
    start_time = time.perf_counter()
    try:
        async with async_engine.connect() as conn:
            result = await conn.execute(text("SELECT version();"))
            db_version = result.scalar()
            latency_ms = round((time.perf_counter() - start_time) * 1000, 2)
            return {
                "status": "connected",
                "connected": True,
                "latency_ms": latency_ms,
                "database": "PostgreSQL",
                "version": db_version,
                "error": None
            }
    except Exception as exc:
        latency_ms = round((time.perf_counter() - start_time) * 1000, 2)
        return {
            "status": "disconnected",
            "connected": False,
            "latency_ms": latency_ms,
            "database": "PostgreSQL",
            "version": None,
            "error": str(exc)
        }
