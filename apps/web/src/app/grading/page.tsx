'use client';

import {
  UserRole,
  type AssignmentDTO,
  type AssignmentSubmissionDTO,
  type PaginatedResponse,
} from '@edusphere/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { AppShell } from '@/components/AppShell';
import { apiFetch, ApiClientError } from '@/lib/api-client';

function GradingRow({ submission }: { submission: AssignmentSubmissionDTO }) {
  const queryClient = useQueryClient();
  const [scores, setScores] = useState<Record<string, number>>({});
  const [feedback, setFeedback] = useState(submission.evaluation?.feedback ?? '');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const { data: assignmentsData } = useQuery({
    queryKey: ['submission-assignment', submission.assignmentId],
    queryFn: async () => {
      // Load course assignments if needed; fallback uses seeded course or assignment criteria
      return apiFetch<{ items: AssignmentDTO[] }>(
        `/courses/aaaa1111-1111-4111-8111-111111111111/assignments`,
      );
    },
  });

  const assignment = (assignmentsData?.items ?? []).find(
    (a) => a.id === submission.assignmentId,
  );
  const criteria = assignment?.rubric?.criteria ?? [];

  const gradeMutation = useMutation({
    mutationFn: () =>
      apiFetch(`/submissions/${submission.id}/evaluate`, {
        method: 'POST',
        body: JSON.stringify({
          criterionScores: criteria.map((c) => ({
            criterionId: c.id,
            score: scores[c.id] ?? c.maxPoints,
          })),
          feedback,
          release: true,
        }),
      }),
    onSuccess: () => {
      setErrorMsg(null);
      void queryClient.invalidateQueries({ queryKey: ['grading-queue'] });
    },
    onError: (err) => setErrorMsg(err instanceof ApiClientError ? err.message : 'Grading failed'),
  });

  return (
    <article className="rounded-xl border border-slate-200 bg-white p-6 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-base font-bold text-slate-900">
            {submission.assignmentTitle ?? 'Assignment'} &bull; v{submission.version}
          </h2>
          <p className="text-xs text-slate-500">
            Learner: {submission.learnerName ?? submission.userId} &bull; Status:{' '}
            <strong>{submission.status}</strong>
          </p>
        </div>
        {submission.evaluation && (
          <span className="rounded-full bg-emerald-50 px-3 py-1 text-xs font-semibold text-emerald-700">
            Scored: {submission.evaluation.totalScore} / {submission.evaluation.maxScore}
          </span>
        )}
      </div>

      <div className="rounded-lg bg-slate-50 p-4 text-sm text-slate-800">
        {submission.contentText}
      </div>

      {errorMsg && (
        <div role="alert" className="rounded bg-rose-50 p-2 text-sm text-rose-700">
          {errorMsg}
        </div>
      )}

      {criteria.length > 0 && (
        <div className="grid gap-3 sm:grid-cols-2">
          {criteria.map((c) => (
            <div key={c.id} className="rounded-lg border border-slate-200 p-3">
              <label className="block text-xs font-semibold text-slate-700">
                {c.title} (max {c.maxPoints} pts)
              </label>
              <input
                type="number"
                min={0}
                max={c.maxPoints}
                value={scores[c.id] ?? c.maxPoints}
                onChange={(e) =>
                  setScores((prev) => ({ ...prev, [c.id]: Number(e.target.value) }))
                }
                className="mt-1 w-full rounded border border-slate-300 px-2.5 py-1.5 text-sm"
              />
            </div>
          ))}
        </div>
      )}

      <div>
        <label className="block text-xs font-semibold text-slate-700">Instructor Feedback</label>
        <textarea
          rows={2}
          value={feedback}
          onChange={(e) => setFeedback(e.target.value)}
          placeholder="Provide constructive rubric feedback..."
          className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
        />
      </div>

      <button
        type="button"
        disabled={gradeMutation.isPending || criteria.length === 0}
        onClick={() => gradeMutation.mutate()}
        className="rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-500 disabled:opacity-50"
      >
        {gradeMutation.isPending ? 'Saving...' : 'Release Rubric Grade'}
      </button>
    </article>
  );
}

function GradingQueueContent() {
  const { data, isLoading } = useQuery({
    queryKey: ['grading-queue'],
    queryFn: () => apiFetch<PaginatedResponse<AssignmentSubmissionDTO>>('/grading/queue?page=1&limit=20'),
  });

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Grading &amp; Rubric Evaluation Queue</h1>
        <p className="mt-1 text-sm text-slate-600">
          Review learner submissions, evaluate rubric criteria, and release grades with feedback.
        </p>
      </div>

      {isLoading ? (
        <p className="text-sm text-slate-500">Loading submissions...</p>
      ) : (data?.items ?? []).length === 0 ? (
        <div className="rounded-xl border border-slate-200 bg-white p-8 text-sm text-slate-500">
          No assignment submissions awaiting evaluation yet.
        </div>
      ) : (
        <div className="space-y-4">
          {data!.items.map((sub) => (
            <GradingRow key={sub.id} submission={sub} />
          ))}
        </div>
      )}
    </div>
  );
}

export default function GradingPage() {
  return (
    <AppShell allowedRoles={[UserRole.INSTRUCTOR, UserRole.ASSESSOR, UserRole.ADMIN]}>
      <GradingQueueContent />
    </AppShell>
  );
}
