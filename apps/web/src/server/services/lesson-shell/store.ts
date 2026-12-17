import { enterpriseFeatureFlags } from "@aivo/feature-flags";
/**
 * Adaptive Lesson Shell — web-local (in-process PGlite) runtime store.
 *
 * The first-party mirror of services/learning-svc/src/routes/lesson-shell.ts
 * for the default service-less topology. Same engine (@aivo/lesson-shell),
 * same gate chain, same response contracts — different durable stores:
 *
 *   gate            learning-svc store                web-local store (here)
 *   ─────────────── ───────────────────────────────── ─────────────────────────────
 *   entitlement     entitlement-runtime resolver      learner_plan_assignments
 *                                                     (billing/learnerPlanReads) +
 *                                                     the deriveUnlockedTutors policy
 *   weekly usage    usage ledger (reserve/heartbeat)  Σ web_lesson_shell_sessions
 *                                                     .active_seconds per usage week
 *   brain           brain_states (@aivo/db)           brain_states (schema/brain.ts)
 *   baseline        learner_profiles.baselineComplete learner_baselines row OR
 *                                                     brain_states.source_baseline_id
 *   sessions        lesson_sessions.session_data      web_lesson_shell_sessions
 *
 * Every scoring/state transition goes through the shared engine's pure
 * functions so web and service backends behave identically.
 */
import { and, desc, eq, gte, inArray, sql } from "drizzle-orm";
import {
  LEARNER_STAGE_CAPABILITIES,
  composeLesson,
  deriveAdaptationProfile,
  getTemplatesForTutor,
  getTutorShell,
  initShellState,
  isResumable,
  RESUME_WINDOW_DAYS,
  isSessionExperienceV2,
  learnerProjectors,
  resumeShell,
  revealFor,
  selectLesson,
  subjectFamilyKey,
  withLearnerRenderSettings,
  HOMEWORK_SHELL,
  type AnswerResponse,
  type BrainSnapshotLike,
  type ComposedLesson,
  type SelectResult,
  type Lesson,
  type LessonShellState,
  type PrepareLessonResponse,
  type TodayLessonBinding,
  type RenderProfile,
  type ResumeUnavailable,
  type Step,
  type TutorAdaptationProfile,
} from "@aivo/lesson-shell/server";
import {
  learnerRenderSettings,
  type StoredSensoryProfile,
} from "@aivo/accessibility-contract";
import { deriveTaskActivationCommandId } from "@aivo/tutor-surface-protocol";
import { normalizeTodaySkillToken } from "../adaptive-plan/today-skill-token";
import {
  ALL_TUTOR_KEYS,
  FREE_WEEKLY_SECONDS,
  TUTOR_KEY_TO_SKU,
  usageWeekKey,
  usageWeekResetsAt,
  type TutorKey,
} from "@aivo/billing-entitlements";
import type { Db } from "../../db/client";
import * as s from "../../db/schema";
import type { Actor } from "../../core/rbac";
import { publish } from "../../events/bus";
import { EVENTS } from "../../events/types";
import { loadLocalAssignment, toLearnerPlanInfo } from "../billing/learnerPlanReads";
import { composeLocalExplainer, localExplainerDescriptor, localExplainersEnabled } from "./explainer";
import { webLocalLessonServeDecision } from "./serve-policy";
import { resolveAgenticForPrepare } from "./agentic";
import { readDiscoveryServing } from "../brain/discoveryServing";
import { isTeachReadyBrain, newestBrainState } from "../brain/governing";
import {
  isDecodingConstruct,
  resolveLearnerDeliveryContext,
} from "../adaptive-plan/learnerDeliveryPrefs";

// ---------------------------------------------------------------------------
// Shell session payload (web_lesson_shell_sessions.session_data)
// ---------------------------------------------------------------------------

export interface ShellSessionData {
  lesson: Lesson;
  state: LessonShellState;
  renderProfile: RenderProfile;
  adaptation: TutorAdaptationProfile;
  templateId: string;
  lessonVersion: number;
  composer: { name: string; version: string };
  selectionRationale: string;
  todayBinding?: TodayLessonBinding;
  /** Pre-lesson explainer (ADR 0017) — additive; absent = feature off. */
  explainer?: import("./explainer").LocalExplainerData;
}

export function isTutorKey(value: string): value is TutorKey {
  return (ALL_TUTOR_KEYS as readonly string[]).includes(value);
}

export function shellOf(row: { sessionData: unknown }): ShellSessionData | null {
  const data = row.sessionData as ShellSessionData | null;
  return data && data.lesson && data.state ? data : null;
}

function canResumeExact(data: ShellSessionData, now: Date): boolean {
  if (data.state.stepIndex !== 0) return isResumable(data.state, data.lesson, now);
  const anchor = Date.parse(data.state.pausedAt ?? data.state.clockAt ?? data.state.startedAt);
  return !data.state.completedAt && data.lesson.steps.length > 0 && Number.isFinite(anchor) &&
    now.getTime() - anchor <= RESUME_WINDOW_DAYS * 24 * 60 * 60 * 1000;
}

/** A drizzle transaction handle of the web-local database. */
export type ShellTx = Parameters<Parameters<Db["transaction"]>[0]>[0];

/** Persist the shell payload; `active_seconds` tracks state.activeMs (the Free weekly ledger). */
export async function saveShell(
  db: Db | ShellTx,
  sessionId: string,
  shell: ShellSessionData,
  extra?: Partial<{ status: string; completedAt: Date }>,
): Promise<void> {
  await db
    .update(s.webLessonShellSessions)
    .set({
      sessionData: shell as unknown as Record<string, unknown>,
      activeSeconds: Math.max(0, Math.round(shell.state.activeMs / 1000)),
      updatedAt: new Date(),
      ...(extra ?? {}),
    })
    .where(eq(s.webLessonShellSessions.id, sessionId));
}

/**
 * C04 (fix 2): EVERY writer of a session's shell payload — answer, support
 * event, response method, pause, resume, explainer ledger, completion —
 * runs inside one transaction and re-reads the row under
 * `SELECT … FOR UPDATE` BEFORE it computes the new shell. A writer that read
 * the row unlocked and wrote the whole `session_data` back could carry a
 * stale copy over an answer that committed in between (the attempt row and
 * its verdict receipt survived while the state forgot the attempt). PGlite
 * serializes on its single connection in dev/test; the production
 * postgres-js pool (client.ts) does not, so the lock is what keeps state and
 * receipt one record there. `fn` receives the locked row (null when gone);
 * whatever it returns is the transaction's result.
 */
export async function withLockedShell<T>(
  db: Db,
  sessionId: string,
  fn: (tx: ShellTx, locked: s.WebLessonShellSession | null) => Promise<T>,
): Promise<T> {
  return db.transaction(async (tx) => {
    const [locked] = await tx
      .select()
      .from(s.webLessonShellSessions)
      .where(eq(s.webLessonShellSessions.id, sessionId))
      .for("update");
    return fn(tx, locked ?? null);
  });
}

/**
 * Best-effort engagement logging (hints, breaks, read-alouds, chat, …).
 * NOT for anything a downstream consumer resolves as a receipt: the answer
 * route's attempt / verdict / scaffold / stage / adjust rows are correctness
 * data and go through `recordShellEventStrict` inside the answer transaction
 * (C04, ./answerPersistence.ts) — never through here.
 */
