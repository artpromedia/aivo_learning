/**
 * Day-One Adaptive Intelligence — web-local Today Plan composer + retention
 * scheduler (design_handoff_aivo_day_one_intelligence, backend deps 1–2, in
 * the self-contained topology; the platform plan/retention services own these
 * planes when configured, exactly like the lesson-shell store split).
 *
 * Everything here is DETERMINISTIC and composed from REAL local state:
 *   · resume        ← the learner's actual in-progress lesson session;
 *   · review        ← due web_retention_checks, each snapshotting a real
 *                     scored check step from a lesson the learner completed;
 *   · build/choice  ← unlocked tutors from the real entitlement store, with
 *                     a bounded learner choice (order/context, never target);
 *   · reset         ← the real /learner/calm regulation surface.
 *
 * Nothing is invented: no fabricated percentages, no mock scores, no items
 * whose destination does not exist. Empty sources compose a shorter plan.
 * Correctness keys stay server-side (answer-leakage negative test).
 */
import { and, desc, eq, isNull, lte } from "drizzle-orm";
import { getTutorShell } from "@aivo/lesson-shell";
import type { Step } from "@aivo/lesson-shell";
import type {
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

export const PLAN_POLICY_VERSION = "web-plan-v1";
export const RETENTION_POLICY_VERSION = "web-retention-v1";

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

const dayKey = (d: Date): string => d.toISOString().slice(0, 10);

function tutorRef(slug: string): TutorRef {
  const shell = getTutorShell(slug);
  return shell
    ? {
        id: shell.slug,
        name: shell.name,
        emoji: shell.emoji,
        color: shell.color,
        tint: shell.tint,
        subjectLabel: shell.subject,
      }
    : {
        id: slug,
        name: slug,
        emoji: "✨",
        color: "#7C3AED",
        tint: "#F5F3FF",
        subjectLabel: "",
      };
}

/** Younger presentation for K–2 (fewer cards, bigger identity, no counts). */
function ageBandFromGrade(grade: string): "younger" | "older" {
  const g = grade.trim().toUpperCase();
  if (g === "K" || g === "PK" || g === "TK") return "younger";
  const n = Number.parseInt(g, 10);
  return Number.isFinite(n) && n <= 2 ? "younger" : "older";
}

// ---------------------------------------------------------------------------
// Retention scheduler — deterministic, lazy, idempotent
// ---------------------------------------------------------------------------

/** The check step a completed lesson donates: the LAST scored mcq, preferring explicit checks. */
export function pickCheckStep(steps: readonly Step[]): Step | null {
  const scoredMcq = steps.filter(
    (step) => step.kind === "mcq" && (step.choices ?? []).some((c) => c.correct),
  );
  if (scoredMcq.length === 0) return null;
  const explicit = scoredMcq.filter((step) => step.isCheck || step.stage === "show");
  const pool = explicit.length > 0 ? explicit : scoredMcq;
  return pool[pool.length - 1] ?? null;
}

/**
 * Ensure retention-check rows exist for this learner:
 *   · cycle 1 for every completed lesson old enough for its first delayed
 *     retrieval (completedAt + 3d);
 *   · cycle n+1 once cycle n has an outcome and its nextReviewAt has arrived.
 * Unique (tenant, session, step, cycle) makes both passes idempotent.
 */
export async function ensureRetentionChecks(
  db: Db,
  tenantId: string,
  learnerId: string,
  now: Date,
): Promise<void> {
  const eligibleBefore = new Date(now.getTime() - FIRST_REVIEW_DELAY_DAYS * DAY_MS);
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
      ),
    )
    .orderBy(desc(s.webLessonShellSessions.completedAt))
    .limit(25);

  for (const session of completed) {
    if (!session.completedAt) continue;
    const shell = shellOf(session);
    if (!shell) continue;
    // Unscored tutors (creative/feelings work) never become checks.
    if (getTutorShell(session.tutorSlug)?.scoringMode === "unscored_reflective") continue;
    const step = pickCheckStep(shell.lesson.steps);
    if (!step) continue;
    await db
      .insert(s.webRetentionChecks)
      .values({
        tenantId,
        learnerId,
        sessionId: session.id,
        tutorSlug: session.tutorSlug,
        subject: session.subject,
        stepId: step.id,
        skillCode: shell.lesson.skillCode,
        stepJson: step,
        cycle: 1,
        scheduledFor: new Date(session.completedAt.getTime() + FIRST_REVIEW_DELAY_DAYS * DAY_MS),
        policyVersion: RETENTION_POLICY_VERSION,
      })
      .onConflictDoNothing();
  }

  // Follow-up cycles for answered checks whose spacing has elapsed.
  const answered = await db
    .select()
    .from(s.webRetentionChecks)
    .where(
      and(
        eq(s.webRetentionChecks.tenantId, tenantId),
        eq(s.webRetentionChecks.learnerId, learnerId),
        lte(s.webRetentionChecks.nextReviewAt, now),
      ),
    )
    .limit(25);
  for (const check of answered) {
    if (!check.outcome || !check.nextReviewAt) continue;
    await db
      .insert(s.webRetentionChecks)
      .values({
        tenantId,
        learnerId,
        sessionId: check.sessionId,
        tutorSlug: check.tutorSlug,
        subject: check.subject,
        stepId: check.stepId,
        skillCode: check.skillCode,
        stepJson: check.stepJson,
        cycle: check.cycle + 1,
        scheduledFor: check.nextReviewAt,
        policyVersion: RETENTION_POLICY_VERSION,
      })
      .onConflictDoNothing();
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
    .orderBy(s.webRetentionChecks.scheduledFor);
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
    choices: (step.choices ?? []).map((c, i) => ({ id: "c" + i, label: c.t, emoji: c.e })),
    answered: check.outcome != null,
    outcome: (check.outcome as ReviewOutcome | null) ?? null,
  };
}

