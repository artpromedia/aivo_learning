"use client";

import * as React from "react";
import { useTranslations } from "next-intl";
import type { AnswerResponse } from "@aivo/lesson-shell";
import { cn } from "@/lib/cn";
import { FOCUS_RING } from "./identity";
import type { LessonSessionView, StepPhase } from "@/lib/lesson-shell/useLessonSession";

/**
 * W2 §4.6 feedback card (Aivo redesign): strengths-based verdict with the
 * shell's two treatments — ok (🌟 emerald, title + reasoning body) and retry
 * (💭 warm amber, gentle title + "Try a hint" action; NEVER red screens).
 * `support` (solve-together) and `accepted` keep their existing calm
 * treatments. Body copy is the SERVER's feedback for this answer — the card
 * styles it, never invents it. Polite live region (role="status").
 */
export function FeedbackBanner({
  phase,
  text,
  onTryHint,
  supportNotice,
  tutorName,
  responseInterpretation,
  workedTogether = false,
}: {
  phase: StepPhase;
  text: string | null;
  /** FX09: server credited this pass as guided practice (show-me / worked together). */
  workedTogether?: boolean;
  /** Retry card action — opens the real hint ladder (view.stuck). */
  onTryHint?: () => void;
  supportNotice?: LessonSessionView["supportNotice"];
  tutorName?: string;
  responseInterpretation?: AnswerResponse["responseInterpretation"];
}) {
  const t = useTranslations("learner.lesson");
  if (
    responseInterpretation?.version === "numeric-interpretation/v1" &&
    responseInterpretation.status !== "valid"
  ) {
    return (
      <div role="status" className="rounded-[16px] border border-subtle bg-surface px-4 py-3.5 text-[14.5px] font-bold text-ink" data-testid="response-interpretation-guidance">
        {t(`responseInterpretation.${responseInterpretation.status}`)}
      </div>
    );
  }
  if (
    responseInterpretation?.version === "speech-interpretation/v1" &&
    responseInterpretation.status === "unscored"
  ) {
    return (
      <div role="status" className="rounded-[16px] border border-subtle bg-surface px-4 py-3.5 text-[14.5px] font-bold text-ink" data-testid="response-interpretation-guidance">
        {t("responseInterpretation.unscoredSpeech")}
      </div>
    );
  }
  const supportNoticeLine = supportNotice ? (
    <p role="status" aria-live="polite" data-testid="lesson-support-notice">
      {supportNotice.kind === "none_available"
        ? supportNotice.control === "hint"
          ? t("support.hintUnavailable", { tutor: tutorName ?? "" })
          : t("support.anotherWayUnavailable", { tutor: tutorName ?? "" })
        : t(`support.${supportNotice.kind}`)}
    </p>
  ) : null;
  if (phase === "idle" || !text) return supportNoticeLine;

  if (phase === "right") {
    return (
      <>
        {supportNoticeLine}
        <div
          role="status"
          className="flex items-start gap-3 rounded-[18px] px-4 py-3.5 motion-safe:animate-pop-in"
          style={{
            background: "var(--session-saved-bg, #ECFDF5)",
            border: "1.5px solid var(--session-saved-border, #A7F3D0)",
          }}
        >
          <span className="text-[22px] leading-none" aria-hidden>🌟</span>
          <div className="min-w-0 flex-1">
            <div
              className="text-[14.5px] font-extrabold"
              style={{ color: "#065F46" }}
              data-testid={workedTogether ? "feedback-worked-together" : undefined}
            >
              {workedTogether ? t("workedTogether") : t("feedbackOkTitle")}
            </div>
            <p className="text-[13px] font-semibold leading-relaxed" style={{ color: "#065F46" }}>
              {text}
            </p>
          </div>
        </div>
      </>
    );
  }

  if (phase === "wrong") {
    return (
      <>
        {supportNoticeLine}
        <div
          role="status"
          className="flex flex-wrap items-center gap-3 rounded-[18px] px-4 py-3.5 motion-safe:animate-pop-in"
          style={{
            background: "var(--session-saving-bg, #FFFBEB)",
            border: "1.5px solid var(--session-saving-border, #FDE68A)",
          }}
        >
          <span className="text-[22px] leading-none" aria-hidden>💭</span>
          <div className="min-w-0 flex-1">
            <div className="text-[14.5px] font-extrabold" style={{ color: "#713F12" }}>
              {t("feedbackRetryTitle")}
            </div>
            <p className="text-[13px] font-semibold leading-relaxed" style={{ color: "#713F12" }}>
              {text}
            </p>
          </div>
          {onTryHint && (
            <button
              type="button"
              onClick={onTryHint}
              className={cn(
                "inline-flex min-h-12 shrink-0 items-center rounded-pill px-4 text-[13.5px] font-extrabold text-white",
                FOCUS_RING,
              )}
              style={{ background: "#B45309" }}
            >
              {t("tryHint")}
            </button>
          )}
        </div>
      </>
    );
  }

  const styles: Record<"support" | "accepted", { cls: string; emoji: string }> = {
    support: { cls: "border-cyan-200 bg-cyan-50 text-cyan-900", emoji: "🤝" },
    accepted: { cls: "border-violet-200 bg-violet-50 text-violet-900", emoji: "💜" },
  };
  const { cls, emoji } = styles[phase];

  return (
    <>
      {supportNoticeLine}
      <div role="status" className={cn("flex items-start gap-3 rounded-[16px] border px-4 py-3.5 motion-safe:animate-pop-in", cls)}>
        <span className="text-[20px] leading-none" aria-hidden>{emoji}</span>
        <div className="min-w-0 flex-1">
          {phase === "support" && (
            <div className="text-[11.5px] font-extrabold uppercase tracking-wide text-cyan-700">{t("solveTogether")}</div>
          )}
          <p className="text-[14.5px] font-bold leading-relaxed">{text}</p>
        </div>
      </div>
    </>
  );
}