export async function logShellEvent(
  db: Db,
  args: {
    sessionId: string;
    tenantId: string;
    learnerId: string;
    tutorSlug: string;
    eventType: string;
    stepId?: string | null;
    payload?: Record<string, unknown>;
    clientEventId?: string | null;
  },
): Promise<void> {
  try {
    await db
      .insert(s.webLessonShellEvents)
      .values({
        tenantId: args.tenantId,
        sessionId: args.sessionId,
        learnerId: args.learnerId,
        tutorSlug: args.tutorSlug,
        eventType: args.eventType,
        stepId: args.stepId ?? null,
        payload: args.payload ?? {},
        clientEventId: args.clientEventId ?? null,
      })
      .onConflictDoNothing();
  } catch {
    // The event log is observability, not correctness — never fail the learner.
  }
}

// ---------------------------------------------------------------------------
// Gate 2 — entitlement (web-local billing store, deriveUnlockedTutors policy)
// ---------------------------------------------------------------------------

/**
 * Canonical billing subject id → tutor. The same table as
 * `SUBJECT_ID_TO_TUTOR` in apps/web/src/lib/api/index.ts (the client-side
 * fallback) — kept in lockstep so the server gate and the stage UI agree on
 * which tutors a Pro subject selection unlocks.
 */
const SUBJECT_ID_TO_TUTOR: Record<string, TutorKey> = {
  reading: "sage",
  writing: "sage",
  math: "nova",
  science: "spark",
  social: "harmony",
  speech: "echo",
  "executive-function": "compass",
  life: "compass",
  art: "muse",
  "social-studies": "chrono",
  "world-languages": "lingua",
  coding: "pixel",
  geography: "atlas",
  music: "cadence",
  "physical-education": "vigor",
  engineering: "forge",
};

/** Core subjects (ELA + Math) unlocked on every plan, including Free. */
const CORE_TUTORS: readonly TutorKey[] = ["nova", "sage"];

export interface PlanAccess {
  planId: string;
  /** Free is the only usage-metered plan (weekly pooled allowance). */
  usageLimited: boolean;
  unlocked: ReadonlySet<TutorKey>;
  /** False when a paid plan has lapsed (canceled/expired, past grace) — the
   * denial then reads "subscription_inactive", not "tutor_locked". */
  active: boolean;
}

/**
 * Resolve the learner's plan from the web-local billing store and derive the
 * unlocked tutor set with the SAME policy as `deriveUnlockedTutors`
 * (apps/web/src/lib/api/index.ts): premium/enterprise active → all 14; Pro
 * active → core + selected subjects; everything else → core (nova + sage).
 */
export async function resolvePlanAccess(db: Db, tenantId: string, learnerId: string): Promise<PlanAccess> {
  const assignment = await loadLocalAssignment(db, tenantId, learnerId);
  const plan = toLearnerPlanInfo(learnerId, assignment);
  const active = plan.status === "active" || plan.status === "trialing" || plan.status === "grace";
  const unlocked = new Set<TutorKey>();
  if ((plan.planId === "premium" || plan.planId === "enterprise") && active) {
    for (const key of ALL_TUTOR_KEYS) unlocked.add(key);
  } else {
    for (const key of CORE_TUTORS) unlocked.add(key);
    if (plan.planId === "pro" && active) {
      for (const sid of plan.selectedSubjects) {
        const tutor = SUBJECT_ID_TO_TUTOR[sid];
        if (tutor) unlocked.add(tutor);
      }
    }
  }
  return { planId: plan.planId, usageLimited: plan.planId === "free", unlocked, active };
}

// ---------------------------------------------------------------------------
// Gate 3 — weekly usage (Free plan; minimal ledger over active_seconds)
// ---------------------------------------------------------------------------

export interface WeeklyUsage {
  weekKey: string;
  limitSeconds: number;
  usedSeconds: number;
  remainingSeconds: number;
  exhausted: boolean;
  /** Next Monday 00:00 UTC (the pooled-allowance reset instant). */
  resetsAt: string;
}

/**
 * Sum this usage week's active seconds across the learner's shell sessions
 * (in-progress + completed; abandoned rows keep whatever they accrued too —
 * time on task is time on task). Server-authoritative: `active_seconds` is
 * rolled forward from the pause-aware engine clock, never a client duration.
 */
export async function weeklyShellUsage(db: Db, tenantId: string, learnerId: string, now: Date): Promise<WeeklyUsage> {
  const weekKey = usageWeekKey(now);
  const [y, m, d] = weekKey.split("-").map(Number);
  const weekStart = new Date(Date.UTC(y, m - 1, d, 0, 0, 0));
  const rows = await db
    .select({ activeSeconds: s.webLessonShellSessions.activeSeconds })
    .from(s.webLessonShellSessions)
    .where(
      and(
        eq(s.webLessonShellSessions.tenantId, tenantId),
        eq(s.webLessonShellSessions.learnerId, learnerId),
        gte(s.webLessonShellSessions.startedAt, weekStart),
      ),
    );
  const usedSeconds = rows.reduce((sum, r) => sum + Math.max(0, r.activeSeconds), 0);
  const remainingSeconds = Math.max(0, FREE_WEEKLY_SECONDS - usedSeconds);
  return {
    weekKey,
    limitSeconds: FREE_WEEKLY_SECONDS,
    usedSeconds,
    remainingSeconds,
    exhausted: remainingSeconds <= 0,
    resetsAt: usageWeekResetsAt(now),
  };
}

/** AnswerResponse.usage snapshot for metered (Free) plans; null otherwise. */
export async function usageSnapshotFor(
  db: Db,
  tenantId: string,
  learnerId: string,
  now: Date,
): Promise<{ remainingSeconds: number | null; exhausted: boolean } | null> {
  const plan = await resolvePlanAccess(db, tenantId, learnerId);
  if (!plan.usageLimited) return null;
  const usage = await weeklyShellUsage(db, tenantId, learnerId, now);
  return { remainingSeconds: usage.remainingSeconds, exhausted: usage.exhausted };
}

// ---------------------------------------------------------------------------
// Gates 4–5 — learning brain + baseline (web-local stores)
// ---------------------------------------------------------------------------

/**
 * Latest brain state (the Brain Clone) for a learner, newest version first —
 * the shared governing selection (services/brain/governing.ts), so the teach
 * gate and the care-team brain summary always decide on the same row.
 */
export async function latestBrainState(db: Db, tenantId: string, learnerId: string): Promise<s.BrainState | null> {
  return newestBrainState(db, tenantId, learnerId);
}

/**
 * Map the web brain row into the engine's snake_case BrainSnapshotLike
 * (see packages/lesson-shell/src/adaptation.ts). Web mastery keys
 * ("reading"/"math"/…, 0..1) are additionally exposed under their engine
 * family key (subjectFamilyKey: reading → ela) so band derivation finds them.
 */
export function toBrainSnapshot(row: s.BrainState): BrainSnapshotLike {
  const levels = (row.masteryLevels ?? {}) as Record<string, unknown>;
  const mapped: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(levels)) {
    mapped[key] = value;
    const family = subjectFamilyKey(key);
    if (!(family in levels) && !(family in mapped)) mapped[family] = value;
  }
  return {
    mastery_levels: mapped,
    functioning_level_profile: { level: row.functioningLevel },
    active_accommodations: row.accommodations,
    sensory_profile: (row.sensoryProfile ?? null) as Record<string, unknown> | null,
    version: row.version,
  };
}

export interface BaselineStatus {
  complete: boolean;
  baselineId: string | null;
  completedAt: string | null;
}

