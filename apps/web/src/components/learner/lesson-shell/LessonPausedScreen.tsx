"use client";

import { useTranslations } from "next-intl";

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
  const t = useTranslations("learner.lesson.servingPaused");
  const tc = useTranslations("common.actions");
  const tReview = useTranslations("learner.review");
  return (
    <section className="mx-auto flex max-w-md flex-col items-center gap-4 px-5 py-16 text-center" data-testid="lesson-paused-screen" role="status">
      <h2 className="font-heading text-xl font-extrabold text-ink">{t("title")}</h2>
      <p className="text-sm font-semibold leading-relaxed text-muted">{t("savedWork")}</p>
      {resume && (
        <button
          type="button"
          onClick={() => onResume(resume.sessionId)}
          className="min-h-12 w-full rounded-input bg-action px-5 py-3 font-bold text-action-fg"
        >
          {t("resume", { title: resume.lessonTitle })}
        </button>
      )}
      <button type="button" onClick={onRetry} className="min-h-12 w-full rounded-input border px-5 py-3 font-bold text-ink">
        {tc("tryAgain")}
      </button>
      <button type="button" onClick={onBack} className="min-h-12 w-full rounded-input px-5 py-3 font-bold text-muted">
        {tReview("backToday")}
      </button>
    </section>
  );
}
