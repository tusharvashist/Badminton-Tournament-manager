import time
from typing import Dict, List
from fastapi import Request, HTTPException, status
from app.core.config import settings


class InMemoryRateLimiter:
    """
    Sliding-window rate limiter per client IP.
    """
    def __init__(self, requests_per_minute: int, endpoint_name: str = "default"):
        self.requests_per_minute = requests_per_minute
        self.endpoint_name = endpoint_name
        self._records: Dict[str, List[float]] = {}

    def clear(self):
        """Reset rate limiter state (useful for tests)."""
        self._records.clear()

    async def __call__(self, request: Request):
        # Allow test bypass header
        if request.headers.get("x-skip-rate-limit") == "true":
            return

        # Determine client identifier
        forwarded = request.headers.get("x-forwarded-for")
        client_ip = (
            forwarded.split(",")[0].strip()
            if forwarded
            else (request.client.host if request.client else "127.0.0.1")
        )

        key = f"{client_ip}:{self.endpoint_name}"
        now = time.time()
        window = 60.0  # 1 minute window

        timestamps = self._records.setdefault(key, [])
        # Prune entries older than window
        timestamps = [t for t in timestamps if (now - t) < window]
        self._records[key] = timestamps

        limit = self.requests_per_minute
        if len(timestamps) >= limit:
            oldest = timestamps[0]
            retry_after = max(1, int(window - (now - oldest)))
            raise HTTPException(
                status_code=status.HTTP_429_TOO_MANY_REQUESTS,
                detail=f"Rate limit exceeded for {self.endpoint_name}. Maximum {limit} requests per minute.",
                headers={"Retry-After": str(retry_after)}
            )

        timestamps.append(now)


# Global limiter instances
login_rate_limiter = InMemoryRateLimiter(
    requests_per_minute=settings.RATE_LIMIT_LOGIN_PER_MINUTE,
    endpoint_name="login"
)

register_rate_limiter = InMemoryRateLimiter(
    requests_per_minute=settings.RATE_LIMIT_REGISTER_PER_MINUTE,
    endpoint_name="registration"
)