/**
 * Baseline gate, derived from real stored data (never a hardcoded learner
 * list): complete when the learner has a `learner_baselines` row (the
 * discovery-quiz result store) OR their brain state records baseline
 * provenance (`source_baseline_id`, stamped by the clone builder). A learner
 * with a brain but neither signal → baseline_required.
 */
export async function baselineStatus(
  db: Db,
  tenantId: string,
  learnerId: string,
  brain: s.BrainState | null,
): Promise<BaselineStatus> {
  const [row] = await db
    .select({ id: s.learnerBaselines.id, completedAt: s.learnerBaselines.completedAt })
    .from(s.learnerBaselines)
    .where(and(eq(s.learnerBaselines.tenantId, tenantId), eq(s.learnerBaselines.learnerId, learnerId)))
    .limit(1);
  if (row) {
    return { complete: true, baselineId: row.id, completedAt: row.completedAt?.toISOString() ?? null };
  }
  if (brain?.sourceBaselineId) {
    return { complete: true, baselineId: brain.sourceBaselineId, completedAt: null };
  }
  return { complete: false, baselineId: null, completedAt: null };
}

// ---------------------------------------------------------------------------
// Session reads
// ---------------------------------------------------------------------------

export async function getShellSession(db: Db, sessionId: string): Promise<s.WebLessonShellSession | null> {
  const [row] = await db.select().from(s.webLessonShellSessions).where(eq(s.webLessonShellSessions.id, sessionId));
  return row ?? null;
}

// ---------------------------------------------------------------------------
// Shared response shapes (mirrors learning-svc)
// ---------------------------------------------------------------------------
// Adaptive continuation (challenge trim + the CHECK → ADAPT/RETEACH branch)
// lives in @aivo/lesson-shell `planContinuation` — one definition, both
// backends; the answer route calls it directly.

export function pickShellState(state: LessonShellState) {
  return {
    stars: state.stars,
    masteryEst: state.masteryEst,
    masteryStart: state.masteryStart,
    hintsUsed: state.hintsUsed,
    breaks: state.breaks,
    mode: state.mode,
  };
}

export function duplicateAnswerResponse(shellData: ShellSessionData, stepId?: string): AnswerResponse {
  const state = shellData.state;
  // The replayed step's own verdict when it has one (an offline retry can
  // land after the cursor moved on), else the latest.
  const last =
    (stepId ? [...state.outcomes].reverse().find((o) => o.stepId === stepId) : undefined) ??
    state.outcomes[state.outcomes.length - 1];
  const step = last ? shellData.lesson.steps.find((st) => st.id === last.stepId) : undefined;
  return {
    result: last?.result ?? "accepted",
    feedback: "Already saved — nice work!",
    revealHint: null,
    revealAnotherWay: null,
    // A retried solve-together answer must still be able to render its
    // reveal; a correct/incorrect replay never reveals.
    reveal: last?.result === "support" && step ? revealFor(step) : null,
    masteryDelta: last?.masteryDelta ?? 0,
    starsDelta: 0,
    masteryEst: state.masteryEst,
    stars: state.stars,
    advance: true,
    nextStepIndex: state.completedAt ? null : state.stepIndex,
    replacementSteps: null,
    completed: Boolean(state.completedAt),
    usage: null,
  };
}

// ---------------------------------------------------------------------------
// Prepare — the full gate chain in design §3 priority order (brain →
// baseline → curriculum → entitlement → usage → resume → adaptation →
// selection/composition)
// ---------------------------------------------------------------------------

export class ExactResumeUnavailable extends Error {
  constructor(readonly resumeUnavailable: ResumeUnavailable) {
    super("resume_unavailable");
  }
}

export class TodayObjectiveUnconfirmed extends Error {}

export interface PrepareInput {
  learnerId: string;
  tutorSlug: TutorKey;
  mode: "lesson" | "homework";
  resumeSessionId?: string;
  taskOccurrenceId?: string;
  todayCommandId?: string;
  todayLessonId?: string;
  todayObjectiveId?: string;
  objectiveGraphSkillId?: string;
  startFresh?: boolean;
  /** Durable local homework intake id when running in the web-local topology (HWI-02). */
  intakeId?: string;
  /**
   * Objective-pinning entry fields the caller sent (assignment, confirmed
   * intake, holiday item, concept). Non-local pinned entries are refused as a
   * recoverable state instead of being served as an ordinary lesson (platform
   * follow-up Q13 / R5).
   */
  pinnedEntryFields?: readonly string[];
}

