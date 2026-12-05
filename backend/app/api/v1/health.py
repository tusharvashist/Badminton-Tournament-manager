from datetime import datetime, timezone
from fastapi import APIRouter
from app.core.config import settings
from app.core.database import check_db_connectivity
from app.schemas.health import HealthResponse, DatabaseHealth

router = APIRouter(tags=["Health"])


@router.get("/health", response_model=HealthResponse)
async def get_health_status():
    """
    Service & Database Health Probe.
    Executes async ping against PostgreSQL 16 via asyncpg engine.
    Returns latency, status, version, and server timestamp.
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
