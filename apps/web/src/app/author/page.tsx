'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import {
  createCourseSchema,
  UserRole,
  type CourseDTO,
  type CreateCourseInput,
  type PaginatedResponse,
} from '@edusphere/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import Link from 'next/link';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { AppShell } from '@/components/AppShell';
import { apiFetch, ApiClientError } from '@/lib/api-client';

function AuthorStudioContent() {
  const queryClient = useQueryClient();
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const { data, isLoading } = useQuery({
    queryKey: ['author-courses'],
    queryFn: () => apiFetch<PaginatedResponse<CourseDTO>>('/courses?page=1&limit=50'),
  });

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm<CreateCourseInput>({
    resolver: zodResolver(createCourseSchema),
    defaultValues: { title: '', description: '', category: 'Engineering', level: 'Beginner' },
  });

  const createMutation = useMutation({
    mutationFn: (values: CreateCourseInput) =>
      apiFetch<{ course: CourseDTO }>('/courses', {
        method: 'POST',
        body: JSON.stringify(values),
      }),
    onSuccess: () => {
      setErrorMsg(null);
      reset();
      void queryClient.invalidateQueries({ queryKey: ['author-courses'] });
    },
    onError: (err) => {
      setErrorMsg(err instanceof ApiClientError ? err.message : 'Failed to create course');
    },
  });

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Course Authoring Studio</h1>
        <p className="mt-1 text-sm text-slate-600">
          Create courses, structure topics and video/document lessons, and manage publishing states.
        </p>
      </div>

      <section className="rounded-xl border border-slate-200 bg-white p-6">
        <h2 className="text-lg font-bold text-slate-900">Create New Course</h2>
        {errorMsg && (
          <p role="alert" className="mt-3 rounded bg-rose-50 p-2 text-sm text-rose-700">
            {errorMsg}
          </p>
        )}
        <form
          onSubmit={handleSubmit((v) => createMutation.mutate(v))}
          className="mt-4 grid gap-4 sm:grid-cols-2"
        >
          <div>
            <label htmlFor="course-title" className="block text-sm font-medium text-slate-700">
              Course Title
            </label>
            <input
              id="course-title"
              {...register('title')}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              placeholder="e.g. Zero-Trust Cloud Architecture"
            />
            {errors.title && <p className="mt-1 text-xs text-rose-600">{errors.title.message}</p>}
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="course-category" className="block text-sm font-medium text-slate-700">
                Category
              </label>
              <input
                id="course-category"
                {...register('category')}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label htmlFor="course-level" className="block text-sm font-medium text-slate-700">
                Level
              </label>
              <select
                id="course-level"
                {...register('level')}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              >
                <option value="Beginner">Beginner</option>
                <option value="Intermediate">Intermediate</option>
                <option value="Advanced">Advanced</option>
              </select>
            </div>
          </div>

          <div className="sm:col-span-2">
            <label htmlFor="course-desc" className="block text-sm font-medium text-slate-700">
              Description
            </label>
            <textarea
              id="course-desc"
              rows={3}
              {...register('description')}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              placeholder="Describe learning outcomes and target audience..."
            />
            {errors.description && (
              <p className="mt-1 text-xs text-rose-600">{errors.description.message}</p>
            )}
          </div>

          <div className="sm:col-span-2">
            <button
              type="submit"
              disabled={createMutation.isPending}
              className="rounded-lg bg-indigo-600 px-5 py-2 text-sm font-semibold text-white hover:bg-indigo-500 disabled:opacity-50"
            >
              {createMutation.isPending ? 'Creating...' : 'Create Draft Course'}
            </button>
          </div>
        </form>
      </section>

      <section className="space-y-3">
        <h2 className="text-lg font-bold text-slate-900">Manage Courses</h2>
        {isLoading ? (
          <p className="text-sm text-slate-500">Loading courses...</p>
        ) : (
          <div className="grid gap-4 md:grid-cols-2">
            {(data?.items ?? []).map((course) => (
              <div
                key={course.id}
                className="flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-5"
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-indigo-600">{course.category}</span>
                    <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-semibold text-slate-700">
                      {course.status}
                    </span>
                  </div>
                  <h3 className="mt-2 text-base font-bold text-slate-900">{course.title}</h3>
                  <p className="mt-1 line-clamp-2 text-sm text-slate-600">{course.description}</p>
                </div>
                <div className="mt-4 flex items-center justify-between border-t border-slate-100 pt-3 text-xs text-slate-500">
                  <span>
                    {course.topicCount ?? 0} topics &bull; {course.lessonCount ?? 0} lessons
                  </span>
                  <Link
                    href={`/author/courses/${course.id}`}
                    className="font-semibold text-indigo-600 hover:underline"
                  >
                    Edit Topics &amp; Lessons &rarr;
                  </Link>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}

export default function AuthorPage() {
  return (
    <AppShell allowedRoles={[UserRole.COURSE_AUTHOR, UserRole.ADMIN]}>
      <AuthorStudioContent />
    </AppShell>
  );
}