export async function prepareShellSession(db: Db, actor: Actor, input: PrepareInput): Promise<PrepareLessonResponse> {
  const { learnerId, tutorSlug, mode } = input;
  const tenantId = actor.tenantId;
  const shell = getTutorShell(tutorSlug)!;
  // R05 (Workstream 4): this mirror composes authored templates WITHOUT the
  // canonical adaptive planner / scaffold rung / approved profile revision /
  // instruction contract. It never serves a production learner unless an
  // operator explicitly made it the authority (see serve-policy.ts). The
  // decision is taken before any state is read or written.
  const servePolicy = webLocalLessonServeDecision();
  const identity =
    mode === "homework"
      ? { ...HOMEWORK_SHELL, name: shell.name, emoji: shell.emoji, subject: shell.subject, slug: shell.slug }
      : shell;

  const state = (status: PrepareLessonResponse["status"], extra?: Partial<PrepareLessonResponse>): PrepareLessonResponse => ({
    status,
    tutor: {
      slug: identity.slug,
      name: identity.name,
      emoji: identity.emoji,
      subject: identity.subject,
      color: identity.color,
      tint: identity.tint,
      border: identity.border,
      promise: identity.promise,
      shell: identity.shell,
      // Registry-driven identity (design: AIVO Learner Shell spec §2):
      // meter label + learner-facing shell name travel with the payload so
      // the client never hardcodes per-tutor special cases.
      meterLabel: identity.meterLabel,
      shellName: identity.shellName,
    },
    ...extra,
  });

  // Learner row (grade source; missing/out-of-tenant row → learner_inactive).
  const [learnerRow] = await db
    .select({ id: s.learners.id, grade: s.learners.grade })
    .from(s.learners)
    .where(and(eq(s.learners.tenantId, tenantId), eq(s.learners.id, learnerId)));
  if (!learnerRow) return state("learner_inactive");

  let localHomeworkTaskText: string | null = null;
  let confirmedLocalIntakeId: string | null = null;
  if (input.pinnedEntryFields && input.pinnedEntryFields.length > 0) {
    const nonLocalPinned = input.pinnedEntryFields.filter((f) => f !== "intakeId");
    if (nonLocalPinned.length > 0 || mode !== "homework" || !input.intakeId) {
      // A fallback never switches the learner to an unrelated goal: the
      // assigned / uploaded-homework / holiday / concept objective is only
      // bound by learning-svc. No session row is created; the retry reaches it again.
      return state("tutor_unavailable", {
        stateContext: {
          reason: "entry_requires_learning_service",
          detail: [...input.pinnedEntryFields].sort().join(","),
          retryable: 1,
        },
      });
    }
    const localIntake = await resolveConfirmedLocalHomeworkIntake(db, {
      tenantId,
      learnerId,
      intakeId: input.intakeId,
    });
    if (localIntake.kind === "not_local") {
      return state("tutor_unavailable", {
        stateContext: {
          reason: "entry_requires_learning_service",
          detail: "intakeId",
          retryable: 1,
        },
      });
    }
    if (localIntake.kind === "unconfirmed") {
      return state("tutor_unavailable", {
        stateContext: {
          reason: "objective_unconfirmed",
          detail: "intakeId",
          retryable: 0,
        },
      });
    }
    confirmedLocalIntakeId = input.intakeId;
    localHomeworkTaskText = localIntake.taskText;
  }

  if (!servePolicy.allowed) {
    // Truthful recoverable state: the learning service is the only
    // authority for a production lesson. No session row is created, no
    // progress is lost, and the client's retry hits learning-svc again.
    return state("tutor_unavailable", {
      stateContext: {
        reason: "learning_service_unavailable",
        detail: servePolicy.reason,
        retryable: 1,
      },
    });
  }

  const now = new Date();
  const tutorSku = TUTOR_KEY_TO_SKU[tutorSlug];

  // Gate priority (design §3): learner_inactive → missing_brain →
  // baseline_required → empty_curriculum → subscription_needed →
  // weekly_limit_reached → tutor_unavailable. Setup gates outrank the
  // commerce gates — a learner missing setup sees the actionable setup
  // screen, never a locked door first.

  // Gate 2 — learning brain (durable web-local Brain Clone; absent ≠ svc-down).
  const serving = await readDiscoveryServing(tenantId, learnerId);
  if (serving.kind === "unavailable") {
    return state("tutor_unavailable", { stateContext: { reason: "approval_service_unavailable", retryable: 1 } });
  }
  if (serving.kind === "held") {
    return state("missing_brain", { stateContext: { reason: "pending_parent_approval" } });
  }
  // Managed discoveries have an approved revision, work history and grade
  // decisions in learning-svc. The local authored mirror cannot enforce those
  // on a cached session, even if a legacy deployment opted into local serving.
  if ((serving.kind === "active" || serving.kind === "active_legacy_revision")) {
    return state("tutor_unavailable", { stateContext: { reason: "entry_requires_learning_service", retryable: 1 } });
  }
  const brainRow = await latestBrainState(db, tenantId, learnerId);
  if (!brainRow) {
    return state("missing_brain", { stateContext: { reason: "no_brain_state" } });
  }
  if (!isTeachReadyBrain(brainRow)) {
    return state("missing_brain", { stateContext: { reason: "pending_parent_approval" } });
  }

  // Gate 3 — baseline (skippable for homework mode — the assignment anchors level).
  const baseline = await baselineStatus(db, tenantId, learnerId, brainRow);
  if (mode === "lesson" && !baseline.complete) {
    return state("baseline_required", { stateContext: { subject: identity.subject } });
  }

  // Gate 4 — curriculum floor: a resolvable grade context is the minimum unit of alignment.
  const gradeLevel = learnerRow.grade?.trim() || null;
  if (!gradeLevel) {
    return state("empty_curriculum", { stateContext: { reason: "grade_unresolvable" } });
  }

  // Gate 5 — entitlement (web-local plan store, deriveUnlockedTutors policy).
  // A lapsed paid plan reads "subscription_inactive" (renew), a tutor outside
  // an ACTIVE plan reads "tutor_locked" (upgrade/add) — two different fixes
  // for the adult, so two different reasons.
  const plan = await resolvePlanAccess(db, tenantId, learnerId);
  if (!plan.unlocked.has(tutorSlug)) {
    return state("subscription_needed", {
      stateContext: {
        reason: !plan.active && plan.planId !== "free" ? "subscription_inactive" : "tutor_locked",
        planId: plan.planId,
        remainingSeconds: null,
        resetsAt: null,
      },
    });
  }

  // Gate 5b — weekly usage (Free plan only; pooled allowance, Monday UTC reset).
  let usageNow: WeeklyUsage | null = null;
  if (plan.usageLimited) {
    usageNow = await weeklyShellUsage(db, tenantId, learnerId, now);
    if (usageNow.exhausted) {
      return state("weekly_limit_reached", {
        stateContext: {
          reason: "quota_exhausted",
          planId: plan.planId,
          remainingSeconds: 0,
          resetsAt: usageNow.resetsAt,
        },
      });
    }
  }

  let todayOccurrence: typeof s.webAdaptiveTaskOccurrences.$inferSelect | undefined;
  if (input.todayCommandId) {
    const occurrenceId = input.taskOccurrenceId;
    if (!occurrenceId || input.todayCommandId !== deriveTaskActivationCommandId({ tenantId, learnerId, occurrenceId })) {
      throw new TodayObjectiveUnconfirmed();
    }
    [todayOccurrence] = await db.select().from(s.webAdaptiveTaskOccurrences).where(and(
      eq(s.webAdaptiveTaskOccurrences.id, occurrenceId),
      eq(s.webAdaptiveTaskOccurrences.tenantId, tenantId),
      eq(s.webAdaptiveTaskOccurrences.learnerId, learnerId),
    )).limit(1);
    if (!todayOccurrence || todayOccurrence.tutorSlug !== tutorSlug ||
        !["ready", "in-progress"].includes(todayOccurrence.state) ||
        (input.todayObjectiveId && input.todayObjectiveId !== todayOccurrence.objectiveId) ||
        (input.objectiveGraphSkillId && input.objectiveGraphSkillId !== todayOccurrence.graphSkillId) ||
        (input.resumeSessionId && input.resumeSessionId !== todayOccurrence.launchedSessionId)) {
      throw new TodayObjectiveUnconfirmed();
    }
    if (todayOccurrence.launchedSessionId) input = { ...input, resumeSessionId: todayOccurrence.launchedSessionId };
  }

  // Gate 6 — resume: an in-flight shell session for (learner, tutor, mode) within 7 days.
  const candidates = await db
    .select()
    .from(s.webLessonShellSessions)
    .where(
      and(
        eq(s.webLessonShellSessions.tenantId, tenantId),
        eq(s.webLessonShellSessions.learnerId, learnerId),
        eq(s.webLessonShellSessions.tutorSlug, tutorSlug),
        eq(s.webLessonShellSessions.mode, mode),
        eq(s.webLessonShellSessions.status, "in_progress"),
        input.resumeSessionId ? eq(s.webLessonShellSessions.id, input.resumeSessionId) : undefined,
      ),
    )
    .orderBy(desc(s.webLessonShellSessions.startedAt))
    .limit(5);
  const resumable = candidates.find((row) => {
    const data = shellOf(row) as (ShellSessionData & { intakeId?: string | null }) | null;
    if (!data || !isResumable(data.state, data.lesson, now)) return false;
    if (confirmedLocalIntakeId && data.intakeId !== confirmedLocalIntakeId) return false;
    return true;
  });

  if (input.resumeSessionId) {
    const row = candidates.find((r) => r.id === input.resumeSessionId);
    const resumed = row
      ? await withLockedShell(db, row.id, async (tx, locked) => {
          const data = locked ? shellOf(locked) : null;
          if (!locked || !data || locked.tenantId !== tenantId || locked.learnerId !== learnerId ||
            locked.tutorSlug !== tutorSlug || locked.mode !== mode || locked.status !== "in_progress" ||
            !canResumeExact(data, now)) return null;
          if (todayOccurrence && (data.todayBinding?.taskOccurrenceId !== todayOccurrence.id ||
              data.todayBinding?.commandId !== input.todayCommandId ||
              (input.todayLessonId && data.todayBinding?.lessonId !== input.todayLessonId))) return null;
          const next: ShellSessionData = { ...data, state: resumeShell(data.state, now) };
          await saveShell(tx, row.id, next, { status: "in_progress" });
          return next;
        })
      : null;
    if (row && resumed) {
      await logShellEvent(db, {
        sessionId: row.id,
        ...(resumed.todayBinding ? { todayBinding: resumed.todayBinding } : {}),
        tenantId,
        learnerId,
        tutorSlug,
        eventType: "lesson_resumed",
        payload: { stepIndex: resumed.state.stepIndex },
      });
      // Resumed sessions keep their explainer reachable; the server ledger
      // inside the descriptor stops the client from re-offering a settled
      // gate (ADR 0017 Decision 10).
      const resumedExplainer =
        localExplainersEnabled() && resumed.explainer ? localExplainerDescriptor(resumed.explainer) : null;
      return state("ready", {
        sessionId: row.id,
        learnerStageCapabilities: LEARNER_STAGE_CAPABILITIES,
        planVersion: resumed.state.adaptive?.planVersion ?? 0,
        lesson: learnerProjectors(isSessionExperienceV2(resumed)).lesson(resumed.lesson, resumed.renderProfile),
        stepIndex: resumed.state.stepIndex,
        renderProfile: resumed.renderProfile,
        shellState: pickShellState(resumed.state),
        ...(resumedExplainer ? { explainer: resumedExplainer } : {}),
        // Phase 9: server-authoritative agentic discovery (never throws;
        // an unreachable tutor-svc reads { available: false } honestly).
        agentic: await resolveAgenticForPrepare(tutorSlug),
      });
    }
    const [requested] = await db.select().from(s.webLessonShellSessions).where(and(
      eq(s.webLessonShellSessions.id, input.resumeSessionId),
      eq(s.webLessonShellSessions.tenantId, tenantId),
      eq(s.webLessonShellSessions.learnerId, learnerId),
    ));
    const reason: ResumeUnavailable["reason"] = !requested ? "not_found" : requested.tutorSlug !== tutorSlug ? "different_tutor"
      : requested.mode !== mode ? "different_mode" : requested.status === "completed" ? "completed"
      : requested.status !== "in_progress" ? "ended" : "expired";
    throw new ExactResumeUnavailable({ requestedSessionId: input.resumeSessionId, reason, recovery: { action: "start_fresh" } });
  } else if (resumable && !input.startFresh && !todayOccurrence) {
    const data = shellOf(resumable)!;
    return state("resume", {
      resume: {
        sessionId: resumable.id,
        stepIndex: data.state.stepIndex,
        lessonTitle: data.lesson.title,
        savedAt: data.state.pausedAt ?? data.state.clockAt,
      },
    });
  } else if (resumable && input.startFresh && !todayOccurrence) {
    await db
      .update(s.webLessonShellSessions)
      .set({ status: "abandoned", updatedAt: now })
      .where(eq(s.webLessonShellSessions.id, resumable.id));
    await logShellEvent(db, {
      sessionId: resumable.id,
      tenantId,
      learnerId,
      tutorSlug,
      eventType: "lesson_abandoned",
      payload: { reason: "start_fresh" },
    });
  }

  // Gate 7 — adaptation + G6 learner/adult delivery preferences.
  const deliveryContext = await resolveLearnerDeliveryContext(db, {
    tenantId,
    learnerId,
    grade: gradeLevel,
  });
  const baseAdaptation = deriveAdaptationProfile({
    learnerTenantId: tenantId,
    tutorSlug,
    brain: toBrainSnapshot(brainRow),
    baseline: {
      baselineAssessmentId: baseline.baselineId,
      baselineCompletedAt: baseline.completedAt,
      subjectThetas: null,
    },
    gradeLevel,
  });
  const p = deliveryContext.profile;
  const mergedRenderProfile = mergeLearnerDeliveryPrefsIntoRenderProfile(
    baseAdaptation.renderProfile,
    p,
    { rawPrefs: deliveryContext.rawPrefs, sensory: deliveryContext.sensoryProfile },
  );
  const adaptation: TutorAdaptationProfile = {
    ...baseAdaptation,
    pacing: p.extraWaitTime || p.shorterSteps ? "slow" : baseAdaptation.pacing,
    renderProfile: mergedRenderProfile,
  };

  // Resolve bound Today taskOccurrenceId (explicitly passed OR an activated Today occurrence for this tutor).
  let resolvedOccurrenceId: string | null = null;
  if (todayOccurrence) {
    resolvedOccurrenceId = todayOccurrence.id;
  } else if (input.taskOccurrenceId) {
    const [occRow] = await db
      .select({ id: s.webAdaptiveTaskOccurrences.id })
      .from(s.webAdaptiveTaskOccurrences)
      .where(
        and(
          eq(s.webAdaptiveTaskOccurrences.tenantId, tenantId),
          eq(s.webAdaptiveTaskOccurrences.learnerId, learnerId),
          eq(s.webAdaptiveTaskOccurrences.id, input.taskOccurrenceId),
        ),
      )
      .limit(1);
    resolvedOccurrenceId = occRow?.id ?? input.taskOccurrenceId;
  } else if (mode === "lesson") {
    const [startedOcc] = await db
      .select({ id: s.webAdaptiveTaskOccurrences.id, launchedSessionId: s.webAdaptiveTaskOccurrences.launchedSessionId })
      .from(s.webAdaptiveTaskOccurrences)
      .where(
        and(
          eq(s.webAdaptiveTaskOccurrences.tenantId, tenantId),
          eq(s.webAdaptiveTaskOccurrences.learnerId, learnerId),
          eq(s.webAdaptiveTaskOccurrences.tutorSlug, tutorSlug),
          eq(s.webAdaptiveTaskOccurrences.state, "in-progress"),
        ),
      )
      .orderBy(desc(s.webAdaptiveTaskOccurrences.updatedAt))
      .limit(1);
    if (startedOcc && !startedOcc.launchedSessionId) {
      resolvedOccurrenceId = startedOcc.id;
    }
  }

  // Gate 8 — selection + composition (failure = tutor_unavailable, never a chat fallback).
  let selection: SelectResult | null = null;
  let composed: ComposedLesson | null = null;
  try {
    const recent = await db
      .select({ sessionData: s.webLessonShellSessions.sessionData })
      .from(s.webLessonShellSessions)
      .where(
        and(
          eq(s.webLessonShellSessions.tenantId, tenantId),
          eq(s.webLessonShellSessions.learnerId, learnerId),
          eq(s.webLessonShellSessions.tutorSlug, tutorSlug),
          eq(s.webLessonShellSessions.status, "completed"),
        ),
      )
      .orderBy(desc(s.webLessonShellSessions.completedAt))
      .limit(3);
    const recentTemplateIds = recent
      .map((r) => shellOf(r)?.templateId)
      .filter((id): id is string => typeof id === "string");
    const target = todayOccurrence?.graphSkillId ?? todayOccurrence?.objectiveId;
    selection = selectLesson({
      tutorSlug,
      adaptation,
      mode,
      recentTemplateIds,
      ...(target ? { objective: {
        targetSkill: { id: target, title: target, standardCode: target, gradeBand: gradeLevel },
        bridgeSkills: [],
        targetStatus: "validated" as const,
      } } : {}),
      // B23/C2 grade guard (web in-process parity): band selection may only
      // serve content from the learner's band group.
      gradeContext: { targetGrade: adaptation.targetGradeLevel ?? adaptation.gradeLevel, deliveryLevel: null },
      ...(localHomeworkTaskText ? { homeworkTaskText: localHomeworkTaskText } : {}),
    });
    if (!selection) {
      // Templates exist but none for this learner's band group → the honest
      // typed refusal (web parity with learning-svc's no_lesson_for_grade).
      const hasAnyTemplates = getTemplatesForTutor(tutorSlug).length > 0;
      return state("empty_curriculum", {
        stateContext: {
          reason: hasAnyTemplates ? "no_lesson_for_grade" : "no_lesson_available",
          subject: identity.subject,
        },
      });
    }
    // G6 construct-preserving rule: on decoding constructs, do not auto-read target text aloud.
    const effectiveRenderProfile: RenderProfile =
      isDecodingConstruct(selection.template.skillCode) && mergedRenderProfile.readAloudAuto
        ? { ...mergedRenderProfile, readAloudAuto: false }
        : mergedRenderProfile;
    adaptation.renderProfile = effectiveRenderProfile;

    composed = composeLesson({
      template: selection.template,
      adaptation,
      mode,
      learnerRationale: todayOccurrence ? "This is the lesson you picked from Today." : selection.context.learnerRationale,
      ...(localHomeworkTaskText
        ? {
            homeworkTaskText: localHomeworkTaskText,
            homeworkItem: { taskText: localHomeworkTaskText, questionNumber: 1 },
          }
        : {}),
    });
  } catch {
    return state("tutor_unavailable", { stateContext: { reason: "composition_failed" } });
  }
  if (!selection || !composed) {
    return state("tutor_unavailable", { stateContext: { reason: "composition_failed" } });
  }

  const masteryStart = adaptation.masteryBySkill[Object.keys(adaptation.masteryBySkill)[0] ?? ""] ?? 50;
  const shellState = initShellState({ now, mode, masteryStart });
  let todayBinding: TodayLessonBinding | undefined;
  if (todayOccurrence && input.todayCommandId) {
    const servedIds = new Set([
      ...(selection.template.graphSkillIds ?? []).map(normalizeTodaySkillToken),
      normalizeTodaySkillToken(selection.template.skillCode),
      composed.templateId,
    ]);
    if ((todayOccurrence.objectiveId && !servedIds.has(todayOccurrence.objectiveId)) ||
        (todayOccurrence.graphSkillId && !servedIds.has(todayOccurrence.graphSkillId)) ||
        (input.todayLessonId && input.todayLessonId !== composed.templateId)) {
      throw new TodayObjectiveUnconfirmed();
    }
    todayBinding = {
      taskOccurrenceId: todayOccurrence.id, objectiveId: todayOccurrence.objectiveId,
      graphSkillId: todayOccurrence.graphSkillId, lessonId: composed.templateId, commandId: input.todayCommandId,
    };
  }

  const sessionData: ShellSessionData & {
    intakeId?: string | null;
    taskOccurrenceId?: string | null;
    accessContext?: ReturnType<typeof deliveryContext.accessForTask>;
  } = {
    lesson: composed.lesson,
    state: shellState,
    renderProfile: adaptation.renderProfile,
    adaptation,
    templateId: composed.templateId,
    ...(todayBinding ? { todayBinding } : {}),
    lessonVersion: composed.lessonVersion,
    composer: composed.composer,
    selectionRationale: selection.context.rationale,
    ...(confirmedLocalIntakeId ? { intakeId: confirmedLocalIntakeId } : {}),
    ...(resolvedOccurrenceId ? { taskOccurrenceId: resolvedOccurrenceId } : {}),
    accessContext: deliveryContext.accessForTask({
      tutorSlug,
      objectiveOrSkill: selection.template.skillCode,
    }),
  };

  if (localExplainersEnabled()) {
    const explainer = composeLocalExplainer({
      sessionData,
      tutor: { slug: identity.slug, name: identity.name, emoji: identity.emoji },
    });
    if (explainer) sessionData.explainer = explainer;
  }

  const session = await db.transaction(async (tx) => {
    if (todayBinding) {
      const [locked] = await tx.select().from(s.webAdaptiveTaskOccurrences)
        .where(eq(s.webAdaptiveTaskOccurrences.id, todayBinding.taskOccurrenceId)).for("update");
      if (!locked || !["ready", "in-progress"].includes(locked.state) || locked.launchedSessionId) throw new TodayObjectiveUnconfirmed();
    }
    const [created] = await tx
      .insert(s.webLessonShellSessions)
      .values({
        tenantId,
        learnerId,
        tutorSlug,
        tutorSku,
        subject: identity.subject,
        mode,
        status: "in_progress",
        taskOccurrenceId: resolvedOccurrenceId,
        sessionData: sessionData as unknown as Record<string, unknown>,
        startedAt: now,
      })
      .returning();

    if (resolvedOccurrenceId) {
      await tx
        .update(s.webAdaptiveTaskOccurrences)
        .set({
          state: "in-progress",
          launchedSessionId: created.id,
          startedAt: now,
          updatedAt: now,
        })
        .where(
          and(
            eq(s.webAdaptiveTaskOccurrences.tenantId, tenantId),
            eq(s.webAdaptiveTaskOccurrences.learnerId, learnerId),
            eq(s.webAdaptiveTaskOccurrences.id, resolvedOccurrenceId),
          ),
        );
    }
    return created;
  });

  await logShellEvent(db, {
    sessionId: session.id,
    tenantId,
    learnerId,
    tutorSlug,
    eventType: "lesson_started",
    payload: {
      mode,
      templateId: composed.templateId,
      skillCode: selection.context.skillCode,
      difficultyBand: adaptation.difficultyBand,
      composer: composed.composer,
      ...(resolvedOccurrenceId ? { taskOccurrenceId: resolvedOccurrenceId } : {}),
    },
  });
  await logShellEvent(db, {
    sessionId: session.id,
    tenantId,
    learnerId,
    tutorSlug,
    eventType: "stage_started",
    stepId: composed.lesson.steps[0]?.id,
    payload: { stage: composed.lesson.steps[0]?.stage ?? "ready" },
  });

  const freshExplainer = sessionData.explainer ? localExplainerDescriptor(sessionData.explainer) : null;
  return state("ready", {
    sessionId: session.id,
    ...(todayBinding ? { todayBinding } : {}),
    learnerStageCapabilities: LEARNER_STAGE_CAPABILITIES,
    planVersion: shellState.adaptive?.planVersion ?? 0,
    lesson: learnerProjectors(isSessionExperienceV2(sessionData)).lesson(composed.lesson, adaptation.renderProfile),
    stepIndex: 0,
    renderProfile: adaptation.renderProfile,
    shellState: pickShellState(shellState),
    usage: usageNow
      ? {
          usageLimited: true,
          remainingSeconds: usageNow.remainingSeconds,
          weeklyLimitSeconds: usageNow.limitSeconds,
          resetsAt: usageNow.resetsAt,
        }
      : null,
    ...(freshExplainer ? { explainer: freshExplainer } : {}),
    agentic: await resolveAgenticForPrepare(tutorSlug),
  });
}

