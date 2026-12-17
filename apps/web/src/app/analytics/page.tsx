'use client';

import {
  UserRole,
  type AnalyticsOverviewDTO,
  type PaginatedResponse,
} from '@edusphere/shared';
import { useQuery } from '@tanstack/react-query';
import { AppShell } from '@/components/AppShell';
import { useAuth } from '@/features/auth/AuthContext';
import { apiFetch, getAccessToken } from '@/lib/api-client';

interface AuditLogItem {
  id: string;
  actorId: string | null;
  action: string;
  resourceType: string;
  resourceId: string;
  requestId: string;
  createdAt: string;
}

function AnalyticsContent() {
  const { user } = useAuth();
  const { data: overview, isLoading } = useQuery({
    queryKey: ['analytics-overview'],
    queryFn: () => apiFetch<AnalyticsOverviewDTO>('/analytics/overview'),
  });

  const { data: auditData } = useQuery({
    queryKey: ['admin-audit-logs'],
    queryFn: () => apiFetch<PaginatedResponse<AuditLogItem>>('/audit-logs?page=1&limit=20'),
    enabled: user?.role === UserRole.ADMIN,
  });

  const downloadCsv = async () => {
    const apiBase =
      process.env.NEXT_PUBLIC_API_URL?.replace(/\/$/, '') || 'http://localhost:4000/api/v1';
    const token = getAccessToken();
    const res = await fetch(`${apiBase}/reports/admin/export?format=csv`, {
      credentials: 'include',
      headers: token ? { Authorization: `Bearer ${token}` } : {},
    });
    if (!res.ok) return;
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'edusphere-report.csv';
    a.click();
    URL.revokeObjectURL(url);
  };

  if (isLoading || !overview) {
    return <p className="text-sm text-slate-500">Loading analytics...</p>;
  }

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Learning Analytics &amp; Reports</h1>
          <p className="mt-1 text-sm text-slate-600">
            Cohort completion funnels, assessment pass rates, and administrative audit logs.
          </p>
        </div>
        {user?.role === UserRole.ADMIN && (
          <button
            type="button"
            onClick={() => void downloadCsv()}
            className="rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-500"
          >
            Export Admin CSV Report
          </button>
        )}
      </div>

      <section className="grid gap-4 sm:grid-cols-5">
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <p className="text-xs text-slate-500">Enrollments</p>
          <p className="mt-1 text-2xl font-bold">{overview.totals.totalEnrollments}</p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <p className="text-xs text-slate-500">Completions</p>
          <p className="mt-1 text-2xl font-bold">{overview.totals.completedEnrollments}</p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <p className="text-xs text-slate-500">Quiz Attempts</p>
          <p className="mt-1 text-2xl font-bold">{overview.totals.totalQuizAttempts}</p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <p className="text-xs text-slate-500">Submissions</p>
          <p className="mt-1 text-2xl font-bold">{overview.totals.totalSubmissions}</p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <p className="text-xs text-slate-500">Certificates</p>
          <p className="mt-1 text-2xl font-bold">{overview.totals.totalCertificates}</p>
        </div>
      </section>

      <section className="rounded-xl border border-slate-200 bg-white p-6">
        <h2 className="text-base font-bold text-slate-900">Course Performance Breakdown</h2>
        <div className="mt-4 overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-200 text-xs uppercase text-slate-500">
              <tr>
                <th className="py-2 pr-4">Course</th>
                <th className="py-2 pr-4">Enrollments</th>
                <th className="py-2 pr-4">Completion Rate</th>
                <th className="py-2 pr-4">Quiz Pass Rate</th>
                <th className="py-2">Certificates</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {overview.courses.map((row) => (
                <tr key={row.courseId}>
                  <td className="py-2 pr-4 font-medium">{row.courseTitle}</td>
                  <td className="py-2 pr-4">{row.enrollments}</td>
                  <td className="py-2 pr-4">{row.completionRatePercent}%</td>
                  <td className="py-2 pr-4">{row.quizPassRatePercent}%</td>
                  <td className="py-2">{row.certificatesIssued}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {user?.role === UserRole.ADMIN && auditData && (
        <section className="rounded-xl border border-slate-200 bg-white p-6">
          <h2 className="text-base font-bold text-slate-900">Recent Security &amp; System Audit Logs</h2>
          <ul className="mt-3 space-y-2 text-xs text-slate-700">
            {auditData.items.map((log) => (
              <li key={log.id} className="flex flex-wrap justify-between border-b border-slate-100 pb-1.5">
                <span>
                  <strong>{log.action}</strong> &bull; {log.resourceType}:{log.resourceId}
                </span>
                <span className="text-slate-400">{new Date(log.createdAt).toLocaleString()}</span>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}

export default function AnalyticsPage() {
  return (
    <AppShell allowedRoles={[UserRole.INSTRUCTOR, UserRole.ADMIN]}>
      <AnalyticsContent />
    </AppShell>
  );
}
