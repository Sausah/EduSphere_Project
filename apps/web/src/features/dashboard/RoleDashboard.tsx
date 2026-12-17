'use client';

import {
  UserRole,
  type AuthUserDTO,
  type CourseDTO,
  type PaginatedResponse,
} from '@edusphere/shared';
import { useQuery } from '@tanstack/react-query';
import Link from 'next/link';
import { apiFetch } from '@/lib/api-client';

export function RoleDashboard({ user }: { user: AuthUserDTO }) {
  const { data: coursesData, isLoading: coursesLoading } = useQuery({
    queryKey: ['dashboard-courses', user.role],
    queryFn: () => apiFetch<PaginatedResponse<CourseDTO>>('/courses?page=1&limit=10'),
  });

  const { data: usersData } = useQuery({
    queryKey: ['admin-users'],
    queryFn: () => apiFetch<PaginatedResponse<AuthUserDTO>>('/users?page=1&limit=10'),
    enabled: user.role === UserRole.ADMIN,
  });

  const courses = coursesData?.items ?? [];

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">{user.role.replace('_', ' ')} Workspace</h1>
          <p className="mt-1 text-sm text-slate-600">
            Signed in as {user.fullName} ({user.email})
          </p>
        </div>
        <div className="flex gap-3">
          {user.role === UserRole.COURSE_AUTHOR && (
            <Link
              href="/author"
              className="rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-500"
            >
              Open Authoring Studio
            </Link>
          )}
          <Link
            href="/catalog"
            className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50"
          >
            Browse Course Catalog
          </Link>
        </div>
      </div>

      {/* Role-specific primary summary cards */}
      <section aria-label="Role summary" className="grid gap-4 sm:grid-cols-3">
        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <p className="text-xs font-medium uppercase tracking-wider text-slate-500">
            Visible Courses
          </p>
          <p className="mt-2 text-3xl font-bold text-slate-900">
            {coursesLoading ? '...' : courses.length}
          </p>
        </div>

        {user.role === UserRole.LEARNER && (
          <>
            <div className="rounded-xl border border-slate-200 bg-white p-5">
              <p className="text-xs font-medium uppercase tracking-wider text-slate-500">
                Learning Path
              </p>
              <p className="mt-2 text-sm text-slate-700">
                Enroll in courses, unlock prerequisite topics, complete quizzes &amp; earn certificates.
              </p>
            </div>
            <div className="rounded-xl border border-slate-200 bg-white p-5">
              <p className="text-xs font-medium uppercase tracking-wider text-slate-500">
                AI Tutor
              </p>
              <Link
                href="/ai-assistant"
                className="mt-2 inline-block text-sm font-semibold text-indigo-600 hover:underline"
              >
                Ask grounded questions with citations &rarr;
              </Link>
            </div>
          </>
        )}

        {user.role === UserRole.COURSE_AUTHOR && (
          <>
            <div className="rounded-xl border border-slate-200 bg-white p-5">
              <p className="text-xs font-medium uppercase tracking-wider text-slate-500">
                Draft / Review Courses
              </p>
              <p className="mt-2 text-3xl font-bold text-amber-600">
                {courses.filter((c) => c.status !== 'PUBLISHED').length}
              </p>
            </div>
            <div className="rounded-xl border border-slate-200 bg-white p-5">
              <p className="text-xs font-medium uppercase tracking-wider text-slate-500">
                Published Courses
              </p>
              <p className="mt-2 text-3xl font-bold text-emerald-600">
                {courses.filter((c) => c.status === 'PUBLISHED').length}
              </p>
            </div>
          </>
        )}

        {(user.role === UserRole.INSTRUCTOR || user.role === UserRole.ASSESSOR) && (
          <>
            <div className="rounded-xl border border-slate-200 bg-white p-5">
              <p className="text-xs font-medium uppercase tracking-wider text-slate-500">
                Evaluation Workspace
              </p>
              <Link
                href="/grading"
                className="mt-2 inline-block text-sm font-semibold text-indigo-600 hover:underline"
              >
                Open Grading &amp; Rubric Queue &rarr;
              </Link>
            </div>
            <div className="rounded-xl border border-slate-200 bg-white p-5">
              <p className="text-xs font-medium uppercase tracking-wider text-slate-500">
                HITL AI Copilot Approvals
              </p>
              <Link
                href="/approvals"
                className="mt-2 inline-block text-sm font-semibold text-indigo-600 hover:underline"
              >
                Review Drafts &amp; Proposals &rarr;
              </Link>
            </div>
          </>
        )}

        {user.role === UserRole.ADMIN && (
          <>
            <div className="rounded-xl border border-slate-200 bg-white p-5">
              <p className="text-xs font-medium uppercase tracking-wider text-slate-500">
                Registered Users
              </p>
              <p className="mt-2 text-3xl font-bold text-slate-900">
                {usersData?.meta.total ?? '...'}
              </p>
            </div>
            <div className="rounded-xl border border-slate-200 bg-white p-5">
              <p className="text-xs font-medium uppercase tracking-wider text-slate-500">
                Admin Governance
              </p>
              <Link
                href="/analytics"
                className="mt-2 inline-block text-sm font-semibold text-indigo-600 hover:underline"
              >
                View Analytics &amp; Reports &rarr;
              </Link>
            </div>
          </>
        )}
      </section>

      {user.role === UserRole.ADMIN && usersData && (
        <section className="rounded-xl border border-slate-200 bg-white p-6">
          <h2 className="text-lg font-bold text-slate-900">User Directory (Admin)</h2>
          <div className="mt-4 overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 text-xs uppercase text-slate-500">
                <tr>
                  <th className="py-2 pr-4">Name</th>
                  <th className="py-2 pr-4">Email</th>
                  <th className="py-2 pr-4">Role</th>
                  <th className="py-2">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {usersData.items.map((u) => (
                  <tr key={u.id}>
                    <td className="py-2 pr-4 font-medium">{u.fullName}</td>
                    <td className="py-2 pr-4 text-slate-600">{u.email}</td>
                    <td className="py-2 pr-4">
                      <span className="rounded bg-indigo-50 px-2 py-0.5 text-xs font-semibold text-indigo-700">
                        {u.role}
                      </span>
                    </td>
                    <td className="py-2 text-emerald-700">{u.isActive ? 'Active' : 'Inactive'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </div>
  );
}