// ---------------------------------------------------------------------------
// Complete — mastery fold into the web-local brain store
// ---------------------------------------------------------------------------

/** Web mastery-store keys for an engine subject family (reading store predates the "ela" family name). */
const FAMILY_TO_WEB_KEYS: Record<string, string[]> = {
  ela: ["reading", "ela"],
  feelings_sel: ["sel"],
  social_studies: ["social_studies", "history"],
};

/**
 * Fold the session's graded correctness into brain_states.masteryLevels — the
 * SAME web-local store (and the same absolute-set + MASTERY_UPDATED publish
 * pattern) the homework write-back (services/homework/homeworkEvents.ts) and
 * the dyslexia path (services/special-needs/service.ts) use, so lesson-shell
 * evidence flows into the existing progressSync → IEP-goal loop. The EWMA
 * step mirrors @aivo/scoring's moveMasteryScore (25% toward the observation).
 */
export async function foldShellMasteryIntoBrain(
  db: Db,
  args: {
    tenantId: string;
    learnerId: string;
    subject: string;
    skillCode: string;
    sessionId: string;
    state: LessonShellState;
  },
): Promise<{
  skill: string;
  before: number;
  after: number;
  independentGraded: number;
  independentCorrect: number;
  guidedSteps: number;
  supportedSteps: number;
} | null> {
  const graded = args.state.outcomes.filter(
    (o) => o.result === "correct" || o.result === "incorrect" || o.result === "support",
  );
  if (graded.length === 0) return null;
  // C03 (remediation ledger A06 slice 2): a GUIDED pass — the step whose key
  // the served explainer narrated ("The answer: …") — is not independent
  // evidence of the skill. It neither credits nor penalises mastery here
  // (it is excluded from the ratio on both sides), exactly as learning-svc
  // emits it as a supported observation; the counts travel on the event so
  // every downstream consumer (IEP progress sync, recommendations, egress)
  // can tell independent evidence from guided/supported work.
  const guidedSteps = graded.filter((o) => o.practice === "guided").length;
  const supportedSteps = graded.filter((o) => o.result === "support").length;
  const independent = graded.filter((o) => o.practice !== "guided");
  if (independent.length === 0) return null; // nothing independent happened: no mastery claim at all
  const independentCorrect = independent.filter((o) => o.result === "correct").length;
  const ratio = independentCorrect / independent.length;

  const [brain] = await db
    .select()
    .from(s.brainStates)
    .where(and(eq(s.brainStates.tenantId, args.tenantId), eq(s.brainStates.learnerId, args.learnerId)))
    .orderBy(desc(s.brainStates.version))
    .limit(1);
  if (!brain) return null;

  const levels = { ...((brain.masteryLevels as Record<string, number>) ?? {}) };
  const family = subjectFamilyKey(args.subject);
  const candidates = [...(FAMILY_TO_WEB_KEYS[family] ?? []), family];
  const key = candidates.find((k) => typeof levels[k] === "number") ?? candidates[0];

  const before = typeof levels[key] === "number" ? Math.max(0, Math.min(1, levels[key])) : args.state.masteryStart / 100;
  const after = Math.round((before + (ratio - before) * 0.25) * 1000) / 1000; // moveMasteryScore EWMA
  levels[key] = Math.max(0, Math.min(1, after)); // absolute set → replay-safe

  await db
    .update(s.brainStates)
    .set({ masteryLevels: levels, updatedAt: new Date() })
    .where(eq(s.brainStates.id, brain.id));

  await publish(db, {
    type: EVENTS.MASTERY_UPDATED,
    tenantId: args.tenantId,
    subjectId: args.learnerId,
    source: "lesson-shell",
    payload: {
      learnerId: args.learnerId,
      subject: key,
      skill: args.skillCode,
      before,
      after: levels[key],
      sourceEventId: args.sessionId,
      independentGraded: independent.length,
      independentCorrect,
      guidedSteps,
      supportedSteps,
    },
  });

  // WEB-DB-02 (CS2 / AG1): measured independent reading evidence clears any
  // pending legacy special-needs reading mastery re-check without altering brain_states.
  const { clearReadingMasteryRecheckOnMeasuredEvidence } = await import("../special-needs/recheck");
  await clearReadingMasteryRecheckOnMeasuredEvidence(db, {
    tenantId: args.tenantId,
    learnerId: args.learnerId,
    subject: key,
    source: "lesson-shell",
    eventId: args.sessionId,
  });

  return {
    skill: key,
    before,
    after: levels[key],
    independentGraded: independent.length,
    independentCorrect,
    guidedSteps,
    supportedSteps,
  };
}

