import uuid
from fastapi import FastAPI, Request
from app.api.agents import router as agents_router
from app.api.health import router as health_router
from app.api.mcp import router as mcp_router
from app.api.rag import router as rag_router
from app.core.config import get_settings
from app.graphs.workflows import build_hitl_workflow_graph, build_tutor_graph
from app.llm.provider import get_embedding_provider, get_llm_provider
from app.mcp.registry import McpToolExecutor
from app.rag.store import create_rag_store


def create_app() -> FastAPI:
    settings = get_settings()
    app = FastAPI(
        title="EduSphere AI Service",
        version="0.1.0",
    )

    embedder = get_embedding_provider(settings)
    llm_provider = get_llm_provider(settings)
    rag_store = create_rag_store(settings, embedder)
    app.state.rag_store = rag_store
    app.state.llm_provider = llm_provider
    app.state.mcp_executor = McpToolExecutor(rag_store)
    app.state.tutor_graph = build_tutor_graph(rag_store, llm_provider)
    app.state.hitl_graph = build_hitl_workflow_graph()

    @app.middleware("http")
    async def request_id_middleware(request: Request, call_next):
        request_id = request.headers.get("x-request-id") or str(uuid.uuid4())
        request.state.request_id = request_id
        response = await call_next(request)
        response.headers["X-Request-Id"] = request_id
        return response

    app.include_router(health_router)
    app.include_router(rag_router)
    app.include_router(mcp_router)
    app.include_router(agents_router)
    return app


app = create_app()
