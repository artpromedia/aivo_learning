"use client";

import * as React from "react";
import { useTranslations } from "next-intl";
import { HOMEWORK_SHELL, getTutorShell, type SessionSummary, type TutorShellIdentity } from "@aivo/lesson-shell";
import { Button } from "@/components/primitives/Button";
import { tutorInk } from "./identity";

/**
 * Lesson-complete celebration (state 11): stat tiles, the mastery
 * before→after bar (animates from → to, motion-safe) under the tutor's own
 * meter label, the "how it felt" confidence line, the session's story chips
 * (struggle told as story, never penalty), next-up and homework connection,
 * then the two exits. Rendered only after the completion write succeeded —
 * never a fake celebration.
 */
export function CompleteOverlay({ summary, tutor }: { summary: SessionSummary; tutor: TutorShellIdentity }) {
  const t = useTranslations("learner.lesson");
  const from = Math.max(0, Math.min(100, Math.round(summary.masteryFrom)));
  const to = Math.max(0, Math.min(100, Math.round(summary.masteryTo)));
  const [barPct, setBarPct] = React.useState(from);

  // Registry-driven meter label (design: AIVO Learner Shell spec §2): the
  // identity payload carries meterLabel (homework frame → "homework",
  // Harmony → "feeling"). Old payloads without it keep the legacy fallbacks:
  // the homework-desk frame string match, then the client-side registry
  // lookup — so nothing changes for sessions prepared before the field.
  const meterKind =
    tutor.meterLabel ??
    (tutor.shell === HOMEWORK_SHELL.shell ? "homework" : getTutorShell(tutor.slug)?.meterLabel);
  const meterLabel =
    meterKind === "homework" ? t("masteryHomework") : meterKind === "feeling" ? t("masteryFeeling") : t("completeMastery");

  React.useEffect(() => {
    const raf = requestAnimationFrame(() => setBarPct(to));
    return () => cancelAnimationFrame(raf);
  }, [to]);

  const tiles = [
    { label: t("completeStars"), value: summary.stars, emoji: "⭐" },
    { label: t("completeMinutes"), value: summary.mins, emoji: "⏱️" },
    { label: t("completeHints"), value: summary.hintsUsed, emoji: "💡" },
  ];

  return (
    <div className="fixed inset-0 z-[70] overflow-y-auto bg-[linear-gradient(150deg,#ECE7FB_0%,#E9F3F1_55%,#FBEFF4_100%)] px-4 py-10">
      <div
        role="dialog"
        aria-modal="true"
        aria-label={t("completeTitle")}
        className="relative mx-auto max-w-lg rounded-[28px] border border-subtle bg-white p-6 shadow-modal motion-safe:animate-pop-in sm:p-7"
      >
        <span className="absolute -top-3 left-8 text-[22px] motion-safe:animate-floaty" aria-hidden>
          ✨
        </span>
        <span className="absolute -top-4 right-10 text-[24px] motion-safe:animate-floaty" style={{ animationDelay: "1.2s" }} aria-hidden>
          ⭐
        </span>

        <div className="text-center">
          <div className="text-[46px] leading-none" aria-hidden>
            🎉
          </div>
          <h2 className="mt-2 font-heading text-2xl font-bold text-ink">{t("completeTitle")}</h2>
          <p className="mt-1 text-sm font-bold text-muted">{summary.lesson}</p>
        </div>

        <div className="mt-5 grid grid-cols-3 gap-3">
          {tiles.map(({ label, value, emoji }) => (
            <div key={label} className="rounded-[16px] border border-subtle bg-surface px-2 py-3 text-center">
              <div className="text-[18px] leading-none" aria-hidden>
                {emoji}
              </div>
              <div className="mt-1 font-heading text-[22px] font-bold leading-none text-ink">{value}</div>
              <div className="mt-1 text-[11px] font-extrabold text-muted">{label}</div>
            </div>
          ))}
        </div>

        <div className="mt-5">
          <div className="flex items-center justify-between text-[12px] font-extrabold text-muted">
            <span>{meterLabel}</span>
            <span>
              {from}% → {to}%
            </span>
          </div>
          <div
            role="progressbar"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={to}
            aria-label={meterLabel}
            aria-valuetext={`${from}% → ${to}%`}
            className="mt-1.5 h-3 overflow-hidden rounded-pill bg-slate-100"
          >
            <div
              className="h-full rounded-pill motion-safe:transition-[width] motion-safe:duration-[900ms] motion-safe:ease-out"
              style={{ width: `${barPct}%`, background: tutor.color }}
            />
          </div>
        </div>

        {summary.confidence.end && (
          <div
            className="mt-4 rounded-[16px] border px-4 py-3 text-center text-[13.5px] font-extrabold text-ink"
            style={{ background: tutor.tint, borderColor: tutor.border }}
          >
            {t("completeConfidence", { start: summary.confidence.start ?? "—", end: summary.confidence.end })}
          </div>
        )}

        {summary.flagsUsed.length > 0 && (
          <div className="mt-4 flex flex-wrap justify-center gap-1.5">
            {summary.flagsUsed.map((flag) => (
              <span key={flag} className="rounded-pill bg-slate-100 px-3 py-1 text-[12.5px] font-extrabold text-slate-600">
                {flag}
              </span>
            ))}
          </div>
        )}

        <div className="mt-4 rounded-[16px] border px-4 py-3.5" style={{ background: tutor.tint, borderColor: tutor.border }}>
          <div className="text-[11.5px] font-extrabold uppercase tracking-wide" style={{ color: tutorInk(tutor) }}>
            {t("completeNextUp")}
          </div>
          <p className="mt-1 text-[13.5px] font-bold leading-relaxed text-ink">{summary.nextUp}</p>
        </div>

        {summary.homeworkTie && (
          <div className="mt-3 rounded-[16px] border border-subtle bg-surface px-4 py-3.5">
            <div className="text-[11.5px] font-extrabold uppercase tracking-wide text-muted">{t("completeHomeworkTie")}</div>
            <p className="mt-1 text-[13.5px] font-bold leading-relaxed text-ink">{summary.homeworkTie}</p>
          </div>
        )}

        <div className="mt-6 flex flex-col gap-2.5">
          <Button variant="primary" href="/learner/stages" fullWidth>
            {t("completeBack")}
          </Button>
          <Button variant="secondary" href="/learner/stages?summary=1" fullWidth>
            {t("completeShow")}
          </Button>
        </div>
      </div>
    </div>
  );
}
