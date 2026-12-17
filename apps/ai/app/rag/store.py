import json
import math
import uuid
from typing import Any
import psycopg
from pydantic import BaseModel
from app.core.config import Settings
from app.llm.provider import DeterministicEmbeddingProvider, EmbeddingProvider
from app.rag.chunker import chunk_markdown


class LessonIngestItem(BaseModel):
    course_id: str
    topic_id: str | None = None
    lesson_id: str | None = None
    title: str
    content: str


class RetrievedChunk(BaseModel):
    chunk_id: str
    course_id: str
    topic_id: str | None = None
    lesson_id: str | None = None
    lesson_title: str
    content: str
    score: float


def cosine_similarity(a: list[float], b: list[float]) -> float:
    dot = sum(x * y for x, y in zip(a, b))
    na = math.sqrt(sum(x * x for x in a)) or 1.0
    nb = math.sqrt(sum(y * y for y in b)) or 1.0
    return dot / (na * nb)


class MemoryRagStore:
    def __init__(self, embedder: EmbeddingProvider):
        self.embedder = embedder
        self.chunks: list[dict[str, Any]] = []
        self._seeded = False

    async def ensure_seeded(self) -> None:
        if self._seeded:
            return
        self._seeded = True
        seed_lessons = [
            LessonIngestItem(
                course_id="aaaa1111-1111-4111-8111-111111111111",
                topic_id="10000001-1111-4111-8111-111111111111",
                lesson_id="20000001-1111-4111-8111-111111111111",
                title="Designing Idempotent HTTP APIs",
                content=(
                    "Idempotency ensures that retrying a state-changing request with the same "
                    "Idempotency-Key produces the exact same side effects once inside a database transaction."
                ),
            ),
            LessonIngestItem(
                course_id="aaaa1111-1111-4111-8111-111111111111",
                topic_id="10000002-2222-4222-8222-222222222222",
                lesson_id="20000003-3333-4333-8333-333333333333",
                title="BullMQ Worker Patterns & Retry Backoff",
                content=(
                    "Background workers with Redis and BullMQ decouple certificate generation, "
                    "notifications, and vector indexing from HTTP request latency."
                ),
            ),
            LessonIngestItem(
                course_id="bbbb2222-2222-4222-8222-222222222222",
                topic_id="10000003-3333-4333-8333-333333333333",
                lesson_id="20000004-4444-4444-8444-444444444444",
                title="Chunking, Embeddings & pgvector HNSW Indexes",
                content=(
                    "Splitting curriculum lessons into overlapping chunks and indexing 384-dimensional "
                    "embeddings with pgvector vector_cosine_ops enables grounded RAG citations."
                ),
            ),
        ]
        await self.ingest_lessons(seed_lessons)

    async def ingest_lessons(self, lessons: list[LessonIngestItem]) -> int:
        count = 0
        for lesson in lessons:
            self.chunks = [c for c in self.chunks if c["lesson_id"] != lesson.lesson_id]
            parts = chunk_markdown(f"{lesson.title}\n{lesson.content}")
            for idx, part in enumerate(parts):
                emb = await self.embedder.embed(part)
                self.chunks.append(
                    {
                        "id": str(uuid.uuid4()),
                        "course_id": lesson.course_id,
                        "topic_id": lesson.topic_id,
                        "lesson_id": lesson.lesson_id,
                        "lesson_title": lesson.title,
                        "chunk_index": idx,
                        "content": part,
                        "embedding": emb,
                    }
                )
                count += 1
        return count

    async def search(
        self,
        query: str,
        course_id: str | None = None,
        limit: int = 5,
    ) -> list[RetrievedChunk]:
        await self.ensure_seeded()
        q_emb = await self.embedder.embed(query)
        q_terms = set(query.lower().split())

        scored: list[RetrievedChunk] = []
        for c in self.chunks:
            if course_id and c["course_id"] != course_id:
                continue
            vec_score = cosine_similarity(q_emb, c["embedding"])
            text_lower = c["content"].lower()
            keyword_hits = sum(1 for t in q_terms if t in text_lower)
            hybrid_score = round(min(1.0, max(0.0, vec_score + 0.1 * keyword_hits)), 4)
            scored.append(
                RetrievedChunk(
                    chunk_id=c["id"],
                    course_id=c["course_id"],
                    topic_id=c["topic_id"],
                    lesson_id=c["lesson_id"],
                    lesson_title=c["lesson_title"],
                    content=c["content"],
                    score=hybrid_score,
                )
            )
        scored.sort(key=lambda x: x.score, reverse=True)
        return scored[:limit]


