"use client";

/**
 * MissionCard: the one thing to start, as the SERVER derived it (redesign
 * slice D2, boards 1a warm band, 1b dense band, 1c safe_unknown, 1d offline).
 *
 * This card is the repo's sharpest no-fabrication surface, so the rules are
 * spelled out rather than implied:
 *
 *  · PROGRESS COMES FROM TWO FIELDS OR NOT AT ALL. A segmented bar and the
 *    "Step 3 of 6" line render only when the mission carries BOTH
 *    currentStepIndex and totalSteps. One without the other renders the
 *    "saved at step N" line and no bar. Neither renders nothing. There is no
 *    percentage anywhere in this file, and none may be added: the acceptance
 *    probes read the DOM for "%".
 *  · MINUTES ARE NEVER COMPUTED HERE. estimatedMinutesRemaining is null on
 *    every deployment today because no lesson carries timing. The card says
 *    where the learner was saved instead. Multiplying remaining steps by a
 *    guess would be a fabricated read.
 *  · THE DUE CHIP NEEDS A REAL dueAt, and it says so in words, never in
 *    colour alone. A deadline that has passed keeps calm copy: the learner is
 *    not behind, the work is simply still open.
 *  · THE CTA IS A REAL LINK. /learner/stage/{tutorSlug}?resume={sessionId}
 *    resumes the exact saved session (prepare honours the id and falls back
 *    to a fresh lesson server-side if it has gone). No click handler stands
 *    between the learner and their lesson.
 *  · TIMED PRESSURE IS OFF UNTIL WE KNOW WHO THIS IS. When the profile read
 *    has not landed, the caller passes allowDueChip={false} and no deadline
 *    is shown at all (slice D0).
 *
 * Band presentation comes from the resolved age register, never from a
 * hardcoded age check: prek2 and g35 get the warm card with emoji glyphs
 * beside their labels, g912 gets the dense card with a plain-language why and
 * no mascot voice, g68 sits between the two.
 */

import * as React from "react";
import Link from "next/link";
import { useFormatter, useTranslations } from "next-intl";
import { Lightbulb, Play, Sparkles } from "lucide-react";
import { getTutorShell } from "@aivo/lesson-shell/client";
import { SessionChip, TutorAvatar } from "@aivo/learner-ui";
import type { MissionDTO, MissionWhyKey } from "@/lib/api/learner-home";
import { trackLearnerEvent } from "@/lib/learner-analytics";
import { cn } from "@/lib/cn";
import type { LearnerHomePresentation } from "@/components/home/contract";
import { dueCopyKey, dueDescriptor } from "./due";

export interface MissionCardProps {
  mission: MissionDTO;
  presentation: LearnerHomePresentation;
  /** Minimum primary-CTA height: the density floor or the register height, whichever is larger. */
  ctaMinHeight: number;
  /** Concurrent-animation budget for this mode. 0 means no transitions at all. */
  motionBudget: number;
  narrow?: boolean;
  /**
   * Deadlines are suppressed until the profile read has landed: identity
   * integrity is not established, so timed pressure is off (slice D0).
   */
  allowDueChip?: boolean;
  /** Painted from a cache older than 24h: the card carries an honest "as of" line. */
  staleAsOf?: string | null;
  /** Real device connectivity, so the card can be honest about what needs a network. */
  offline?: boolean;
}

/** Analytics ids are snake_case bounded identifiers; the wire keys are not. */
const WHY_EVENT_ID: Readonly<Record<MissionWhyKey, string>> = {
  resumeSaved: "resume_saved",
  dueSoon: "due_soon",
  classGoal: "class_goal",
  nextSkill: "next_skill",
  pickTutor: "pick_tutor",
};

/** Mission kinds in the closed analytics vocabulary. */
export const MISSION_KIND_EVENT_ID = {
  continue: "continue",
  homeworkFirst: "homework_first",
  start: "start",
  chooseTutor: "choose_tutor",
} as const;

