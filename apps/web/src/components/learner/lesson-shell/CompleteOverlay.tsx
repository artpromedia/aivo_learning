"use client";

import * as React from "react";
import { useTranslations } from "next-intl";
import { HOMEWORK_SHELL, getTutorShell, type SessionSummary, type TutorShellIdentity } from "@aivo/lesson-shell";
import type { SyncState } from "@/lib/lesson-shell/readiness";
import { Button } from "@/components/primitives/Button";
import { cn } from "@/lib/cn";
import {
  QuietCelebration,
  useQuietCelebration,
} from "@/components/learner/recognition/QuietCelebration";
import { tutorInk } from "./identity";

/**
 * Lesson-complete celebration (state 11): stat tiles, the mastery
 * before/after bar under the tutor's own meter label, the "how it felt"
 * confidence line, the session's story chips (struggle told as story, never
 * penalty), next-up and homework connection, then the two exits. Rendered only
 * after the completion write succeeded, never a fake celebration.
 *
 * QUIET MODE (design handoff D6). The learner's `quietCelebration` preference
 * reaches this overlay through {@link useQuietCelebration}, the same resolver
 * the recognition page uses, so "quiet everywhere" holds at the one moment it
 * matters most. When it is on, this screen keeps every honest fact and drops
 * the party: no confetti mark, no animation, no sound (there is none here to
 * begin with, and none may be added), and the heading becomes a plain line.
 * The mastery bar renders at its final value rather than growing into it.
 *
 * At most ONE celebration animation plays per completion, and only when the
 * device has not asked for reduced motion. The two looping floaty sparkles
 * this screen used to carry are gone: three simultaneous animations, one of
 * them infinite, was three more than the motion budget allows.
 */
