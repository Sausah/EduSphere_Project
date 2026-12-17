'use client';

import type { ApprovalRequestDTO, RagChunkDTO, TutorResponseDTO } from '@edusphere/shared';
import { useMutation } from '@tanstack/react-query';
import Link from 'next/link';
import { useState, type FormEvent } from 'react';
import { AppShell } from '@/components/AppShell';
import { apiFetch, ApiClientError } from '@/lib/api-client';

function AiAssistantContent() {
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState<RagChunkDTO[]>([]);
  const [tutorQuery, setTutorQuery] = useState('');
  const [threadId, setThreadId] = useState<string | null>(null);
  const [messages, setMessages] = useState<Array<{ role: 'user' | 'assistant'; text: string; citations?: TutorResponseDTO['citations'] }>>([]);
  const [proposalSummary, setProposalSummary] = useState('');
  const [proposalCreated, setProposalCreated] = useState<ApprovalRequestDTO | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const searchMutation = useMutation({
    mutationFn: () =>
      apiFetch<{ items: RagChunkDTO[] }>('/ai/rag/search', {
        method: 'POST',
        body: JSON.stringify({ query: searchQuery, limit: 5 }),
      }),
    onSuccess: (res) => {
      setErrorMsg(null);
      setSearchResults(res.items);
    },
    onError: (err) => setErrorMsg(err instanceof ApiClientError ? err.message : 'RAG search failed'),
  });

  const chatMutation = useMutation({
    mutationFn: (query: string) =>
      apiFetch<TutorResponseDTO>('/ai/tutor/chat', {
        method: 'POST',
        body: JSON.stringify({ query, threadId }),
      }),
    onSuccess: (res, query) => {
      setErrorMsg(null);
      setThreadId(res.threadId);
      setMessages((prev) => [
        ...prev,
        { role: 'user', text: query },
        { role: 'assistant', text: res.answer, citations: res.citations },
      ]);
      setTutorQuery('');
    },
    onError: (err) => setErrorMsg(err instanceof ApiClientError ? err.message : 'Tutor chat failed'),
  });

  const proposeMutation = useMutation({
    mutationFn: () =>
      apiFetch<{ approval: ApprovalRequestDTO }>('/ai/workflows/propose', {
        method: 'POST',
        body: JSON.stringify({
          workflowType: 'COURSE_OUTLINE_DRAFT',
          targetId: 'aaaa1111-1111-4111-8111-111111111111',
          summary: proposalSummary,
          proposedPayload: { suggestedTopic: proposalSummary },
        }),
      }),
    onSuccess: (res) => {
      setErrorMsg(null);
      setProposalSummary('');
      setProposalCreated(res.approval);
    },
    onError: (err) => setErrorMsg(err instanceof ApiClientError ? err.message : 'Proposal failed'),
  });

  const handleSearch = (e: FormEvent) => {
    e.preventDefault();
    if (!searchQuery.trim()) return;
    searchMutation.mutate();
  };

  const handleChat = (e: FormEvent) => {
    e.preventDefault();
    if (!tutorQuery.trim()) return;
    chatMutation.mutate(tutorQuery);
  };

  const handlePropose = (e: FormEvent) => {
    e.preventDefault();
    if (proposalSummary.trim().length < 5) return;
    proposeMutation.mutate();
  };

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">AI Learning Assistant &amp; RAG Search</h1>
        <p className="mt-1 text-sm text-slate-600">
          Semantic curriculum search powered by pgvector, stateful LangGraph tutoring with
          citations, and human-approved agent workflows.
        </p>
      </div>

      {errorMsg && (
        <div role="alert" className="rounded-lg bg-rose-50 p-3 text-sm text-rose-700">
          {errorMsg}
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-2">
        {/* RAG Course Search */}
        <section className="rounded-xl border border-slate-200 bg-white p-6 space-y-4">
          <h2 className="text-base font-bold text-slate-900">RAG Course Search</h2>
          <form onSubmit={handleSearch} className="flex gap-2">
            <input
              aria-label="Semantic course search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search concepts (e.g. idempotency, BullMQ, pgvector)..."
              className="flex-1 rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
            <button
              type="submit"
              disabled={searchMutation.isPending}
              className="rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-500"
            >
              Search
            </button>
          </form>

          <div className="space-y-3">
            {searchResults.map((chunk) => (
              <div key={chunk.chunk_id} className="rounded-lg border border-slate-100 bg-slate-50 p-3">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold text-indigo-700">{chunk.lesson_title}</span>
                  <span className="text-slate-500">Score: {chunk.score}</span>
                </div>
                <p className="mt-1 text-xs text-slate-700">{chunk.content}</p>
                <Link
                  href={`/learn/${chunk.course_id}`}
                  className="mt-2 inline-block text-xs font-semibold text-indigo-600 hover:underline"
                >
                  Open Course &rarr;
                </Link>
              </div>
            ))}
          </div>
        </section>

        {/* Stateful LangGraph Tutor */}
        <section className="rounded-xl border border-slate-200 bg-white p-6 space-y-4">
          <h2 className="text-base font-bold text-slate-900">Stateful AI Tutor</h2>
          <div className="max-h-72 space-y-3 overflow-y-auto rounded-lg border border-slate-100 bg-slate-50 p-4">
            {messages.length === 0 && (
              <p className="text-xs text-slate-500">
                Ask any question about your courses. Answers include verified lesson citations.
              </p>
            )}
            {messages.map((m, idx) => (
              <div
                key={idx}
                className={`rounded-lg p-3 text-sm ${
                  m.role === 'user'
                    ? 'ml-8 bg-indigo-600 text-white'
                    : 'mr-8 border border-slate-200 bg-white text-slate-800'
                }`}
              >
                <p>{m.text}</p>
                {m.citations && m.citations.length > 0 && (
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {m.citations.map((c, ci) => (
                      <span
                        key={ci}
                        className="rounded bg-indigo-50 px-2 py-0.5 text-[11px] font-medium text-indigo-700"
                      >
                        Citation: {c.lessonTitle}
                      </span>
                    ))}
                  </div>
                )}
              </div>
            ))}
          </div>
          <form onSubmit={handleChat} className="flex gap-2">
            <input
              aria-label="Ask AI Tutor"
              value={tutorQuery}
              onChange={(e) => setTutorQuery(e.target.value)}
              placeholder="Ask AI Tutor a question..."
              className="flex-1 rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
            <button
              type="submit"
              disabled={chatMutation.isPending}
              className="rounded-lg bg-slate-900 px-4 py-2 text-sm font-semibold text-white hover:bg-slate-800"
            >
              Ask
            </button>
          </form>
        </section>
      </div>

      {/* Propose HITL Action */}
      <section className="rounded-xl border border-slate-200 bg-white p-6 space-y-3">
        <h2 className="text-base font-bold text-slate-900">
          Propose Agentic Action (Human-in-the-Loop Gated)
        </h2>
        <p className="text-xs text-slate-600">
          Consequential AI proposals pause at a LangGraph interrupt checkpoint until approved by an
          authorized Course Author, Instructor, Assessor, or Admin.
        </p>
        <form onSubmit={handlePropose} className="flex flex-wrap gap-2">
          <input
            aria-label="Proposal summary"
            value={proposalSummary}
            onChange={(e) => setProposalSummary(e.target.value)}
            placeholder="e.g. Add Topic 3 on Saga Patterns to Distributed Systems"
            className="flex-1 rounded-lg border border-slate-300 px-3 py-2 text-sm"
          />
          <button
            type="submit"
            disabled={proposeMutation.isPending}
            className="rounded-lg bg-amber-600 px-4 py-2 text-sm font-semibold text-white hover:bg-amber-500"
          >
            Submit for Human Approval
          </button>
        </form>
        {proposalCreated && (
          <p className="text-xs font-semibold text-emerald-700">
            Proposal queued ({proposalCreated.status}) &mdash; Thread ID: {proposalCreated.threadId}
          </p>
        )}
      </section>
    </div>
  );
}

export default function AiAssistantPage() {
  return (
    <AppShell>
      <AiAssistantContent />
    </AppShell>
  );
}
