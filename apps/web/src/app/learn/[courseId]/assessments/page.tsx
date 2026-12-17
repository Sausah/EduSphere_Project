'use client';

import type {
  AssignmentDTO,
  AssignmentSubmissionDTO,
  QuizAttemptDTO,
  QuizDTO,
} from '@edusphere/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useState } from 'react';
import { AppShell } from '@/components/AppShell';
import { apiFetch, ApiClientError } from '@/lib/api-client';

function QuizRunnerCard({ quiz }: { quiz: QuizDTO }) {
  const queryClient = useQueryClient();
  const [answers, setAnswers] = useState<Record<number, number>>({});
  const [lastResult, setLastResult] = useState<QuizAttemptDTO | null>(null);
  const [quizError, setQuizError] = useState<string | null>(null);

  const { data: attemptsData } = useQuery({
    queryKey: ['quiz-attempts', quiz.id],
    queryFn: () => apiFetch<{ items: QuizAttemptDTO[] }>(`/quizzes/${quiz.id}/attempts/my`),
  });

  const submitMutation = useMutation({
    mutationFn: () => {
      const ordered = quiz.questions.map((_, idx) => answers[idx] ?? 0);
      return apiFetch<{ attempt: QuizAttemptDTO }>(`/quizzes/${quiz.id}/attempts`, {
        method: 'POST',
        body: JSON.stringify({ answers: ordered }),
      });
    },
    onSuccess: (res) => {
      setQuizError(null);
      setLastResult(res.attempt);
      void queryClient.invalidateQueries({ queryKey: ['quiz-attempts', quiz.id] });
    },
    onError: (err) => {
      setQuizError(err instanceof ApiClientError ? err.message : 'Quiz submission failed');
    },
  });

  const attempts = attemptsData?.items ?? [];

  return (
    <section className="rounded-xl border border-slate-200 bg-white p-6 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-lg font-bold text-slate-900">{quiz.title}</h2>
          <p className="text-sm text-slate-600">{quiz.description}</p>
        </div>
        <span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-semibold text-slate-700">
          Attempts: {attempts.length} / {quiz.maxAttempts} &bull; Pass: {quiz.passingScore}%
        </span>
      </div>

      {quizError && (
        <div role="alert" className="rounded-lg bg-rose-50 p-3 text-sm text-rose-700">
          {quizError}
        </div>
      )}

      {lastResult && (
        <div
          className={`rounded-lg border p-4 text-sm ${
            lastResult.passed
              ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
              : 'border-amber-200 bg-amber-50 text-amber-900'
          }`}
        >
          <p className="font-bold">
            Attempt #{lastResult.attemptNumber}: {lastResult.scorePercent}% (
            {lastResult.passed ? 'PASSED' : 'NOT PASSED'})
          </p>
          {lastResult.explanations && (
            <ul className="mt-2 list-disc pl-5 space-y-1 text-xs">
              {lastResult.explanations.map((ex, i) => (
                <li key={ex.questionId}>
                  Q{i + 1}: {ex.explanation || `Correct option #${ex.correctIndex + 1}`}
                </li>
              ))}
            </ul>
          )}
        </div>
      )}

      <div className="space-y-4">
        {quiz.questions.map((q, qIdx) => (
          <fieldset key={q.id} className="rounded-lg border border-slate-100 bg-slate-50 p-4">
            <legend className="text-sm font-semibold text-slate-900">
              {qIdx + 1}. {q.prompt}
            </legend>
            <div className="mt-2 space-y-1.5">
              {q.options.map((opt, optIdx) => (
                <label key={optIdx} className="flex items-center gap-2 text-sm text-slate-700">
                  <input
                    type="radio"
                    name={`q-${q.id}`}
                    checked={(answers[qIdx] ?? -1) === optIdx}
                    onChange={() => setAnswers((prev) => ({ ...prev, [qIdx]: optIdx }))}
                  />
                  <span>{opt}</span>
                </label>
              ))}
            </div>
          </fieldset>
        ))}
      </div>

      <button
        type="button"
        disabled={submitMutation.isPending || attempts.length >= quiz.maxAttempts}
        onClick={() => submitMutation.mutate()}
        className="rounded-lg bg-indigo-600 px-5 py-2 text-sm font-semibold text-white hover:bg-indigo-500 disabled:opacity-50"
      >
        {attempts.length >= quiz.maxAttempts
          ? 'Attempt Limit Reached'
          : submitMutation.isPending
            ? 'Submitting...'
            : 'Submit Quiz Attempt'}
      </button>
    </section>
  );
}