class PgVectorRagStore:
    def __init__(self, dsn: str, embedder: EmbeddingProvider):
        self.dsn = dsn.split("?")[0]
        self.embedder = embedder

    async def ingest_lessons(self, lessons: list[LessonIngestItem]) -> int:
        count = 0
        async with await psycopg.AsyncConnection.connect(self.dsn) as conn:
            async with conn.cursor() as cur:
                for lesson in lessons:
                    if lesson.lesson_id:
                        await cur.execute(
                            'DELETE FROM "CourseChunk" WHERE "lessonId" = %s',
                            (lesson.lesson_id,),
                        )
                    parts = chunk_markdown(f"{lesson.title}\n{lesson.content}")
                    for idx, part in enumerate(parts):
                        emb = await self.embedder.embed(part)
                        vec_literal = "[" + ",".join(f"{v:.6f}" for v in emb) + "]"
                        await cur.execute(
                            '''
                            INSERT INTO "CourseChunk"
                              ("id", "courseId", "topicId", "lessonId", "chunkIndex", "content", "embedding", "metadataJson")
                            VALUES (%s, %s, %s, %s, %s, %s, %s::vector, %s::jsonb)
                            ''',
                            (
                                str(uuid.uuid4()),
                                lesson.course_id,
                                lesson.topic_id,
                                lesson.lesson_id,
                                idx,
                                part,
                                vec_literal,
                                json.dumps({"lessonTitle": lesson.title}),
                            ),
                        )
                        count += 1
            await conn.commit()
        return count

    async def search(
        self,
        query: str,
        course_id: str | None = None,
        limit: int = 5,
    ) -> list[RetrievedChunk]:
        q_emb = await self.embedder.embed(query)
        vec_literal = "[" + ",".join(f"{v:.6f}" for v in q_emb) + "]"
        async with await psycopg.AsyncConnection.connect(self.dsn) as conn:
            async with conn.cursor() as cur:
                if course_id:
                    await cur.execute(
                        '''
                        SELECT c."id", c."courseId", c."topicId", c."lessonId",
                               COALESCE(c."metadataJson"->>'lessonTitle', 'Lesson'),
                               c."content",
                               (1 - (c."embedding" <=> %s::vector)) AS score
                        FROM "CourseChunk" c
                        JOIN "Course" crs ON crs."id" = c."courseId"
                        WHERE c."courseId" = %s AND crs."status" = 'PUBLISHED'
                        ORDER BY c."embedding" <=> %s::vector ASC
                        LIMIT %s
                        ''',
                        (vec_literal, course_id, vec_literal, limit),
                    )
                else:
                    await cur.execute(
                        '''
                        SELECT c."id", c."courseId", c."topicId", c."lessonId",
                               COALESCE(c."metadataJson"->>'lessonTitle', 'Lesson'),
                               c."content",
                               (1 - (c."embedding" <=> %s::vector)) AS score
                        FROM "CourseChunk" c
                        JOIN "Course" crs ON crs."id" = c."courseId"
                        WHERE crs."status" = 'PUBLISHED'
                        ORDER BY c."embedding" <=> %s::vector ASC
                        LIMIT %s
                        ''',
                        (vec_literal, vec_literal, limit),
                    )
                rows = await cur.fetchall()
        return [
            RetrievedChunk(
                chunk_id=str(r[0]),
                course_id=str(r[1]),
                topic_id=str(r[2]) if r[2] else None,
                lesson_id=str(r[3]) if r[3] else None,
                lesson_title=str(r[4]),
                content=str(r[5]),
                score=round(float(r[6]), 4),
            )
            for r in rows
        ]


def create_rag_store(settings: Settings, embedder: EmbeddingProvider | None = None):
    emb = embedder or DeterministicEmbeddingProvider()
    if settings.ai_store_mode == "postgres":
        return PgVectorRagStore(settings.database_url, emb)
    return MemoryRagStore(emb)
