import { TUTOR_SUBJECTS, allocateDayWorkload, civilDayWindow, validTimeZone } from "@aivo/aivo-intelligence-contracts";
import { getTutorKeyForSubject, isSubjectId, type TutorKey } from "@aivo/billing-entitlements";
import { todayTargetHref } from "@aivo/stage-runtime/learner/today";
import { readDayContext } from "./dayContext";
import {
  TodayTasksV2Schema,
  TodayTasksVMSchema,
  deriveCompletionId,
  deriveTaskOccurrenceId,
  type TodayCategoryTotal,
  type TodayDayStatus,
  type TodayDiscoveryProjection,
  type TodayEnrichmentOffer,
  type TodayTarget,
  type TodayTargetV2,
  type TodayTask,
  type TodayTaskCategory,
  type TodayTaskV2,
  type TodayTasksV2VM,
  type TodayTasksVM,
} from "@aivo/tutor-surface-protocol";
import { normalizeTodaySkillToken } from "./today-skill-token";
/**
 * Day-One Adaptive Intelligence — web-local Today Plan composer + retention
 * scheduler (G1, G2, G5, G6, G8, G9).
 *
 * Everything here is DETERMINISTIC and composed from REAL local & service state:
 *   · discovery     <- onboarding/baseline readiness gate (G1);
 *   · resume        <- the learner's actual in-progress lesson session;
 *   · review        <- due web_retention_checks using equivalent reviewed forms
 *                      (or labeled practice_only when no independent form exists) (G5);
 *   · build/choice  <- unlocked tutors + concrete eligible targets, persisted as
 *                      immutable task occurrences so same-tutor tasks never collide
 *                      and unbound free practice never claims guessed credit (G2);
 *   · preferences   <- resolved learner & adult-governed accessibility modes (G6);
 *   · enrichment    <- optional post-completion quiet activity isolated from mastery (G9);
 *   · reset         <- the real /learner/calm regulation surface (never blocks day_complete).
 */
import { and, asc, desc, eq, inArray, isNotNull, isNull, lte, sql } from "drizzle-orm";
import {
  deriveAdaptationProfile,
  getTemplatesForTutor,
  getTutorShell,
  scoredLessonDelayedForms,
  selectLesson,
} from "@aivo/lesson-shell/server";
import type { Step } from "@aivo/lesson-shell/server";
import type {
  ResponseMode,
  ReviewCheckVM,
  ReviewOutcome,
  ReviewOutcomeVM,
  TodayPlanItemVM,
  TodayPlanVM,
  TutorRef,
  WhyThisVM,
} from "@aivo/adaptive-states";
import type { Db } from "../../db/client";
import * as s from "../../db/schema";
import type { Actor } from "../../core/rbac";
import { resolvePlanAccess, shellOf } from "../lesson-shell/store";
import { ageBandForAge } from "@aivo/grade-placement";
import { ageFromDateOfBirth } from "../family/learner-onboarding";
import { resolveDiscoveryForToday, type ResolvedDiscoveryForToday } from "./discoveryReadiness";
import {
  resolveLearnerDeliveryContext,
  type ResolvedLearnerDeliveryContext,
} from "./learnerDeliveryPrefs";
import { resolvePostCompletionEnrichmentOffer } from "./enrichmentResolver";
import { readDiscoveryServing, type DiscoveryServing } from "../brain/discoveryServing";
import { newestBrainState } from "../brain/governing";

export const PLAN_POLICY_VERSION = "web-plan-v3-occurrences";
export const RETENTION_POLICY_VERSION = "web-retention-v2-equivalent-forms";

/** First delayed retrieval after a completed lesson (days). */
const FIRST_REVIEW_DELAY_DAYS = 3;
/** Deterministic spacing after an outcome (days). */
const SPACING_DAYS: Record<ReviewOutcome, number> = {
  remembered: 21,
  almost: 7,
  restored: 3,
};
const MAX_SPACING_DAYS = 45;
const DAY_MS = 86_400_000;
/** Due review cards per plan (protected capacity, never a wall of reviews). */
const MAX_REVIEW_CARDS = 2;

export type PlanDbOrTx = Db | Parameters<Parameters<Db["transaction"]>[0]>[0];

function subjectKeyForTutor(slug: string): string | undefined {
  const normalized = slug.trim().toLowerCase();
  if (normalized === "sage") return "ela";
  const subjects = (TUTOR_SUBJECTS as Readonly<Record<string, readonly string[]>>)[normalized];
  return subjects?.[0];
}

function todayTaskFallbackTitle(item: TodayPlanItemVM): string {
  if (item.title) return item.title;
  switch (item.titleKey) {
    case "discoveryStart":
      return "Start Discovery";
    case "discoveryContinue":
      return "Continue Discovery";
    case "discoveryWaiting":
      return "Almost ready";
    case "discoverySaving":
      return "Checking your learning setup";
    case "resetBreak":
      return "Take a break";
    case "choicePick":
      return "Choose your next lesson";
    case "buildNext":
    default:
      return item.tutor?.subjectLabel || "Next step";
  }
}

function tutorRef(slug: string): TutorRef {
  const shell = getTutorShell(slug);
  const subjectKey = subjectKeyForTutor(slug);
  return shell
    ? {
        id: shell.slug,
        name: shell.name,
        emoji: shell.emoji,
        color: shell.color,
        tint: shell.tint,
        subjectLabel: shell.subject,
        ...(subjectKey ? { subjectKey } : {}),
      }
    : {
        id: slug,
        name: slug,
        emoji: "✨",
        color: "#7C3AED",
        tint: "#F5F3FF",
        subjectLabel: "",
        ...(subjectKey ? { subjectKey } : {}),
      };
}

/** Younger presentation for K–2 (fewer cards, bigger identity, no counts). */
function ageBandFromGrade(grade: string): "younger" | "older" {
  const g = grade.trim().toUpperCase();
  if (g === "K" || g === "PK" || g === "PRE-K" || g === "PREK" || g === "TK") return "younger";
  const n = Number.parseInt(g, 10);
  return Number.isFinite(n) && n <= 2 ? "younger" : "older";
}

export function planAgeBand(
  learner: { grade?: string | null; dateOfBirth?: string | null } | null | undefined,
  today?: string,
): "younger" | "older" {
  const age = ageFromDateOfBirth(learner?.dateOfBirth ?? null, today);
  if (age !== null) return ageBandForAge(age) === "prek2" ? "younger" : "older";
  return ageBandFromGrade(learner?.grade ?? "3");
}

function safeCompletionUuid(tenantId: string, learnerId: string, sessionId: string): string {
  const clean = (v: string) => v.replace(/:/g, "_");
  return deriveCompletionId(clean(tenantId), clean(learnerId), clean(sessionId));
}

// ---------------------------------------------------------------------------
// G5: Retention scheduler — equivalent-form selection, anti-starvation & scoring
// ---------------------------------------------------------------------------

/** The check step a completed lesson donates: the LAST scored check step, preferring explicit checks. */
export function pickCheckStep(steps: readonly Step[]): Step | null {
  const scored = steps.filter((step) => stepChoicesForReview(step).some((c) => c.correct));
  if (scored.length === 0) return null;
  const explicit = scored.filter((step) => step.isCheck || step.stage === "show");
  const pool = explicit.length > 0 ? explicit : scored;
  return pool[pool.length - 1] ?? null;
}

function normalizeRootStepId(stepId: string): string {
  return stepId.split("~")[0] ?? stepId;
}

export interface SelectedDelayedForm {
  step: Step;
  stepId: string;
  formId: string;
  contentVersion: string;
  evidenceMode: "scored" | "practice_only";
}

interface ReviewChoiceDescriptor {
  id: string;
  label: string;
  emoji?: string;
  correct: boolean;
}

function stepChoicesForReview(step: Step): ReviewChoiceDescriptor[] {
  if ((step.choices ?? []).length > 0) {
    return (step.choices ?? []).map((c, i) => ({
      id: "c" + i,
      label: c.t,
      emoji: c.e,
      correct: Boolean(c.correct),
    }));
  }
  const activity = step.scene?.bandActivity;
  const answer = step.scene?.answer;
  if (activity?.kind === "fracline" && answer?.kind === "count" && Number.isInteger(activity.denominator) && activity.denominator > 0) {
    const out: ReviewChoiceDescriptor[] = [];
    for (let tick = 0; tick <= activity.denominator; tick += 1) {
      out.push({
        id: "c" + tick,
        label: `Tick ${tick} of ${activity.denominator}`,
        correct: tick === answer.target,
      });
    }
    return out;
  }
  return [];
}

/**
 * Select a reviewed equivalent form for delayed retrieval by skill/construct,
 * modality, and prior exposure. Includes `scoredLessonDelayedForms(templateId)`
 * (`reserve.delayed`) for scored-lesson/v1 sessions. If no independent unexposed
 * form exists for the skill, retains the authored check as `practice_only` rather
 * than fabricating an unreviewed question or claiming independent delayed mastery
 * on a clone.
 */
export function selectDelayedRetrievalForm(args: {
  tutorSlug: string;
  skillCode: string;
  templateId?: string | null;
  sourceStep: Step;
  lessonEquivalentForms?: readonly Step[];
  exposedStepIds: ReadonlySet<string>;
  cycle: number;
}): SelectedDelayedForm {
  const { tutorSlug, skillCode, templateId, sourceStep, lessonEquivalentForms, exposedStepIds } = args;
  const candidates: Array<{ step: Step; formId: string; contentVersion: string }> = [];

  // 1. Scored-lesson reserve delayed forms (`scored-lesson/v1`) and explicit equivalent forms on lesson/step.
  const scoredDelayed = scoredLessonDelayedForms(templateId);
  const stepEquiv = (sourceStep as Step & { equivalentForms?: readonly Step[] }).equivalentForms;
  for (const eqStep of [...scoredDelayed, ...(lessonEquivalentForms ?? []), ...(stepEquiv ?? [])]) {
    if (stepChoicesForReview(eqStep).some((c) => c.correct)) {
      candidates.push({
        step: eqStep,
        formId: eqStep.id,
        contentVersion: "v1",
      });
    }
  }

  // 2. Reviewed templates for the same tutor + skillCode + construct.
  if (skillCode) {
    const templates = getTemplatesForTutor(tutorSlug as TutorKey);
    for (const tpl of templates) {
      if (tpl.skillCode !== skillCode) continue;
      const tplSteps = (tpl as unknown as { steps?: readonly Step[] }).steps ?? [];
      for (const st of tplSteps) {
        if (!stepChoicesForReview(st).some((c) => c.correct)) continue;
        if (
          sourceStep.constructId &&
          st.constructId &&
          st.constructId !== sourceStep.constructId
        ) {
          continue;
        }
        candidates.push({
          step: st,
          formId: `${tpl.id}:${st.id}`,
          contentVersion: `v${tpl.version ?? 1}`,
        });
      }
    }
  }

  const unexposed = candidates.find(
    (c) =>
      !exposedStepIds.has(c.step.id) &&
      !exposedStepIds.has(normalizeRootStepId(c.step.id)) &&
      !exposedStepIds.has(c.formId),
  );

  if (unexposed) {
    return {
      step: unexposed.step,
      stepId: unexposed.step.id,
      formId: unexposed.formId,
      contentVersion: unexposed.contentVersion,
      evidenceMode: "scored",
    };
  }

  return {
    step: sourceStep,
    stepId: sourceStep.id,
    formId: `${sourceStep.id}:rehearsal-c${args.cycle}`,
    contentVersion: "v1",
    evidenceMode: "practice_only",
  };
}