const tutorName = (slug: string) => getTutorShell(slug)?.name ?? slug;
const tutorTint = (slug: string) => getTutorShell(slug)?.tint ?? "var(--brand-wash)";

/**
 * The deep link that resumes the EXACT saved session. Exported so the tests
 * that lock the resume contract read the same function the card renders.
 */
export function missionHref(mission: MissionDTO): string {
  if (mission.kind === "homeworkFirst") return "/learner/homework";
  if (!mission.tutorSlug) return "/learner/stages";
  const base = `/learner/stage/${encodeURIComponent(mission.tutorSlug)}`;
  return mission.resumeSessionId
    ? `${base}?resume=${encodeURIComponent(mission.resumeSessionId)}`
    : base;
}

export function MissionCard({
  mission,
  presentation: p,
  ctaMinHeight,
  motionBudget,
  narrow = false,
  allowDueChip = true,
  staleAsOf = null,
  offline = false,
}: MissionCardProps) {
  const t = useTranslations("learner.home");
  const format = useFormatter();
  const headingId = React.useId();
  const whyReported = React.useRef(false);

  // Register, from the resolved band. Warm bands get glyphs and mascot voice;
  // the oldest band gets the dense card and plain language.
  const warm = p.ageBand === "prek2" || p.ageBand === "g35";
  const dense = p.ageBand === "g912";
  const still = motionBudget <= 0;
  const safeUnknown = p.mode === "safe_unknown";

  const slug = mission.tutorSlug;
  const tutor = slug ? tutorName(slug) : null;

  const step = mission.currentStepIndex;
  const total = mission.totalSteps;
  // The one place progress is decided. Both fields or no indicator at all.
  const hasProgress = step !== null && total !== null && total > 0 && step < total;
  const displayStep = step === null ? null : step + 1;

  const due = allowDueChip ? dueDescriptor(mission.dueAt) : null;

  const whyValues = mission.whyParams ?? {};
  const whyKey = mission.whyKey;
  // resumeSaved is the only why line that takes placeholders; without them the
  // sentence cannot be rendered, so it is not rendered.
  const whyReady =
    whyKey !== null &&
    !safeUnknown &&
    (whyKey !== "resumeSaved" ||
      (typeof whyValues.step === "string" && typeof whyValues.total === "string"));

  // The server owns the title. When it has none, the card names the ACTION
  // rather than inventing a lesson name for a lesson nobody has picked yet.
  const title =
    mission.title ??
    (mission.kind === "homeworkFirst"
      ? t("mission.homeworkTitle")
      : mission.kind === "start"
        ? t("mission.startTitle")
        : t("mission.pickTutor"));

  const kicker =
    mission.kind === "continue" && tutor
      ? t("mission.kickerContinue", { tutor })
      : mission.kind === "homeworkFirst"
        ? t("mission.kickerHomework")
        : mission.kind === "start" && tutor
          ? t("mission.kickerStart", { tutor })
          : t("mission.kickerPick");

  const ctaLabel =
    mission.nextExpectedAction === "start_lesson"
      ? mission.estimatedMinutesRemaining === null
        ? t("mission.startWithTitle", { title })
        : t("mission.startWithMinutes", {
            title,
            minutes: mission.estimatedMinutesRemaining,
          })
      : mission.nextExpectedAction === "open_homework"
        ? t("mission.homeworkCta")
        : mission.nextExpectedAction === "choose_tutor"
          ? t("mission.pickTutorCta")
          : p.profile === "non_verbal" || p.profile === "pre_symbolic"
            ? t("ctaGo")
            : mission.resumeSessionId
              ? dense
                ? t("ctaResume")
                : t("ctaContinue", { tutor: tutor ?? "" })
              : dense
                ? t("ctaStartUnit")
                : tutor
                  ? t("ctaStart", { tutor })
                  : t("mission.pickTutorCta");

  const href = missionHref(mission);

  return (
    <section
      aria-labelledby={headingId}
      data-testid="mission-card"
      data-mission-kind={mission.kind}
      className="relative overflow-hidden bg-white"
      style={{
        borderRadius: p.vars.radius,
        border: "1px solid var(--learner-warm-card-border)",
        boxShadow: "0 10px 28px rgb(var(--brand-600-rgb)/0.10)",
        padding: narrow ? 16 : dense ? 18 : 22,
      }}
    >
      <span
        aria-hidden
        className="absolute inset-x-0 top-0 h-1.5 opacity-90"
        style={{ background: "linear-gradient(90deg, var(--brand-600), var(--brand-700))" }}
      />
      <div className={cn("flex gap-4", safeUnknown ? "flex-col items-center text-center" : "items-start")}>
        {slug && (
          <TutorAvatar
            name={tutor ?? slug}
            src={`/images/tutors/${slug}.png`}
            tintColor={tutorTint(slug)}
            size={safeUnknown ? 88 : p.vars.tutorAvatar}
          />
        )}
        <div className={cn("min-w-0", safeUnknown ? "w-full" : "flex-1")}>
          <div
            className="text-xs font-extrabold uppercase tracking-[0.06em]"
            style={{ color: "var(--brand-800)" }}
          >
            {kicker}
          </div>

          <h2
            id={headingId}
            className="my-1 font-heading font-semibold leading-tight"
            style={{ fontSize: p.vars.h2, color: "var(--learner-warm-ink)" }}
          >
            {title}
          </h2>

          {mission.kind === "chooseTutor" && (
            <p className="mb-1 text-base" style={{ color: "var(--learner-warm-ink-soft)" }}>
              {t("mission.pickTutorBody")}
            </p>
          )}

          {/* Progress. Both fields or nothing: see the header rules. */}
          {hasProgress && displayStep !== null && total !== null && (
            <div className="mt-2">
              <span
                aria-hidden
                className="mb-1.5 flex gap-1"
                style={{ maxWidth: 260 }}
              >
                {Array.from({ length: total }, (_, i) => (
                  <span
                    key={i}
                    className="h-2 flex-1 rounded-pill"
                    style={{
                      background:
                        i < displayStep - 1
                          ? "var(--brand-700)"
                          : i === displayStep - 1
                            ? "var(--brand-400)"
                            : "var(--learner-warm-stage-idle)",
                      outline:
                        i === displayStep - 1
                          ? "2px solid var(--brand-600)"
                          : undefined,
                    }}
                  />
                ))}
              </span>
              <p
                className="text-sm font-bold"
                style={{ color: "var(--learner-warm-ink-soft)" }}
              >
                {t("mission.stepOf", { step: displayStep, total })}
              </p>
            </div>
          )}

          {/* No step total: say where the lesson was saved, never how long is
              left. A step index the totals cannot corroborate says nothing. */}
          {!hasProgress && displayStep !== null && total === null && (
            <p
              className="mt-2 text-sm font-bold"
              style={{ color: "var(--learner-warm-ink-soft)" }}
            >
              {t("mission.savedAtStep", { step: displayStep })}
            </p>
          )}

          {!hasProgress && displayStep === null && mission.kind === "continue" && (
            <div className="mt-2">
              <SessionChip state="saved" label={t("savedChip")} />
            </div>
          )}

          <div className="mt-2 flex flex-wrap items-center gap-2">
            {due && (
              <span
                data-testid="mission-due"
                className="inline-flex items-center rounded-pill px-3 py-1 text-sm font-extrabold"
                style={{
                  background: "var(--state-degraded-bg, #FFFBEB)",
                  color: "var(--state-degraded-fg, #92400E)",
                  border: "1px solid var(--state-degraded-fg, #92400E)",
                  minHeight: 32,
                }}
              >
                {t(`mission.${dueCopyKey(due.tone)}`, {
                  date: format.dateTime(due.at, { month: "short", day: "numeric" }),
                })}
              </span>
            )}

            {/* Offline readiness is a SERVER field. "cached" has never been
                returned yet, so this chip stays absent rather than reassuring. */}
            {offline && mission.offlineAvailability === "cached" && (
              <span
                className="inline-flex items-center rounded-pill px-3 py-1 text-sm font-extrabold"
                style={{ background: "var(--session-saved-bg, #D1FAE5)", color: "var(--session-saved-fg, #047857)" }}
              >
                {t("mission.readyOffline")}
              </span>
            )}
            {offline && mission.offlineAvailability === "requires_network" && (
              <span
                className="inline-flex items-center rounded-pill px-3 py-1 text-sm font-extrabold"
                style={{ background: "var(--slate-100, #F1F5F9)", color: "var(--slate-500, #64748B)" }}
              >
                {t("mission.needsInternet")}
              </span>
            )}
          </div>

          {staleAsOf && (
            <p
              data-testid="mission-stale"
              className="mt-2 text-xs font-bold"
              style={{ color: "var(--learner-warm-ink-soft)" }}
            >
              {t("stale.asOf", { when: staleAsOf })}
            </p>
          )}

          {/* Why this. Between the title and the CTA, so the focus order is
              title, why, action. A disclosure in the dense band, open by
              default in the warm ones. */}
          {whyReady && whyKey !== null && (
            <details
              className="mt-3 rounded-lg px-3.5 py-2.5"
              open={!dense}
              onToggle={(event) => {
                if (!(event.currentTarget as HTMLDetailsElement).open) return;
                if (whyReported.current) return;
                whyReported.current = true;
                trackLearnerEvent("why_expanded", {
                  why: WHY_EVENT_ID[whyKey],
                  kind: MISSION_KIND_EVENT_ID[mission.kind],
                });
              }}
              style={{
                background: "var(--brand-wash)",
                border: "1px solid var(--brand-400)",
              }}
            >
              <summary
                className="cursor-pointer list-none text-sm font-extrabold"
                style={{ color: "var(--brand-900, #4C1D95)", minHeight: 24 }}
              >
                {warm && <Lightbulb className="me-1 inline size-4" aria-hidden />}
                {t("mission.whyThis")}
              </summary>
              <p className="mt-1 text-sm" style={{ color: "var(--brand-900, #4C1D95)" }}>
                {t(`mission.why.${whyKey}`, whyValues)}
              </p>
            </details>
          )}

          <div
            className={cn(
              "mt-4 flex flex-wrap items-center gap-3",
              safeUnknown && "justify-center",
            )}
          >
            <Link
              href={href}
              data-testid="mission-cta"
              data-primary-action
              onClick={() => {
                if (mission.resumeSessionId) {
                  trackLearnerEvent("mission_resumed", {
                    kind: MISSION_KIND_EVENT_ID[mission.kind],
                    ...(mission.tutorSlug ? { tutor: mission.tutorSlug } : {}),
                  });
                }
              }}
              style={{
                minHeight: ctaMinHeight,
                minWidth: safeUnknown ? 280 : undefined,
                fontSize: p.vars.ctaFont,
              }}
              className={cn(
                "action-primary inline-flex min-h-12 w-full items-center justify-center gap-2.5 rounded-action bg-primary px-[26px] font-heading font-semibold text-white min-[480px]:w-auto",
                !still && "transition-transform active:scale-[0.98] motion-reduce:transition-none",
              )}
            >
              {warm &&
                (mission.resumeSessionId ? (
                  <Play className="size-4 fill-current" aria-hidden />
                ) : (
                  <Sparkles className="size-4" aria-hidden />
                ))}{" "}
              {ctaLabel}
            </Link>

            {mission.kind !== "chooseTutor" && (
              <Link
                href="/learner/stages"
                className="inline-flex items-center rounded-pill bg-white px-[18px] text-sm font-extrabold text-primary hover:bg-slate-50"
                style={{
                  minHeight: Math.max(48, Math.min(ctaMinHeight, 72)),
                  border: "1.5px solid var(--learner-warm-control-border)",
                  color: "var(--color-primary)",
                }}
              >
                {t("chooseDifferent")}
              </Link>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
