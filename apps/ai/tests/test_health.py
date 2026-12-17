import pytest
from httpx import ASGITransport, AsyncClient
from app.main import create_app


@pytest.mark.asyncio
async def test_healthz():
    app = create_app()
    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as client:
        res = await client.get("/healthz", headers={"X-Request-Id": "ai-req-1"})
    assert res.status_code == 200
    assert res.headers["x-request-id"] == "ai-req-1"
    data = res.json()
    assert data["status"] == "ok"
    assert data["service"] == "edusphere-ai"


@pytest.mark.asyncio
async def test_readyz_healthy_and_degraded():
    app = create_app()

    async def ok_probe() -> bool:
        return True

    app.state.db_probe = ok_probe
    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as client:
        ok_res = await client.get("/readyz")
    assert ok_res.status_code == 200
    assert ok_res.json()["status"] == "ready"

    async def fail_probe() -> bool:
        return False

    app.state.db_probe = fail_probe
    async with AsyncClient(transport=transport, base_url="http://test") as client:
        fail_res = await client.get("/readyz")
    assert fail_res.status_code == 503
    assert fail_res.json()["status"] == "degraded"
