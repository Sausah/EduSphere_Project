import pytest
from httpx import ASGITransport, AsyncClient
from app.core.config import get_settings
from app.main import create_app


def internal_headers(role: str = "LEARNER", user_id: str = "u-1") -> dict[str, str]:
    secret = get_settings().internal_service_secret
    return {
        "X-Internal-Secret": secret,
        "X-User-Id": user_id,
        "X-User-Role": role,
    }


@pytest.mark.asyncio
async def test_internal_auth_required_for_ai_endpoints():
    app = create_app()
    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as client:
        unauth = await client.post("/v1/rag/search", json={"query": "idempotency"})
        assert unauth.status_code == 401

        missing_role = await client.post(
            "/v1/rag/search",
            json={"query": "idempotency"},
            headers={"X-Internal-Secret": get_settings().internal_service_secret},
        )
        assert missing_role.status_code == 403


@pytest.mark.asyncio
async def test_rag_ingest_and_hybrid_search_returns_citations():
    app = create_app()
    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as client:
        ingest = await client.post(
            "/v1/rag/ingest",
            headers=internal_headers("COURSE_AUTHOR", "author-1"),
            json={
                "courseId": "course-xyz",
                "courseTitle": "Zero Trust Systems",
                "lessons": [
                    {
                        "course_id": "course-xyz",
                        "topic_id": "topic-1",
                        "lesson_id": "lesson-zt",
                        "title": "Argon2id Password Hardening",
                        "content": "Argon2id provides memory-hard resistance against GPU brute force attacks.",
                    }
                ],
            },
        )
        assert ingest.status_code == 200
        assert ingest.json()["chunksIndexed"] >= 1

        search = await client.post(
            "/v1/rag/search",
            headers=internal_headers("LEARNER", "learner-1"),
            json={"query": "Argon2id password hardening", "limit": 3},
        )
        assert search.status_code == 200
        items = search.json()["items"]
        assert len(items) >= 1
        assert items[0]["lesson_id"] == "lesson-zt"


@pytest.mark.asyncio
async def test_langgraph_tutor_and_hitl_interrupt_resume():
    app = create_app()
    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as client:
        tutor = await client.post(
            "/v1/agents/tutor/chat",
            headers=internal_headers("LEARNER", "learner-1"),
            json={"query": "How does idempotency work?"},
        )
        assert tutor.status_code == 200
        t_body = tutor.json()
        assert "EduSphere AI Tutor" in t_body["answer"]
        assert len(t_body["citations"]) >= 1
        assert t_body["provider"] == "mock"

        # Start HITL LangGraph workflow -> pauses at interrupt
        run_res = await client.post(
            "/v1/agents/workflow/run",
            headers=internal_headers("INSTRUCTOR", "inst-1"),
            json={
                "workflowType": "GRADE_FEEDBACK_DRAFT",
                "targetId": "sub-123",
                "summary": "Release rubric score 92/100",
                "proposedPayload": {"score": 92},
            },
        )
        assert run_res.status_code == 200
        run_data = run_res.json()
        assert run_data["status"] == "PENDING_APPROVAL"
        assert run_data["interrupt"]["targetId"] == "sub-123"
        thread_id = run_data["threadId"]

        # Resume checkpoint with human approval
        resume_res = await client.post(
            f"/v1/agents/workflow/{thread_id}/resume",
            headers=internal_headers("INSTRUCTOR", "inst-1"),
            json={"approved": True, "note": "Verified rubric totals"},
        )
        assert resume_res.status_code == 200
        r_data = resume_res.json()
        assert r_data["status"] == "APPROVED"
        assert r_data["decision"]["approved"] is True


@pytest.mark.asyncio
async def test_mcp_tools_enforce_backend_rbac():
    app = create_app()
    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as client:
        learner_tools = await client.get(
            "/v1/mcp/tools",
            headers=internal_headers("LEARNER", "learner-1"),
        )
        assert learner_tools.status_code == 200
        names = [t["name"] for t in learner_tools.json()["tools"]]
        assert "search_course_catalog" in names
        assert "get_analytics_summary" not in names

        forbidden_call = await client.post(
            "/v1/mcp/tools/call",
            headers=internal_headers("LEARNER", "learner-1"),
            json={"name": "get_analytics_summary", "arguments": {}},
        )
        assert forbidden_call.status_code == 403

        instructor_call = await client.post(
            "/v1/mcp/tools/call",
            headers=internal_headers("INSTRUCTOR", "inst-1"),
            json={"name": "get_analytics_summary", "arguments": {}},
        )
        assert instructor_call.status_code == 200
        assert instructor_call.json()["readOnly"] is True
