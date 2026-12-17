'use client';

import type {
  CourseDTO,
  EnrollmentDTO,
  PaginatedResponse,
} from '@edusphere/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import Link from 'next/link';
import { useState } from 'react';
import { AppShell } from '@/components/AppShell';
import { apiFetch, ApiClientError } from '@/lib/api-client';

function CatalogContent() {
  const queryClient = useQueryClient();
  const [search, setSearch] = useState('');
  const [level, setLevel] = useState('');
  const [enrollError, setEnrollError] = useState<string | null>(null);

  const { data: coursesData, isLoading } = useQuery({
    queryKey: ['catalog-courses', search, level],
    queryFn: () => {
      const params = new URLSearchParams({ page: '1', limit: '20', status: 'PUBLISHED' });
      if (search.trim()) params.set('search', search.trim());
      if (level) params.set('level', level);
      return apiFetch<PaginatedResponse<CourseDTO>>(`/courses?${params.toString()}`);
    },
  });

  const { data: enrollmentsData } = useQuery({
    queryKey: ['my-enrollments'],
    queryFn: () => apiFetch<{ items: EnrollmentDTO[] }>('/enrollments/my'),
  });

  const enrollMutation = useMutation({
    mutationFn: (courseId: string) =>
      apiFetch<{ enrollment: EnrollmentDTO }>(`/courses/${courseId}/enroll`, {
        method: 'POST',
        idempotencyKey: `enroll-${courseId}`,
      }),
    onSuccess: () => {
      setEnrollError(null);
      void queryClient.invalidateQueries({ queryKey: ['my-enrollments'] });
    },
    onError: (err) => {
      setEnrollError(err instanceof ApiClientError ? err.message : 'Enrollment failed');
    },
  });

  const enrolledMap = new Map(
    (enrollmentsData?.items ?? []).map((e) => [e.courseId, e]),
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Course Catalog</h1>
          <p className="mt-1 text-sm text-slate-600">
            Discover published courses, verify prerequisites, and enroll to start learning.
          </p>
        </div>

        <div className="flex flex-wrap gap-3">
          <input
            aria-label="Search courses"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search courses..."
            className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
          />
          <select
            aria-label="Filter by level"
            value={level}
            onChange={(e) => setLevel(e.target.value)}
            className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
          >
            <option value="">All levels</option>
            <option value="Beginner">Beginner</option>
            <option value="Intermediate">Intermediate</option>
            <option value="Advanced">Advanced</option>
          </select>
        </div>
      </div>

      {enrollError && (
        <div role="alert" className="rounded-lg border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900">
          {enrollError}
        </div>
      )}

      {isLoading ? (
        <p className="text-sm text-slate-500">Loading published courses...</p>
      ) : (
        <div className="grid gap-5 md:grid-cols-2 lg:grid-cols-3">
          {(coursesData?.items ?? [])
            .filter((c) => c.status === 'PUBLISHED')
            .map((course) => {
              const enrollment = enrolledMap.get(course.id);
              return (
                <article
                  key={course.id}
                  className="flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-5 shadow-sm"
                >
                  <div>
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-semibold text-indigo-600">{course.category}</span>
                      <span className="rounded bg-slate-100 px-2 py-0.5 font-medium text-slate-700">
                        {course.level}
                      </span>
                    </div>
                    <h2 className="mt-2 text-lg font-bold text-slate-900">{course.title}</h2>
                    <p className="mt-1.5 text-sm text-slate-600">{course.description}</p>
                  </div>

                  <div className="mt-5 border-t border-slate-100 pt-4">
                    <p className="mb-3 text-xs text-slate-500">
                      {course.topicCount ?? 0} topics &bull; {course.lessonCount ?? 0} lessons
                    </p>
                    {enrollment ? (
                      <div className="flex items-center justify-between gap-3">
                        <span className="text-xs font-semibold text-emerald-700">
                          {enrollment.progressPercent}% complete
                        </span>
                        <Link
                          href={`/learn/${course.id}`}
                          className="rounded-lg bg-emerald-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-emerald-500"
                        >
                          Continue Learning
                        </Link>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => enrollMutation.mutate(course.id)}
                        disabled={enrollMutation.isPending}
                        className="w-full rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-500 disabled:opacity-50"
                      >
                        Enroll Now
                      </button>
                    )}
                  </div>
                </article>
              );
            })}
        </div>
      )}
    </div>
  );
}

export default function CatalogPage() {
  return (
    <AppShell>
      <CatalogContent />
    </AppShell>
  );
}
