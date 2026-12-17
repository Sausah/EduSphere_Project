'use client';

import { UserRole, type ApprovalRequestDTO } from '@edusphere/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { AppShell } from '@/components/AppShell';
import { apiFetch, ApiClientError } from '@/lib/api-client';

function ApprovalsInboxContent() {
  const queryClient = useQueryClient();
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const { data, isLoading } = useQuery({
    queryKey: ['hitl-approvals'],
    queryFn: () => apiFetch<{ items: ApprovalRequestDTO[] }>('/approvals'),
  });

  const decideMutation = useMutation({
    mutationFn: ({ id, approved, note }: { id: string; approved: boolean; note: string }) =>
      apiFetch(`/approvals/${id}/decision`, {
        method: 'POST',
        idempotencyKey: `decision-${id}-${approved}`,
        body: JSON.stringify({ approved, note }),
      }),
    onSuccess: () => {
      setErrorMsg(null);
      void queryClient.invalidateQueries({ queryKey: ['hitl-approvals'] });
    },
    onError: (err) => setErrorMsg(err instanceof ApiClientError ? err.message : 'Decision failed'),
  });

  const items = data?.items ?? [];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Human-in-the-Loop Approval Inbox</h1>
        <p className="mt-1 text-sm text-slate-600">
          Review paused LangGraph consequential proposals before execution resumes.
        </p>
      </div>

      {errorMsg && (
        <div role="alert" className="rounded-lg bg-rose-50 p-3 text-sm text-rose-700">
          {errorMsg}
        </div>
      )}

      {isLoading ? (
        <p className="text-sm text-slate-500">Loading approval requests...</p>
      ) : items.length === 0 ? (
        <div className="rounded-xl border border-slate-200 bg-white p-8 text-sm text-slate-500">
          No pending AI approval requests for your role.
        </div>
      ) : (
        <div className="space-y-4">
          {items.map((req) => (
            <article key={req.id} className="rounded-xl border border-slate-200 bg-white p-5 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <span className="text-xs font-semibold text-indigo-600">
                    {req.actionType} &bull; Requires {req.requiredRole}
                  </span>
                  <h2 className="text-base font-bold text-slate-900">{req.summary}</h2>
                  <p className="text-xs text-slate-500">LangGraph Thread: {req.threadId}</p>
                </div>
                <span
                  className={`rounded-full px-3 py-1 text-xs font-semibold ${
                    req.status === 'APPROVED'
                      ? 'bg-emerald-50 text-emerald-700'
                      : req.status === 'REJECTED'
                        ? 'bg-rose-50 text-rose-700'
                        : 'bg-amber-50 text-amber-700'
                  }`}
                >
                  {req.status}
                </span>
              </div>

              {req.status === 'PENDING' && (
                <div className="flex flex-wrap items-center gap-2 pt-2">
                  <input
                    value={notes[req.id] ?? ''}
                    onChange={(e) => setNotes((p) => ({ ...p, [req.id]: e.target.value }))}
                    placeholder="Optional review note..."
                    className="flex-1 rounded-lg border border-slate-300 px-3 py-1.5 text-sm"
                  />
                  <button
                    type="button"
                    onClick={() =>
                      decideMutation.mutate({
                        id: req.id,
                        approved: true,
                        note: notes[req.id] ?? '',
                      })
                    }
                    className="rounded-lg bg-emerald-600 px-4 py-1.5 text-xs font-semibold text-white hover:bg-emerald-500"
                  >
                    Approve &amp; Resume
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      decideMutation.mutate({
                        id: req.id,
                        approved: false,
                        note: notes[req.id] ?? '',
                      })
                    }
                    className="rounded-lg bg-rose-600 px-4 py-1.5 text-xs font-semibold text-white hover:bg-rose-500"
                  >
                    Reject
                  </button>
                </div>
              )}
            </article>
          ))}
        </div>
      )}
    </div>
  );
}

export default function ApprovalsPage() {
  return (
    <AppShell
      allowedRoles={[
        UserRole.INSTRUCTOR,
        UserRole.COURSE_AUTHOR,
        UserRole.ASSESSOR,
        UserRole.ADMIN,
      ]}
    >
      <ApprovalsInboxContent />
    </AppShell>
  );
}
