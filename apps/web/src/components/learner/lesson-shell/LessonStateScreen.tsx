"use client";

import { useFormatter, useTranslations } from "next-intl";
import {
  BookOpen,
  BrainCircuit,
  KeyRound,
  LifeBuoy,
  Map,
  Pause,
  Sparkles,
  Sprout,
  Timer,
  WifiOff,
  Wrench,
  type LucideIcon,
} from "lucide-react";
import type { PrepareLessonResponse, TutorShellIdentity } from "@aivo/lesson-shell/client";
import { TutorAvatar } from "@/components/brand/TutorAvatar";
import { Button } from "@/components/primitives/Button";
import type { LearnerRegister } from "@/lib/lesson-shell/learnerOutcome";
import { tutorOrFallback } from "./identity";

// `placement_deferred` serves a lesson (useLessonSession starts it like
// `ready`), so it is never a gate card here.
type SystemState = Exclude<PrepareLessonResponse["status"], "ready" | "resume" | "placement_deferred">;

/**
 * All nine designed gate cards (design: AIVO Learner Shell spec §2 — the
 * gate-card set): the seven specs/04 prepare system states plus the resume
 * offer and the prepare-failed-while-offline card.
 */
export type LessonStateScreenState = SystemState | "resume" | "offline";

/** Per-state Lucide icon, rendered as the primary card badge. */
export const STATE_ICONS: Record<LessonStateScreenState, LucideIcon> = {
  learner_inactive: Pause,
  missing_brain: BrainCircuit,
  baseline_required: Sprout,
  empty_curriculum: Map,
  subscription_needed: KeyRound,
  weekly_limit_reached: Timer,
  tutor_unavailable: Wrench,
  content_variant_unavailable: Sparkles,
  support_unavailable: LifeBuoy,
  resume: BookOpen,
  offline: WifiOff,
};

export interface LessonStateScreenProps {
  register?: LearnerRegister | null;
  state: LessonStateScreenState;
  tutor: TutorShellIdentity | null;
  tutorSlug: string;
  learnerId: string;
  context: Record<string, string | number | null> | null;
  onRetry: () => void;
  /** Resume card only: the saved-session facts the body interpolates. */
  resume?: { stepIndex: number; lessonTitle: string } | null;
  /** Resume card CTAs — the SAME start flows the shell already owns. */
  onResumeKeepGoing?: () => void;
  onResumeStartFresh?: () => void;
}

interface Cta {
  label: string;
  href?: string;
  onClick?: () => void;
  variant: "primary" | "ghost";
  /** Stable id (design/e2e-state-contracts doc 09) — invisible semantic hook. */
  testId?: string;
}

/**
 * The specs/04 system states — never blame the learner, always a way
 * forward, celebrate limits, keep errors calm. Every CTA is real: the
 * baseline CTA routes to the actual baseline runner, retry re-runs prepare.
 * Extended (design: AIVO Learner Shell spec §2) to the full nine-card set:
 * per-state icon primary, tutor avatar secondary, one primary CTA per card.
 */