/**
 * Ensure retention-check rows exist for this learner without bounded-window starvation:
 *   · cycle 1 scans completed lessons that do NOT yet have a cycle-1 check (oldest first);
 *   · cycle n+1 scans answered checks where `spawned_next_cycle = false` and `next_review_at <= now`.
 */
export async function ensureRetentionChecks(
  db: Db,
  tenantId: string,
  learnerId: string,
  now: Date,
): Promise<void> {
  const eligibleBefore = new Date(now.getTime() - FIRST_REVIEW_DELAY_DAYS * DAY_MS);

  const existingChecks = await db
    .select({
      sessionId: s.webRetentionChecks.sessionId,
      stepId: s.webRetentionChecks.stepId,
      formId: s.webRetentionChecks.formId,
      skillCode: s.webRetentionChecks.skillCode,
      cycle: s.webRetentionChecks.cycle,
      outcome: s.webRetentionChecks.outcome,
    })
    .from(s.webRetentionChecks)
    .where(
      and(
        eq(s.webRetentionChecks.tenantId, tenantId),
        eq(s.webRetentionChecks.learnerId, learnerId),
      ),
    );

  const cycle1BySession = new Map<
    string,
    Array<{ stepId: string; formId: string; outcome: string | null }>
  >();
  for (const c of existingChecks) {
    if (c.cycle !== 1) continue;
    const list = cycle1BySession.get(c.sessionId) ?? [];
    list.push({ stepId: c.stepId, formId: c.formId, outcome: c.outcome });
    cycle1BySession.set(c.sessionId, list);
  }
  const exposedBySkill = new Map<string, Set<string>>();
  const recordExposure = (skillCode: string, id: string) => {
    if (!id) return;
    let set = exposedBySkill.get(skillCode);
    if (!set) {
      set = new Set<string>();
      exposedBySkill.set(skillCode, set);
    }
    set.add(id);
    set.add(normalizeRootStepId(id));
  };
  for (const c of existingChecks) {
    recordExposure(c.skillCode, c.stepId);
    recordExposure(c.skillCode, c.formId);
  }

  const completed = await db
    .select()
    .from(s.webLessonShellSessions)
    .where(
      and(
        eq(s.webLessonShellSessions.tenantId, tenantId),
        eq(s.webLessonShellSessions.learnerId, learnerId),
        eq(s.webLessonShellSessions.mode, "lesson"),
        eq(s.webLessonShellSessions.status, "completed"),
        lte(s.webLessonShellSessions.completedAt, eligibleBefore),
        sql`NOT EXISTS (
          SELECT 1 FROM web_retention_checks rc
          WHERE rc.tenant_id = ${s.webLessonShellSessions.tenantId}
            AND rc.session_id = ${s.webLessonShellSessions.id}
            AND rc.cycle = 1
            AND (rc.form_id <> '' OR rc.outcome IS NULL)
        )`,
      ),
    )
    .orderBy(asc(s.webLessonShellSessions.completedAt))
    .limit(50);

  for (const session of completed) {
    if (!session.completedAt) continue;
    const shell = shellOf(session);
    if (!shell) continue;
    if (getTutorShell(session.tutorSlug)?.scoringMode === "unscored_reflective") continue;
    const lessonAuthority = (shell.lesson as { evidenceAuthority?: string }).evidenceAuthority;
    if (lessonAuthority === "participation_only") continue;

    const sourceStep = pickCheckStep(shell.lesson.steps);
    if (!sourceStep) continue;
    const priorCycle1 = cycle1BySession.get(session.id) ?? [];
    if (
      priorCycle1.some(
        (c) => c.formId !== "" || c.outcome == null || c.stepId === sourceStep.id,
      )
    ) {
      continue;
    }

    const skillCode = shell.lesson.skillCode ?? "";
    for (const st of shell.lesson.steps) {
      recordExposure(skillCode, st.id);
    }
    const lessonEquivalentForms = (
      shell.lesson as { delayedEquivalentForms?: readonly Step[] }
    ).delayedEquivalentForms;

    const selected = selectDelayedRetrievalForm({
      tutorSlug: session.tutorSlug,
      skillCode,
      templateId:
        (shell as { templateId?: string | null }).templateId ??
        (shell.lesson as { id?: string | null }).id ??
        null,
      sourceStep,
      lessonEquivalentForms,
      exposedStepIds: exposedBySkill.get(skillCode) ?? new Set([sourceStep.id]),
      cycle: 1,
    });
    recordExposure(skillCode, selected.stepId);
    recordExposure(skillCode, selected.formId);

    await db
      .insert(s.webRetentionChecks)
      .values({
        tenantId,
        learnerId,
        sessionId: session.id,
        tutorSlug: session.tutorSlug,
        subject: session.subject,
        stepId: selected.stepId,
        skillCode,
        formId: selected.formId,
        contentVersion: selected.contentVersion,
        evidenceMode: selected.evidenceMode,
        stepJson: selected.step,
        cycle: 1,
        scheduledFor: new Date(session.completedAt.getTime() + FIRST_REVIEW_DELAY_DAYS * DAY_MS),
        policyVersion: RETENTION_POLICY_VERSION,
      })
      .onConflictDoNothing();
  }

  // Follow-up cycles for answered checks whose spacing has elapsed and haven't spawned cycle+1 yet.
  const answered = await db
    .select()
    .from(s.webRetentionChecks)
    .where(
      and(
        eq(s.webRetentionChecks.tenantId, tenantId),
        eq(s.webRetentionChecks.learnerId, learnerId),
        eq(s.webRetentionChecks.spawnedNextCycle, false),
        isNotNull(s.webRetentionChecks.outcome),
        lte(s.webRetentionChecks.nextReviewAt, now),
      ),
    )
    .orderBy(asc(s.webRetentionChecks.nextReviewAt))
    .limit(50);

  for (const check of answered) {
    if (!check.outcome || !check.nextReviewAt) continue;
    const sourceStep = check.stepJson as Step;
    const skillCode = check.skillCode ?? "";
    const [originSession] = await db
      .select({ sessionData: s.webLessonShellSessions.sessionData })
      .from(s.webLessonShellSessions)
      .where(
        and(
          eq(s.webLessonShellSessions.tenantId, tenantId),
          eq(s.webLessonShellSessions.id, check.sessionId),
        ),
      )
      .limit(1);
    const originShell = originSession ? shellOf(originSession) : null;
    if (originShell) {
      for (const st of originShell.lesson.steps) recordExposure(skillCode, st.id);
    }
    const lessonEquivalentForms = originShell
      ? (originShell.lesson as { delayedEquivalentForms?: readonly Step[] }).delayedEquivalentForms
      : undefined;

    const nextCycle = check.cycle + 1;
    const selected = selectDelayedRetrievalForm({
      tutorSlug: check.tutorSlug,
      skillCode,
      templateId: originShell
        ? ((originShell as { templateId?: string | null }).templateId ??
          (originShell.lesson as { id?: string | null }).id ??
          null)
        : null,
      sourceStep,
      lessonEquivalentForms,
      exposedStepIds: exposedBySkill.get(skillCode) ?? new Set([check.stepId, check.formId]),
      cycle: nextCycle,
    });
    recordExposure(skillCode, selected.stepId);
    recordExposure(skillCode, selected.formId);

    await db
      .insert(s.webRetentionChecks)
      .values({
        tenantId,
        learnerId,
        sessionId: check.sessionId,
        tutorSlug: check.tutorSlug,
        subject: check.subject,
        stepId: selected.stepId,
        skillCode,
        formId: selected.formId,
        contentVersion: selected.contentVersion,
        evidenceMode: selected.evidenceMode,
        stepJson: selected.step,
        cycle: nextCycle,
        scheduledFor: check.nextReviewAt,
        policyVersion: RETENTION_POLICY_VERSION,
      })
      .onConflictDoNothing();

    await db
      .update(s.webRetentionChecks)
      .set({ spawnedNextCycle: true, updatedAt: now })
      .where(eq(s.webRetentionChecks.id, check.id));
  }
}

export async function dueRetentionChecks(
  db: Db,
  tenantId: string,
  learnerId: string,
  now: Date,
): Promise<s.WebRetentionCheck[]> {
  return db
    .select()
    .from(s.webRetentionChecks)
    .where(
      and(
        eq(s.webRetentionChecks.tenantId, tenantId),
        eq(s.webRetentionChecks.learnerId, learnerId),
        isNull(s.webRetentionChecks.outcome),
        lte(s.webRetentionChecks.scheduledFor, now),
      ),
    )
    .orderBy(s.webRetentionChecks.scheduledFor)
    .limit(101);
}

/** Learner-safe wire shape for one check — correctness flags NEVER leave the server. */
export function toReviewCheckVM(check: s.WebRetentionCheck, delayDays: number): ReviewCheckVM {
  const step = check.stepJson as Step;
  return {
    id: check.id,
    tutor: tutorRef(check.tutorSlug),
    delayDays,
    estMinutes: 3,
    prompt: step.prompt,
    choices: stepChoicesForReview(step).map(({ id, label, emoji }) => ({ id, label, emoji })),
    answered: check.outcome != null,
    outcome: (check.outcome as ReviewOutcome | null) ?? null,
  };
}

export interface ReviewCheckHistoryVM extends ReviewCheckVM {
  formId: string;
  contentVersion: string;
  evidenceMode: "scored" | "practice_only";
  cycle: number;
  attemptCount: number;
  initialChoiceId: string | null;
  assistanceUsed: boolean;
  retryChoiceId: string | null;
  explanation: string | null;
  nextDueAt: string | null;
}

/**
 * Extended learner & authorized-adult review projection (G5).
 * Shows original prompt, learner's submitted choice(s), and authored support
 * explanation AFTER settlement — never leaking any unattempted or future form's
 * answer key.
 */
export function toReviewCheckHistoryVM(
  check: s.WebRetentionCheck,
  delayDays: number,
): ReviewCheckHistoryVM {
  const base = toReviewCheckVM(check, delayDays);
  const step = check.stepJson as Step;
  const settled =
    check.attemptCount >= 2 || check.outcome === "remembered" || check.outcome === "almost";
  return {
    ...base,
    formId: check.formId || check.stepId,
    contentVersion: check.contentVersion || "v1",
    evidenceMode: check.evidenceMode === "practice_only" ? "practice_only" : "scored",
    cycle: check.cycle,
    attemptCount: check.attemptCount,
    initialChoiceId: check.initialChoiceId ?? null,
    assistanceUsed: Boolean(check.assistanceUsed),
    retryChoiceId: check.retryChoiceId ?? null,
    explanation:
      check.outcome != null
        ? settled
          ? step.anotherWay ?? step.scene?.another ?? supportBodyOf(step)
          : supportBodyOf(step)
        : null,
    nextDueAt: check.nextReviewAt ? check.nextReviewAt.toISOString() : null,
  };
}

