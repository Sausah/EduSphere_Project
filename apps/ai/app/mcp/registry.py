from typing import Any
from fastapi import HTTPException, status
from pydantic import BaseModel
from app.core.auth import ServiceUserContext


class McpToolAnnotations(BaseModel):
    readOnlyHint: bool
    destructiveHint: bool
    requiresHumanApproval: bool
    allowedRoles: list[str]


class McpToolDefinition(BaseModel):
    name: str
    description: str
    inputSchema: dict[str, Any]
    annotations: McpToolAnnotations


MCP_TOOLS: list[McpToolDefinition] = [
    McpToolDefinition(
        name="search_course_catalog",
        description="Search published EduSphere course lessons via hybrid pgvector RAG.",
        inputSchema={
            "type": "object",
            "properties": {
                "query": {"type": "string"},
                "course_id": {"type": "string"},
                "limit": {"type": "integer", "default": 5},
            },
            "required": ["query"],
        },
        annotations=McpToolAnnotations(
            readOnlyHint=True,
            destructiveHint=False,
            requiresHumanApproval=False,
            allowedRoles=["LEARNER", "INSTRUCTOR", "COURSE_AUTHOR", "ASSESSOR", "ADMIN"],
        ),
    ),
    McpToolDefinition(
        name="get_analytics_summary",
        description="Read-only cohort & course completion summary tool for instructors/admins.",
        inputSchema={
            "type": "object",
            "properties": {"course_id": {"type": "string"}},
        },
        annotations=McpToolAnnotations(
            readOnlyHint=True,
            destructiveHint=False,
            requiresHumanApproval=False,
            allowedRoles=["INSTRUCTOR", "ADMIN"],
        ),
    ),
    McpToolDefinition(
        name="propose_grade_feedback",
        description="Draft rubric feedback proposal requiring human Instructor/Assessor approval.",
        inputSchema={
            "type": "object",
            "properties": {
                "submission_id": {"type": "string"},
                "suggested_score": {"type": "integer"},
                "draft_feedback": {"type": "string"},
            },
            "required": ["submission_id", "suggested_score", "draft_feedback"],
        },
        annotations=McpToolAnnotations(
            readOnlyHint=False,
            destructiveHint=False,
            requiresHumanApproval=True,
            allowedRoles=["INSTRUCTOR", "ASSESSOR", "ADMIN"],
        ),
    ),
    McpToolDefinition(
        name="propose_course_outline",
        description="Draft new course module outline requiring Course Author/Admin approval.",
        inputSchema={
            "type": "object",
            "properties": {
                "course_id": {"type": "string"},
                "topic_title": {"type": "string"},
            },
            "required": ["course_id", "topic_title"],
        },
        annotations=McpToolAnnotations(
            readOnlyHint=False,
            destructiveHint=False,
            requiresHumanApproval=True,
            allowedRoles=["COURSE_AUTHOR", "ADMIN"],
        ),
    ),
]


class McpToolExecutor:
    def __init__(self, rag_store: Any):
        self.rag_store = rag_store
        self.tool_map = {t.name: t for t in MCP_TOOLS}

    def list_tools(self, role: str) -> list[McpToolDefinition]:
        return [t for t in MCP_TOOLS if role in t.annotations.allowedRoles]

    async def call_tool(
        self,
        name: str,
        arguments: dict[str, Any],
        user: ServiceUserContext,
    ) -> dict[str, Any]:
        tool = self.tool_map.get(name)
        if not tool:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail=f"Unknown MCP tool: {name}",
            )
        if user.role not in tool.annotations.allowedRoles:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail=f"Role {user.role} is not permitted to invoke MCP tool {name}",
            )

        if name == "search_course_catalog":
            query = str(arguments.get("query", "")).strip()
            if not query:
                raise HTTPException(status_code=400, detail="query is required")
            chunks = await self.rag_store.search(
                query=query,
                course_id=arguments.get("course_id"),
                limit=int(arguments.get("limit", 5)),
            )
            return {
                "tool": name,
                "readOnly": True,
                "results": [c.model_dump() for c in chunks],
            }

        if name == "get_analytics_summary":
            return {
                "tool": name,
                "readOnly": True,
                "summary": {
                    "scopedCourseId": arguments.get("course_id", "all"),
                    "requestedBy": user.user_id,
                    "note": "Read-only analytics access verified via MCP RBAC policy.",
                },
            }

        # Consequential tools never execute directly without HITL approval
        return {
            "tool": name,
            "requiresHumanApproval": True,
            "status": "PENDING_APPROVAL",
            "proposedArguments": arguments,
        }
