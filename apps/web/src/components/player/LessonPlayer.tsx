'use client';

import type { LessonDTO } from '@edusphere/shared';

interface LessonPlayerProps {
  lesson: LessonDTO;
  isCompleted?: boolean;
  onMarkComplete?: (lessonId: string) => void;
  onVideoProgress?: (lessonId: string, seconds: number) => void;
}

export function LessonPlayer({
  lesson,
  isCompleted = false,
  onMarkComplete,
  onVideoProgress,
}: LessonPlayerProps) {
  const showVideo = lesson.type === 'VIDEO' || lesson.type === 'MIXED';
  const showDoc = lesson.type === 'DOCUMENT' || lesson.type === 'MIXED';

  return (
    <section
      aria-label={`Lesson player for ${lesson.title}`}
      className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm"
    >
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-4">
        <div>
          <span className="rounded bg-slate-100 px-2 py-0.5 text-xs font-semibold text-slate-700">
            {lesson.type}
          </span>
          <h2 className="mt-1 text-xl font-bold text-slate-900">{lesson.title}</h2>
          <p className="text-xs text-slate-500">
            Estimated duration: {Math.max(1, Math.round(lesson.durationSeconds / 60))} min
          </p>
        </div>

        {onMarkComplete && (
          <button
            type="button"
            onClick={() => onMarkComplete(lesson.id)}
            disabled={isCompleted}
            className={`rounded-lg px-4 py-2 text-sm font-semibold transition ${
              isCompleted
                ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                : 'bg-indigo-600 text-white hover:bg-indigo-500'
            }`}
          >
            {isCompleted ? 'Completed' : 'Mark Lesson Complete'}
          </button>
        )}
      </div>

      {showVideo && (
        <div className="mt-5">
          {lesson.videoUrl ? (
            <video
              controls
              aria-label={`Video for ${lesson.title}`}
              className="w-full max-h-[420px] rounded-lg bg-slate-950"
              src={lesson.videoUrl}
              onTimeUpdate={(e) => {
                if (onVideoProgress) {
                  onVideoProgress(lesson.id, Math.floor(e.currentTarget.currentTime));
                }
              }}
            >
              <track kind="captions" label="English captions" />
            </video>
          ) : (
            <div className="rounded-lg border border-dashed border-slate-300 bg-slate-50 p-6 text-sm text-slate-500">
              No video stream URL attached to this lesson yet.
            </div>
          )}
        </div>
      )}

      {showDoc && (
        <article className="mt-5 whitespace-pre-wrap rounded-lg bg-slate-50 p-5 text-sm leading-relaxed text-slate-800">
          {lesson.contentMarkdown || 'No written content provided for this lesson.'}
        </article>
      )}
    </section>
  );
}
