from datetime import datetime
from typing import Optional
from pydantic import BaseModel


class DatabaseHealth(BaseModel):
    status: str
    connected: bool
    latency_ms: float
    database: str
    version: Optional[str] = None
    error: Optional[str] = None


class HealthResponse(BaseModel):
    status: str
    timestamp: datetime
    app_name: str
    version: str
    environment: str
    database: DatabaseHealth