export function isValidReviewChoiceId(step: Step, choiceId: string): boolean {
  if (!/^c\d+$/.test(choiceId)) return false;
  const idx = Number.parseInt(choiceId.slice(1), 10);
  const total = stepChoicesForReview(step).length;
  return Number.isInteger(idx) && idx >= 0 && idx < total;
}

/**
 * Server-side scorer. Outcomes are learner-safe, never pass/fail:
 *   attempt 1 correct -> remembered · attempt 2 correct -> almost ·
 *   otherwise -> restored (support restored, shorter spacing).
 */
export function scoreReviewChoice(step: Step, choiceId: string, attempt: number): ReviewOutcome {
  const idx = Number.parseInt(choiceId.replace(/^c/, ""), 10);
  const correct = Boolean(stepChoicesForReview(step)[idx]?.correct);
  if (correct) return attempt <= 1 ? "remembered" : "almost";
  return "restored";
}

export function nextSpacingDays(outcome: ReviewOutcome, cycle: number): number {
  if (outcome === "remembered") return Math.min(SPACING_DAYS.remembered * cycle, MAX_SPACING_DAYS);
  return SPACING_DAYS[outcome];
}

/** Authored support for the result panel — first hint/nudge, else the another-way form. */
export function supportBodyOf(step: Step): string | null {
  return step.hints[0] ?? step.scene?.nudge ?? step.anotherWay ?? step.scene?.another ?? null;
}

export interface RespondResult {
  outcome: ReviewOutcomeVM;
  check: s.WebRetentionCheck;
}

/**
 * Record one response (supports running inside a DB transaction in /respond).
 * Attempts are capped at 2; outcome upgrades are monotone (restored -> almost
 * when the supported retry lands). Persists initialChoiceId, assistanceUsed,
 * and retryChoiceId for learner & adult review.
 */
export async function recordReviewResponse(
  db: PlanDbOrTx,
  check: s.WebRetentionCheck,
  choiceId: string,
  now: Date,
): Promise<RespondResult> {
  const step = check.stepJson as Step;
  const attempt = Math.min(check.attemptCount + 1, 2);
  const scored = scoreReviewChoice(step, choiceId, attempt);
  const prior = check.outcome as ReviewOutcome | null;
  const outcome: ReviewOutcome =
    prior === "remembered" || prior === "almost" ? prior : scored;
  const days = nextSpacingDays(outcome, check.cycle);
  const nextReviewAt = new Date(now.getTime() + days * DAY_MS);

  const isFirstAttempt = check.attemptCount === 0;
  const initialChoiceId = isFirstAttempt ? choiceId : (check.initialChoiceId ?? null);
  const retryChoiceId = !isFirstAttempt ? choiceId : (check.retryChoiceId ?? null);
  const assistanceUsed =
    Boolean(check.assistanceUsed) || !isFirstAttempt || outcome === "restored";

  const [updated] = await db
    .update(s.webRetentionChecks)
    .set({
      attemptCount: attempt,
      initialChoiceId,
      assistanceUsed,
      retryChoiceId,
      outcome,
      respondedAt: check.respondedAt ?? now,
      nextReviewAt,
      updatedAt: now,
    })
    .where(eq(s.webRetentionChecks.id, check.id))
    .returning();
  return {
    outcome: {
      outcome,
      nextReviewDays: days,
      supportBody: supportBodyOf(step),
      attempt,
    },
    check: updated ?? check,
  };
}

// ---------------------------------------------------------------------------
// Today Plan composer — deterministic over real sources + occurrences (G1/G2/G6/G9)
// ---------------------------------------------------------------------------

/** Stored plan-item binding (itemsJson) — enough to validate mutations + rebuild VMs. */
export interface StoredPlanItem {
  id: string;
  occurrenceId?: string;
  slotKey?: string;
  category?: TodayTaskCategory;
  kind: TodayPlanItemVM["kind"];
  tutorSlug: string;
  sourceType: "session" | "retention-check" | "tutor" | "choice" | "calm" | "assignment" | "discovery";
  target?: TodayTarget;
  state?: TodayTask["state"];
  sourceId: string;
  objectiveId?: string | null;
  graphSkillId?: string | null;
  contentVersion?: string | null;
  assignmentVersion?: number | null;
  evidenceMode?: "scored" | "practice_only" | "observation" | "participation" | "unscored";
  /** For choice items: candidate tutor slugs; chosen one applied from events. */
  candidates?: string[];
  chosen?: string | null;
}

interface SelectedTutorTarget {
  objectiveId: string | null;
  graphSkillId: string | null;
  contentVersion: string;
  templateId: string | null;
  evidenceMode: "scored" | "practice_only" | "unscored";
}

function selectConcreteTutorTarget(args: {
  tenantId: string;
  tutorSlug: string;
  gradeLevel: string;
  recentCompleted: readonly s.WebLessonShellSession[];
  brainMastery: Record<string, number> | null;
}): SelectedTutorTarget | null {
  const { tenantId, tutorSlug, gradeLevel, recentCompleted, brainMastery } = args;
  if (! ALL_TUTOR_CHECK(tutorSlug)) return null;
  const shell = getTutorShell(tutorSlug);
  const scoringMode = shell?.scoringMode === "unscored_reflective" ? "unscored" : "scored";
  try {
    const adaptation = deriveAdaptationProfile({
      learnerTenantId: tenantId,
      tutorSlug: tutorSlug as TutorKey,
      brain: brainMastery ? { masteryLevels: brainMastery } : null,
      baseline: { baselineAssessmentId: null, baselineCompletedAt: null, subjectThetas: null },
      gradeLevel,
    });
    const recentTemplateIds = recentCompleted
      .filter((r) => r.tutorSlug === tutorSlug)
      .slice(0, 3)
      .map((r) => shellOf(r)?.templateId)
      .filter((id): id is string => typeof id === "string");
    const selection = selectLesson({
      tutorSlug: tutorSlug as TutorKey,
      adaptation,
      mode: "lesson",
      recentTemplateIds,
      gradeContext: {
        targetGrade: adaptation.targetGradeLevel ?? adaptation.gradeLevel,
        deliveryLevel: null,
      },
    });
    if (!selection) {
      return getTemplatesForTutor(tutorSlug as TutorKey).length === 0 ? null : {
        objectiveId: null,
        graphSkillId: null,
        contentVersion: "v1",
        templateId: null,
        evidenceMode: scoringMode,
      };
    }
    const graphId = normalizeTodaySkillToken(selection.template.graphSkillIds?.[0] ?? null);
    const skillToken =
      graphId ??
      normalizeTodaySkillToken(selection.template.skillCode) ??
      normalizeTodaySkillToken(selection.template.id);
    const evidenceMode: SelectedTutorTarget["evidenceMode"] =
      scoringMode === "unscored"
        ? "unscored"
        : selection.template.evidenceRole === "practice_only"
          ? "practice_only"
          : "scored";
    return {
      objectiveId: skillToken,
      graphSkillId: graphId ?? skillToken,
      contentVersion: `v${selection.template.version ?? 1}`,
      templateId: selection.template.id,
      evidenceMode,
    };
  } catch {
    return {
      objectiveId: null,
      graphSkillId: null,
      contentVersion: "v1",
      templateId: null,
      evidenceMode: scoringMode,
    };
  }
}

function ALL_TUTOR_CHECK(slug: string): boolean {
  return Boolean(getTutorShell(slug));
}

async function gatherInputs(
  db: Db,
  tenantId: string,
  learnerId: string,
  now: Date,
  serving: DiscoveryServing,
): Promise<{
  openSession: s.WebLessonShellSession | null;
  dueChecks: s.WebRetentionCheck[];
  recentCompleted: s.WebLessonShellSession[];
  unlocked: string[];
  brainMastery: Record<string, number> | null;
}> {
  const [open] = await db
    .select()
    .from(s.webLessonShellSessions)
    .where(
      and(
        eq(s.webLessonShellSessions.tenantId, tenantId),
        eq(s.webLessonShellSessions.learnerId, learnerId),
        eq(s.webLessonShellSessions.mode, "lesson"),
        eq(s.webLessonShellSessions.status, "in_progress"),
      ),
    )
    .orderBy(desc(s.webLessonShellSessions.startedAt))
    .limit(1);

  await ensureRetentionChecks(db, tenantId, learnerId, now);
  const due = await dueRetentionChecks(db, tenantId, learnerId, now);

  const recentCompleted = await db
    .select()
    .from(s.webLessonShellSessions)
    .where(
      and(
        eq(s.webLessonShellSessions.tenantId, tenantId),
        eq(s.webLessonShellSessions.learnerId, learnerId),
        eq(s.webLessonShellSessions.mode, "lesson"),
        eq(s.webLessonShellSessions.status, "completed"),
      ),
    )
    .orderBy(desc(s.webLessonShellSessions.completedAt))
    .limit(201);

  const [access, brainRow] = await Promise.all([
    resolvePlanAccess(db, tenantId, learnerId),
    serving.kind === "legacy" ? newestBrainState(db, tenantId, learnerId) : null,
  ]);
  return {
    openSession: open ?? null,
    dueChecks: due,
    recentCompleted,
    unlocked: [...access.unlocked],
    brainMastery: (serving.kind === "active" || serving.kind === "active_legacy_revision")
      ? Object.fromEntries(Object.entries(serving.snapshot.mastery_levels ?? {})
          .filter((entry): entry is [string, number] => typeof entry[1] === "number" && Number.isFinite(entry[1])))
      : (brainRow?.masteryLevels as Record<string, number> | null) ?? null,
  };
}

/** Deterministic next-step tutor picks: continuity first, then variety. */
export function pickBuildTutors(
  unlocked: readonly string[],
  recentCompleted: readonly { tutorSlug: string; completedAt: Date | null }[],
  excludeSlug: string | null,
  now: Date,
): { continuity: string | null; variety: string | null } {
  const pool = unlocked.filter((slug) => slug !== excludeSlug);
  const continuity =
    recentCompleted.find((r) => pool.includes(r.tutorSlug))?.tutorSlug ?? pool[0] ?? null;
  const recentWindow = now.getTime() - 7 * DAY_MS;
  const visitedRecently = new Set(
    recentCompleted
      .filter((r) => (r.completedAt?.getTime() ?? 0) >= recentWindow)
      .map((r) => r.tutorSlug),
  );
  const variety =
    pool.find((slug) => slug !== continuity && !visitedRecently.has(slug)) ??
    pool.find((slug) => slug !== continuity) ??
    null;
  return { continuity, variety };
}

function whyResume(byEnd: string, why: string): WhyThisVM {
  return {
    sections: [
      { headingKey: "toward", body: byEnd },
      { headingKey: "whyNow", bodyKey: "resumeWhyNow" },
      { headingKey: "help", body: why },
      { headingKey: "unchanged", bodyKey: "unchangedGoal" },
    ],
    evidence: [],
    choices: [],
    footerKey: "planSafe",
    ctaLabelKey: "startNow",
  };
}