function AssignmentCard({ assignment }: { assignment: AssignmentDTO }) {
  const queryClient = useQueryClient();
  const [contentText, setContentText] = useState('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const { data: subsData } = useQuery({
    queryKey: ['my-submissions', assignment.id],
    queryFn: () =>
      apiFetch<{ items: AssignmentSubmissionDTO[] }>(`/assignments/${assignment.id}/submissions/my`),
  });

  const submitMutation = useMutation({
    mutationFn: () =>
      apiFetch<{ submission: AssignmentSubmissionDTO }>(
        `/assignments/${assignment.id}/submissions`,
        {
          method: 'POST',
          body: JSON.stringify({ contentText, isDraft: false }),
        },
      ),
    onSuccess: () => {
      setContentText('');
      setErrorMsg(null);
      void queryClient.invalidateQueries({ queryKey: ['my-submissions', assignment.id] });
    },
    onError: (err) => setErrorMsg(err instanceof ApiClientError ? err.message : 'Submit failed'),
  });

  const submissions = subsData?.items ?? [];

  return (
    <section className="rounded-xl border border-slate-200 bg-white p-6 space-y-4">
      <div>
        <h2 className="text-lg font-bold text-slate-900">{assignment.title}</h2>
        <p className="mt-1 text-sm text-slate-600">{assignment.instructions}</p>
        <p className="mt-1 text-xs text-slate-500">Max score: {assignment.maxScore} pts</p>
      </div>

      {assignment.rubric && (
        <div className="rounded-lg bg-slate-50 p-4">
          <p className="text-xs font-bold uppercase tracking-wider text-slate-500">
            Rubric: {assignment.rubric.title}
          </p>
          <ul className="mt-2 space-y-1 text-xs text-slate-700">
            {assignment.rubric.criteria.map((c) => (
              <li key={c.id}>
                <span className="font-semibold">{c.title}</span> ({c.maxPoints} pts) —{' '}
                {c.description}
              </li>
            ))}
          </ul>
        </div>
      )}

      {errorMsg && (
        <div role="alert" className="rounded bg-rose-50 p-2 text-sm text-rose-700">
          {errorMsg}
        </div>
      )}

      <div className="space-y-2">
        <label htmlFor={`sub-${assignment.id}`} className="block text-sm font-medium text-slate-700">
          Your Submission
        </label>
        <textarea
          id={`sub-${assignment.id}`}
          rows={4}
          value={contentText}
          onChange={(e) => setContentText(e.target.value)}
          placeholder="Write your solution or architectural notes (min 10 characters)..."
          className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
        />
        <button
          type="button"
          disabled={submitMutation.isPending}
          onClick={() => submitMutation.mutate()}
          className="rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-500 disabled:opacity-50"
        >
          {submitMutation.isPending ? 'Submitting...' : 'Submit Assignment'}
        </button>
      </div>

      {submissions.length > 0 && (
        <div className="space-y-2 border-t border-slate-100 pt-4">
          <h3 className="text-sm font-bold text-slate-900">Submission History &amp; Feedback</h3>
          {submissions.map((sub) => (
            <div key={sub.id} className="rounded-lg border border-slate-200 p-3 text-sm">
              <div className="flex items-center justify-between text-xs text-slate-500">
                <span>
                  Version {sub.version} &bull; Status: <strong>{sub.status}</strong>
                </span>
                <span>{new Date(sub.submittedAt).toLocaleString()}</span>
              </div>
              <p className="mt-1 text-slate-700">{sub.contentText}</p>
              {sub.evaluation && (
                <div className="mt-2 rounded bg-emerald-50 p-3 text-xs text-emerald-900">
                  <p className="font-bold">
                    Grade: {sub.evaluation.totalScore} / {sub.evaluation.maxScore}
                  </p>
                  <p className="mt-1">Feedback: {sub.evaluation.feedback}</p>
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </section>
  );
}

function CourseAssessmentsContent() {
  const params = useParams<{ courseId: string }>();
  const courseId = params.courseId;

  const { data: quizzesData } = useQuery({
    queryKey: ['course-quizzes', courseId],
    queryFn: () => apiFetch<{ items: QuizDTO[] }>(`/courses/${courseId}/quizzes`),
  });

  const { data: assignmentsData } = useQuery({
    queryKey: ['course-assignments', courseId],
    queryFn: () => apiFetch<{ items: AssignmentDTO[] }>(`/courses/${courseId}/assignments`),
  });

  return (
    <div className="space-y-8">
      <div>
        <Link href={`/learn/${courseId}`} className="text-xs font-semibold text-indigo-600 hover:underline">
          &larr; Back to Course Player
        </Link>
        <h1 className="mt-1 text-2xl font-bold text-slate-900">Quizzes &amp; Assignments</h1>
      </div>

      {(quizzesData?.items ?? []).map((quiz) => (
        <QuizRunnerCard key={quiz.id} quiz={quiz} />
      ))}

      {(assignmentsData?.items ?? []).map((assignment) => (
        <AssignmentCard key={assignment.id} assignment={assignment} />
      ))}
    </div>
  );
}

export default function CourseAssessmentsPage() {
  return (
    <AppShell>
      <CourseAssessmentsContent />
    </AppShell>
  );
}
