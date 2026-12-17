from typing import Any, TypedDict
from langgraph.checkpoint.memory import MemorySaver
from langgraph.graph import END, START, StateGraph
from langgraph.types import Command, interrupt


class TutorState(TypedDict, total=False):
    query: str
    course_id: str | None
    user_id: str
    retrieved_chunks: list[dict[str, Any]]
    answer: str
    citations: list[dict[str, Any]]
    provider: str
    model: str


class HitlWorkflowState(TypedDict, total=False):
    workflow_type: str
    requested_by: str
    target_id: str
    summary: str
    proposed_payload: dict[str, Any]
    status: str
    decision: dict[str, Any]
    result_message: str


def build_tutor_graph(rag_store: Any, llm_provider: Any):
    async def retrieve_context(state: TutorState) -> TutorState:
        chunks = await rag_store.search(
            query=state["query"],
            course_id=state.get("course_id"),
            limit=4,
        )
        return {"retrieved_chunks": [c.model_dump() for c in chunks]}

    async def synthesize_answer(state: TutorState) -> TutorState:
        chunks = state.get("retrieved_chunks", [])
        context_text = "\n\n".join(
            f"[{c['lesson_title']}] {c['content']}" for c in chunks
        )
        resp = await llm_provider.generate(
            prompt=state["query"],
            system_prompt=(
                "You are EduSphere AI Tutor. Answer strictly using the provided course citations."
            ),
            context_text=context_text,
        )
        citations = [
            {
                "courseId": c["course_id"],
                "lessonId": c["lesson_id"],
                "lessonTitle": c["lesson_title"],
                "score": c["score"],
            }
            for c in chunks
        ]
        return {
            "answer": resp.text,
            "citations": citations,
            "provider": resp.provider,
            "model": resp.model,
        }

    builder = StateGraph(TutorState)
    builder.add_node("retrieve_context", retrieve_context)
    builder.add_node("synthesize_answer", synthesize_answer)
    builder.add_edge(START, "retrieve_context")
    builder.add_edge("retrieve_context", "synthesize_answer")
    builder.add_edge("synthesize_answer", END)
    return builder.compile(checkpointer=MemorySaver())


def build_hitl_workflow_graph():
    def prepare_proposal(state: HitlWorkflowState) -> HitlWorkflowState:
        return {
            "status": "PENDING_APPROVAL",
            "summary": state.get("summary")
            or f"AI proposal for {state.get('workflow_type')} on {state.get('target_id')}",
        }

    def human_approval_gate(state: HitlWorkflowState) -> HitlWorkflowState:
        decision = interrupt(
            {
                "workflowType": state["workflow_type"],
                "targetId": state["target_id"],
                "summary": state["summary"],
                "proposedPayload": state["proposed_payload"],
            }
        )
        approved = bool(decision.get("approved")) if isinstance(decision, dict) else False
        return {
            "decision": decision if isinstance(decision, dict) else {"approved": False},
            "status": "APPROVED" if approved else "REJECTED",
            "result_message": (
                "Consequential action approved and executed."
                if approved
                else "Consequential action rejected by human reviewer."
            ),
        }

    builder = StateGraph(HitlWorkflowState)
    builder.add_node("prepare_proposal", prepare_proposal)
    builder.add_node("human_approval_gate", human_approval_gate)
    builder.add_edge(START, "prepare_proposal")
    builder.add_edge("prepare_proposal", "human_approval_gate")
    builder.add_edge("human_approval_gate", END)
    return builder.compile(checkpointer=MemorySaver())


async def resume_hitl_graph(graph: Any, thread_id: str, decision: dict[str, Any]) -> dict[str, Any]:
    config = {"configurable": {"thread_id": thread_id}}
    result = await graph.ainvoke(Command(resume=decision), config=config)
    return dict(result)
