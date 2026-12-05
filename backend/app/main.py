import asyncio
import os
from contextlib import asynccontextmanager
from datetime import datetime, timezone
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles
from sqlalchemy import text

from app.core.config import settings
from app.core.database import async_engine, Base, check_db_connectivity
from app.api.v1.router import api_router
from app.schemas.health import HealthResponse, DatabaseHealth
from app.models import (
    Organizer,
    Player,
    Tournament,
    Category,
    PaymentSubmission,
    Entry,
    DrawMatch
)


@asynccontextmanager
async def lifespan(app: FastAPI):
    # Startup: Check database connectivity and optionally prepare tables
    print(f"🏸 Starting {settings.PROJECT_NAME} v{settings.VERSION}...")
    try:
        async def init_db():
            async with async_engine.begin() as conn:
                await conn.execute(text('CREATE EXTENSION IF NOT EXISTS "pgcrypto";'))
                await conn.run_sync(Base.metadata.create_all)
        await asyncio.wait_for(init_db(), timeout=1.0)
        print("✓ Database connection verified and schema synced.")
    except Exception as e:
        print(f"⚠️ Notice: Database connection check on startup: {e}")
    yield
    # Shutdown
    await async_engine.dispose()
    print("🛑 Database engine disconnected.")


app = FastAPI(
    title=settings.PROJECT_NAME,
    version=settings.VERSION,
    description="Full-stack multi-tournament badminton management platform with age cutoff calculations, multi-category checkout, and seeded knockout brackets.",
    lifespan=lifespan,
    docs_url="/docs",
    redoc_url="/redoc"
)

# CORS
app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.CORS_ORIGINS,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


# Root health probe requested specifically at /api/health
@app.get("/api/health", response_model=HealthResponse, tags=["Health"])
@app.get("/health", response_model=HealthResponse, tags=["Health"])
async def root_health():
    """
    Primary API Health Endpoint.
    Confirms PostgreSQL connectivity, measures round-trip latency, and reports server status.
    """
    db_status = await check_db_connectivity()
    overall_status = "healthy" if db_status["connected"] else "degraded"

    return HealthResponse(
        status=overall_status,
        timestamp=datetime.now(timezone.utc),
        app_name=settings.PROJECT_NAME,
        version=settings.VERSION,
        environment="development" if settings.DEBUG else "production",
        database=DatabaseHealth(
            status=db_status["status"],
            connected=db_status["connected"],
            latency_ms=db_status["latency_ms"],
            database=db_status["database"],
            version=db_status["version"],
            error=db_status["error"]
        )
    )


# Static Uploads Directory (/backend/uploads)
UPLOADS_DIR = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", "uploads"))
os.makedirs(UPLOADS_DIR, exist_ok=True)
app.mount("/uploads", StaticFiles(directory=UPLOADS_DIR, check_dir=False), name="uploads")


# Mount unified API v1 routes
app.include_router(api_router, prefix=settings.API_V1_STR)
# Also include without /v1 prefix for direct /api/... access
app.include_router(api_router, prefix="/api")


@app.get("/", tags=["Root"])
async def root():
    return {
        "message": f"Welcome to {settings.PROJECT_NAME}",
        "docs": "/docs",
        "health": "/api/health",
        "api_v1": settings.API_V1_STR
    }