// ---------------------------------------------------------------------------
// Cross-route helpers
// ---------------------------------------------------------------------------

/** Learner display name for the session summary. */
export async function learnerName(db: Db, tenantId: string, learnerId: string): Promise<string> {
  const [row] = await db
    .select({ firstName: s.learners.firstName, lastName: s.learners.lastName })
    .from(s.learners)
    .where(and(eq(s.learners.tenantId, tenantId), eq(s.learners.id, learnerId)));
  return row ? `${row.firstName} ${row.lastName}`.trim() : "Learner";
}

/** Recent shell sessions in non-terminal states (used by tests/diagnostics). */
export async function openShellSessions(db: Db, tenantId: string, learnerId: string): Promise<s.WebLessonShellSession[]> {
  return db
    .select()
    .from(s.webLessonShellSessions)
    .where(
      and(
        eq(s.webLessonShellSessions.tenantId, tenantId),
        eq(s.webLessonShellSessions.learnerId, learnerId),
        inArray(s.webLessonShellSessions.status, ["in_progress"]),
      ),
    )
    .orderBy(desc(s.webLessonShellSessions.startedAt));
}

// ---------------------------------------------------------------------------
// Local durable homework intake (HWI-02)
// ---------------------------------------------------------------------------

const ZERO_SESSION_ID = "00000000-0000-0000-0000-000000000000";

