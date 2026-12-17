from fastapi import APIRouter, Depends, HTTPException, Request, status
from pydantic import BaseModel, Field
from app.core.auth import ServiceUserContext, verify_internal_service
from app.rag.store import LessonIngestItem

router = APIRouter(prefix="/v1/rag", tags=["rag"])


class IngestRequest(BaseModel):
    course_id: str = Field(alias="courseId")
    course_title: str = Field(alias="courseTitle", default="")
    lessons: list[LessonIngestItem]

    model_config = {"populate_by_name": True}


class RagSearchRequest(BaseModel):
    query: str = Field(min_length=1, max_length=500)
    course_id: str | None = Field(default=None, alias="courseId")
    limit: int = Field(default=5, ge=1, le=20)

    model_config = {"populate_by_name": True}


@router.post("/ingest")
async def ingest_course(
    payload: IngestRequest,
    request: Request,
    user: ServiceUserContext = Depends(verify_internal_service),
) -> dict:
    if user.role not in {"COURSE_AUTHOR", "ADMIN"}:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Only Course Authors or Admins may trigger RAG ingestion",
        )
    rag_store = request.app.state.rag_store
    chunks_indexed = await rag_store.ingest_lessons(payload.lessons)
    return {"ok": True, "courseId": payload.course_id, "chunksIndexed": chunks_indexed}


@router.post("/search")
async def search_rag(
    payload: RagSearchRequest,
    request: Request,
    _user: ServiceUserContext = Depends(verify_internal_service),
) -> dict:
    rag_store = request.app.state.rag_store
    results = await rag_store.search(
        query=payload.query,
        course_id=payload.course_id,
        limit=payload.limit,
    )
    return {"items": [r.model_dump() for r in results]}
