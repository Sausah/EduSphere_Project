import uuid
from typing import Any
from fastapi import APIRouter, Depends, Request
from pydantic import BaseModel, Field
from app.core.auth import ServiceUserContext, verify_internal_service
from app.graphs.workflows import resume_hitl_graph

router = APIRouter(prefix="/v1/agents", tags=["agents"])


class TutorChatRequest(BaseModel):
    query: str = Field(min_length=1, max_length=1000)
    course_id: str | None = Field(default=None, alias="courseId")
    thread_id: str | None = Field(default=None, alias="threadId")

    model_config = {"populate_by_name": True}


class WorkflowRunRequest(BaseModel):
    workflow_type: str = Field(alias="workflowType")
    target_id: str = Field(alias="targetId")
    summary: str = ""
    proposed_payload: dict[str, Any] = Field(default_factory=dict, alias="proposedPayload")
    thread_id: str | None = Field(default=None, alias="threadId")

    model_config = {"populate_by_name": True}


class WorkflowResumeRequest(BaseModel):
    approved: bool
    note: str = ""


@router.post("/tutor/chat")
async def tutor_chat(
    payload: TutorChatRequest,
    request: Request,
    user: ServiceUserContext = Depends(verify_internal_service),
) -> dict:
    thread_id = payload.thread_id or str(uuid.uuid4())
    graph = request.app.state.tutor_graph
    result = await graph.ainvoke(
        {
            "query": payload.query,
            "course_id": payload.course_id,
            "user_id": user.user_id,
        },
        config={"configurable": {"thread_id": thread_id}},
    )
    return {
        "threadId": thread_id,
        "answer": result.get("answer", ""),
        "citations": result.get("citations", []),
        "provider": result.get("provider", "mock"),
        "model": result.get("model", "edusphere-deterministic-v1"),
    }


@router.post("/workflow/run")
async def run_hitl_workflow(
    payload: WorkflowRunRequest,
    request: Request,
    user: ServiceUserContext = Depends(verify_internal_service),
) -> dict:
    thread_id = payload.thread_id or str(uuid.uuid4())
    graph = request.app.state.hitl_graph
    result = await graph.ainvoke(
        {
            "workflow_type": payload.workflow_type,
            "requested_by": user.user_id,
            "target_id": payload.target_id,
            "summary": payload.summary,
            "proposed_payload": payload.proposed_payload,
        },
        config={"configurable": {"thread_id": thread_id}},
    )
    interrupts = result.get("__interrupt__", [])
    return {
        "threadId": thread_id,
        "status": result.get("status", "PENDING_APPROVAL"),
        "summary": result.get("summary", ""),
        "interrupt": interrupts[0].value if interrupts else None,
    }


@router.post("/workflow/{thread_id}/resume")
async def resume_workflow(
    thread_id: str,
    payload: WorkflowResumeRequest,
    request: Request,
    user: ServiceUserContext = Depends(verify_internal_service),
) -> dict:
    graph = request.app.state.hitl_graph
    result = await resume_hitl_graph(
        graph,
        thread_id,
        {
            "approved": payload.approved,
            "reviewer_id": user.user_id,
            "reviewer_role": user.role,
            "note": payload.note,
        },
    )
    return {
        "threadId": thread_id,
        "status": result.get("status"),
        "resultMessage": result.get("result_message"),
        "decision": result.get("decision"),
    }