function whyReview(subjectLabel: string, days: number): WhyThisVM {
  return {
    sections: [
      { headingKey: "toward", bodyKey: "reviewToward", params: { subject: subjectLabel } },
      { headingKey: "whyNow", bodyKey: "reviewWhyNow", params: { days } },
      { headingKey: "help", bodyKey: "reviewHelp" },
      { headingKey: "unchanged", bodyKey: "unchangedGoal" },
    ],
    evidence: [],
    choices: [],
    footerKey: "reviewShort",
    ctaLabelKey: "startNow",
  };
}

function whyBuild(promise: string): WhyThisVM {
  return {
    sections: [
      { headingKey: "toward", body: promise },
      { headingKey: "whyNow", bodyKey: "buildWhyNow" },
      { headingKey: "help", bodyKey: "buildHelp" },
      { headingKey: "unchanged", bodyKey: "unchangedGoal" },
    ],
    evidence: [],
    choices: [],
    footerKey: "planSafe",
    ctaLabelKey: "startNow",
  };
}

function whyChoice(candidates: readonly string[]): WhyThisVM {
  return {
    sections: [
      { headingKey: "toward", bodyKey: "choiceToward" },
      { headingKey: "whyNow", bodyKey: "choiceWhyNow" },
      { headingKey: "unchanged", bodyKey: "unchangedGoal" },
    ],
    evidence: [],
    choices: candidates.map((slug) => {
      const t = tutorRef(slug);
      return { id: slug, emoji: t.emoji, title: t.name, subtitle: t.subjectLabel };
    }),
    footerKey: "planSafe",
    ctaLabelKey: "choose",
  };
}

function whyReset(): WhyThisVM {
  return {
    sections: [
      { headingKey: "toward", bodyKey: "resetToward" },
      { headingKey: "whyNow", bodyKey: "resetWhyNow" },
      { headingKey: "unchanged", bodyKey: "unchangedGoal" },
    ],
    evidence: [],
    choices: [],
    footerKey: "planSafe",
    ctaLabelKey: "startNow",
  };
}

function estMinutesForSession(session: s.WebLessonShellSession): number | null {
  const shell = shellOf(session);
  if (!shell) return null;
  const total = shell.lesson.steps.length;
  if (total <= 0) return null;
  const index = shell.state.stepIndex ?? 0;
  const remaining = total - index;
  if (remaining <= 0) return null;
  return Math.min(15, remaining);
}

export interface ComposedPlan {
  stored: StoredPlanItem[];
  items: Array<TodayPlanItemVM & { target: TodayTarget; occurrenceSlotKey?: string }>;
  /** Null when no outstanding item carries an estimate. */
  estMinutesTotal: number | null;
  estMinutesKnownOf: { known: number; total: number };
  ageBand: "younger" | "older";
}

export interface ComposeItemsOptions {
  tenantId?: string;
  gradeLevel?: string | null;
  brainMastery?: Record<string, number> | null;
  discovery?: ResolvedDiscoveryForToday | null;
  deliveryContext?: ResolvedLearnerDeliveryContext | null;
  settledSlotKeys?: ReadonlySet<string>;
}

/**
 * Compose today's items from real sources. Pure given its inputs — the same
 * sources and events always produce the same plan.
 *
 * G2 fix: NEVER uses bare `completedTutorsToday` slug matching; completion
 * comes strictly from settled task occurrences / exact session or assignment IDs.
 */
export function composeItems(
  inputs: {
    openSession: s.WebLessonShellSession | null;
    dueChecks: s.WebRetentionCheck[];
    recentCompleted: s.WebLessonShellSession[];
    unlocked: string[];
  },
  chosenBySlug: ReadonlyMap<string, string>,
  _startedItemIds: ReadonlySet<string>,
  ageBand: "younger" | "older",
  planDateStart: Date,
  options?: ComposeItemsOptions,
): ComposedPlan {
  const stored: StoredPlanItem[] = [];
  const items: Array<TodayPlanItemVM & { target: TodayTarget; occurrenceSlotKey?: string }> = [];
  const settledSlots = options?.settledSlotKeys ?? new Set<string>();
  const tenantId = options?.tenantId ?? "default";
  const gradeLevel = options?.gradeLevel?.trim() || "3";

  const modesFor = (tutorSlug: string, kind: string, skill?: string | null): ResponseMode[] =>
    options?.deliveryContext
      ? options.deliveryContext.modesForItem({ tutorSlug, kind, objectiveOrSkill: skill })
      : ["type"];

  // G1: When Discovery is required before graded placement-dependent lessons, emit Discovery + Reset only.
  const discovery = options?.discovery ?? null;
  if (discovery && !discovery.activeLearningPermitted) {
    const status = discovery.projection.status;
    const id = "discovery:baseline";
    const slotKey = "discovery:baseline";
    const canAct = discovery.projection.launchAllowed;
    const itemState: TodayPlanItemVM["itemState"] = canAct ? "ready" : "unavailable";
    const titleKey: TodayPlanItemVM["titleKey"] =
      status === "paused_resumable"
        ? "discoveryContinue"
        : status === "awaiting_adult"
          ? "discoveryWaiting"
          : status === "awaiting_server"
            ? "discoverySaving"
            : "discoveryStart";
    stored.push({
      id,
      slotKey,
      category: "required",
      kind: "build",
      tutorSlug: "discovery",
      sourceType: "discovery",
      sourceId: discovery.projection.sessionId ?? "discovery",
      target: { kind: "discovery" },
      state: status === "paused_resumable" ? "in-progress" : canAct ? "ready" : "unavailable",
      evidenceMode: "scored",
    });
    items.push({
      id,
      occurrenceSlotKey: slotKey,
      kind: "build",
      titleKey,
      estMinutes: canAct ? 10 : null,
      modes: modesFor("discovery", "build"),
      required: true,
      itemState,
      whyThis: null,
      href: canAct ? todayTargetHref({ kind: "discovery" }) : null,
      target: { kind: "discovery" },
    });

    // Calm reset remains available even while waiting on Discovery.
    const resetId = "reset:calm";
    stored.push({
      id: resetId,
      slotKey: resetId,
      category: "reset",
      kind: "reset",
      tutorSlug: "harmony",
      sourceType: "calm",
      sourceId: "calm",
      target: { kind: "calm" },
      state: "ready",
      evidenceMode: "unscored",
    });
    items.push({
      id: resetId,
      occurrenceSlotKey: resetId,
      kind: "reset",
      tutor: tutorRef("harmony"),
      subjectKey: subjectKeyForTutor("harmony") ?? null,
      titleKey: "resetBreak",
      estMinutes: 2,
      modes: modesFor("harmony", "reset"),
      required: false,
      itemState: "ready",
      whyThis: whyReset(),
      href: "/learner/calm",
      target: { kind: "calm" },
    });

    const outstanding = items.filter((i) => i.itemState !== "completed" && i.itemState !== "unavailable");
    const known = outstanding.filter(
      (i): i is typeof i & { estMinutes: number } =>
        typeof i.estMinutes === "number" && i.estMinutes > 0,
    );
    return {
      stored,
      items,
      estMinutesTotal: known.length > 0 ? known.reduce((sSum, i) => sSum + i.estMinutes, 0) : null,
      estMinutesKnownOf: { known: known.length, total: outstanding.length },
      ageBand,
    };
  }

  // 1 · Finish what you started — the real in-progress session.
  if (inputs.openSession) {
    const session = inputs.openSession;
    const shell = shellOf(session);
    const id = "resume:" + session.id;
    const slotKey = id;
    const rawSkillCode = shell?.lesson.skillCode ?? null;
    const skillToken = normalizeTodaySkillToken(rawSkillCode);
    stored.push({
      id,
      slotKey,
      category: "selected",
      kind: "resume",
      tutorSlug: session.tutorSlug,
      sourceType: "session",
      sourceId: session.id,
      objectiveId: skillToken,
      graphSkillId: skillToken,
      contentVersion: `v${shell?.lessonVersion ?? 1}`,
      evidenceMode:
        getTutorShell(session.tutorSlug)?.scoringMode === "unscored_reflective"
          ? "unscored"
          : "scored",
    });
    items.push({
      id,
      occurrenceSlotKey: slotKey,
      kind: "resume",
      tutor: tutorRef(session.tutorSlug),
      subjectKey: subjectKeyForTutor(session.tutorSlug) ?? null,
      title: shell?.lesson.title ?? session.subject,
      estMinutes: estMinutesForSession(session),
      modes: modesFor(session.tutorSlug, "resume", rawSkillCode),
      required: false,
      itemState: settledSlots.has(slotKey) ? "completed" : "ready",
      whyThis: shell ? whyResume(shell.lesson.byEnd, shell.lesson.why) : null,
      href:
        "/learner/stage/" +
        encodeURIComponent(session.tutorSlug) +
        "?resume=" +
        encodeURIComponent(session.id),
      target: { kind: "resume", tutorId: session.tutorSlug, sessionId: session.id },
    });
  }

  // 2 · Keep it fresh — due delayed retrievals (protected, capped).
  for (const check of inputs.dueChecks.slice(0, MAX_REVIEW_CARDS)) {
    const id = "review:" + check.id;
    const slotKey = id;
    const delayDays = Math.max(
      1,
      Math.round(
        (planDateStart.getTime() - (check.createdAt?.getTime() ?? planDateStart.getTime())) / DAY_MS,
      ) + FIRST_REVIEW_DELAY_DAYS,
    );
    const tutor = tutorRef(check.tutorSlug);
    const isCompleted = check.outcome != null || settledSlots.has(slotKey);
    const checkSkillToken = normalizeTodaySkillToken(check.skillCode);
    stored.push({
      id,
      slotKey,
      category: "selected",
      kind: "review",
      tutorSlug: check.tutorSlug,
      sourceType: "retention-check",
      sourceId: check.id,
      objectiveId: checkSkillToken,
      graphSkillId: checkSkillToken,
      contentVersion: check.contentVersion || "v1",
      evidenceMode: check.evidenceMode === "practice_only" ? "practice_only" : "scored",
    });
    items.push({
      id,
      occurrenceSlotKey: slotKey,
      kind: "review",
      tutor,
      subjectKey: subjectKeyForTutor(check.tutorSlug) ?? null,
      title: (check.stepJson as Step).prompt,
      estMinutes: 3,
      modes: modesFor(check.tutorSlug, "review", check.skillCode),
      required: false,
      itemState: isCompleted ? "completed" : "ready",
      whyThis: whyReview(tutor.subjectLabel, delayDays),
      href: "/learner/review/" + check.id,
      target: { kind: "review", checkId: check.id },
    });
  }

  // 3 · Build the next step + bounded choice (concrete eligible target per occurrence).
  const maxCards = ageBand === "younger" ? 3 : 5;
  const { continuity, variety } = pickBuildTutors(
    inputs.unlocked,
    inputs.recentCompleted,
    inputs.openSession?.tutorSlug ?? null,
    planDateStart,
  );
  if (continuity && items.length < maxCards) {
    const id = "build:" + continuity;
    const slotKey = id;
    const tutor = tutorRef(continuity);
    const shell = getTutorShell(continuity);
    const concrete = selectConcreteTutorTarget({
      tenantId,
      tutorSlug: continuity,
      gradeLevel,
      recentCompleted: inputs.recentCompleted,
      brainMastery: options?.brainMastery ?? null,
    });
    const isCompleted = settledSlots.has(slotKey);
    stored.push({
      id,
      slotKey,
      category: "selected",
      kind: "build",
      tutorSlug: continuity,
      sourceType: "tutor",
      sourceId: continuity,
      objectiveId: concrete?.objectiveId ?? null,
      graphSkillId: concrete?.graphSkillId ?? null,
      contentVersion: concrete?.contentVersion ?? "v1",
      evidenceMode: concrete?.evidenceMode ?? "scored",
    });
    items.push({
      id,
      occurrenceSlotKey: slotKey,
      kind: "build",
      tutor,
      subjectKey: subjectKeyForTutor(continuity) ?? null,
      titleKey: "buildNext",
      estMinutes: 8,
      modes: modesFor(continuity, "build", concrete?.objectiveId),
      required: false,
      itemState: isCompleted ? "completed" : concrete === null ? "unavailable" : "ready",
      whyThis: shell ? whyBuild(shell.promise) : null,
      href: concrete === null ? null : "/learner/stage/" + continuity,
      target: { kind: "lesson", tutorId: continuity },
    });
  }
  if (variety && items.length < maxCards) {
    const id = "choice:" + variety;
    const prior = chosenBySlug.get(id) ?? null;
    const boundSlug = prior ?? null;
    const slotKey = boundSlug ? `${id}:${boundSlug}` : id;
    const candidates = [
      variety,
      ...inputs.unlocked.filter((u) => u !== variety && u !== continuity).slice(0, 1),
    ];
    const displaySlug = boundSlug ?? variety;
    const concrete = boundSlug
      ? selectConcreteTutorTarget({
          tenantId,
          tutorSlug: boundSlug,
          gradeLevel,
          recentCompleted: inputs.recentCompleted,
          brainMastery: options?.brainMastery ?? null,
        })
      : null;
    const isCompleted = Boolean(boundSlug && settledSlots.has(slotKey));
    stored.push({
      id,
      slotKey,
      category: "selected",
      kind: "choice",
      tutorSlug: displaySlug,
      sourceType: "choice",
      sourceId: variety,
      candidates,
      chosen: boundSlug,
      objectiveId: concrete?.objectiveId ?? null,
      graphSkillId: concrete?.graphSkillId ?? null,
      contentVersion: concrete?.contentVersion ?? "v1",
      evidenceMode: concrete?.evidenceMode ?? "scored",
    });
    const tutor = tutorRef(displaySlug);
    items.push({
      id,
      occurrenceSlotKey: slotKey,
      kind: boundSlug ? "build" : "choice",
      tutor,
      subjectKey: subjectKeyForTutor(displaySlug) ?? null,
      titleKey: boundSlug ? "buildNext" : "choicePick",
      estMinutes: 8,
      modes: modesFor(displaySlug, boundSlug ? "build" : "choice", concrete?.objectiveId),
      required: false,
      itemState: isCompleted ? "completed" : "ready",
      whyThis: boundSlug ? whyBuild(getTutorShell(boundSlug)?.promise ?? "") : whyChoice(candidates),
      href: boundSlug ? "/learner/stage/" + boundSlug : null,
      target: boundSlug ? { kind: "lesson", tutorId: boundSlug } : { kind: "choice", optionSetId: id },
    });
  }

  // 4 · Take a reset — the real calm surface, always last, always flexible, never blocks day_complete.
  {
    const id = "reset:calm";
    stored.push({
      id,
      slotKey: id,
      category: "reset",
      kind: "reset",
      tutorSlug: "harmony",
      sourceType: "calm",
      sourceId: "calm",
      evidenceMode: "unscored",
    });
    items.push({
      id,
      occurrenceSlotKey: id,
      kind: "reset",
      tutor: tutorRef("harmony"),
      subjectKey: subjectKeyForTutor("harmony") ?? null,
      titleKey: "resetBreak",
      estMinutes: 2,
      modes: modesFor("harmony", "reset"),
      required: false,
      itemState: "ready",
      whyThis: whyReset(),
      href: "/learner/calm",
      target: { kind: "calm" },
    });
  }

  const outstanding = items.filter((i) => i.itemState !== "completed");
  const known = outstanding.filter(
    (i): i is typeof i & { estMinutes: number } =>
      typeof i.estMinutes === "number" && i.estMinutes > 0,
  );
  const estMinutesTotal =
    known.length > 0 ? known.reduce((sum, i) => sum + i.estMinutes, 0) : null;
  return {
    stored,
    items,
    estMinutesTotal,
    estMinutesKnownOf: { known: known.length, total: outstanding.length },
    ageBand,
  };
}

