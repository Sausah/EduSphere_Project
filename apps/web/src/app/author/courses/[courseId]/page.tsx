'use client';

import { CourseStatus, LessonType, UserRole, type CourseDTO } from '@edusphere/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useState, type FormEvent } from 'react';
import { AppShell } from '@/components/AppShell';
import { LessonPlayer } from '@/components/player/LessonPlayer';
import { apiFetch, ApiClientError } from '@/lib/api-client';

function AuthorCourseDetailContent() {
  const params = useParams<{ courseId: string }>();
  const courseId = params.courseId;
  const queryClient = useQueryClient();

  const [topicTitle, setTopicTitle] = useState('');
  const [selectedTopicId, setSelectedTopicId] = useState<string>('');
  const [lessonTitle, setLessonTitle] = useState('');
  const [lessonType, setLessonType] = useState<LessonType>(LessonType.DOCUMENT);
  const [lessonMarkdown, setLessonMarkdown] = useState('');
  const [lessonVideoUrl, setLessonVideoUrl] = useState('');
  const [actionError, setActionError] = useState<string | null>(null);

  const { data, isLoading } = useQuery({
    queryKey: ['course-detail', courseId],
    queryFn: () => apiFetch<{ course: CourseDTO }>(`/courses/${courseId}`),
  });

  const course = data?.course;

  const statusMutation = useMutation({
    mutationFn: (status: CourseStatus) =>
      apiFetch<{ course: CourseDTO }>(`/courses/${courseId}`, {
        method: 'PATCH',
        body: JSON.stringify({ status }),
      }),
    onSuccess: () => {
      setActionError(null);
      void queryClient.invalidateQueries({ queryKey: ['course-detail', courseId] });
    },
    onError: (err) => setActionError(err instanceof ApiClientError ? err.message : 'Update failed'),
  });

  const addTopicMutation = useMutation({
    mutationFn: () =>
      apiFetch(`/courses/${courseId}/topics`, {
        method: 'POST',
        body: JSON.stringify({ title: topicTitle, description: '' }),
      }),
    onSuccess: () => {
      setTopicTitle('');
      setActionError(null);
      void queryClient.invalidateQueries({ queryKey: ['course-detail', courseId] });
    },
    onError: (err) => setActionError(err instanceof ApiClientError ? err.message : 'Failed to add topic'),
  });

  const addLessonMutation = useMutation({
    mutationFn: (topicId: string) =>
      apiFetch(`/topics/${topicId}/lessons`, {
        method: 'POST',
        body: JSON.stringify({
          title: lessonTitle,
          type: lessonType,
          contentMarkdown: lessonMarkdown,
          videoUrl: lessonVideoUrl || null,
          durationSeconds: 300,
        }),
      }),
    onSuccess: () => {
      setLessonTitle('');
      setLessonMarkdown('');
      setLessonVideoUrl('');
      setActionError(null);
      void queryClient.invalidateQueries({ queryKey: ['course-detail', courseId] });
    },
    onError: (err) => setActionError(err instanceof ApiClientError ? err.message : 'Failed to add lesson'),
  });

  if (isLoading || !course) {
    return <p className="text-sm text-slate-500">Loading course builder...</p>;
  }

  const topics = course.topics ?? [];
  const activeTopicId = selectedTopicId || topics[0]?.id || '';

  const handleAddTopic = (e: FormEvent) => {
    e.preventDefault();
    if (!topicTitle.trim()) return;
    addTopicMutation.mutate();
  };

  const handleAddLesson = (e: FormEvent) => {
    e.preventDefault();
    if (!activeTopicId || !lessonTitle.trim()) return;
    addLessonMutation.mutate(activeTopicId);
  };

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <Link href="/author" className="text-xs font-semibold text-indigo-600 hover:underline">
            &larr; Back to Authoring Studio
          </Link>
          <h1 className="mt-1 text-2xl font-bold text-slate-900">{course.title}</h1>
          <p className="text-sm text-slate-600">
            Status: <span className="font-semibold">{course.status}</span> &bull; {course.category}
          </p>
        </div>

        <div className="flex gap-2">
          {course.status !== CourseStatus.REVIEW && (
            <button
              type="button"
              onClick={() => statusMutation.mutate(CourseStatus.REVIEW)}
              className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50"
            >
              Submit for Review
            </button>
          )}
          {course.status !== CourseStatus.PUBLISHED && (
            <button
              type="button"
              onClick={() => statusMutation.mutate(CourseStatus.PUBLISHED)}
              className="rounded-lg bg-emerald-600 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-500"
            >
              Publish Course
            </button>
          )}
        </div>
      </div>

      {actionError && (
        <div role="alert" className="rounded-lg bg-rose-50 p-3 text-sm text-rose-700">
          {actionError}
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-2">
        <form onSubmit={handleAddTopic} className="rounded-xl border border-slate-200 bg-white p-5 space-y-3">
          <h2 className="text-base font-bold text-slate-900">Add Topic</h2>
          <input
            value={topicTitle}
            onChange={(e) => setTopicTitle(e.target.value)}
            placeholder="Topic title"
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
          />
          <button
            type="submit"
            disabled={addTopicMutation.isPending}
            className="rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-500"
          >
            Add Topic
          </button>
        </form>

        <form onSubmit={handleAddLesson} className="rounded-xl border border-slate-200 bg-white p-5 space-y-3">
          <h2 className="text-base font-bold text-slate-900">Add Lesson</h2>
          <select
            value={activeTopicId}
            onChange={(e) => setSelectedTopicId(e.target.value)}
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
          >
            {topics.length === 0 && <option value="">Create a topic first</option>}
            {topics.map((t) => (
              <option key={t.id} value={t.id}>
                {t.title}
              </option>
            ))}
          </select>
          <input
            value={lessonTitle}
            onChange={(e) => setLessonTitle(e.target.value)}
            placeholder="Lesson title"
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
          />
          <select
            value={lessonType}
            onChange={(e) => setLessonType(e.target.value as LessonType)}
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
          >
            <option value="DOCUMENT">Document</option>
            <option value="VIDEO">Video</option>
            <option value="MIXED">Mixed</option>
          </select>
          {(lessonType === 'VIDEO' || lessonType === 'MIXED') && (
            <input
              value={lessonVideoUrl}
              onChange={(e) => setLessonVideoUrl(e.target.value)}
              placeholder="https://.../video.mp4"
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          )}
          <textarea
            rows={3}
            value={lessonMarkdown}
            onChange={(e) => setLessonMarkdown(e.target.value)}
            placeholder="Lesson markdown content or transcript..."
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
          />
          <button
            type="submit"
            disabled={!activeTopicId || addLessonMutation.isPending}
            className="rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-500 disabled:opacity-50"
          >
            Add Lesson
          </button>
        </form>
      </div>

      <section className="space-y-4">
        <h2 className="text-lg font-bold text-slate-900">Curriculum Preview</h2>
        {topics.map((topic) => (
          <div key={topic.id} className="space-y-3 rounded-xl border border-slate-200 bg-white p-5">
            <h3 className="text-base font-bold text-slate-900">
              {topic.orderIndex}. {topic.title}
            </h3>
            <div className="space-y-4">
              {topic.lessons.map((lesson) => (
                <LessonPlayer key={lesson.id} lesson={lesson} />
              ))}
            </div>
          </div>
        ))}
      </section>
    </div>
  );
}

export default function AuthorCourseDetailPage() {
  return (
    <AppShell allowedRoles={[UserRole.COURSE_AUTHOR, UserRole.ADMIN]}>
      <AuthorCourseDetailContent />
    </AppShell>
  );
}
