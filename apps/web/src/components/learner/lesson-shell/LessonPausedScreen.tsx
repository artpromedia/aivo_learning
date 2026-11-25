"use client";

export interface PausedLessonResume {
  sessionId: string;
  lessonTitle: string;
}

export function LessonPausedScreen({
  resume,
  onResume,
  onRetry,
  onBack,
}: {
  resume: PausedLessonResume | null;
  onResume: (sessionId: string) => void;
  onRetry: () => void;
  onBack: () => void;
}) {
  return (
    <section className="mx-auto flex max-w-md flex-col items-center gap-4 px-5 py-16 text-center" data-testid="lesson-paused-screen" role="status">
      <h2 className="font-heading text-xl font-extrabold text-ink">Lessons are paused for now</h2>
      <p className="text-sm font-semibold leading-relaxed text-muted">Your saved work is safe.</p>
      {resume && (
        <button
          type="button"
          onClick={() => onResume(resume.sessionId)}
          className="min-h-12 w-full rounded-input bg-violet-700 px-5 py-3 font-bold text-white"
        >
          Keep going with {resume.lessonTitle}
        </button>
      )}
      <button type="button" onClick={onRetry} className="min-h-12 w-full rounded-input border px-5 py-3 font-bold text-ink">
        Try again
      </button>
      <button type="button" onClick={onBack} className="min-h-12 w-full rounded-input px-5 py-3 font-bold text-muted">
        Back to Today
      </button>
    </section>
  );
}
