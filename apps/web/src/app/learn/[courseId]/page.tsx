'use client';

import type { CourseLearningStateDTO, LessonLearningNode } from '@edusphere/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useEffect, useState } from 'react';
import { AppShell } from '@/components/AppShell';
import { LessonPlayer } from '@/components/player/LessonPlayer';
import { apiFetch, ApiClientError } from '@/lib/api-client';

function LearnCourseContent() {
  const params = useParams<{ courseId: string }>();
  const courseId = params.courseId;
  const queryClient = useQueryClient();
  const [selectedLessonId, setSelectedLessonId] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  const { data, isLoading, error } = useQuery({
    queryKey: ['course-learn', courseId],
    queryFn: () => apiFetch<CourseLearningStateDTO>(`/courses/${courseId}/learn`),
  });

  useEffect(() => {
    if (!selectedLessonId && data) {
      const firstUnlocked = data.topics.flatMap((t) => t.lessons).find((l) => l.unlocked);
      if (firstUnlocked) {
        setSelectedLessonId(firstUnlocked.id);
      }
    }
  }, [data, selectedLessonId]);

  const progressMutation = useMutation({
    mutationFn: ({ lessonId, completed }: { lessonId: string; completed: boolean }) =>
      apiFetch(`/courses/${courseId}/lessons/${lessonId}/progress`, {
        method: 'PUT',
        body: JSON.stringify({ completed }),
      }),
    onSuccess: () => {
      setActionError(null);
      void queryClient.invalidateQueries({ queryKey: ['course-learn', courseId] });
      void queryClient.invalidateQueries({ queryKey: ['my-enrollments'] });
    },
    onError: (err) => {
      setActionError(err instanceof ApiClientError ? err.message : 'Unable to save progress');
    },
  });

  if (isLoading) {
    return <p className="text-sm text-slate-500">Loading course player...</p>;
  }

  if (error || !data) {
    return (
      <div className="rounded-xl border border-rose-200 bg-rose-50 p-6 text-sm text-rose-800">
        {error instanceof ApiClientError ? error.message : 'Unable to load course workspace.'}
      </div>
    );
  }

  const allLessons: LessonLearningNode[] = data.topics.flatMap((t) => t.lessons);
  const activeLesson =
    allLessons.find((l) => l.id === selectedLessonId) ?? allLessons[0] ?? null;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-slate-200 bg-white p-5">
        <div>
          <Link href="/catalog" className="text-xs font-semibold text-indigo-600 hover:underline">
            &larr; Back to Catalog
          </Link>
          <h1 className="mt-1 text-2xl font-bold text-slate-900">{data.course.title}</h1>
          <div className="mt-2 flex items-center gap-3">
            <div className="h-2 w-48 overflow-hidden rounded-full bg-slate-200">
              <div
                className="h-full bg-indigo-600 transition-all"
                style={{ width: `${data.enrollment.progressPercent}%` }}
              />
            </div>
            <span className="text-xs font-semibold text-slate-700">
              {data.enrollment.progressPercent}% complete ({data.enrollment.status})
            </span>
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link
            href={`/learn/${courseId}/assessments`}
            className="rounded-lg border border-indigo-200 bg-indigo-50 px-3.5 py-2 text-xs font-semibold text-indigo-700 hover:bg-indigo-100"
          >
            Quizzes &amp; Assignments
          </Link>
          <Link
            href={`/ai-assistant?courseId=${courseId}`}
            className="rounded-lg bg-slate-900 px-3.5 py-2 text-xs font-semibold text-white hover:bg-slate-800"
          >
            Ask AI Tutor
          </Link>
        </div>
      </div>

      {actionError && (
        <div role="alert" className="rounded-lg bg-rose-50 p-3 text-sm text-rose-700">
          {actionError}
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-3">
        <aside className="space-y-4 rounded-xl border border-slate-200 bg-white p-4">
          <h2 className="text-sm font-bold uppercase tracking-wider text-slate-500">
            Curriculum &amp; Prerequisites
          </h2>
          {data.topics.map((topic) => (
            <div key={topic.id} className="space-y-1.5 border-t border-slate-100 pt-3 first:border-t-0 first:pt-0">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-sm font-bold text-slate-900">{topic.title}</h3>
                {!topic.unlocked && (
                  <span className="rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-semibold text-amber-800">
                    Locked
                  </span>
                )}
              </div>
              {!topic.unlocked && topic.blockedBy.length > 0 && (
                <p className="text-xs text-amber-700">Requires: {topic.blockedBy.join(', ')}</p>
              )}
              <ul className="space-y-1">
                {topic.lessons.map((lesson) => {
                  const isSelected = activeLesson?.id === lesson.id;
                  return (
                    <li key={lesson.id}>
                      <button
                        type="button"
                        disabled={!lesson.unlocked}
                        onClick={() => setSelectedLessonId(lesson.id)}
                        className={`flex w-full items-center justify-between rounded-lg px-2.5 py-2 text-left text-xs transition ${
                          isSelected
                            ? 'bg-indigo-50 font-semibold text-indigo-700'
                            : lesson.unlocked
                              ? 'text-slate-700 hover:bg-slate-50'
                              : 'cursor-not-allowed text-slate-400'
                        }`}
                      >
                        <span>{lesson.title}</span>
                        <span>
                          {lesson.completed ? 'Done' : lesson.unlocked ? lesson.type : 'Locked'}
                        </span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            </div>
          ))}
        </aside>

        <div className="lg:col-span-2">
          {activeLesson ? (
            <LessonPlayer
              lesson={activeLesson}
              isCompleted={activeLesson.completed}
              onMarkComplete={(lessonId) =>
                progressMutation.mutate({ lessonId, completed: true })
              }
            />
          ) : (
            <div className="rounded-xl border border-slate-200 bg-white p-8 text-sm text-slate-500">
              Select an unlocked lesson to begin.
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

export default function LearnCoursePage() {
  return (
    <AppShell>
      <LearnCourseContent />
    </AppShell>
  );
}