export interface TodayPlanRead {
  plan: TodayPlanVM & {
    todayTasks: TodayTasksVM;
    todayTasksV2: TodayTasksV2VM;
    dayStatus: TodayDayStatus;
    dayCompleteConfirmed: boolean;
    discovery: TodayDiscoveryProjection;
    enrichmentOffer: TodayEnrichmentOffer | null;
    workStatus: "attention" | null;
    day: string;
    timezone: string;
    workloadSourceState: "live" | "unavailable" | "partial";
    workload: ReturnType<typeof allocateDayWorkload>;
    deferredItems: TodayPlanItemVM[];
    pendingReviewCount: number;
    pendingReviewCountIsLowerBound: boolean;
    optionalItems: TodayPlanItemVM[];
    requiredWork: Array<{
      id: string;
      occurrenceId?: string;
      title: string;
      minutes: number | null;
      dueAt: string | null;
      requiredToday: boolean;
      state?: TodayTask["state"];
      href: string | null;
      target: TodayTarget | null;
    }>;
    projectWork: Array<{
      id: string;
      projectId: string;
      title: string;
      projectTitle: string;
      minutes: number | null;
      dueAt: string | null;
      recommended: boolean;
      href: string;
    }>;
  };
  planRow: s.WebAdaptiveDailyPlan;
}

function summarizeCategoryTotal(
  tasks: readonly TodayTaskV2[],
  category: TodayTaskCategory,
): TodayCategoryTotal {
  const matching = tasks.filter((t) => t.category === category);
  const completed = matching.filter((t) => t.state === "completed").length;
  const remainingMinutes = matching
    .filter((t) => t.state !== "completed" && t.state !== "unavailable")
    .reduce((sum, t) => sum + (t.durationMinutes ?? 0), 0);
  return {
    total: matching.length,
    completed,
    remainingMinutes: Math.min(1440, remainingMinutes),
  };
}

/**
 * Load-or-create today's plan row, persist immutable task occurrences (G2),
 * reconcile exact session/occurrence/assignment completions across web + mobile,
 * and emit both Today v1 (`todayTasks`) and Today v2 (`todayTasksV2`).
 */