export function CompleteOverlay({
  summary,
  tutor,
  quietCelebration,
  syncState,
}: {
  summary: SessionSummary;
  tutor: TutorShellIdentity;
  /**
   * Explicit override for a caller that already read the preference. Left
   * undefined, the overlay resolves it itself from the learner the app shell
   * published, so no caller has to be changed for quiet mode to be honoured.
   */
  quietCelebration?: boolean;
  /**
   * RT D1 S3 completion sync honesty. The completion write itself already
   * succeeded (this overlay never renders otherwise); this reports the
   * DURABLE OUTBOX tail: "syncing" shows the calm "results saved · still
   * syncing" line, "offline" the saved-here variant. "synced" or absent
   * renders nothing — silence, never a fabricated "all synced" claim from
   * a caller that does not know.
   */
  syncState?: SyncState;
}) {
  const t = useTranslations("learner.lesson");
  const tr = useTranslations("learner.recognition");
  const { quiet, reduceMotion } = useQuietCelebration({ override: quietCelebration });
  const from = Math.max(0, Math.min(100, Math.round(summary.masteryFrom)));
  const to = Math.max(0, Math.min(100, Math.round(summary.masteryTo)));
  const headingId = React.useId();
  const [barPct, setBarPct] = React.useState(from);

  // Registry-driven meter label (design: AIVO Learner Shell spec §2): the
  // identity payload carries meterLabel (homework frame → "homework",
  // Harmony → "feeling"). Old payloads without it keep the legacy fallbacks:
  // the homework-desk frame string match, then the client-side registry
  // lookup, so nothing changes for sessions prepared before the field.
  const meterKind =
    tutor.meterLabel ??
    (tutor.shell === HOMEWORK_SHELL.shell ? "homework" : getTutorShell(tutor.slug)?.meterLabel);
  const meterLabel =
    meterKind === "homework" ? t("masteryHomework") : meterKind === "feeling" ? t("masteryFeeling") : t("completeMastery");

  // Growing the bar is part of the celebration, so quiet mode and reduced
  // motion both get the finished value straight away. The NUMBER is identical
  // either way: only the way it arrives changes.
  const animateBar = !quiet && !reduceMotion;
  React.useEffect(() => {
    if (!animateBar) {
      setBarPct(to);
      return;
    }
    const raf = requestAnimationFrame(() => setBarPct(to));
    return () => cancelAnimationFrame(raf);
  }, [to, animateBar]);

  const tiles = [
    { label: t("completeStars"), value: summary.stars, emoji: "⭐" },
    { label: t("completeMinutes"), value: summary.mins, emoji: "⏱️" },
    { label: t("completeHints"), value: summary.hintsUsed, emoji: "💡" },
  ];

  // RT D1 S3 scored-card honesty: the independent-vs-supported split is
  // SERVER-derived and optional — present only where the backend genuinely
  // graded work. Only then does the overlay claim anything was "checked",
  // and only with the server's own numbers. Absent ⇒ the line and the chip
  // simply do not exist; nothing here ever says "mastered".
  const independent = summary.independent ?? null;
  const gradedTotal = independent ? independent.solo + independent.supported : 0;

  return (
    <div className="fixed inset-0 z-[70] overflow-y-auto bg-[linear-gradient(150deg,#ECE7FB_0%,#E9F3F1_55%,#FBEFF4_100%)] px-4 py-10">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby={headingId}
        data-quiet={quiet ? "true" : "false"}
        className="relative mx-auto max-w-lg rounded-[28px] border border-subtle bg-white p-6 shadow-modal sm:p-7"
      >
        <QuietCelebration
          quiet={quiet}
          reduceMotion={reduceMotion}
          mark="🎉"
          message={quiet ? tr("completeQuiet") : t("completeTitle")}
          as="h2"
          messageId={headingId}
          className="text-center"
          markClassName="text-[46px]"
          messageClassName="mt-2 font-heading text-2xl font-bold text-ink"
        />
        <p className="mt-1 text-center text-sm font-bold text-muted">{summary.lesson}</p>

        {independent && gradedTotal > 0 && (
          <div className="mt-3 text-center">
            <span className="inline-flex items-center gap-1.5 rounded-pill bg-emerald-50 px-3 py-1 text-[11.5px] font-extrabold uppercase tracking-wide text-emerald-700">
              {t("completeChecked")}
            </span>
            <p data-testid="complete-independent" className="mt-1.5 text-[13.5px] font-extrabold text-ink">
              {t("completeIndependent", { solo: independent.solo, total: gradedTotal })}
            </p>
          </div>
        )}

        {/* RT D1 S3 unscored card: rendered ONLY on the explicit server
            discriminator (scored === false — an honestly ungradable
            session). A legacy summary without the field renders neither
            claim. Dignity holds: finishing is celebrated above; this line
            only keeps the record honest about progress impact. */}
        {summary.scored === false && (
          <div className="mt-3 text-center" data-testid="complete-unscored">
            <span className="inline-flex items-center gap-1.5 rounded-pill bg-slate-100 px-3 py-1 text-[11.5px] font-extrabold uppercase tracking-wide text-slate-600">
              {t("completeUnscoredChip")}
            </span>
            <p className="mt-1.5 text-[13px] font-bold leading-relaxed text-muted">
              {t("completeUnscoredBody")}
            </p>
          </div>
        )}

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

        {(summary.progression?.approvedForPromotion === true || meterKind === "homework" || meterKind === "feeling") && (<div className="mt-5">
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
              className={cn(
                "h-full rounded-pill",
                animateBar && "motion-safe:transition-[width] motion-safe:ease-out",
              )}
              style={{
                width: `${barPct}%`,
                background: tutor.color,
                ...(animateBar ? { transitionDuration: "var(--dur-slow)" } : {}),
              }}
            />
          </div>
        </div>

        )}

        {summary.confidence.start && summary.confidence.end && (
          // Both ends or neither. The line reads "how it felt: {start} to
          // {end}", so a missing start used to be drawn as a dash standing in
          // for a feeling nobody recorded. An absent field renders nothing.
          <div
            className="mt-4 rounded-[16px] border px-4 py-3 text-center text-[13.5px] font-extrabold text-ink"
            style={{ background: tutor.tint, borderColor: tutor.border }}
          >
            {t("completeConfidence", { start: summary.confidence.start, end: summary.confidence.end })}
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

        {/* RT D1 S3 footer: the honest outbox tail after a SUCCESSFUL
            completion write. Nothing depends on waiting here — the learner
            can leave, retries are automatic, and no spinner is unbounded
            (the motion-safe pulse is decoration on a live region, not a
            wait gate). Rendered only for a real pending state. */}
        {(syncState === "syncing" || syncState === "offline") && (
          <p
            role="status"
            data-testid="complete-sync-footer"
            className="mt-4 flex items-start gap-2 rounded-[14px] border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-left text-[12.5px] font-bold leading-relaxed text-amber-800"
          >
            <span aria-hidden className={cn("mt-0.5", syncState === "syncing" && "motion-safe:animate-pulse")}>
              {syncState === "syncing" ? "⟳" : "📴"}
            </span>
            {syncState === "syncing" ? t("completeSyncFooter") : t("completeSyncOffline")}
          </p>
        )}

        <div className="mt-6 flex flex-col gap-2.5">
          <Button variant="primary" href="/learner/stages" fullWidth data-testid="lesson-complete-done">
            {t("completeBack")}
          </Button>
          <Button variant="secondary" href="/learner/stages?summary=1" fullWidth data-testid="lesson-complete-next">
            {t("completeShow")}
          </Button>
        </div>
      </div>
    </div>
  );
}