export async function createLocalHomeworkIntake(
  db: Db,
  args: {
    tenantId: string;
    learnerId: string;
    tutorSlug: string;
    detectedSubject: string;
    confidence: "chip" | "keyword" | "fallback";
    taskText: string | null;
  },
): Promise<{ intakeId: string }> {
  const [row] = await db
    .insert(s.webLessonShellEvents)
    .values({
      tenantId: args.tenantId,
      sessionId: ZERO_SESSION_ID,
      learnerId: args.learnerId,
      tutorSlug: args.tutorSlug,
      eventType: "homework_intake",
      payload: {
        kind: "homework_intake",
        status: "pending",
        detectedSubject: args.detectedSubject,
        confidence: args.confidence,
        taskText: args.taskText,
        tutorSlug: args.tutorSlug,
      },
    })
    .returning({ id: s.webLessonShellEvents.id });
  return { intakeId: row.id };
}

export async function getLocalHomeworkIntake(
  db: Db,
  args: { tenantId: string; intakeId: string },
): Promise<s.WebLessonShellEvent | null> {
  const [row] = await db
    .select()
    .from(s.webLessonShellEvents)
    .where(
      and(
        eq(s.webLessonShellEvents.tenantId, args.tenantId),
        eq(s.webLessonShellEvents.id, args.intakeId),
        eq(s.webLessonShellEvents.eventType, "homework_intake"),
      ),
    );
  return row ?? null;
}

// A confirmed question is immutable. The next check or correction gets a
// new intake. Applying the pending guard in SQL also covers simultaneous taps.
function pendingHomeworkIntake(row: s.WebLessonShellEvent) {
  const events = s.webLessonShellEvents;
  return and(
    eq(events.id, row.id), eq(events.tenantId, row.tenantId), eq(events.learnerId, row.learnerId),
    eq(events.eventType, "homework_intake"), sql`${events.payload}->>'status' = 'pending'`,
  );
}