/**
 * Server-side scorer. Outcomes are learner-safe, never pass/fail:
 *   attempt 1 correct → remembered · attempt 2 correct → almost ·
 *   otherwise → restored (support restored, shorter spacing).
 */
export function scoreReviewChoice(step: Step, choiceId: string, attempt: number): ReviewOutcome {
  const idx = Number.parseInt(choiceId.replace(/^c/, ""), 10);
  const correct = Boolean(step.choices?.[idx]?.correct);
  if (correct) return attempt <= 1 ? "remembered" : "almost";
  return "restored";
}

export function nextSpacingDays(outcome: ReviewOutcome, cycle: number): number {
  if (outcome === "remembered") return Math.min(SPACING_DAYS.remembered * cycle, MAX_SPACING_DAYS);
  return SPACING_DAYS[outcome];
}

/** Authored support for the result panel — first hint, else the another-way form. */
export function supportBodyOf(step: Step): string | null {
  return step.hints[0] ?? step.anotherWay ?? null;
}

export interface RespondResult {
  outcome: ReviewOutcomeVM;
  check: s.WebRetentionCheck;
}

/**
 * Record one response. Attempts are capped at 2; outcome upgrades are
 * monotone (restored → almost when the supported retry lands). The caller
 * provides idempotency via the retention-events ledger before invoking this.
 */