export function LessonStateScreen({
  register,
  state,
  tutor: tutorIn,
  tutorSlug,
  learnerId,
  context,
  onRetry,
  resume,
  onResumeKeepGoing,
  onResumeStartFresh,
  preparing,
}: LessonStateScreenProps & {
  /** FX04 readiness marker: this level has no lesson yet. */
  preparing?: boolean;
}) {
  const t = useTranslations("learner.lesson");
  const format = useFormatter();
  const tutor = tutorOrFallback(tutorIn, tutorSlug);
  const name = tutor.name;
  const StateIcon = STATE_ICONS[state];
  const targetStyle = register === "prek" || register === "k2" ? { minHeight: 64, minWidth: 64 } : undefined;

  const backCta = (label: string, variant: Cta["variant"] = "primary"): Cta => ({
    label,
    href: "/learner/stages",
    variant,
    testId: "lesson-gate-back",
  });

  let title: string;
  let sub: string;
  let extra: string | null = null;
  let ctas: Cta[];

  switch (state) {
    case "missing_brain":
      // The guardian is notified server-side; the honest learner-side action
      // is going back to the tutor hub.
      title = t("states.missingBrainTitle");
      sub = t("states.missingBrainSub");
      ctas = [backCta(t("states.missingBrainCta2"))];
      break;
    case "baseline_required":
      title = t("states.baselineTitle");
      sub = t("states.baselineSub", { tutor: name });
      ctas = [
        {
          label: t("states.baselineCta"),
          // Learner-context warm-up entry (design handoff README §2) — the
          // onboarding runner route is parent-gated and would RoleDenied a
          // learner session.
          href: `/learner/baseline?learnerId=${encodeURIComponent(learnerId)}`,
          variant: "primary",
          testId: "lesson-gate-baseline-start",
        },
        backCta(t("states.baselineCta2"), "ghost"),
      ];
      break;
    case "subscription_needed":
      // No prices to learners; the hub never lists un-entitled tutors, so
      // the way forward is back to the team.
      // {tutor} stays passed even where the English copy no longer uses it —
      // not-yet-resynced locale catalogs may still interpolate it.
      title = t("states.entitlementTitle", { tutor: name });
      sub = t("states.entitlementSub", { tutor: name });
      ctas = [backCta(t("states.entitlementCta2"))];
      break;
    case "weekly_limit_reached": {
      title = t("states.weeklyLimitTitle", { tutor: name });
      sub = t("states.weeklyLimitSub", { tutor: name });
      const resetsAt = typeof context?.resetsAt === "string" ? new Date(context.resetsAt) : null;
      if (resetsAt && !Number.isNaN(resetsAt.getTime())) {
        extra = t("states.weeklyLimitResets", {
          day: format.dateTime(resetsAt, { weekday: "long", month: "long", day: "numeric" }),
        });
      }
      ctas = [
        backCta(t("states.weeklyLimitCta")),
        { label: t("states.weeklyLimitCta2"), href: "/learner/rewards", variant: "ghost" },
      ];
      break;
    }
    case "empty_curriculum":
      if (context?.reason === "no_lesson_for_grade") {
        if (preparing) {
          // A readiness marker is not evidence of a durable preparation job.
          title = t("states.preparingTitle", { tutor: name });
          sub = t("states.preparingSub");
          ctas = [
            {
              label: t("states.pickAnotherTutorCta"),
              href: "/learner/stages",
              variant: "primary",
              testId: "lesson-gate-pick-another-tutor",
            },
            backCta(t("states.noLessonForGradeCta"), "ghost"),
          ];
          break;
        }
        // B23/C2: the tutor's authored catalogue has nothing within this
        // learner's band group — the honest state, never an off-grade lesson.
        title = t("states.noLessonForGradeTitle", { tutor: name });
        sub = t("states.noLessonForGradeSub");
        ctas = [backCta(t("states.noLessonForGradeCta"))];
        break;
      }
      if (context?.reason === "objective_unverified") {
        // WS8 G (enforce mode): the content on hand does not match the class
        // goal, so Nova waits rather than hand over a different lesson. The
        // learner never sees provenance, grades or the failed checks.
        title = t("states.objectiveUnverifiedTitle", { tutor: name });
        sub = t("states.objectiveUnverifiedSub");
        ctas = [
          { label: t("states.objectiveUnverifiedCta"), onClick: onRetry, variant: "primary", testId: "lesson-gate-retry" },
          backCta(t("states.objectiveUnverifiedCta2"), "ghost"),
        ];
        break;
      }
      if (
        context?.reason === "iep_goal_not_found_or_inactive" ||
        context?.reason === "iep_goal_removed_by_amendment" ||
        context?.reason === "no_iep_version_in_force" ||
        context?.reason === "profile_authority_withdrawn"
      ) {
        // Learner-safe plan update notice: never expose diagnosis, IEP excerpt,
        // or presumed ability level on stage.
        title = "Your learning plan was just updated";
        sub = "Your work so far is safe. Head back to your tutors to pick your next activity.";
        ctas = [backCta(t("states.noLessonForGradeCta"))];
        break;
      }
      title = t("states.emptyCurriculumTitle", { tutor: name });
      sub = t("states.emptyCurriculumSub");
      ctas = [backCta(t("states.emptyCurriculumCta"))];
      break;
    case "tutor_unavailable":
      if (context?.reason === "profile_temporarily_unavailable") {
        // Recoverable temporary profile/support outage: calm retry without
        // exposing clinical details or losing work.
        title = `${name} is taking a quick pause`;
        sub = "Your learning supports couldn't be checked right now. Nothing was lost — try again in a moment.";
        ctas = [
          { label: t("states.unavailableCta"), onClick: onRetry, variant: "primary", testId: "lesson-gate-retry" },
          backCta(t("states.unavailableCta2"), "ghost"),
        ];
        break;
      }
      if (context?.reason === "learning_service_unavailable") {
        // WS8 G (R05): the lesson service is the only authority for a real
        // lesson. Nothing was swapped in, nothing was lost; the retry goes
        // back to the same service with the same supports.
        title = t("states.serviceUnavailableTitle", { tutor: name });
        sub = t("states.serviceUnavailableSub");
        ctas = [
          { label: t("states.unavailableCta"), onClick: onRetry, variant: "primary", testId: "lesson-gate-retry" },
          backCta(t("states.unavailableCta2"), "ghost"),
        ];
        break;
      }
      title = t("states.unavailableTitle", { tutor: name });
      sub = t("states.unavailableSub");
      ctas = [
        { label: t("states.unavailableCta"), onClick: onRetry, variant: "primary", testId: "lesson-gate-retry" },
        backCta(t("states.unavailableCta2"), "ghost"),
      ];
      break;
    case "content_variant_unavailable":
      // A matching reading-level version of this lesson is not certified
      // yet; the learner sees a warm wait — never the unsuitable passage,
      // never a grade or provenance detail (Station L missing-content).
      title = t("states.variantPreparingTitle", { tutor: name });
      sub = t("states.variantPreparingSub", { tutor: name });
      ctas = [
        { label: t("states.variantPreparingCta"), onClick: onRetry, variant: "primary", testId: "lesson-gate-retry" },
        backCta(t("states.variantPreparingCta2"), "ghost"),
      ];
      break;
    case "support_unavailable":
      // A REQUIRED support (e.g. read-aloud, first-then, visual timer) cannot
      // be delivered on this device/app version, so the lesson waits rather
      // than run without it. When the refusal is `support_undeliverable`
      // (older app missing a required capability), direct the adult to update
      // the app or open the lesson on web — never silently drop a support.
      if (context?.reason === "support_undeliverable") {
        title = t("states.supportUndeliverableTitle");
        sub = t("states.supportUndeliverableSub");
      } else {
        title = t("states.supportUnavailableTitle");
        sub = t("states.supportUnavailableSub");
      }
      ctas = [
        { label: t("states.supportUnavailableCta"), onClick: onRetry, variant: "primary", testId: "lesson-gate-retry" },
        backCta(t("states.supportUnavailableCta2"), "ghost"),
      ];
      break;
    case "learner_inactive":
      title = t("states.inactiveTitle");
      sub = t("states.inactiveSub");
      ctas = [backCta(t("states.inactiveCta"))];
      break;
    case "resume":
      // The saved-session offer, now a designed gate card: same strings and
      // the same start flows the inline block used (Keep going / Start fresh).
      title = t("resumeTitle");
      sub = t("resumeBody", { step: (resume?.stepIndex ?? 0) + 1, lesson: resume?.lessonTitle ?? "" });
      ctas = [
        { label: t("resumeKeepGoing"), onClick: onResumeKeepGoing, variant: "primary", testId: "lesson-resume-keep-going" },
        { label: t("resumeStartFresh"), onClick: onResumeStartFresh, variant: "ghost", testId: "lesson-resume-start-fresh" },
      ];
      break;
    case "offline":
      // ONLY when prepare itself failed with no connection: there is no saved
      // lesson on stage to keep playing, so this card is the honest state.
      // (Mid-lesson offline keeps the banner + working lesson — never this.)
      title = t("states.offlineTitle");
      sub = t("states.offlineSub");
      ctas = [{ label: t("states.offlineCta"), onClick: onRetry, variant: "primary", testId: "lesson-gate-retry" }];
      break;
  }

  // RT D1 fidelity check 6: every not-ready gate announces as a POLITE
  // status (role="status" + aria-live polite), never an assertive alert —
  // calm truth, exactly one primary action, no unbounded spinner. The
  // resume offer stays a plain region with its doc-09 anchor.
  const role = state === "resume" ? undefined : "status";
  return (
    // A gate card is the WHOLE page when it renders, so it carries the main
    // landmark and the page's single h1 itself — the lesson shell's own
    // <main> only exists on the ready path, and a state screen without one
    // left the page landmark-less (caught by the W2 a11y e2e once the B23
    // grade guard made echo serve the honest empty state).
    <main className="mx-auto max-w-md px-4 py-14">
      <div
        role={role}
        aria-live={role === "status" ? "polite" : undefined}
        data-testid={state === "resume" ? "lesson-resume-offer" : undefined}
        className="rounded-card border border-subtle bg-card px-8 py-10 text-center shadow-card"
      >
        <div
          className="relative mx-auto mb-4 grid size-16 place-items-center rounded-full text-2xl"
          style={{ background: tutor.tint, border: `1px solid ${tutor.border}` }}
          aria-hidden
        >
          <StateIcon className="size-8" data-testid="lesson-state-icon" aria-hidden />
          <span
            className="absolute -bottom-1 -right-1.5 grid size-7 place-items-center rounded-full border bg-card text-sm shadow-card"
            style={{ borderColor: tutor.border }}
          >
            <TutorAvatar slug={tutor.slug} size={24} />
          </span>
        </div>
        <h1 className="font-heading text-xl font-bold text-ink">{title}</h1>
        <p className="mx-auto mt-2 max-w-sm text-base leading-relaxed text-muted">{sub}</p>
        {extra && <p className="mt-2 text-sm font-extrabold text-primary">{extra}</p>}
        <div className="mt-6 flex flex-col items-center justify-center gap-2.5 sm:flex-row">
          {ctas.map((cta) =>
            cta.href ? (
              <Button key={cta.label} variant={cta.variant} size="sm" href={cta.href} data-testid={cta.testId} style={targetStyle}>
                {cta.label}
              </Button>
            ) : (
              <Button key={cta.label} variant={cta.variant} size="sm" onClick={cta.onClick} data-testid={cta.testId} style={targetStyle}>
                {cta.label}
              </Button>
            ),
          )}
        </div>
      </div>
    </main>
  );
}