export async function confirmLocalHomeworkIntake(
  db: Db,
  args: {
    tenantId: string;
    intakeId: string;
    objective: Record<string, unknown> | null;
  },
): Promise<{
  intakeId: string;
  learnerId: string;
  status: "confirmed";
  objective: Record<string, unknown> | null;
  tutorSlug: string | null;
} | null> {
  const row = await getLocalHomeworkIntake(db, { tenantId: args.tenantId, intakeId: args.intakeId });
  if (!row) return null;
  const prev = (row.payload && typeof row.payload === "object" ? row.payload : {}) as Record<string, unknown>;
  // Mirror learning-svc. A stated title or question is content. The
  // client cannot supply a tutor, standards or an instructional policy.
  const clean = (value: unknown, max: number) => typeof value === "string"
    ? value.replace(/[\u0000-\u001f\u007f]/g, " ").trim().slice(0, max)
    : "";
  const title = clean(args.objective?.title, 200);
  const taskText = clean(args.objective?.objectiveText, 4000) || (typeof prev.taskText === "string" ? prev.taskText : "");
  const mergedObjective = title || taskText
    ? { ...(title ? { title } : {}), ...(taskText ? { objectiveText: taskText } : {}) }
    : null;
  const tutorSlug = row.tutorSlug || null;
  const [changed] = await db
    .update(s.webLessonShellEvents)
    .set({
      payload: {
        ...prev,
        status: "confirmed",
        confirmedObjective: mergedObjective,
        tutorSlug,
        confirmedAt: new Date().toISOString(),
      },
    })
    .where(pendingHomeworkIntake(row))
    .returning({ id: s.webLessonShellEvents.id });
  if (!changed) return null;
  return {
    intakeId: row.id,
    learnerId: row.learnerId,
    status: "confirmed",
    objective: mergedObjective,
    tutorSlug,
  };
}

export async function rejectLocalHomeworkIntake(
  db: Db,
  args: { tenantId: string; intakeId: string },
): Promise<{ intakeId: string; learnerId: string; status: "rejected" } | null> {
  const row = await getLocalHomeworkIntake(db, { tenantId: args.tenantId, intakeId: args.intakeId });
  if (!row) return null;
  const prev = (row.payload && typeof row.payload === "object" ? row.payload : {}) as Record<string, unknown>;
  const [changed] = await db
    .update(s.webLessonShellEvents)
    .set({
      payload: {
        ...prev,
        status: "rejected",
        rejectedAt: new Date().toISOString(),
      },
    })
    .where(pendingHomeworkIntake(row))
    .returning({ id: s.webLessonShellEvents.id });
  if (!changed) return null;
  return { intakeId: row.id, learnerId: row.learnerId, status: "rejected" };
}

export async function resolveConfirmedLocalHomeworkIntake(
  db: Db,
  args: { tenantId: string; learnerId: string; intakeId: string },
): Promise<
  | { kind: "not_local" }
  | { kind: "unconfirmed" }
  | { kind: "confirmed"; taskText: string | null; tutorSlug: string | null }
> {
  const row = await getLocalHomeworkIntake(db, { tenantId: args.tenantId, intakeId: args.intakeId });
  if (!row || row.learnerId !== args.learnerId) return { kind: "not_local" };
  const payload = (row.payload && typeof row.payload === "object" ? row.payload : {}) as Record<string, unknown>;
  if (payload.status !== "confirmed") return { kind: "unconfirmed" };
  const confirmedObj =
    payload.confirmedObjective && typeof payload.confirmedObjective === "object"
      ? (payload.confirmedObjective as Record<string, unknown>)
      : null;
  const objectiveText =
    typeof confirmedObj?.objectiveText === "string" && confirmedObj.objectiveText.trim().length > 0
      ? confirmedObj.objectiveText.trim()
      : typeof payload.taskText === "string" && payload.taskText.trim().length > 0
        ? payload.taskText.trim()
        : null;
  return {
    kind: "confirmed",
    taskText: objectiveText,
    tutorSlug: typeof payload.tutorSlug === "string" ? payload.tutorSlug : row.tutorSlug || null,
  };
}

/**
 * AG2 (CS1): canonical learner-selected support tokens derived from
 * `@aivo/accessibility-contract`, matching learning-svc's CC2 token mapping.
 * Crucially, `dyslexiaFriendlyFont` maps to `"dyslexia_font"` (never `"large_text"`).
 */
export function learnerSupportTokensFromPrefs(
  prefs: Record<string, unknown> | null | undefined,
): string[] {
  if (!prefs || typeof prefs !== "object") return [];
  const tokens: string[] = [];
  const add = (flag: string, token: string) => {
    if (prefs[flag] === true && !tokens.includes(token)) tokens.push(token);
  };
  add("readAloud", "read_aloud");
  add("captionsAlwaysOn", "captions");
  add("largeText", "large_text");
  add("dyslexiaFriendlyFont", "dyslexia_font");
  add("highContrast", "high_contrast");
  add("reducedMotion", "reduced_motion");
  add("quietCelebration", "reduced_motion");
  add("visualSupports", "visual_supports");
  add("audioFirst", "audio_description");
  add("shorterSteps", "chunking");
  add("breakReminders", "breaks");
  add("extraWaitTime", "extended_time");
  add("keyboardOptimized", "keyboard_input");
  add("aacEnabled", "aac");
  if (
    prefs.aacEnabled === true &&
    (prefs.aacInputMethod === "switch_1" || prefs.aacInputMethod === "switch_2") &&
    !tokens.includes("switch_access")
  ) {
    tokens.push("switch_access");
  }
  return tokens;
}

/**
 * Merge learner/adult delivery preferences into a RenderProfile using CC2's
 * shared `learnerRenderSettings` + `withLearnerRenderSettings` rule so web
 * matches learning-svc across every case in `render-settings-parity.json`.
 */
export function mergeLearnerDeliveryPrefsIntoRenderProfile(
  base: RenderProfile,
  p: {
    readAloud: boolean;
    audioFirst: boolean;
    shorterSteps: boolean;
    largeText: boolean;
    dyslexiaFriendlyFont: boolean;
    visualSupports: boolean;
    breakReminders: boolean;
    extraWaitTime: boolean;
    reducedMotion: boolean;
    highContrast: boolean;
    aacEnabled: boolean;
    aacInputMethod: string;
    hapticsEnabled?: boolean;
    extraHints?: boolean;
  },
  extra?: {
    rawPrefs?: unknown;
    sensory?: StoredSensoryProfile | null;
  },
): RenderProfile {
  const preMerged: RenderProfile = {
    ...base,
    readAloudAuto: base.readAloudAuto || p.readAloud || p.audioFirst,
    chunking: base.chunking || p.shorterSteps,
    largeText: base.largeText || p.largeText,
    visualsFirst: base.visualsFirst || p.visualSupports,
    breakReminders: base.breakReminders || p.breakReminders,
    extraWaitTime: base.extraWaitTime || p.extraWaitTime,
    reducedMotion: base.reducedMotion || p.reducedMotion,
    highContrast: base.highContrast || p.highContrast,
    switchScan:
      base.switchScan ||
      (p.aacEnabled && (p.aacInputMethod === "switch_1" || p.aacInputMethod === "switch_2")),
  };
  const rawRecord =
    extra?.rawPrefs && typeof extra.rawPrefs === "object" && !Array.isArray(extra.rawPrefs)
      ? (extra.rawPrefs as Record<string, unknown>)
      : {};
  const mergedInput: Record<string, unknown> = {
    ...rawRecord,
    ...(p.dyslexiaFriendlyFont ? { dyslexiaFriendlyFont: true } : {}),
    ...(p.hapticsEnabled ? { hapticsEnabled: true } : {}),
    ...(p.extraHints ? { extraHints: true } : {}),
  };
  const settings = learnerRenderSettings(mergedInput, extra?.sensory ?? null);
  return withLearnerRenderSettings(preMerged, settings);
}
