import hashlib
import math
import re
from typing import Protocol
import httpx
from pydantic import BaseModel
from app.core.config import Settings

EMBEDDING_DIM = 384


class LLMResponse(BaseModel):
    text: str
    provider: str
    model: str


class LLMProvider(Protocol):
    async def generate(self, prompt: str, system_prompt: str, context_text: str) -> LLMResponse: ...


class EmbeddingProvider(Protocol):
    async def embed(self, text: str) -> list[float]: ...


class DeterministicEmbeddingProvider:
    """Produces deterministic 384-d unit-normalized feature-hash embeddings for CI & local RAG."""

    async def embed(self, text: str) -> list[float]:
        vec = [0.0] * EMBEDDING_DIM
        tokens = re.findall(r"[a-z0-9]+", text.lower())
        if not tokens:
            vec[0] = 1.0
            return vec
        for idx, tok in enumerate(tokens):
            digest = hashlib.sha256(tok.encode("utf-8")).digest()
            bucket = int.from_bytes(digest[:2], "big") % EMBEDDING_DIM
            sign = 1.0 if (digest[2] & 1) == 0 else -1.0
            vec[bucket] += sign
            if idx + 1 < len(tokens):
                bigram = f"{tok}_{tokens[idx + 1]}"
                b_digest = hashlib.sha256(bigram.encode("utf-8")).digest()
                b_bucket = int.from_bytes(b_digest[:2], "big") % EMBEDDING_DIM
                vec[b_bucket] += 0.5
        norm = math.sqrt(sum(v * v for v in vec)) or 1.0
        return [v / norm for v in vec]


class DeterministicMockLLMProvider:
    """Deterministic provider for pytest, Supertest, and Playwright without external API keys."""

    async def generate(self, prompt: str, system_prompt: str, context_text: str) -> LLMResponse:
        snippet = context_text.strip().splitlines()[0][:220] if context_text.strip() else "No matching curriculum context found."
        answer = (
            f"[EduSphere AI Tutor] Based on the course materials: {snippet} "
            f"(Responding to: {prompt.strip()[:120]})"
        )
        return LLMResponse(text=answer, provider="mock", model="edusphere-deterministic-v1")


class OpenAILLMProvider:
    def __init__(self, api_key: str, model: str = "gpt-4o-mini"):
        self.api_key = api_key
        self.model = model

    async def generate(self, prompt: str, system_prompt: str, context_text: str) -> LLMResponse:
        if not self.api_key:
            return await DeterministicMockLLMProvider().generate(prompt, system_prompt, context_text)
        async with httpx.AsyncClient(timeout=20.0) as client:
            res = await client.post(
                "https://api.openai.com/v1/chat/completions",
                headers={"Authorization": f"Bearer {self.api_key}"},
                json={
                    "model": self.model,
                    "messages": [
                        {"role": "system", "content": system_prompt},
                        {"role": "user", "content": f"Context:\n{context_text}\n\nQuestion:\n{prompt}"},
                    ],
                    "temperature": 0.2,
                },
            )
            res.raise_for_status()
            data = res.json()
            return LLMResponse(
                text=data["choices"][0]["message"]["content"],
                provider="openai",
                model=self.model,
            )


class GeminiLLMProvider:
    def __init__(self, api_key: str, model: str = "gemini-2.0-flash"):
        self.api_key = api_key
        self.model = model

    async def generate(self, prompt: str, system_prompt: str, context_text: str) -> LLMResponse:
        if not self.api_key:
            return await DeterministicMockLLMProvider().generate(prompt, system_prompt, context_text)
        url = f"https://generativelanguage.googleapis.com/v1beta/models/{self.model}:generateContent?key={self.api_key}"
        async with httpx.AsyncClient(timeout=20.0) as client:
            res = await client.post(
                url,
                json={
                    "contents": [
                        {
                            "parts": [
                                {"text": f"{system_prompt}\n\nContext:\n{context_text}\n\nQuestion:\n{prompt}"}
                            ]
                        }
                    ]
                },
            )
            res.raise_for_status()
            data = res.json()
            text = data["candidates"][0]["content"]["parts"][0]["text"]
            return LLMResponse(text=text, provider="gemini", model=self.model)


def get_llm_provider(settings: Settings) -> LLMProvider:
    mode = settings.llm_provider.lower()
    if mode == "openai" and settings.openai_api_key:
        return OpenAILLMProvider(settings.openai_api_key)
    if mode == "gemini" and settings.gemini_api_key:
        return GeminiLLMProvider(settings.gemini_api_key)
    return DeterministicMockLLMProvider()


def get_embedding_provider(_settings: Settings) -> EmbeddingProvider:
    return DeterministicEmbeddingProvider()
