"use client";

import * as React from "react";
import { useTranslations } from "next-intl";
import { Check } from "lucide-react";
import { LearnerUiIcon } from "@/components/learner/LearnerUiIcon";
import type { ClientLesson, RenderProfile, TutorShellIdentity } from "@aivo/lesson-shell/client";
import { cn } from "@/lib/cn";
import { FOCUS_RING, PRIMARY_CTA_STYLE, ringStyle, tutorInk } from "./identity";

export interface WelcomeCardProps {
  lesson: ClientLesson;
  renderProfile: RenderProfile | null;
  tutor: TutorShellIdentity;
  busy: boolean;
  onStart: () => void;
  onNotToday: () => void;
  /**
   * Pre-lesson explainer surface (ADR 0017), mounted between the welcome
   * content and the actions (design §4 order). Absent = feature off — the
   * card renders exactly as before.
   */
  explainerSlot?: React.ReactNode;
  /**
   * Onboarding decision 5 (docs/onboarding/dob-grade-wire-contract.md): the
   * prepare answered `placement_deferred`, so this lesson serves at the
   * enrolled grade's entry level. A light note, no grade label — never a
   * block or a claim about the learner's measured level.
   */
  placementDeferred?: boolean;
}

/** "Lesson ready" welcome: objective, prior knowledge, goal and the why. */
export function WelcomeCard({ lesson, renderProfile, tutor, busy, onStart, onNotToday, explainerSlot, placementDeferred }: WelcomeCardProps) {
  const t = useTranslations("learner.lesson");
  return (
    <section className="space-y-4">
      <h2 className="font-heading text-xl font-bold leading-snug text-ink">{t("todayWeLearn", { title: lesson.title })}</h2>
      <p className="text-sm font-semibold leading-relaxed text-muted">{lesson.objective}</p>
      {placementDeferred && (
        <p data-testid="placement-deferred-note" className="text-sm font-semibold leading-relaxed text-muted">
          {t("placementDeferred.note")}
        </p>
      )}

      {lesson.already.length > 0 && (
        <div className="rounded-lg border border-subtle bg-surface px-4 py-3.5">
          <div className="text-xs font-extrabold uppercase tracking-wide text-muted">{t("alreadyKnow")}</div>
          <ul className="mt-2 space-y-1.5">
            {lesson.already.map((item) => (
              <li key={item} className="flex items-start gap-2 text-sm font-bold text-ink">
                <span className="mt-0.5 grid size-5 shrink-0 place-items-center rounded-full bg-emerald-100">
                  <Check className="size-3 text-emerald-600" strokeWidth={3.5} aria-hidden />
                </span>
                {item}
              </li>
            ))}
          </ul>
        </div>
      )}

      <div className="grid gap-3 sm:grid-cols-2">
        <div className="rounded-lg border px-4 py-3.5" style={{ background: tutor.tint, borderColor: tutor.border }}>
          <div className="text-xs font-extrabold uppercase tracking-wide" style={{ color: tutorInk(tutor) }}>
            {t("byEnd")}
          </div>
          <p className="mt-1 text-sm font-bold leading-relaxed text-ink">{lesson.byEnd}</p>
        </div>
        <div className="rounded-lg border border-subtle bg-surface px-4 py-3.5">
          <div className="text-xs font-extrabold uppercase tracking-wide text-muted">{t("whyItMatters")}</div>
          <p className="mt-1 text-sm font-bold leading-relaxed text-ink">{lesson.why}</p>
        </div>
      </div>

      {renderProfile?.brainLine && (
        <p className="rounded-lg border border-dashed border-violet-200 bg-violet-50/70 px-4 py-3 text-xs font-semibold leading-relaxed text-violet-900">
          <LearnerUiIcon name="sparkles" className="mr-1 inline size-4 align-text-bottom" />
          {renderProfile.brainLine}
        </p>
      )}

      {explainerSlot}

      <div className="flex flex-col gap-2.5 sm:flex-row">
        <button
          type="button"
          data-testid="lesson-start"
          disabled={busy}
          onClick={onStart}
          className={cn(
            "min-h-[56px] flex-1 rounded-lg font-heading text-lg font-bold text-white shadow-purple transition disabled:opacity-60",
            FOCUS_RING,
          )}
          style={PRIMARY_CTA_STYLE}
        >
          {t("startLesson")}
        </button>
        <button
          type="button"
          disabled={busy}
          onClick={onNotToday}
          className={cn(
            "min-h-[56px] rounded-lg border border-subtle bg-white px-6 font-heading text-base font-bold text-muted transition hover:bg-surface focus-visible:ring-primary disabled:opacity-60",
            FOCUS_RING,
          )}
        >
          {t("notToday")}
        </button>
      </div>
    </section>
  );
}