export async function recordReviewResponse(
  db: Db,
  check: s.WebRetentionCheck,
  choiceId: string,
  now: Date,
): Promise<RespondResult> {
  const step = check.stepJson as Step;
  const attempt = Math.min(check.attemptCount + 1, 2);
  const scored = scoreReviewChoice(step, choiceId, attempt);
  // Monotone upgrade only: a supported retry can lift restored → almost; a
  // recorded remembered/almost never downgrades.
  const prior = check.outcome as ReviewOutcome | null;
  const outcome: ReviewOutcome =
    prior === "remembered" || prior === "almost" ? prior : scored;
  const days = nextSpacingDays(outcome, check.cycle);
  const nextReviewAt = new Date(now.getTime() + days * DAY_MS);
  const [updated] = await db
    .update(s.webRetentionChecks)
    .set({
      attemptCount: attempt,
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
// Today Plan composer — deterministic over real sources
// ---------------------------------------------------------------------------

/** Stored plan-item binding (itemsJson) — enough to validate mutations + rebuild VMs. */
export interface StoredPlanItem {
  id: string;
  kind: TodayPlanItemVM["kind"];
  tutorSlug: string;
  sourceType: "session" | "retention-check" | "tutor" | "choice" | "calm";
  sourceId: string;
  /** For choice items: candidate tutor slugs; chosen one applied from events. */
  candidates?: string[];
  chosen?: string | null;
}

async function gatherInputs(
  db: Db,
  tenantId: string,
  learnerId: string,
  now: Date,
): Promise<{
  openSession: s.WebLessonShellSession | null;
  dueChecks: s.WebRetentionCheck[];
  recentCompleted: s.WebLessonShellSession[];
  unlocked: string[];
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
    .limit(20);

  const access = await resolvePlanAccess(db, tenantId, learnerId);
  return {
    openSession: open ?? null,
    dueChecks: due,
    recentCompleted,
    unlocked: [...access.unlocked],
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
  const continuity = recentCompleted.find((r) => pool.includes(r.tutorSlug))?.tutorSlug ?? pool[0] ?? null;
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

/**
 * Minutes remaining in a session, from its REAL step data — or null when
 * there is none.
 *
 * GL-F11: this read `total = shell?.lesson.steps.length ?? 0` and then
 * clamped with `Math.max(3, ...)`, so a session whose shell could not be
 * resolved produced a confident "about 3 minutes" out of no step data at
 * all. An unknown estimate is now null and the card renders no estimate,
 * rather than an invented one. A session already past its last step is
 * likewise unknown rather than floored to 3.
 */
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
  items: TodayPlanItemVM[];
  /** Null when no outstanding item carries an estimate. */
  estMinutesTotal: number | null;
  estMinutesKnownOf: { known: number; total: number };
  ageBand: "younger" | "older";
}

/**
 * Compose today's items from real sources. Pure given its inputs — the same
 * sources and events always produce the same plan (Day-One acceptance:
 * deterministic replay).
 */
export function composeItems(
  inputs: {
    openSession: s.WebLessonShellSession | null;
    dueChecks: s.WebRetentionCheck[];
    recentCompleted: s.WebLessonShellSession[];
    unlocked: string[];
  },
  chosenBySlug: ReadonlyMap<string, string>,
  startedItemIds: ReadonlySet<string>,
  ageBand: "younger" | "older",
  planDateStart: Date,
): ComposedPlan {
  const stored: StoredPlanItem[] = [];
  const items: TodayPlanItemVM[] = [];
  const completedToday = inputs.recentCompleted.filter(
    (r) => (r.completedAt?.getTime() ?? 0) >= planDateStart.getTime(),
  );
  const completedTutorsToday = new Set(completedToday.map((r) => r.tutorSlug));

  // 1 · Finish what you started — the real in-progress session.
  if (inputs.openSession) {
    const session = inputs.openSession;
    const shell = shellOf(session);
    const id = "resume:" + session.id;
    stored.push({ id, kind: "resume", tutorSlug: session.tutorSlug, sourceType: "session", sourceId: session.id });
    items.push({
      id,
      kind: "resume",
      tutor: tutorRef(session.tutorSlug),
      title: shell?.lesson.title ?? session.subject,
      estMinutes: estMinutesForSession(session),
      modes: ["type"],
      required: false,
      itemState: "ready",
      whyThis: shell ? whyResume(shell.lesson.byEnd, shell.lesson.why) : null,
      href: "/learner/stage/" + session.tutorSlug,
    });
  }

  // 2 · Keep it fresh — due delayed retrievals (protected, capped).
  for (const check of inputs.dueChecks.slice(0, MAX_REVIEW_CARDS)) {
    const id = "review:" + check.id;
    const delayDays = Math.max(
      1,
      Math.round((planDateStart.getTime() - (check.createdAt?.getTime() ?? planDateStart.getTime())) / DAY_MS) +
        FIRST_REVIEW_DELAY_DAYS,
    );
    const tutor = tutorRef(check.tutorSlug);
    stored.push({ id, kind: "review", tutorSlug: check.tutorSlug, sourceType: "retention-check", sourceId: check.id });
    items.push({
      id,
      kind: "review",
      tutor,
      title: (check.stepJson as Step).prompt,
      estMinutes: 3,
      modes: ["type"],
      required: false,
      itemState: check.outcome != null ? "completed" : "ready",
      whyThis: whyReview(tutor.subjectLabel, delayDays),
      href: "/learner/review/" + check.id,
    });
  }

  // 3 · Build the next step + bounded choice.
  const maxCards = ageBand === "younger" ? 3 : 5;
  const { continuity, variety } = pickBuildTutors(
    inputs.unlocked,
    inputs.recentCompleted,
    inputs.openSession?.tutorSlug ?? null,
    planDateStart,
  );
  if (continuity && items.length < maxCards) {
    const id = "build:" + continuity;
    const tutor = tutorRef(continuity);
    const shell = getTutorShell(continuity);
    stored.push({ id, kind: "build", tutorSlug: continuity, sourceType: "tutor", sourceId: continuity });
    items.push({
      id,
      kind: "build",
      tutor,
      titleKey: "buildNext",
      titleParams: { tutor: tutor.name },
      estMinutes: 8,
      modes: ["type"],
      required: false,
      itemState: completedTutorsToday.has(continuity) ? "completed" : "ready",
      whyThis: shell ? whyBuild(shell.promise) : null,
      href: "/learner/stage/" + continuity,
    });
  }
  if (variety && items.length < maxCards) {
    const id = "choice:" + variety;
    const prior = chosenBySlug.get(id) ?? null;
    const boundSlug = prior ?? null;
    const candidates = [variety, ...inputs.unlocked.filter((u) => u !== variety && u !== continuity).slice(0, 1)];
    stored.push({
      id,
      kind: "choice",
      tutorSlug: boundSlug ?? variety,
      sourceType: "choice",
      sourceId: variety,
      candidates,
      chosen: boundSlug,
    });
    const displaySlug = boundSlug ?? variety;
    const tutor = tutorRef(displaySlug);
    items.push({
      id,
      kind: boundSlug ? "build" : "choice",
      tutor,
      titleKey: boundSlug ? "buildNext" : "choicePick",
      titleParams: boundSlug ? { tutor: tutor.name } : undefined,
      estMinutes: 8,
      modes: ["type"],
      required: false,
      itemState: boundSlug && completedTutorsToday.has(boundSlug) ? "completed" : "ready",
      whyThis: boundSlug ? whyBuild(getTutorShell(boundSlug)?.promise ?? "") : whyChoice(candidates),
      href: boundSlug ? "/learner/stage/" + boundSlug : null,
    });
  }

  // 4 · Take a reset — the real calm surface, always last, always flexible.
  {
    const id = "reset:calm";
    stored.push({ id, kind: "reset", tutorSlug: "harmony", sourceType: "calm", sourceId: "calm" });
    items.push({
      id,
      kind: "reset",
      tutor: tutorRef("harmony"),
      titleKey: "resetBreak",
      estMinutes: 2,
      modes: ["type"],
      required: false,
      itemState: startedItemIds.has(id) ? "completed" : "ready",
      whyThis: whyReset(),
      href: "/learner/calm",
    });
  }

  // Sum only the estimates that exist. A plan whose items carry no estimate
  // reports null rather than "about 0 minutes", and the coverage travels with
  // it so the greeting can be honest about what the total covers.
  const outstanding = items.filter((i) => i.itemState !== "completed");
  const known = outstanding.filter(
    (i): i is typeof i & { estMinutes: number } =>
      typeof i.estMinutes === "number" && i.estMinutes > 0,
  );
  const estMinutesTotal = known.length > 0
    ? known.reduce((sum, i) => sum + i.estMinutes, 0)
    : null;
  return {
    stored,
    items,
    estMinutesTotal,
    estMinutesKnownOf: { known: known.length, total: outstanding.length },
    ageBand,
  };
}

export interface TodayPlanRead {
  plan: TodayPlanVM;
  planRow: s.WebAdaptiveDailyPlan;
}

/**
 * Load-or-create today's plan row, recompute the derived item states from the
 * current sources, and persist the stored bindings for mutation validation.
 */
export async function readTodayPlan(db: Db, actor: Actor, now: Date): Promise<TodayPlanRead> {
  const tenantId = actor.tenantId;
  const learnerId = actor.id;
  const planDate = dayKey(now);
  const planDateStart = new Date(planDate + "T00:00:00.000Z");

  const [learner] = await db
    .select({ firstName: s.learners.firstName, grade: s.learners.grade })
    .from(s.learners)
    .where(and(eq(s.learners.tenantId, tenantId), eq(s.learners.id, learnerId)));
  const greetingName = learner?.firstName ?? "";
  const ageBand = ageBandFromGrade(learner?.grade ?? "3");

  const inputs = await gatherInputs(db, tenantId, learnerId, now);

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
    const composed = composeItems(inputs, new Map(), new Set(), ageBand, planDateStart);
    const inserted = await db
      .insert(s.webAdaptiveDailyPlans)
      .values({
        tenantId,
        learnerId,
        planDate,
        itemsJson: composed.stored,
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

  const events = await db
    .select()
    .from(s.webAdaptivePlanEvents)
    .where(
      and(
        eq(s.webAdaptivePlanEvents.tenantId, tenantId),
        eq(s.webAdaptivePlanEvents.planId, planRow.id),
      ),
    );
  const chosenBySlug = new Map<string, string>();
  const startedItemIds = new Set<string>();
  for (const event of events) {
    if (event.eventType === "chosen") {
      const choiceId = (event.payload as { choiceId?: string }).choiceId;
      if (choiceId) chosenBySlug.set(event.itemId, choiceId);
    }
    if (event.eventType === "started") startedItemIds.add(event.itemId);
  }

  const composed = composeItems(inputs, chosenBySlug, startedItemIds, ageBand, planDateStart);
  await db
    .update(s.webAdaptiveDailyPlans)
    .set({ itemsJson: composed.stored, updatedAt: now })
    .where(eq(s.webAdaptiveDailyPlans.id, planRow.id));

  return {
    plan: {
      greetingName,
      ageBand,
      estMinutesTotal: composed.estMinutesTotal,
      // The coverage travels to the client so the greeting can say whether
      // the total covers the whole plan.
      estMinutesKnownOf: composed.estMinutesKnownOf,
      items: composed.items,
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
