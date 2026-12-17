from typing import Callable, Awaitable
from fastapi import APIRouter, Request, Response, status
import psycopg
from app.core.config import get_settings

router = APIRouter(tags=["health"])


async def default_db_check() -> bool:
    settings = get_settings()
    dsn = settings.database_url.split("?")[0]
    try:
        async with await psycopg.AsyncConnection.connect(dsn, connect_timeout=2) as conn:
            async with conn.cursor() as cur:
                await cur.execute("SELECT 1")
                return True
    except Exception:
        return False


@router.get("/healthz")
async def healthz(request: Request) -> dict:
    return {
        "status": "ok",
        "service": "edusphere-ai",
        "llmProvider": get_settings().llm_provider,
        "requestId": getattr(request.state, "request_id", "unknown"),
    }


@router.get("/readyz")
async def readyz(request: Request, response: Response) -> dict:
    db_probe: Callable[[], Awaitable[bool]] = getattr(
        request.app.state, "db_probe", default_db_check
    )
    db_ok = await db_probe()
    if not db_ok:
        response.status_code = status.HTTP_503_SERVICE_UNAVAILABLE
        return {
            "status": "degraded",
            "checks": {"postgres": False},
            "requestId": getattr(request.state, "request_id", "unknown"),
        }
    return {
        "status": "ready",
        "checks": {"postgres": True},
        "requestId": getattr(request.state, "request_id", "unknown"),
    }
