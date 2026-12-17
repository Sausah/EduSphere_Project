from typing import Any
from fastapi import APIRouter, Depends, Request
from pydantic import BaseModel
from app.core.auth import ServiceUserContext, verify_internal_service

router = APIRouter(prefix="/v1/mcp", tags=["mcp"])


class McpCallRequest(BaseModel):
    name: str
    arguments: dict[str, Any] = {}


@router.get("/tools")
async def list_mcp_tools(
    request: Request,
    user: ServiceUserContext = Depends(verify_internal_service),
) -> dict:
    executor = request.app.state.mcp_executor
    tools = executor.list_tools(user.role)
    return {"tools": [t.model_dump() for t in tools]}


@router.post("/tools/call")
async def call_mcp_tool(
    payload: McpCallRequest,
    request: Request,
    user: ServiceUserContext = Depends(verify_internal_service),
) -> dict:
    executor = request.app.state.mcp_executor
    return await executor.call_tool(payload.name, payload.arguments, user)
