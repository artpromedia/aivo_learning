"use client";

import * as React from "react";
import { useFocusTrap } from "@aivo/overlay-kit";
import { Medal, Sparkles } from "lucide-react";
import { useTranslations } from "next-intl";
import { getLearnerLevels } from "@/lib/api";
import { useLevelCopy } from "@/lib/levels/useLevelCopy";
import { type SessionSummary, type TutorShellIdentity } from "@aivo/lesson-shell/client";
import type { SyncState } from "@/lib/lesson-shell/readiness";
import { Button } from "@/components/primitives/Button";
import { cn } from "@/lib/cn";
import {
  QuietCelebration,
  useQuietCelebration,
} from "@/components/learner/recognition/QuietCelebration";
import { tutorInk } from "./identity";
import type { LessonRewards } from "@/lib/api/lesson-shell";
import { independentEvidence, rewardsState } from "@/lib/lesson-shell/redteamD03/engagementRecord";
import { LearnerUiIcon, type LearnerUiIconName } from "@/components/learner/LearnerUiIcon";

/**
 * Lesson-complete celebration (state 11): stat tiles, the "how it felt"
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
  rewards,
  probeLearnerId,
  sessionId,
  nextStep,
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
  /**
   * BX04 server-authoritative award echoed by the complete response. The
   * client never awards XP itself; absent (echo failed) renders no reward
   * line rather than a guessed number.
   */
  rewards?: LessonRewards | null;
  /**
   * BX02: set when this lesson was the subject's placement probe. The
   * completion wrote the starting band server-side; the overlay re-reads it
   * from BX04 /levels instead of guessing.
   */
  probeLearnerId?: string | null;
  sessionId?: string | null;
  nextStep?: React.ReactNode;
}) {
  const t = useTranslations("learner.lesson");
  const tr = useTranslations("learner.recognition");
  const tp = useTranslations("learner.progress");
  const td03 = useTranslations("redteamD03");
  const { quiet, reduceMotion } = useQuietCelebration({ override: quietCelebration });
  const headingId = React.useId();
  const done = React.useRef<HTMLDivElement>(null);
  const dialogRef = useFocusTrap<HTMLDivElement>({ active: true, onClose: () => done.current?.querySelector<HTMLElement>('[data-testid="lesson-complete-done"]')?.click() });

  const tiles: { label: string; value: number; icon: LearnerUiIconName }[] = [
    { label: t("completeStars"), value: summary.stars, icon: "star" },
    { label: t("completeMinutes"), value: summary.mins, icon: "clock" },
    { label: t("completeHints"), value: summary.hintsUsed, icon: "lightbulb" },
  ];

  // RT D1 S3 scored-card honesty: the independent-vs-supported split is
  // SERVER-derived and optional — present only where the backend genuinely
  // graded work. Only then does the overlay claim anything was "checked",
  // and only with the server's own numbers. Absent ⇒ the line and the chip
  // simply do not exist; nothing here ever says "mastered".
  const evidence = independentEvidence(summary);
  const independent = evidence.kind === "independent" ? evidence : null;
  const rewardsConfirmed = rewardsState(rewards) === "confirmed";

  return (
    <div
      ref={done}
      data-low-stimulation={quiet ? "true" : "false"}
      className={cn(
        "fixed inset-0 z-[70] overflow-y-auto px-4 py-10",
        !quiet && "bg-[linear-gradient(150deg,#ECE7FB_0%,#E9F3F1_55%,#FBEFF4_100%)]",
      )}
      style={quiet ? { background: "var(--lowstim-page, #F4F5F6)" } : undefined}
    >
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={headingId}
        data-quiet={quiet ? "true" : "false"}
        className="relative mx-auto max-w-lg rounded-lg border border-subtle bg-white p-6 shadow-modal sm:p-7"
      >
        <QuietCelebration
          quiet={quiet}
          reduceMotion={reduceMotion}
          mark={<Sparkles className="mx-auto size-12" aria-hidden />}
          message={quiet ? tr("completeQuiet") : t("completeTitle")}
          as="h2"
          messageId={headingId}
          className="text-center"
          markClassName="text-5xl"
          messageClassName="mt-2 font-heading text-2xl font-bold text-ink"
        />
        <p className="mt-1 text-center text-sm font-bold text-muted">{summary.lesson}</p>

        {independent && (
          <div className="mt-3 text-center">
            <span className="inline-flex items-center gap-1.5 rounded-pill bg-emerald-50 px-3 py-1 text-xs font-extrabold uppercase tracking-wide text-emerald-700">
              {t("completeChecked")}
            </span>
            <p data-testid="complete-independent" className="mt-1.5 text-sm font-extrabold text-ink">
              {t("completeIndependent", { solo: independent.solo, total: independent.total })}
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
            <span className="inline-flex items-center gap-1.5 rounded-pill bg-slate-100 px-3 py-1 text-xs font-extrabold uppercase tracking-wide text-slate-600">
              {t("completeUnscoredChip")}
            </span>
            <p className="mt-1.5 text-sm font-bold leading-relaxed text-muted">
              {t("completeUnscoredBody")}
            </p>
          </div>
        )}

        <div className="mt-5 grid grid-cols-3 gap-3">
          {tiles.map(({ label, value, icon }) => (
            <div key={label} className="rounded-lg border border-subtle bg-surface px-2 py-3 text-center">
              <LearnerUiIcon name={icon} className="mx-auto size-5" />
              <div className="mt-1 font-heading text-xl font-bold leading-none text-ink">{value}</div>
              <div className="mt-1 text-xs font-extrabold text-muted">{label}</div>
            </div>
          ))}
        </div>
        <p data-testid="complete-active-time-note" className="mt-2 text-center text-xs font-semibold text-muted">
          {td03("complete.activeTimeNote")}
        </p>
        {summary.breaks > 0 && (
          <p className="mt-1 text-center text-xs font-semibold text-muted">
            {td03("complete.breaksTaken", { count: summary.breaks })}
          </p>
        )}
        {evidence.kind === "supported_only" && (
          <p data-testid="complete-supported-practice" className="mt-2 text-center text-sm font-bold text-muted">
            {td03("complete.supportedPractice")}
          </p>
        )}

        {summary.completed && (
          <p data-testid="complete-review-later" className="mt-4 text-center text-sm font-semibold text-muted">
            {t("completeReviewLater")}
          </p>
        )}

        {summary.confidence.start && summary.confidence.end && (
          // Both ends or neither. The line reads "how it felt: {start} to
          // {end}", so a missing start used to be drawn as a dash standing in
          // for a feeling nobody recorded. An absent field renders nothing.
          <div
            className="mt-4 rounded-lg border px-4 py-3 text-center text-sm font-extrabold text-ink"
            style={{ background: tutor.tint, borderColor: tutor.border }}
          >
            {t("completeConfidence", { start: summary.confidence.start, end: summary.confidence.end })}
          </div>
        )}

        {summary.flagsUsed.length > 0 && (
          <div className="mt-4 flex flex-wrap justify-center gap-1.5">
            {summary.flagsUsed.map((flag) => (
              <span key={flag} className="rounded-pill bg-slate-100 px-3 py-1 text-xs font-extrabold text-slate-600">
                {flag}
              </span>
            ))}
          </div>
        )}

        <div className="mt-4 rounded-lg border px-4 py-3.5" style={{ background: tutor.tint, borderColor: tutor.border }}>
          <div className="text-xs font-extrabold uppercase tracking-wide" style={{ color: tutorInk(tutor) }}>
            {t("completeNextUp")}
          </div>
          <p className="mt-1 text-sm font-bold leading-relaxed text-ink">{summary.nextUp}</p>
        </div>
        {nextStep}

        {summary.homeworkTie && (
          <div className="mt-3 rounded-lg border border-subtle bg-surface px-4 py-3.5">
            <div className="text-xs font-extrabold uppercase tracking-wide text-muted">{t("completeHomeworkTie")}</div>
            <p className="mt-1 text-sm font-bold leading-relaxed text-ink">{summary.homeworkTie}</p>
          </div>
        )}

        {/* RT D1 S3 footer: the honest outbox tail after a SUCCESSFUL
            completion write. Nothing depends on waiting here — the learner
            can leave, retries are automatic, and no spinner is unbounded
            (the motion-safe pulse is decoration on a live region, not a
            wait gate). Rendered only for a real pending state. */}
        {probeLearnerId ? <ProbeResultLine learnerId={probeLearnerId} tutor={tutor} /> : null}
        <div className="mt-4 text-center">
          <h3 className="text-xs font-extrabold uppercase tracking-wide text-muted">{td03("complete.rewardsHeading")}</h3>
          <p className="mt-1 text-xs font-semibold text-muted">{td03("complete.rewardsNote")}</p>
        </div>
        {rewardsConfirmed && rewards && (
          <div data-testid="complete-rewards" className="mt-4 rounded-lg border border-subtle bg-surface px-4 py-3 text-center">
            <p className="text-sm font-extrabold text-ink">
              {tp("xpEarned", { xp: rewards.xpAwarded })} · {tp("levelNow", { level: rewards.level })}
            </p>
            {rewards.newBadges.length > 0 && (
              <p data-testid="complete-rewards-badges" className="mt-1 text-xs font-bold text-teal-700">
                {tp("newBadges", { count: rewards.newBadges.length })}
              </p>
            )}
          </div>
        )}
        {/* IX01: no echo = the durable award is still landing; never a guessed number. */}
        {!rewardsConfirmed && (
          <p data-testid="complete-rewards-pending" role="status" className="mt-4 text-center text-sm font-semibold text-muted">
            {td03("complete.rewardsNotConfirmed")}
          </p>
        )}
        {rewardsConfirmed && rewards?.levelUp && (
          <div
            role="status"
            data-testid="complete-level-up"
            data-reduced-motion={reduceMotion ? "true" : "false"}
            className={cn(
              "mt-4 rounded-lg bg-[linear-gradient(135deg,#EDE7FE,#E6F6F2)] px-5 py-5 text-center",
              !reduceMotion && !quiet && "motion-safe:animate-[pulse_1.6s_ease-in-out_2]",
            )}
          >
            {!quiet && <Medal className="mx-auto size-8" aria-hidden />}
            <p className="font-heading text-lg font-bold text-ink">{tp("levelUpTitle", { level: rewards.levelUp.to })}</p>
            <p className="mt-1 text-sm font-semibold text-muted">{tp("levelUpBody", { from: rewards.levelUp.from, to: rewards.levelUp.to })}</p>
            <a
              href={`/learner/path/${encodeURIComponent(tutor.slug)}`}
              data-testid="complete-level-up-path"
              className="mt-3 inline-flex min-h-[44px] items-center text-sm font-extrabold text-primary"
            >
              {tp("levelUpNext")} →
            </a>
          </div>
        )}
        {(syncState === "syncing" || syncState === "offline") && (
          <p
            role="status"
            data-testid="complete-sync-footer"
            className="mt-4 flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-left text-xs font-bold leading-relaxed text-amber-800"
          >
            <LearnerUiIcon
              name={syncState === "syncing" ? "repeat" : "wifiOff"}
              className={cn("mt-0.5 size-4", syncState === "syncing" && "motion-safe:animate-pulse")}
            />
            {syncState === "syncing" ? t("completeSyncFooter") : t("completeSyncOffline")}
          </p>
        )}

        <div className="mt-6 flex flex-col gap-2.5">
          <Button variant="primary" href="/learner/stages" fullWidth data-testid="lesson-complete-done">
            {t("completeBack")}
          </Button>
          {sessionId ? (
            <Button
              variant="secondary"
              href={`/learner/lessons/${encodeURIComponent(sessionId)}`}
              fullWidth
              data-testid="lesson-complete-next"
            >
              {t("completeSeeLesson")}
            </Button>
          ) : null}
        </div>
      </div>
    </div>
  );
}

/** "{tutor} starts you at Level {band}" after a placement probe; silent until the server has a band. */
function ProbeResultLine({ learnerId, tutor }: { learnerId: string; tutor: TutorShellIdentity }) {
  const t = useTranslations("learner.lesson.goal");
  const levelCopy = useLevelCopy("learner");
  const [band, setBand] = React.useState<string | null>(null);
  React.useEffect(() => {
    let live = true;
    void getLearnerLevels(learnerId).then((r) => {
      if (!live || r.status !== "success") return;
      const row = (r.data ?? []).find((l) => l.tutorSlug === tutor.slug);
      setBand(row?.deliveryBand ?? null);
    });
    return () => { live = false; };
  }, [learnerId, tutor.slug]);
  if (!band) return null;
  return (
    <p data-testid="complete-probe-result" role="status" className="mt-3 text-center font-heading text-lg font-bold text-ink">
      {t("probeDone", { tutor: tutor.name, level: levelCopy({ deliveryBand: band, gradeBand: null }).label })}
    </p>
  );
}