export async function readTodayPlan(db: Db, actor: Actor, now: Date): Promise<TodayPlanRead> {
  const tenantId = actor.tenantId;
  const learnerId = actor.id;
  const dayContext = await readDayContext();
  let timezone = dayContext?.timezone ?? "UTC";

  // Pin a started learner-day until its original civil midnight.
  const [latest] = await db
    .select()
    .from(s.webAdaptiveDailyPlans)
    .where(
      and(
        eq(s.webAdaptiveDailyPlans.tenantId, tenantId),
        eq(s.webAdaptiveDailyPlans.learnerId, learnerId),
      ),
    )
    .orderBy(desc(s.webAdaptiveDailyPlans.createdAt))
    .limit(1);
  if (latest) {
    const [contextEvent] = await db
      .select()
      .from(s.webAdaptivePlanEvents)
      .where(
        and(
          eq(s.webAdaptivePlanEvents.tenantId, tenantId),
          eq(s.webAdaptivePlanEvents.learnerId, learnerId),
          eq(s.webAdaptivePlanEvents.planId, latest.id),
          eq(s.webAdaptivePlanEvents.eventType, "civil_day_context"),
        ),
      )
      .limit(1);
    const pinned = contextEvent?.payload as { timezone?: string; end?: string } | undefined;
    if (validTimeZone(pinned?.timezone) && pinned?.end && now < new Date(pinned.end)) {
      timezone = pinned.timezone;
    }
  }
  const dayWindow = civilDayWindow(now, timezone);
  const planDate = dayWindow.day;
  const planDateStart = dayWindow.start;

  const [learner] = await db
    .select({
      firstName: s.learners.firstName,
      grade: s.learners.grade,
      dateOfBirth: s.learners.dateOfBirth,
    })
    .from(s.learners)
    .where(and(eq(s.learners.tenantId, tenantId), eq(s.learners.id, learnerId)));
  const greetingName = learner?.firstName ?? "";
  const ageBand = planAgeBand(learner, planDate);

  const serving = await readDiscoveryServing(tenantId, learnerId);
  const [inputs, discovery, deliveryContext] = await Promise.all([
    gatherInputs(db, tenantId, learnerId, now, serving),
    resolveDiscoveryForToday(db, {
      serving, tenantId,
      learnerId,
      grade: learner?.grade ?? null,
      now,
    }),
    resolveLearnerDeliveryContext(db, {
      tenantId,
      learnerId,
      grade: learner?.grade ?? null,
    }),
  ]);

  let [planRow] = await db
    .select()
    .from(s.webAdaptiveDailyPlans)
    .where(
      and(
        eq(s.webAdaptiveDailyPlans.tenantId, tenantId),
        eq(s.webAdaptiveDailyPlans.learnerId, learnerId),
        eq(s.webAdaptiveDailyPlans.planDate, planDate),
      ),
    );
  if (!planRow) {
    const initialComposed = composeItems(
      inputs,
      new Map(),
      new Set(),
      ageBand,
      planDateStart,
      {
        tenantId,
        gradeLevel: learner?.grade ?? null,
        brainMastery: inputs.brainMastery,
        discovery,
        deliveryContext,
      },
    );
    const inserted = await db
      .insert(s.webAdaptiveDailyPlans)
      .values({
        tenantId,
        learnerId,
        planDate,
        itemsJson: initialComposed.stored,
        policyVersion: PLAN_POLICY_VERSION,
      })
      .onConflictDoNothing()
      .returning();
    planRow =
      inserted[0] ??
      (
        await db
          .select()
          .from(s.webAdaptiveDailyPlans)
          .where(
            and(
              eq(s.webAdaptiveDailyPlans.tenantId, tenantId),
              eq(s.webAdaptiveDailyPlans.learnerId, learnerId),
              eq(s.webAdaptiveDailyPlans.planDate, planDate),
            ),
          )
      )[0];
  }
  if (!planRow) throw new Error("plan row unavailable after upsert");

  await db
    .insert(s.webAdaptivePlanEvents)
    .values({
      tenantId,
      learnerId,
      planId: planRow.id,
      itemId: "day",
      eventType: "civil_day_context",
      payload: {
        timezone,
        day: planDate,
        start: dayWindow.start.toISOString(),
        end: dayWindow.end.toISOString(),
      },
      clientOpId: `civil-day:${planRow.id}`,
    })
    .onConflictDoNothing();

  const [events, existingOccurrences] = await Promise.all([
    db
      .select()
      .from(s.webAdaptivePlanEvents)
      .where(
        and(
          eq(s.webAdaptivePlanEvents.tenantId, tenantId),
          eq(s.webAdaptivePlanEvents.planId, planRow.id),
        ),
      ),
    db
      .select()
      .from(s.webAdaptiveTaskOccurrences)
      .where(
        and(
          eq(s.webAdaptiveTaskOccurrences.tenantId, tenantId),
          eq(s.webAdaptiveTaskOccurrences.learnerId, learnerId),
          eq(s.webAdaptiveTaskOccurrences.planId, planRow.id),
        ),
      ),
  ]);

  const chosenBySlug = new Map<string, string>();
  const startedItemIds = new Set<string>();
  for (const event of events) {
    if (event.eventType === "chosen") {
      const choiceId = (event.payload as { choiceId?: string }).choiceId;
      if (choiceId) chosenBySlug.set(event.itemId, choiceId);
    }
    if (event.eventType === "started") startedItemIds.add(event.itemId);
  }

  // Reconcile exact occurrence & assignment settlements across web_lesson_shell_sessions and dayContext (mobile/canonical).
  const occBySlot = new Map<string, s.WebAdaptiveTaskOccurrence>();
  for (const occ of existingOccurrences) {
    occBySlot.set(occ.slotKey, occ);
  }

  const completedSessionById = new Map<string, { sessionId: string; completionId: string; completedAt: Date }>();
  const completedSessionByOccId = new Map<string, { sessionId: string; completionId: string; completedAt: Date }>();
  const completedAssignmentVersionKeys = new Map<
    string,
    { sessionId: string | null; completionId: string | null; completedAt: Date }
  >();

  for (const r of inputs.recentCompleted) {
    if (!r.completedAt) continue;
    const cId = safeCompletionUuid(tenantId, learnerId, r.id);
    completedSessionById.set(r.id, { sessionId: r.id, completionId: cId, completedAt: r.completedAt });
    if (r.taskOccurrenceId) {
      completedSessionByOccId.set(r.taskOccurrenceId, {
        sessionId: r.id,
        completionId: cId,
        completedAt: r.completedAt,
      });
    }
    const sd = (r.sessionData ?? {}) as { assignmentId?: string; assignmentVersion?: number };
    if (sd.assignmentId && typeof sd.assignmentVersion === "number") {
      completedAssignmentVersionKeys.set(`${sd.assignmentId}:v${sd.assignmentVersion}`, {
        sessionId: r.id,
        completionId: cId,
        completedAt: r.completedAt,
      });
    }
  }

  for (const c of dayContext?.completed ?? []) {
    const completedAt = new Date(c.completedAt);
    const cId = c.completionId ?? safeCompletionUuid(tenantId, learnerId, c.id);
    completedSessionById.set(c.id, { sessionId: c.id, completionId: cId, completedAt });
    if (c.taskOccurrenceId) {
      completedSessionByOccId.set(c.taskOccurrenceId, {
        sessionId: c.id,
        completionId: cId,
        completedAt,
      });
    }
    if (c.assignmentId && typeof c.assignmentVersion === "number") {
      completedAssignmentVersionKeys.set(`${c.assignmentId}:v${c.assignmentVersion}`, {
        sessionId: c.id,
        completionId: cId,
        completedAt,
      });
    }
  }

  for (const ca of dayContext?.completedAssignments ?? []) {
    completedAssignmentVersionKeys.set(`${ca.assignmentId}:v${ca.version}`, {
      sessionId: ca.sessionId ?? null,
      completionId:
        ca.completionId ??
        (ca.sessionId ? safeCompletionUuid(tenantId, learnerId, ca.sessionId) : null),
      completedAt: new Date(ca.completedAt),
    });
  }

  // Also settle any prior-day occurrence whose launched lesson crossed civil midnight!
  const crossMidnightOccIds = [...completedSessionByOccId.keys()].filter(
    (occId) => !existingOccurrences.some((o) => o.id === occId),
  );
  if (crossMidnightOccIds.length > 0) {
    const priorOccs = await db
      .select()
      .from(s.webAdaptiveTaskOccurrences)
      .where(
        and(
          eq(s.webAdaptiveTaskOccurrences.tenantId, tenantId),
          eq(s.webAdaptiveTaskOccurrences.learnerId, learnerId),
          inArray(s.webAdaptiveTaskOccurrences.id, crossMidnightOccIds),
        ),
      );
    for (const priorOcc of priorOccs) {
      if (priorOcc.state !== "completed") {
        const match = completedSessionByOccId.get(priorOcc.id);
        if (match) {
          await db
            .update(s.webAdaptiveTaskOccurrences)
            .set({
              state: "completed",
              launchedSessionId: priorOcc.launchedSessionId ?? match.sessionId,
              completionId: match.completionId,
              completedAt: match.completedAt,
              updatedAt: now,
            })
            .where(eq(s.webAdaptiveTaskOccurrences.id, priorOcc.id));
        }
      }
    }
  }

  const settledSlotKeys = new Set<string>();
  for (const occ of existingOccurrences) {
    if (occ.state === "completed") {
      settledSlotKeys.add(occ.slotKey);
      continue;
    }
    const byOcc = completedSessionByOccId.get(occ.id);
    const bySession = occ.launchedSessionId ? completedSessionById.get(occ.launchedSessionId) : undefined;
    const byAssignment =
      occ.assignmentId && occ.assignmentVersion != null
        ? completedAssignmentVersionKeys.get(`${occ.assignmentId}:v${occ.assignmentVersion}`)
        : undefined;
    const settled = byOcc ?? bySession ?? byAssignment;
    if (settled) {
      settledSlotKeys.add(occ.slotKey);
      await db
        .update(s.webAdaptiveTaskOccurrences)
        .set({
          state: "completed",
          launchedSessionId: occ.launchedSessionId ?? settled.sessionId ?? null,
          completionId: settled.completionId ?? occ.completionId ?? null,
          completedAt: settled.completedAt,
          updatedAt: now,
        })
        .where(eq(s.webAdaptiveTaskOccurrences.id, occ.id));
      occBySlot.set(occ.slotKey, {
        ...occ,
        state: "completed",
        launchedSessionId: occ.launchedSessionId ?? settled.sessionId ?? null,
        completionId: settled.completionId ?? occ.completionId ?? null,
        completedAt: settled.completedAt,
      });
    }
  }

  const composed = composeItems(inputs, chosenBySlug, startedItemIds, ageBand, planDateStart, {
    tenantId,
    gradeLevel: learner?.grade ?? null,
    brainMastery: inputs.brainMastery,
    discovery,
    deliveryContext,
    settledSlotKeys,
  });

  const matchDay = (days: string[]) =>
    days.some(
      (d) =>
        d === planDate ||
        d.toLowerCase() ===
          new Intl.DateTimeFormat("en", { timeZone: timezone, weekday: "long" })
            .format(now)
            .toLowerCase(),
    );

  // Workload completed-minutes accounting (preserves canonical session dedup).
  const completed = new Map<string, { minutes: number | null }>();
  for (const r of dayContext?.completed ?? []) {
    if (new Date(r.completedAt) >= dayWindow.start && new Date(r.completedAt) < dayWindow.end) {
      completed.set(r.id, r);
    }
  }
  const canonicalCompletedIds = new Set(completed.keys());
  const completionHistoryPartial =
    inputs.recentCompleted.length >= 201 &&
    (inputs.recentCompleted.at(-1)?.completedAt?.getTime() ?? 0) >= dayWindow.start.getTime();
  let identityAccountingPartial = completionHistoryPartial;
  for (const r of inputs.recentCompleted) {
    if (!r.completedAt || r.completedAt < dayWindow.start || r.completedAt >= dayWindow.end) continue;
    const data = r as unknown as {
      platformSessionId?: string;
      sessionData?: { platformSessionId?: string };
    };
    if (
      canonicalCompletedIds.size &&
      !data.platformSessionId &&
      !data.sessionData?.platformSessionId &&
      !canonicalCompletedIds.has(r.id)
    ) {
      identityAccountingPartial = true;
    }
    const key = data.platformSessionId ?? data.sessionData?.platformSessionId ?? r.id;
    if (!completed.has(key)) {
      const ms = shellOf(r)?.state.activeMs;
      completed.set(key, { minutes: typeof ms === "number" && ms > 0 ? ms / 60_000 : null });
    }
  }

  // Teacher / family required assignments (only surfaced when active learning is permitted).
  const rawAssignments = discovery.activeLearningPermitted ? (dayContext?.assignments ?? []) : [];
  const requiredWork = rawAssignments.map((a) => {
    const subject = a.subject.toLowerCase();
    const tutor = isSubjectId(subject) ? getTutorKeyForSubject(subject) : null;
    const slotKey = `assignment:${a.assignmentId}:v${a.version}`;
    const occId = deriveTaskOccurrenceId({
      tenantId,
      learnerId,
      planId: planRow.id,
      slotKey,
      targetKey: `assignment:${a.assignmentId}`,
      versionKey: `v${a.version}`,
    });
    const assignmentSettled =
      settledSlotKeys.has(slotKey) ||
      completedAssignmentVersionKeys.has(`${a.assignmentId}:v${a.version}`) ||
      completedSessionByOccId.has(occId);
    const target: TodayTarget | null = tutor
      ? {
          kind: "assignment",
          tutorId: tutor,
          assignmentId: a.assignmentId,
          assignmentVersion: a.version,
        }
      : null;
    const requiredToday = a.dueAt === null || new Date(a.dueAt) < dayWindow.end;
    const state: TodayTask["state"] = assignmentSettled ? "completed" : "ready";
    if (target) {
      composed.stored.push({
        id: a.id,
        occurrenceId: occId,
        slotKey,
        category: requiredToday ? "required" : "selected",
        kind: "build",
        tutorSlug: tutor!,
        sourceType: "assignment",
        sourceId: a.assignmentId,
        assignmentVersion: a.version,
        target,
        state,
        evidenceMode: "scored",
      });
    }
    return {
      id: a.id,
      occurrenceId: occId,
      slotKey,
      title: a.title,
      minutes: a.minutes,
      dueAt: a.dueAt,
      requiredToday,
      state,
      target,
      href: tutor
        ? `/learner/stage/${tutor}?assignmentId=${encodeURIComponent(a.assignmentId)}&assignmentVersion=${a.version}&entrySource=teacher_assigned`
        : null,
    };
  });

  // Also preserve already-completed assignments from today's occurrences / completedAssignments so day_complete sees them!
  const activeAssignmentSlotKeys = new Set(requiredWork.map((rw) => rw.slotKey));
  const completedAssignmentExtras: Array<{
    id: string;
    occurrenceId: string;
    slotKey: string;
    title: string;
    tutor: TutorKey;
    assignmentId: string;
    version: number;
    completionId: string | null;
    sessionId: string | null;
  }> = [];
  for (const ca of dayContext?.completedAssignments ?? []) {
    const completedAt = new Date(ca.completedAt);
    if (completedAt < dayWindow.start || completedAt >= dayWindow.end) continue;
    const slotKey = `assignment:${ca.assignmentId}:v${ca.version}`;
    if (activeAssignmentSlotKeys.has(slotKey)) continue;
    // Superseded version check: if a newer version of the SAME assignmentId is active today, do NOT double-count old version as a second active slot.
    if (rawAssignments.some((a) => a.assignmentId === ca.assignmentId && a.version !== ca.version)) {
      continue;
    }
    const subject = ca.subject.toLowerCase();
    const tutor = isSubjectId(subject) ? getTutorKeyForSubject(subject) : null;
    if (!tutor) continue;
    const occId = deriveTaskOccurrenceId({
      tenantId,
      learnerId,
      planId: planRow.id,
      slotKey,
      targetKey: `assignment:${ca.assignmentId}`,
      versionKey: `v${ca.version}`,
    });
    completedAssignmentExtras.push({
      id: ca.id,
      occurrenceId: occId,
      slotKey,
      title: ca.title,
      tutor,
      assignmentId: ca.assignmentId,
      version: ca.version,
      completionId:
        ca.completionId ??
        (ca.sessionId ? safeCompletionUuid(tenantId, learnerId, ca.sessionId) : null),
      sessionId: ca.sessionId ?? null,
    });
  }

  const isFamilyRestDay = matchDay(dayContext?.restDays ?? []);
  const isOfflineDay = matchDay(dayContext?.offlineDays ?? []);
  const isZeroBudget = dayContext?.availableMinutes === 0;

  const workload = allocateDayWorkload({
    availableMinutes: dayContext?.availableMinutes ?? null,
    completedMinutes: [...completed.values()].reduce((sum, c) => sum + (c.minutes ?? 0), 0),
    completedDurationUnknown:
      !!dayContext?.truncated ||
      identityAccountingPartial ||
      [...completed.values()].some((c) => c.minutes === null),
    restDay: isFamilyRestDay,
    offlineDay: isOfflineDay,
    items: [
      ...requiredWork
        .filter((a) => a.state !== "completed")
        .map((a) => ({
          id: a.id,
          minutes: a.minutes,
          required: a.requiredToday,
          priority: a.requiredToday ? 0 : 3,
        })),
      ...(discovery.activeLearningPermitted ? (dayContext?.projectWork ?? []) : []).map((w) => ({
        id: w.id,
        minutes: w.minutes,
        required: false,
        priority: 3,
      })),
      ...composed.items
        .filter((i) => i.kind !== "reset" && i.itemState !== "completed" && i.itemState !== "unavailable")
        .map((i) => ({
          id: i.id,
          minutes: i.estMinutes ?? null,
          required: Boolean(i.required),
          priority: i.required ? 0 : i.kind === "resume" ? 1 : i.kind === "review" ? 2 : 3,
        })),
    ],
  });

  const recommended = new Set(workload.recommendedIds);
  const capacityUnknown = workload.remainingMinutes === null;
  const visible = capacityUnknown
    ? composed.items
    : composed.items.filter(
        (i) => i.kind === "reset" || i.itemState === "completed" || i.required || recommended.has(i.id),
      );
  const deferredItems = capacityUnknown
    ? []
    : composed.items.filter(
        (i) => i.kind !== "reset" && i.itemState !== "completed" && !i.required && !recommended.has(i.id),
      );

  // Persist immutable task occurrences for all active stored items on this plan!
  const storedItems: StoredPlanItem[] = [];
  for (const item of composed.stored) {
    const slotKey = item.slotKey ?? item.id;
    const versionKey =
      item.assignmentVersion != null ? `v${item.assignmentVersion}` : item.contentVersion ?? "v1";
    const targetKey =
      item.sourceType === "assignment"
        ? `assignment:${item.sourceId}`
        : `${item.sourceType}:${item.tutorSlug}:${item.objectiveId ?? item.sourceId}`;
    const occurrenceId =
      item.occurrenceId ??
      deriveTaskOccurrenceId({
        tenantId,
        learnerId,
        planId: planRow.id,
        slotKey,
        targetKey,
        versionKey,
      });

    const candidateItem = composed.items.find((c) => c.id === item.id);
    const derivedState: TodayTask["state"] =
      item.sourceType === "calm"
        ? "ready"
        : item.sourceType === "assignment"
          ? (item.state ?? "ready")
          : item.sourceType === "discovery"
            ? (item.state ?? "ready")
            : candidateItem?.itemState === "completed" || settledSlotKeys.has(slotKey)
              ? "completed"
              : candidateItem?.itemState === "unavailable"
                ? "unavailable"
                : item.kind === "resume"
                  ? "in-progress"
                  : startedItemIds.has(item.id)
                    ? "in-progress"
                    : "ready";

    const category: TodayTaskCategory =
      item.category ??
      (item.kind === "reset"
        ? "reset"
        : deferredItems.some((d) => d.id === item.id)
          ? "optional"
          : "selected");

    storedItems.push({
      ...item,
      occurrenceId,
      slotKey,
      category,
      state: derivedState,
    });

    if (!occBySlot.has(slotKey)) {
      const assignmentMatch =
        item.sourceType === "assignment" && item.assignmentVersion != null
          ? completedAssignmentVersionKeys.get(`${item.sourceId}:v${item.assignmentVersion}`)
          : undefined;
      const sessionMatch = completedSessionByOccId.get(occurrenceId);
      const settledMatch = sessionMatch ?? assignmentMatch;
      const insertedOcc = await db
        .insert(s.webAdaptiveTaskOccurrences)
        .values({
          id: occurrenceId,
          tenantId,
          learnerId,
          planId: planRow.id,
          civilDay: planDate,
          timeZone: timezone,
          slotKey,
          itemId: item.id,
          category,
          targetKind: item.target?.kind ?? (item.kind === "reset" ? "calm" : "lesson"),
          tutorSlug: item.tutorSlug || null,
          objectiveId: item.objectiveId ?? null,
          graphSkillId: item.graphSkillId ?? null,
          contentVersion: item.contentVersion ?? "v1",
          assignmentId: item.sourceType === "assignment" ? item.sourceId : null,
          assignmentVersion: item.assignmentVersion ?? null,
          evidenceMode: item.evidenceMode ?? "scored",
          state: settledMatch ? "completed" : derivedState,
          launchedSessionId:
            item.sourceType === "session"
              ? item.sourceId
              : (settledMatch?.sessionId ?? null),
          completionId: settledMatch?.completionId ?? null,
          durationMinutes:
            item.sourceType === "assignment"
              ? (requiredWork.find((r) => r.id === item.id)?.minutes ?? 10)
              : (candidateItem?.estMinutes ?? 8),
          metadata:
            item.sourceType === "discovery"
              ? {
                  status: discovery.projection.status,
                  sessionId: discovery.projection.sessionId,
                }
              : {},
          startedAt:
            derivedState === "in-progress" ? now : null,
          completedAt: settledMatch?.completedAt ?? null,
        })
        .onConflictDoNothing()
        .returning();
      if (insertedOcc[0]) occBySlot.set(slotKey, insertedOcc[0]);
    }
  }

  await db
    .update(s.webAdaptiveDailyPlans)
    .set({ itemsJson: storedItems, updatedAt: now })
    .where(eq(s.webAdaptiveDailyPlans.id, planRow.id));

  // Build TodayTaskV2 list (and derive TodayTask v1 list seamlessly).
  const storedById = new Map(storedItems.map((si) => [si.id, si]));
  const tasksV2: TodayTaskV2[] = [];

  for (const work of requiredWork) {
    if (!work.target) continue;
    const si = storedById.get(work.id);
    const occ = work.slotKey ? occBySlot.get(work.slotKey) : undefined;
    const assignMatch =
      si?.assignmentVersion != null
        ? completedAssignmentVersionKeys.get(`${si.sourceId}:v${si.assignmentVersion}`)
        : undefined;
    const isDone = work.state === "completed" || occ?.state === "completed" || Boolean(assignMatch);
    const completionId = occ?.completionId ?? assignMatch?.completionId ?? undefined;
    const sessionId = occ?.launchedSessionId ?? assignMatch?.sessionId ?? undefined;
    tasksV2.push({
      id: work.id,
      occurrenceId: work.occurrenceId ?? si?.occurrenceId ?? work.id,
      title: work.title,
      target: work.target as TodayTargetV2,
      category: work.requiredToday ? "required" : "selected",
      state: isDone ? "completed" : occ?.state === "in-progress" ? "in-progress" : "ready",
      evidenceMode: "scored",
      ...(sessionId ? { sessionId } : {}),
      ...(completionId ? { completionId } : {}),
      ...(work.minutes ? { durationMinutes: work.minutes } : {}),
      ...(work.dueAt ? { dueAt: work.dueAt } : {}),
      access: deliveryContext.accessForTask({
        tutorSlug: si?.tutorSlug ?? null,
        objectiveOrSkill: null,
      }),
    });
  }

  for (const extra of completedAssignmentExtras) {
    tasksV2.push({
      id: extra.id,
      occurrenceId: extra.occurrenceId,
      title: extra.title,
      target: {
        kind: "assignment",
        tutorId: extra.tutor,
        assignmentId: extra.assignmentId,
        assignmentVersion: extra.version,
      },
      category: "required",
      state: "completed",
      evidenceMode: "scored",
      ...(extra.sessionId ? { sessionId: extra.sessionId } : {}),
      ...(extra.completionId ? { completionId: extra.completionId } : {}),
      access: deliveryContext.accessForTask({ tutorSlug: extra.tutor }),
    });
  }

  for (const item of visible) {
    const si = storedById.get(item.id);
    const slotKey = item.occurrenceSlotKey ?? si?.slotKey ?? item.id;
    const occ = occBySlot.get(slotKey);
    const itemTutorId = item.tutor?.id ?? (item.target.kind === "discovery" ? "discovery" : item.id);
    const occId =
      si?.occurrenceId ??
      occ?.id ??
      deriveTaskOccurrenceId({
        tenantId,
        learnerId,
        planId: planRow.id,
        slotKey,
        targetKey: `${item.kind}:${itemTutorId}`,
        versionKey: "v1",
      });

    let targetV2: TodayTargetV2;
    if (item.target.kind === "discovery") {
      const action =
        discovery.projection.status === "paused_resumable"
          ? "resume"
          : discovery.projection.launchAllowed
            ? "start"
            : "hold";
      targetV2 = {
        kind: "discovery",
        ...(discovery.projection.sessionId ? { sessionId: discovery.projection.sessionId } : {}),
        action,
      };
    } else if (item.target.kind === "lesson") {
      targetV2 = {
        kind: "lesson",
        tutorId: item.target.tutorId,
        ...(si?.objectiveId ? { objectiveId: si.objectiveId } : {}),
      };
    } else {
      targetV2 = item.target as TodayTargetV2;
    }

    const taskState: TodayTaskV2["state"] =
      item.kind === "reset"
        ? "ready"
        : item.itemState === "completed" || occ?.state === "completed"
          ? "completed"
          : item.itemState === "unavailable"
            ? "unavailable"
            : item.kind === "resume" ||
                occ?.state === "in-progress" ||
                (item.target.kind === "discovery" &&
                  discovery.projection.status === "paused_resumable")
              ? "in-progress"
              : "ready";

    const category: TodayTaskCategory =
      item.kind === "reset"
        ? "reset"
        : item.required
          ? "required"
          : "selected";

    const sessionId =
      item.target.kind === "resume"
        ? item.target.sessionId
        : (occ?.launchedSessionId ?? undefined);
    const completionId = occ?.completionId ?? undefined;

    tasksV2.push({
      id: item.id,
      occurrenceId: occId,
      title: todayTaskFallbackTitle(item),
      target: targetV2,
      category,
      state: taskState,
      ...(si?.evidenceMode ? { evidenceMode: si.evidenceMode } : {}),
      ...(si?.objectiveId ? { objectiveId: si.objectiveId } : {}),
      ...(si?.graphSkillId ? { graphSkillId: si.graphSkillId } : {}),
      ...(si?.contentVersion ? { contentVersion: si.contentVersion } : {}),
      ...(sessionId ? { sessionId } : {}),
      ...(completionId ? { completionId } : {}),
      ...(item.estMinutes ? { durationMinutes: item.estMinutes } : {}),
      access: deliveryContext.accessForTask({
        tutorSlug: itemTutorId,
        objectiveOrSkill: si?.objectiveId ?? null,
      }),
    });
  }

  // Optional deferred items travel in totals.optional without cluttering active primary work.
  const optionalTasksV2: TodayTaskV2[] = deferredItems
    .filter((i) => workload.deferred.some((d) => d.id === i.id && d.reason === "capacity_unknown"))
    .map((item) => {
      const si = storedById.get(item.id);
      const slotKey = item.occurrenceSlotKey ?? si?.slotKey ?? item.id;
      const itemTutorId = item.tutor?.id ?? (item.target.kind === "discovery" ? "discovery" : item.id);
      const occId =
        si?.occurrenceId ??
        deriveTaskOccurrenceId({
          tenantId,
          learnerId,
          planId: planRow.id,
          slotKey,
          targetKey: `${item.kind}:${itemTutorId}`,
          versionKey: "v1",
        });
      return {
        id: item.id,
        occurrenceId: occId,
        title: todayTaskFallbackTitle(item),
        target: item.target as TodayTargetV2,
        category: "optional" as const,
        state: item.itemState === "completed" ? ("completed" as const) : ("ready" as const),
        ...(item.estMinutes ? { durationMinutes: item.estMinutes } : {}),
      };
    });

  const totals = {
    required: summarizeCategoryTotal(tasksV2, "required"),
    selected: summarizeCategoryTotal(tasksV2, "selected"),
    optional: summarizeCategoryTotal([...tasksV2, ...optionalTasksV2], "optional"),
  };

  const restDayReason: TodayTasksV2VM["restDayReason"] = isFamilyRestDay
    ? "family_rest_day"
    : isOfflineDay
      ? "travel_or_offline_day"
      : isZeroBudget
        ? "zero_budget"
        : null;

  const academicTotal = totals.required.total + totals.selected.total;
  const academicCompleted = totals.required.completed + totals.selected.completed;
  const allAcademicSettled = academicTotal > 0 && academicCompleted === academicTotal;
  const explicitRestDaySettled =
    restDayReason !== null && totals.required.completed === totals.required.total;

  const dayStatus: TodayDayStatus = !discovery.activeLearningPermitted
    ? "awaiting_discovery"
    : explicitRestDaySettled
      ? "rest_day"
      : allAcademicSettled
        ? "day_complete"
        : "active";

  const dayCompleteConfirmed = dayStatus === "day_complete" || dayStatus === "rest_day";

  const availableV2 = (task: TodayTaskV2) =>
    (task.state === "ready" || task.state === "in-progress") && task.category !== "reset";

  const primaryV2: TodayTaskV2 | null =
    dayStatus === "day_complete" || dayStatus === "rest_day"
      ? null
      : !discovery.activeLearningPermitted
        ? (tasksV2.find((t) => t.target.kind === "discovery" && availableV2(t)) ?? null)
        : workload.requiredIds
            .map((id) => tasksV2.find((task) => task.id === id && availableV2(task)))
            .find(Boolean) ??
          tasksV2.find((task) => task.target.kind === "resume" && availableV2(task)) ??
          visible
            .map((item) => tasksV2.find((task) => task.id === item.id && availableV2(task)))
            .find(Boolean) ??
          null;

  // G9: Quiet optional enrichment offer ONLY after daily plan is confirmed complete (`day_complete`).
  const enrichmentOffer =
    dayStatus === "day_complete"
      ? await resolvePostCompletionEnrichmentOffer(db, {
          tenantId,
          learnerId,
          grade: learner?.grade ?? null,
          civilDay: planDate,
        })
      : null;

  const availability: TodayTasksV2VM["availability"] =
    !dayContext ||
    dayContext.truncated ||
    identityAccountingPartial ||
    dayContext.timezoneSource === "unavailable" ||
    discovery.sourceDegraded
      ? "partial"
      : "live";

  const todayTasksV2 = TodayTasksV2Schema.parse({
    schemaVersion: 2,
    source: "plan",
    planId: planRow.id,
    civilDay: planDate,
    civilDayEndsAt: dayWindow.end.toISOString(),
    timeZone: timezone,
    asOf: now.toISOString(),
    availability,
    dayStatus,
    dayCompleteConfirmed,
    restDayReason,
    discovery: discovery.projection,
    totals,
    primary: primaryV2,
    additional: tasksV2.filter((task) => task.id !== primaryV2?.id),
    enrichmentOffer,
    learnerPreferences: deliveryContext.learnerSafePreferences,
  });

  // Derive v1 tasks for backward-compatible consumers.
  const tasksV1: TodayTask[] = [
    ...requiredWork
      .filter((work) => work.target)
      .map(
        (work): TodayTask => ({
          id: work.id,
          title: work.title,
          target: work.target!,
          state: work.state ?? "ready",
          ...(work.minutes ? { durationMinutes: work.minutes } : {}),
          ...(work.dueAt ? { dueAt: work.dueAt } : {}),
        }),
      ),
    ...visible.map(
      (item): TodayTask => ({
        id: item.id,
        title: todayTaskFallbackTitle(item),
        target: item.target,
        state:
          item.kind === "reset"
            ? "ready"
            : item.itemState === "completed"
              ? "completed"
              : item.itemState === "unavailable"
                ? "unavailable"
                : item.kind === "resume" ||
                    (item.target.kind === "discovery" &&
                      discovery.projection.status === "paused_resumable")
                  ? "in-progress"
                  : "ready",
        ...(item.estMinutes ? { durationMinutes: item.estMinutes } : {}),
      }),
    ),
  ];

  const availableV1 = (task: TodayTask) =>
    (task.state === "ready" || task.state === "in-progress") &&
    (!dayCompleteConfirmed || task.target.kind !== "calm");

  const primaryV1: TodayTask | null =
    dayCompleteConfirmed
      ? null
      : !discovery.activeLearningPermitted
        ? (tasksV1.find((t) => t.target.kind === "discovery" && availableV1(t)) ?? null)
        : workload.requiredIds
            .map((id) => tasksV1.find((task) => task.id === id && availableV1(task)))
            .find(Boolean) ??
          tasksV1.find((task) => task.target.kind === "resume" && availableV1(task)) ??
          visible
            .map((item) => tasksV1.find((task) => task.id === item.id && availableV1(task)))
            .find(Boolean) ??
          null;

  const todayTasks = TodayTasksVMSchema.parse({
    schemaVersion: 1,
    source: "plan",
    planId: planRow.id,
    civilDay: planDate,
    civilDayEndsAt: dayWindow.end.toISOString(),
    timeZone: timezone,
    asOf: now.toISOString(),
    primary: primaryV1,
    additional: tasksV1.filter((task) => task.id !== primaryV1?.id),
    availability,
  });

  const cleanVisible: TodayPlanItemVM[] = visible.map(({ occurrenceSlotKey: _slot, ...rest }) => rest);
  const cleanDeferred: TodayPlanItemVM[] = deferredItems.map(
    ({ occurrenceSlotKey: _slot, ...rest }) => rest,
  );

  return {
    plan: {
      todayTasks,
      todayTasksV2,
      dayStatus,
      dayCompleteConfirmed,
      discovery: discovery.projection,
      enrichmentOffer,
      workStatus:
        workload.conflict ||
        requiredWork.some((item) => item.state !== "completed" && item.dueAt && new Date(item.dueAt) < now)
          ? "attention"
          : null,
      day: planDate,
      timezone,
      workloadSourceState: !dayContext
        ? "unavailable"
        : dayContext.truncated || identityAccountingPartial || dayContext.timezoneSource === "unavailable"
          ? "partial"
          : "live",
      workload,
      deferredItems: cleanDeferred,
      requiredWork: requiredWork.map(({ slotKey: _sk, ...rw }) => rw),
      projectWork: (discovery.activeLearningPermitted ? (dayContext?.projectWork ?? []) : []).map(
        (w) => ({
          id: w.id,
          projectId: w.projectId,
          title: w.title,
          projectTitle: w.projectTitle,
          minutes: w.minutes,
          dueAt: w.dueAt,
          recommended: recommended.has(w.id),
          href: `/learner/projects/${encodeURIComponent(w.projectId)}`,
        }),
      ),
      pendingReviewCount: Math.max(
        0,
        inputs.dueChecks.length - composed.items.filter((i) => i.kind === "review").length,
      ),
      pendingReviewCountIsLowerBound: inputs.dueChecks.length > 100,
      optionalItems: cleanDeferred.filter((i) =>
        workload.deferred.some((d) => d.id === i.id && d.reason === "capacity_unknown"),
      ),
      greetingName,
      ageBand,
      estMinutesTotal: capacityUnknown
        ? composed.estMinutesTotal
        : identityAccountingPartial ||
            !!dayContext?.truncated ||
            [...completed.values()].some((c) => c.minutes === null)
          ? null
          : workload.recommendedMinutes,
      estMinutesKnownOf: capacityUnknown
        ? composed.estMinutesKnownOf
        : {
            known: workload.recommendedIds.length,
            total:
              workload.recommendedIds.length +
              workload.deferred.filter((d) => d.reason === "duration_unknown").length,
          },
      items: cleanVisible,
      planId: planRow.id,
      asOf: now.toISOString(),
      sourceState: "live",
    },
    planRow,
  };
}

/** Delay (days) between a check's source-lesson completion and its schedule. */
export async function checkDelayDays(db: Db, check: s.WebRetentionCheck): Promise<number> {
  const [session] = await db
    .select({ completedAt: s.webLessonShellSessions.completedAt })
    .from(s.webLessonShellSessions)
    .where(
      and(
        eq(s.webLessonShellSessions.tenantId, check.tenantId),
        eq(s.webLessonShellSessions.id, check.sessionId),
      ),
    );
  const from = session?.completedAt?.getTime();
  if (!from) return FIRST_REVIEW_DELAY_DAYS * check.cycle;
  return Math.max(1, Math.round((check.scheduledFor.getTime() - from) / DAY_MS));
}
