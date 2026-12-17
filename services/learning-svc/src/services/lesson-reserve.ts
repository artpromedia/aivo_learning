/**
 * The generated-lesson reserve (owner-approved design; generated lessons only).
 *
 * Goal: a child is never kept waiting when a fresh generation fails. Each
 * learner keeps three to five SCHOOL DAYS of generated lessons ready per
 * enrolled subject (tutor), and prepare serves one when a fresh lesson cannot
 * be produced in time.
 *
 *   Store    `lesson_reserve_items` (migration 0453). One row = one prepared
 *            lesson for one planned school day.
 *   Fill     the SAME generator, gates and answer isolation as a fresh serve
 *            (`resolveLeveledTemplate` over the route's own generation cell,
 *            for the learner's current profile revision), independently
 *            reviewed before stocking when the served gate is enforced, stored through
 *            `reserveScriptStore` (a generated_lesson_scripts row with status
 *            'reserve', never selected by the serving lookup) and copied into
 *            the reserve row. A failed gate stores nothing. Target 5 school
 *            days from the Today planner's calendar (weekends, family rest /
 *            offline days and the effective school breaks skipped); refill
 *            whenever fewer than 5 are ready, alert below 3. Triggers: after every claim and
 *            every generated serve (async, never blocking the request), after
 *            every completed lesson, a nightly pass over every entitled
 *            subject of each active learner, and an internal route for
 *            enrollment and the first fill after discovery release (plus the
 *            hub's lazy first fill). Never for a learner under the discovery
 *            hold, never while lessons are paused, and only where lessons are
 *            generated-only (llm_required, or the test bridge without its
 *            authored fallback).
 *   Claim    on a fresh failure or a missed deadline (LESSON_FRESH_DEADLINE_MS,
 *            default 8000): `UPDATE … WHERE state = 'ready' … RETURNING` over
 *            the oldest matching row, `FOR UPDATE SKIP LOCKED` (one winner),
 *            matched on objective, grade target, rubric version, profile
 *            revision, the prompt / model-policy / safety-policy versions and
 *            the exact grounding key of the current cell. The claimed session
 *            is bound in the session-create transaction; a retry with the same
 *            Idempotency-Key joins the same claim and the same session.
 *   Lookahead the five per subject are split across the learner's plan:
 *            RESERVE_CURRENT_OBJECTIVE_LESSONS (3) for the objective the
 *            planner picks now and RESERVE_NEXT_OBJECTIVE_LESSONS (2) for the
 *            objective it picks once the current one is mastered, so the
 *            learner does not wait when they move on. The filler plans both
 *            through prepare (lesson-reserve-runner.ts) and removes rows of
 *            an objective that is neither.
 *   Invalidate rows that no longer match are invalidated with a typed reason
 *            and never served: at claim time (the match predicates, plus a
 *            proactive pass over the learner's mismatching rows) and by the
 *            sweep (expiry, version and mode changes, retired artifacts,
 *            profile changes, withdrawn subjects, abandoned claims), and by
 *            the offline envelope route when a row's recorded class unit is
 *            not the live one (`curriculum_changed`, CC9; prepare is already
 *            protected by the grounding key it claims on). A
 *            lesson-shell claim or fill leaves the rows of ANOTHER objective
 *            alone (the next objective's lessons); the filler removes the
 *            rows of an objective that left the plan, and expiry the rest.
 *
 * Metering: a reserve generation is sent with the tenant (the tenant's
 * generation budget applies exactly as for a fresh serve) and marked
 * `cost_attribution: "lesson_reserve"`, so it is recorded as platform cost;
 * the learner is charged at claim (the row's `metering` moves to
 * `{ attribution: "learner" }` and the claim is audited as
 * LESSON_RESERVE_CLAIMED). It carries the learner id like a fresh serve: the
 * lesson is generated for this learner, and ai-svc reads the id to check the
 * guardian's third-party AI consent before any hosted model is used. Without
 * it the hosted path refuses every fill (`third_party_ai_learner_ref_missing`).
 *
 * Nothing here logs lesson text, a learner context, a goal statement or a
 * learner identifier in a metric label.
 */
import { createHash, randomUUID } from "node:crypto";
import { and, eq, sql } from "drizzle-orm";
import {
  GENERATED_ACTIVITY_CONTRACT_VERSION_V2,
  selectionSlotCount,
  validateV2SelectionCap,
  type ExperienceVersion,
  type LessonActivityPlan,
} from "@aivo/lesson-shell/server";

/**
 * D7-B4: Whether a cached/reserve row's activity plan is valid for Learner
 * Experience V2 (contractVersion === "generated-activity/v2" and <= 2 selection
 * slots with no planner-disabled tags). Existing V1 rows are never mutated or
 * trimmed in place.
 */
export function reserveRowEligibleForV2(row: {
  activityPlan?: { contractVersion?: string; slots: LessonActivityPlan["slots"] } | null;
} | null | undefined): boolean {
  const plan = row?.activityPlan;
  if (!plan || plan.contractVersion !== GENERATED_ACTIVITY_CONTRACT_VERSION_V2) {
    return false;
  }
  return selectionSlotCount(plan) <= 2 && validateV2SelectionCap(plan).length === 0;
}

/**
 * D7-B4: When a V2 learner falls back to an approved V1 reserve row (because
 * fresh V2 generation is unavailable), pin the session to "v1" rather than
 * trimming or mutating the reserve row.
 */
export function resolveReserveExperienceVersion(
  requested: ExperienceVersion,
  reserveRow: { activityPlan?: { contractVersion?: string; slots: LessonActivityPlan["slots"] } | null } | null | undefined,
): ExperienceVersion {
  if (requested !== "v2") return "v1";
  if (!reserveRow) return "v2";
  return reserveRowEligibleForV2(reserveRow) ? "v2" : "v1";
}
import {
  brainStates,
  breakCovering,
  isTenantContextId,
  lessonReserveItems,
  lessonSessions,
  loadEffectiveIepVersion,
  lookupGoverningProfile,
  plusDaysIso,
  redteamReviewVerdicts,
  resolveEffectiveCalendar,
  resolveLearnerCalendar,
  tenants,
  todayInTimezone,
  withTenantContext,
  type LessonReserveFormat,
} from "@aivo/db";
import { getTemplatesForTutor, lessonSchema, type LessonTemplate } from "@aivo/lesson-shell";
import { generateLessonContent } from "./content-generator.js";
import { activityPlanForCell } from "./generated-activity.js";
import { selectCertifiedVariant } from "./content-variant-gate.js";
import { GROUNDING_GATES_VERSION } from "./grounding-gates.js";
import { classifyServedGateFailure } from "./lesson-gate-refusal.js";
import {
  lessonContentHash,
  reserveScriptStore,
  resolveLeveledTemplate,
  scriptGroundingKey,
  validateGeneratedTemplate,
  type LessonGenerationFailureReason,
  type LeveledCell,
  type LessonServingReceipt,
  type ResolveLeveledOutcome,
  type ScriptStore,
} from "./lesson-script-generator.js";
import {
  LESSON_PROMPT_V2_SUFFIX,
  LESSON_PROMPT_VERSION,
  LESSON_PROMPT_VERSION_V2,
  LESSON_SCHEMA_VERSION,
  MODEL_POLICY_VERSION,
  lessonPromptVersionFor,
} from "./lesson-script-versions.js";
import { lessonServingDecision, type LessonServingDecision } from "./lesson-script-mode.js";
import { readDiscoveryRelease } from "./discovery-release.js";
import { computeLessonDigest } from "./redteam-review-agent.js";
import { studioServingRefusal } from "./lesson-studio-generation.js";
import {
  gateServedShellLesson,
  servedObjectiveContextOf,
  shellLessonForRedteamReview,
  unifiedEnvelopeGatesEnabled,
  type ServedLessonGateResult,
} from "./served-lesson-gate.js";
import { learningRouteLog } from "../lib/route-log.js";
import { lessonReserveDepth, recordReserveFill, recordReserveInvalidated, recordReserveReviewRefused } from "../lib/metrics.js";

/* --------------------------------- Config --------------------------------- */

/**
 * Target reserve depth per learner per enrolled subject (one tutor backs each
 * subject; Sage backs ELA), counted in generated lessons. Owner direction
 * 2026-12-03: every enrolled subject keeps 3-5 lessons generated ahead, and
 * each completed or served lesson is replaced. Refill runs on every trigger
 * while the depth is below this target (Decision D5's rule, new numbers).
 */
export const RESERVE_TARGET_LESSONS = 5;
/**
 * The split of the five per subject across the learner's plan. Every stored
 * lesson is generated for ONE objective (the cell the planner picks), so a
 * store holding only the current objective is empty at exactly the moment
 * the learner moves on. The current objective keeps this many ready
 * lessons...
 */
export const RESERVE_CURRENT_OBJECTIVE_LESSONS = 3;
/**
 * ...and the NEXT objective in the learner's plan (the planner's pick once
 * the current one is mastered) keeps this many, so the first lessons after
 * the move are already stored. The two shares add up to
 * RESERVE_TARGET_LESSONS; the hub and the depth alert count both.
 */
export const RESERVE_NEXT_OBJECTIVE_LESSONS = 2;
/** The floor: below this many ready lessons a learner/subject pair is alerted (LessonReserveDepthLow). */
export const RESERVE_MIN_LESSONS = 3;
/** @deprecated Use RESERVE_TARGET_LESSONS (depth is counted in lessons per Decision D5). */
export const RESERVE_TARGET_DAYS = RESERVE_TARGET_LESSONS;
/** @deprecated Use RESERVE_MIN_LESSONS (depth is counted in lessons per Decision D5). */
export const RESERVE_MIN_DAYS = RESERVE_MIN_LESSONS;
/** A row expires this many days after the school day it was prepared for. */
export const RESERVE_EXPIRY_DAYS = 7;
/** Total refused drafts allowed across all school days in one fill. */
const RESERVE_FILL_MAX_REFUSALS = 2;
const TERMINAL_FILL_GENERATION_REASONS: ReadonlySet<LessonGenerationFailureReason> = new Set([
  "flag_off",
  "required_sources_missing",
  "ai_unreachable",
  // The evaluator is down: no draft can pass. safety_denied is about one
  // draft and stays retryable (bounded by RESERVE_FILL_MAX_REFUSALS).
  "safety_unavailable",
]);
/** True when a generation failure ends a reserve fill instead of letting it try another draft. */
export function isTerminalFillGenerationReason(reason: LessonGenerationFailureReason): boolean {
  return TERMINAL_FILL_GENERATION_REASONS.has(reason);
}
/** A claim with no bound session after this long is released (the request died between claim and commit). */
export const RESERVE_ABANDONED_CLAIM_MS = 10 * 60 * 1000;
export const DEFAULT_LESSON_FRESH_DEADLINE_MS = 8000;
export const LESSON_FRESH_DEADLINE_ENV = "LESSON_FRESH_DEADLINE_MS";
/** The internal identity the reserve filler presents when it drives prepare in-process. */
export const RESERVE_FILL_SERVICE_NAME = "learning-svc:lesson-reserve-filler";
/** Bumped by an operator when the safety policy changes: every ready row written under the old one is invalidated. */
export const LESSON_SAFETY_POLICY_VERSION_ENV = "AIVO_LESSON_SAFETY_POLICY_VERSION";
export const DEFAULT_LESSON_SAFETY_POLICY_VERSION = "lesson-safety-policy/1";
/** The lesson-shell rubric: the lesson schema and the deterministic grounding gates a lesson is evaluated under. */
export const SHELL_RESERVE_RUBRIC_VERSION = `${LESSON_SCHEMA_VERSION}+${GROUNDING_GATES_VERSION}`;
/** on | off. Background refills default off inside test processes (like the crons), on everywhere else. */
export const LESSON_RESERVE_REFILL_ENV = "AIVO_LESSON_RESERVE_REFILL";

type Env = Record<string, string | undefined>;

export function lessonFreshDeadlineMs(env: Env = process.env): number {
  const raw = Number(env[LESSON_FRESH_DEADLINE_ENV]);
  return Number.isFinite(raw) && raw > 0 ? Math.floor(raw) : DEFAULT_LESSON_FRESH_DEADLINE_MS;
}

export function reserveSafetyPolicyVersion(env: Env = process.env): string {
  const v = env[LESSON_SAFETY_POLICY_VERSION_ENV];
  return typeof v === "string" && v.trim() ? v.trim().slice(0, 80) : DEFAULT_LESSON_SAFETY_POLICY_VERSION;
}

export function backgroundRefillEnabled(env: Env = process.env): boolean {
  const v = String(env[LESSON_RESERVE_REFILL_ENV] ?? "").toLowerCase();
  if (v === "on") return true;
  if (v === "off") return false;
  return !(env.NODE_ENV === "test" || Boolean(env.NODE_TEST_CONTEXT));
}

function fillConcurrency(env: Env = process.env): number {
  const n = Number(env.AIVO_LESSON_RESERVE_FILL_CONCURRENCY);
  return Number.isInteger(n) && n > 0 && n <= 16 ? n : 2;
}

/* ----------------------------- Tenant context ----------------------------- */

/**
 * Execute a reserve read/write inside `withTenantContext(db, tenantId, fn)` so
 * `FORCE ROW LEVEL SECURITY` on `lesson_reserve_items` (migration 0458) always
 * sees `app.tenant_id`. On lightweight mock DB handles in unit tests that do
 * not expose `.transaction(...)`, runs directly against `db`.
 */
export async function withReserveTenantContext<T>(
  db: any,
  tenantId: string | null | undefined,
  fn: (tx: any) => Promise<T>,
): Promise<T> {
  if (db && typeof db.transaction === "function" && isTenantContextId(tenantId)) {
    return withTenantContext(db, tenantId, fn as any);
  }
  return fn(db);
}

/* ------------------------------ Invalidation ------------------------------ */

export const RESERVE_INVALIDATION_REASONS = [
  "profile_revision_changed",
  "grade_target_changed",
  "plan_changed",
  "rubric_changed",
  "content_review_revoked",
  "prompt_version_changed",
  "model_policy_changed",
  "safety_policy_changed",
  "subject_withdrawn",
  "serving_mode_changed",
  "learner_context_digest_changed",
  // CC9 (audit S4): the class curriculum moved on (a new version published,
  // the assignment superseded or ended, or pacing moved the current unit).
  "curriculum_changed",
] as const;
export type ReserveInvalidationReason = (typeof RESERVE_INVALIDATION_REASONS)[number];

/* --------------------------- Curriculum pin (CC9) ------------------------- */

/**
 * CC9 (audit S4): the class curriculum a lesson-shell reserve row was filled
 * for, recorded by prepare from `taughtCurriculumPins` (the version and unit
 * of the objective it planned) under `quality_gate_result.reserveCurriculumPin`.
 *
 * Unit ids belong to one published version, so a row whose unit is not the
 * live unit was written for a curriculum the class has left: a new version
 * was published, the assignment was superseded or ended, or pacing moved the
 * current unit. Both sides null (no class curriculum then or now) match.
 */
export interface ReserveCurriculumPin {
  curriculumVersionId: string | null;
  unitId: string | null;
  /**
   * The school day a lesson filled ahead for the next unit is due (ISO date),
   * absent on a lesson for today's target. Before that day the row is not
   * offered offline, never claimed (its grounding key names the next unit)
   * and never withdrawn as off-plan; from that day it is an ordinary row.
   */
  effectiveOn?: string | null;
}

const RESERVE_PIN_KEY = "reserveCurriculumPin";
const RESERVE_REVIEW_KEY = "reserveGateReview";

function hasStoredShellReview(qualityGateResult: ReturnType<typeof sql>) {
  return sql`(coalesce(${qualityGateResult} #>> '{reserveGateReview,verdictId}', '') <> ''
    AND coalesce(${qualityGateResult} #>> '{reserveGateReview,lessonDigest}', '') ~ '^[0-9a-f]{64}$')`;
}

function pinString(value: unknown): string | null {
  return typeof value === "string" && value ? value : null;
}

/** The pin a row recorded, or null for a row filled before CC9 (or another format). */
export function reserveCurriculumPinOf(qualityGateResult: unknown): ReserveCurriculumPin | null {
  if (!qualityGateResult || typeof qualityGateResult !== "object") return null;
  const raw = (qualityGateResult as Record<string, unknown>)[RESERVE_PIN_KEY];
  if (!raw || typeof raw !== "object") return null;
  const pin = raw as Record<string, unknown>;
  const effectiveOn = pinString(pin.effectiveOn);
  return {
    curriculumVersionId: pinString(pin.curriculumVersionId),
    unitId: pinString(pin.unitId),
    ...(effectiveOn ? { effectiveOn } : {}),
  };
}

/** A row filled ahead for a day that has not come (`today` is an ISO date). */
export function reserveRowNotYetDue(rowPin: ReserveCurriculumPin | null, today: string): boolean {
  return Boolean(rowPin?.effectiveOn && rowPin.effectiveOn > today);
}

/**
 * SQL: the day a row is due ('' for a row of today's target). Text compare
 * works on ISO dates, and '' sorts before every date.
 */
const ROW_DUE_ON = sql`coalesce(r.quality_gate_result #>> '{reserveCurriculumPin,effectiveOn}', '')`;
/** SQL: today's ISO date on the database clock (UTC). */
const TODAY_UTC = sql`to_char((now() AT TIME ZONE 'UTC')::date, 'YYYY-MM-DD')`;

/**
 * The rows a match may judge as "its own objective": those due on the same
 * day. A fill ahead (`dueOn`) judges only rows due that day; today's fill or
 * claim judges rows whose day has come, never a lesson filled ahead.
 */
function dueBucket(m: Pick<ReserveMatch, "dueOn">) {
  return m.dueOn ? sql`AND ${ROW_DUE_ON} = ${m.dueOn}` : sql`AND ${ROW_DUE_ON} <= ${TODAY_UTC}`;
}

/**
 * Is a row stale against the live class curriculum? False when either side is
 * unknown: a row with no recorded pin, or a live curriculum that could not be
 * read (resolver unreachable or switched off). Those rows keep today's rule.
 */
export function reserveCurriculumStale(rowPin: ReserveCurriculumPin | null, live: ReserveCurriculumPin | null): boolean {
  if (!rowPin || !live) return false;
  return rowPin.unitId !== live.unitId;
}

/** Invalidate these ready rows of one learner with a typed reason. Returns how many moved. */
export async function invalidateReserveRows(
  db: any,
  input: { tenantId: string; learnerId: string; ids: readonly string[]; reason: ReserveInvalidationReason },
): Promise<number> {
  const ids = input.ids.filter((id) => typeof id === "string" && id);
  if (ids.length === 0) return 0;
  const run = async (handle: any): Promise<number> => {
    const rows = rowsOf(
      await handle.execute(sql`
        UPDATE lesson_reserve_items
           SET state = 'invalidated', invalidated_at = now(), invalidated_reason = ${input.reason}
         WHERE tenant_id = ${input.tenantId}::uuid
           AND learner_id = ${input.learnerId}::uuid
           AND state = 'ready'
           AND id IN (${sql.join(ids.map((id) => sql`${id}::uuid`), sql`, `)})
         RETURNING ${input.reason}::text AS reason`),
    );
    countReasons(rows);
    return rows.length;
  };
  return withReserveTenantContext(db, input.tenantId, run);
}

/* ------------------------------- Deadline --------------------------------- */

/**
 * Race `work` against `ms`. On the deadline the caller moves on; `work` keeps
 * running and its result is the caller's to dispose of (for a lesson-shell
 * generation: the resolver caches it as an artifact, never into an open
 * session).
 */
export async function withFreshDeadline<T>(work: Promise<T>, ms: number): Promise<{ timedOut: false; value: T } | { timedOut: true; late: Promise<T> }> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const deadline = new Promise<"deadline">((resolve) => {
    timer = setTimeout(() => resolve("deadline"), ms);
    (timer as { unref?: () => void }).unref?.();
  });
  try {
    const winner = await Promise.race([work.then((value) => ({ value })), deadline]);
    if (winner === "deadline") return { timedOut: true, late: work };
    return { timedOut: false, value: winner.value };
  } finally {
    if (timer) clearTimeout(timer);
  }
}

/* --------------------------- Fresh-path health ---------------------------- */

const FRESH_WINDOW_MS = 10 * 60 * 1000;
const FRESH_UNHEALTHY_AFTER = 3;
const freshOutcomes = new Map<string, Array<{ ok: boolean; at: number }>>();

/** Record one fresh-generation outcome for a tutor (in-process; bounded). */
export function recordFreshOutcome(tutorSlug: string, ok: boolean, now = Date.now()): void {
  const list = (freshOutcomes.get(tutorSlug) ?? []).filter((o) => now - o.at < FRESH_WINDOW_MS);
  list.push({ ok, at: now });
  freshOutcomes.set(tutorSlug, list.slice(-10));
}

/** Healthy unless the last three fresh generations for the tutor in the last ten minutes all failed. */
export function freshGenerationHealthy(tutorSlug: string, now = Date.now()): boolean {
  const recent = (freshOutcomes.get(tutorSlug) ?? []).filter((o) => now - o.at < FRESH_WINDOW_MS);
  if (recent.length < FRESH_UNHEALTHY_AFTER) return true;
  return recent.slice(-FRESH_UNHEALTHY_AFTER).some((o) => o.ok);
}

/** Tests only. */
export function _resetFreshHealth(): void {
  freshOutcomes.clear();
}

/* -------------------------------- Calendar -------------------------------- */

const WEEKDAYS = ["sunday", "monday", "tuesday", "wednesday", "thursday", "friday", "saturday"];

/**
 * The learner's next school days, today first when today is one: the Today
 * planner's calendar inputs (the family calendar's timezone, rest days and
 * offline days; the effective school calendar's breaks and terms). Weekends
 * are skipped. Rest / offline days may be ISO dates or weekday names.
 */
export async function upcomingSchoolDays(db: any, learnerId: string, count: number, now: Date = new Date()): Promise<string[]> {
  let timezone = "UTC";
  let closed: string[] = [];
  let breaks: Array<{ kind: string; startDate: string; endDate: string }> = [];
  let terms: Array<{ startDate: string; endDate: string }> = [];
  try {
    const family = await resolveLearnerCalendar(db, learnerId);
    timezone = family.timezone;
    closed = [...family.restDays, ...family.offlineDays].map((d) => String(d).trim().toLowerCase());
  } catch {
    /* an unreadable family calendar: weekdays only */
  }
  try {
    const eff = await resolveEffectiveCalendar(db, learnerId);
    if (eff) {
      if (timezone === "UTC" && eff.timezone) timezone = eff.timezone;
      breaks = eff.breaks.map((b) => ({ kind: b.kind, startDate: String(b.startDate), endDate: String(b.endDate) }));
      terms = eff.terms.map((t) => ({ startDate: String(t.startDate), endDate: String(t.endDate) }));
    }
  } catch {
    /* no school calendar: weekdays only */
  }
  const days: string[] = [];
  let d = todayInTimezone(timezone, now);
  for (let guard = 0; days.length < count && guard < 400; guard += 1, d = plusDaysIso(d, 1)) {
    const weekday = new Date(`${d}T00:00:00Z`).getUTCDay();
    if (weekday === 0 || weekday === 6) continue;
    if (closed.includes(d) || closed.includes(WEEKDAYS[weekday]!)) continue;
    if (breakCovering(breaks, d)) continue;
    if (terms.length > 0 && !terms.some((t) => t.startDate <= d && d <= t.endDate)) continue;
    days.push(d);
  }
  return days;
}

/* ---------------------------- Profile revision ---------------------------- */

/**
 * The profile revision a reserve row is pinned to: the approved governing
 * revision when one exists, else the brain row the lesson was planned from
 * (id and version). Prepare and the hub resolve it the same way.
 */
export function reserveProfileRevision(input: {
  approvedRevisionId: string | null | undefined;
  brain: { id?: string | null; version?: number | null; learningProfileRevisionId?: string | null } | null | undefined;
  confirmedSupports?: readonly string[] | null | undefined;
}): string {
  const base = input.approvedRevisionId
    ? `rev:${input.approvedRevisionId}`
    : input.brain?.learningProfileRevisionId
      ? `rev:${input.brain.learningProfileRevisionId}`
      : input.brain?.id
        ? `brain:${input.brain.id}:v${input.brain.version ?? 0}`
        : "none";
  const tokens = [
    ...new Set((input.confirmedSupports ?? []).filter((t): t is string => typeof t === "string" && t.length > 0)),
  ].sort();
  if (tokens.length === 0) return base;
  const digest = createHash("sha256").update(tokens.join(",")).digest("hex").slice(0, 12);
  return `${base}:accom:${digest}`;
}

/** The same revision, read fresh (the hub, the sweep). */
export async function currentReserveProfileRevision(db: any, tenantId: string, learnerId: string): Promise<string> {
  return withReserveTenantContext(db, tenantId, async (tx) => {
    let approvedRevisionId: string | null = null;
    let confirmedSupports: string[] = [];
    try {
      const lookup = await lookupGoverningProfile(tx, { tenantId, learnerId });
      if (lookup.status === "approved") {
        approvedRevisionId = lookup.revision.id;
        confirmedSupports = lookup.confirmedSupports ?? [];
      } else if (lookup.status === "none_on_file") {
        confirmedSupports = lookup.confirmedSupports ?? [];
      }
    } catch {
      approvedRevisionId = null;
      confirmedSupports = [];
    }
    const [brain] = await tx
      .select({ id: brainStates.id, version: brainStates.version, learningProfileRevisionId: brainStates.learningProfileRevisionId })
      .from(brainStates)
      .where(eq(brainStates.learnerId, learnerId))
      .orderBy(sql`${brainStates.version} desc`)
      .limit(1);
    return reserveProfileRevision({ approvedRevisionId, brain, confirmedSupports });
  });
}

/**
 * WS4.8: Compute a deterministic digest of the learner's governing IEP version
 * and active accommodations when an IEP is in force. Returns null when no
 * active canonical IEP exists (or the tables are unavailable in a unit test).
 */
export async function currentLearnerContextDigest(
  db: any,
  tenantId: string,
  learnerId: string,
): Promise<string | null> {
  return withReserveTenantContext(db, tenantId, async (tx) => {
    try {
      const effective = await loadEffectiveIepVersion(tx, { tenantId, learnerId });
      if (effective.status !== "in_force" || !effective.version) return null;
      let accommodations: string[] = [];
      try {
        const [brain] = await tx
          .select({ activeAccommodations: brainStates.activeAccommodations })
          .from(brainStates)
          .where(eq(brainStates.learnerId, learnerId))
          .orderBy(sql`${brainStates.version} desc`)
          .limit(1);
        if (Array.isArray(brain?.activeAccommodations)) {
          accommodations = brain.activeAccommodations.map(String).sort();
        }
      } catch {
        accommodations = [];
      }
      const payload = JSON.stringify({
        v: "ctxv1",
        planId: effective.plan?.id ?? null,
        versionId: effective.version.id,
        versionNumber: effective.version.versionNumber ?? null,
        contentHash: effective.version.contentHash ?? null,
        accommodations,
      });
      return `ctxv1:${createHash("sha256").update(payload).digest("hex")}`;
    } catch {
      return null;
    }
  });
}

/* ---------------------------------- Rows ---------------------------------- */

export interface ReserveMatch {
  tenantId: string;
  learnerId: string;
  tutorSlug: string;
  format: LessonReserveFormat;
  objectiveId: string;
  gradeTarget: string;
  rubricVersion: string;
  profileRevision: string;
  /** Optional learner IEP/profile context digest (WS4.8). */
  learnerContextDigest?: string | null;
  promptVersion: string;
  modelPolicyVersion: string;
  safetyPolicyVersion: string;
  /** The current cell's grounding key (lesson shell) or the runtime scope (studio). */
  groundingKey: string;
  /** CC9: the day a lesson-shell fill ahead is due (see ReserveCurriculumPin.effectiveOn). */
  dueOn?: string | null;
}

export interface ReserveItem {
  id: string;
  tenantId: string;
  learnerId: string;
  tutorSlug: string;
  subject: string;
  format: LessonReserveFormat;
  objectiveId: string;
  gradeTarget: string;
  rubricVersion: string;
  profileRevision: string;
  learnerContextDigest: string | null;
  planDay: string;
  generationId: string;
  contentHash: string;
  promptVersion: string;
  modelPolicyVersion: string;
  qualityGateResult: Record<string, unknown> | null;
  safetyGateResult: Record<string, unknown> | null;
  groundingReceipt: Record<string, unknown> | null;
  activityPlan: Record<string, unknown> | null;
  script: unknown;
  model: string | null;
  state: string;
  claimedSessionId: string | null;
  claimRequestKey: string | null;
  createdAt: Date;
  expiresAt: Date;
}

function rowsOf(res: unknown): Array<Record<string, any>> {
  const r = res as { rows?: unknown };
  return (Array.isArray(r) ? r : Array.isArray(r?.rows) ? r.rows : []) as Array<Record<string, any>>;
}

function dateOnly(v: unknown): string {
  if (v instanceof Date) return v.toISOString().slice(0, 10);
  return String(v).slice(0, 10);
}

function itemOf(r: Record<string, any>): ReserveItem {
  return {
    id: String(r.id),
    tenantId: String(r.tenant_id),
    learnerId: String(r.learner_id),
    tutorSlug: String(r.tutor_slug),
    subject: String(r.subject),
    format: r.format as LessonReserveFormat,
    objectiveId: String(r.objective_id),
    gradeTarget: String(r.grade_target),
    rubricVersion: String(r.rubric_version),
    profileRevision: String(r.profile_revision),
    learnerContextDigest: r.learner_context_digest != null ? String(r.learner_context_digest) : null,
    planDay: dateOnly(r.plan_day),
    generationId: String(r.generation_id),
    contentHash: String(r.content_hash),
    promptVersion: String(r.prompt_version),
    modelPolicyVersion: String(r.model_policy_version),
    qualityGateResult: (r.quality_gate_result ?? null) as Record<string, unknown> | null,
    safetyGateResult: (r.safety_gate_result ?? null) as Record<string, unknown> | null,
    groundingReceipt: (r.grounding_receipt ?? null) as Record<string, unknown> | null,
    activityPlan: (r.activity_plan ?? null) as Record<string, unknown> | null,
    script: r.script,
    model: r.model ?? null,
    state: String(r.state),
    claimedSessionId: r.claimed_session_id ?? null,
    claimRequestKey: r.claim_request_key ?? null,
    createdAt: r.created_at instanceof Date ? r.created_at : new Date(String(r.created_at)),
    expiresAt: r.expires_at instanceof Date ? r.expires_at : new Date(String(r.expires_at)),
  };
}

/** The coordinates a ready row must still carry to be served. */
function matchPredicate(m: ReserveMatch) {
  const digestClause =
    m.learnerContextDigest === undefined
      ? sql``
      : m.learnerContextDigest === null
        ? sql`AND r.learner_context_digest IS NULL`
        : sql`AND r.learner_context_digest = ${m.learnerContextDigest}`;
  return sql`r.tenant_id = ${m.tenantId}::uuid AND r.learner_id = ${m.learnerId}::uuid AND r.tutor_slug = ${m.tutorSlug}
    AND r.format = ${m.format} AND r.objective_id = ${m.objectiveId} AND r.grade_target = ${m.gradeTarget}
    AND r.rubric_version = ${m.rubricVersion} AND r.profile_revision = ${m.profileRevision}
    AND r.prompt_version = ${m.promptVersion} AND r.model_policy_version = ${m.modelPolicyVersion}
    AND r.safety_policy_version = ${m.safetyPolicyVersion} AND r.grounding_key = ${m.groundingKey}
    ${digestClause}
    ${m.format === "lesson_shell" ? dueBucket(m) : sql``}
    ${m.format === "lesson_shell" && unifiedEnvelopeGatesEnabled() ? sql`AND ${hasStoredShellReview(sql`r.quality_gate_result`)}` : sql``}
    AND r.expires_at > now()
    AND (r.format <> 'lesson_shell' OR NOT EXISTS (
      SELECT 1 FROM generated_lesson_scripts g
       WHERE g.id::text = r.generation_id AND (g.retired_at IS NOT NULL OR g.status <> 'reserve')))`;
}

/**
 * The rows `_invalidateMismatched` withdraws besides a version or profile
 * change. A lesson-shell match only judges rows of ITS OWN objective (a
 * different grounding key or learner-context digest): the rows of another
 * objective are the next objective's lessons (RESERVE_NEXT_OBJECTIVE_LESSONS),
 * and a lesson-shell digest is the cell's learner-context fingerprint, which
 * differs between two objectives of the same learner (IEP goal alignment,
 * per-skill scaffold), so it is only comparable within one objective. A
 * studio match keeps its earlier rule: every row of another objective or
 * scope is withdrawn.
 */
function objectiveMismatch(m: ReserveMatch): { digestWhen: ReturnType<typeof sql>; where: ReturnType<typeof sql> } {
  const hasDigest = m.learnerContextDigest !== undefined;
  if (m.format === "lesson_shell") {
    // CC9: only rows due the same day are this objective's (a lesson filled
    // ahead for the next unit can share the skill code of today's objective).
    const bucket = dueBucket(m);
    return {
      digestWhen: hasDigest
        ? sql`WHEN r.objective_id = ${m.objectiveId} ${bucket} AND r.learner_context_digest IS DISTINCT FROM ${m.learnerContextDigest} THEN 'learner_context_digest_changed'`
        : sql``,
      where: sql`OR (r.objective_id = ${m.objectiveId} ${bucket} AND ((${sameExperienceVersion(m)} AND r.grounding_key <> ${m.groundingKey})${
        hasDigest ? sql` OR r.learner_context_digest IS DISTINCT FROM ${m.learnerContextDigest}` : sql``
      }))`,
    };
  }
  return {
    digestWhen: hasDigest
      ? sql`WHEN r.learner_context_digest IS DISTINCT FROM ${m.learnerContextDigest} THEN 'learner_context_digest_changed'`
      : sql``,
    where: sql`OR r.objective_id <> ${m.objectiveId} OR r.grounding_key <> ${m.groundingKey}${
      hasDigest ? sql` OR r.learner_context_digest IS DISTINCT FROM ${m.learnerContextDigest}` : sql``
    }`,
  };
}

/**
 * True for a row in the match's own experience version (V1 or V2, read from
 * the prompt version's suffix). A lesson-shell prompt version and grounding
 * key differ between V1 and V2 by construction, so a V2 claim never
 * withdraws approved V1 stock (its explicit V1 fallback claims it) and a V1
 * claim never withdraws V2 stock. Profile, grade, rubric, learner-context,
 * model-policy and safety changes still withdraw rows of both versions.
 */
function sameExperienceVersion(m: ReserveMatch) {
  if (m.format !== "lesson_shell") return sql`true`;
  const suffix = `%${LESSON_PROMPT_V2_SUFFIX}`;
  return m.promptVersion.endsWith(LESSON_PROMPT_V2_SUFFIX)
    ? sql`(r.prompt_version LIKE ${suffix})`
    : sql`(r.prompt_version NOT LIKE ${suffix})`;
}

function mismatchReasonCase(m: ReserveMatch) {
  const { digestWhen } = objectiveMismatch(m);
  return sql`CASE
    WHEN r.profile_revision <> ${m.profileRevision} THEN 'profile_revision_changed'
    ${digestWhen}
    WHEN r.grade_target <> ${m.gradeTarget} THEN 'grade_target_changed'
    WHEN r.rubric_version <> ${m.rubricVersion} THEN 'rubric_changed'
    WHEN ${sameExperienceVersion(m)} AND r.prompt_version <> ${m.promptVersion} THEN 'prompt_version_changed'
    WHEN r.model_policy_version <> ${m.modelPolicyVersion} THEN 'model_policy_changed'
    WHEN r.safety_policy_version <> ${m.safetyPolicyVersion} THEN 'safety_policy_changed'
    ELSE 'plan_changed' END`;
}

function mismatchCondition(m: ReserveMatch) {
  const { where: objectiveWhere } = objectiveMismatch(m);
  return sql`r.profile_revision <> ${m.profileRevision} OR r.grade_target <> ${m.gradeTarget}
    OR r.rubric_version <> ${m.rubricVersion} OR (${sameExperienceVersion(m)} AND r.prompt_version <> ${m.promptVersion})
    OR r.model_policy_version <> ${m.modelPolicyVersion} OR r.safety_policy_version <> ${m.safetyPolicyVersion}
    ${objectiveWhere}`;
}

async function _invalidateMismatched(tx: any, m: ReserveMatch): Promise<Record<string, number>> {
  const res = await tx.execute(sql`
    UPDATE lesson_reserve_items r SET state = 'invalidated', invalidated_at = now(),
      invalidated_reason = ${mismatchReasonCase(m)}
     WHERE r.tenant_id = ${m.tenantId}::uuid AND r.learner_id = ${m.learnerId}::uuid
       AND r.tutor_slug = ${m.tutorSlug} AND r.format = ${m.format} AND r.state = 'ready'
       AND (${mismatchCondition(m)})
     RETURNING r.invalidated_reason AS reason`);
  return countReasons(rowsOf(res));
}

/** Retire pre-review stock without changing a claim already bound to a session. */
async function invalidateUnreviewedShellRows(
  tx: any,
  tenantId: string,
  pair?: Pick<ReserveMatch, "learnerId" | "tutorSlug">,
): Promise<Record<string, number>> {
  if (!unifiedEnvelopeGatesEnabled()) return {};
  const reason: ReserveInvalidationReason = "content_review_revoked";
  const rows = await tx.execute(sql`
    UPDATE lesson_reserve_items r SET state = 'invalidated', invalidated_at = now(), invalidated_reason = ${reason},
      claimed_at = NULL, claim_request_key = NULL
     WHERE r.tenant_id = ${tenantId}::uuid
       ${pair ? sql`AND r.learner_id = ${pair.learnerId}::uuid AND r.tutor_slug = ${pair.tutorSlug}` : sql``}
       AND r.format = 'lesson_shell' AND (r.state = 'ready' OR (r.state = 'claimed' AND r.claimed_session_id IS NULL))
       AND ${hasStoredShellReview(sql`r.quality_gate_result`)} IS NOT TRUE
     RETURNING ${reason}::text AS reason`);
  return countReasons(rowsOf(rows));
}

/**
 * Invalidate this learner's READY rows for the tutor and format whose
 * coordinates no longer match the current plan and profile (the claim-time
 * sweep "where events exist": prepare has just computed the current cell).
 * Each row gets the first reason that applies. Returns the count by reason.
 * For the lesson shell, a row of another objective is withdrawn only on a
 * profile or version change (see `objectiveMismatch`).
 */
export async function invalidateMismatched(db: any, m: ReserveMatch): Promise<Record<string, number>> {
  return withReserveTenantContext(db, m.tenantId, (tx) => _invalidateMismatched(tx, m));
}

function countReasons(rows: Array<Record<string, any>>): Record<string, number> {
  const counts = reasonCounts(rows);
  for (const [reason, n] of Object.entries(counts)) {
    recordReserveInvalidated(reason, n);
    learningRouteLog.logger.info({ event: "lesson_reserve_invalidated", reason, count: n }, "reserve lessons invalidated");
  }
  return counts;
}

function reasonCounts(rows: Array<Record<string, unknown>>): Record<string, number> {
  const counts: Record<string, number> = {};
  for (const row of rows) {
    if (row.reason == null) continue;
    const reason = String(row.reason);
    counts[reason] = (counts[reason] ?? 0) + 1;
  }
  return counts;
}

/** Count and log invalidated rows (`{reason}` each) from a caller's own UPDATE ... RETURNING. */
export function countReserveInvalidations(rows: Array<Record<string, any>>): Record<string, number> {
  return countReasons(rows);
}

/** The row a same-key retry already claimed, when there is one. */
async function claimedForRequest(tx: any, m: Pick<ReserveMatch, "tenantId" | "learnerId" | "tutorSlug" | "format">, requestKey: string): Promise<ReserveItem | null> {
  const res = await tx.execute(sql`
    SELECT * FROM lesson_reserve_items
     WHERE tenant_id = ${m.tenantId}::uuid AND learner_id = ${m.learnerId}::uuid AND tutor_slug = ${m.tutorSlug}
       AND format = ${m.format} AND claim_request_key = ${requestKey} AND state = 'claimed'
     LIMIT 1`);
  const row = rowsOf(res)[0];
  return row ? itemOf(row) : null;
}

export interface ClaimOptions {
  /** The request's Idempotency-Key: a retry with the same key joins this claim (never a second one). */
  requestKey?: string | null;
  /**
   * Re-checks the claimed artifact (schema / compile) before it is served;
   * false invalidates it (`rubric_changed`) and claims the next. A reason
   * instead of false invalidates it with that reason.
   */
  accept?: (item: ReserveItem) => boolean | ReserveInvalidationReason | Promise<boolean | ReserveInvalidationReason>;
}

export interface ClaimResult {
  item: ReserveItem;
  /** true when a retry with the same Idempotency-Key joined an earlier claim. */
  joined: boolean;
}

/**
 * Atomically claim the oldest ready row that still matches. One winner: the
 * candidate is selected `FOR UPDATE SKIP LOCKED` and the UPDATE re-checks
 * `state = 'ready'`, so two concurrent prepares never claim the same row,
 * and two prepares with the same Idempotency-Key never claim two rows (the
 * partial unique index on claim_request_key; the loser joins the winner).
 */
export async function claimReserveItem(db: any, m: ReserveMatch, opts: ClaimOptions = {}): Promise<ClaimResult | null> {
  return withReserveTenantContext(db, m.tenantId, async (tx) => {
    if (m.format === "lesson_shell") await invalidateUnreviewedShellRows(tx, m.tenantId, m);
    const requestKey = opts.requestKey ?? null;
    if (requestKey) {
      const joined = await claimedForRequest(tx, m, requestKey);
      if (joined) return { item: joined, joined: true };
    }
    await _invalidateMismatched(tx, m);
    for (let attempt = 0; attempt < 4; attempt += 1) {
      let rows: Array<Record<string, any>>;
      const runClaimUpdate = (handle: any) =>
        handle.execute(sql`
          UPDATE lesson_reserve_items SET state = 'claimed', claimed_at = now(), claim_request_key = ${requestKey}
           WHERE id = (
             SELECT r.id FROM lesson_reserve_items r
              WHERE r.state = 'ready' AND ${matchPredicate(m)}
              ORDER BY r.plan_day ASC, r.created_at ASC
              LIMIT 1
              FOR UPDATE SKIP LOCKED)
             AND state = 'ready'
           RETURNING *`);
      try {
        // Use Drizzle's nested transaction (postgres.js client.savepoint) rather
        // than raw SAVEPOINT SQL: postgres.js tracks `uncaughtError` per scope
        // and re-throws any rejected query on the outer scope even after a manual
        // ROLLBACK TO SAVEPOINT.
        rows = rowsOf(
          typeof tx.transaction === "function"
            ? await tx.transaction((subTx: any) => runClaimUpdate(subTx))
            : await runClaimUpdate(tx),
        );
      } catch (err) {
        // 23505: a concurrent request with the same Idempotency-Key claimed first.
        if (requestKey && String((err as { code?: unknown })?.code ?? (err as { cause?: { code?: unknown } })?.cause?.code) === "23505") {
          const joined = await claimedForRequest(tx, m, requestKey);
          if (joined) return { item: joined, joined: true };
        }
        throw err;
      }
      const row = rows[0];
      if (!row) return null;
      const item = itemOf(row);
      const verdict = opts.accept ? await opts.accept(item) : true;
      if (verdict === true) return { item, joined: false };
      // The stored artifact no longer passes the current checks: never served.
      const reason: ReserveInvalidationReason = typeof verdict === "string" ? verdict : "rubric_changed";
      await tx.execute(sql`
        UPDATE lesson_reserve_items SET state = 'invalidated', invalidated_at = now(), invalidated_reason = ${reason},
               claim_request_key = NULL, claimed_at = NULL
         WHERE id = ${item.id}::uuid`);
      countReasons([{ reason }]);
    }
    return null;
  });
}

/**
 * In the session-create transaction: bind the claimed session and move the
 * generation cost to the learner. False when another request with the same
 * Idempotency-Key already bound its session (the caller replays that one).
 */
export async function bindReserveSession(tx: any, itemId: string, sessionId: string, tenantId: string): Promise<boolean> {
  const run = async (handle: any): Promise<boolean> => {
    const rows = rowsOf(
      await handle.execute(sql`
        UPDATE lesson_reserve_items
           SET claimed_session_id = ${sessionId}::uuid,
               metering = metering || jsonb_build_object('attribution', 'learner', 'chargedAt', now())
         WHERE id = ${itemId}::uuid AND state = 'claimed' AND claimed_session_id IS NULL
         RETURNING id`),
    );
    return rows.length === 1;
  };
  return withReserveTenantContext(tx, tenantId, run);
}

/** The session a claimed row is bound to (a joined retry replays it). */
export async function boundReserveSession(db: any, itemId: string, tenantId: string): Promise<string | null> {
  const run = async (handle: any): Promise<string | null> => {
    const [row] = await handle.select({ s: lessonReserveItems.claimedSessionId }).from(lessonReserveItems).where(eq(lessonReserveItems.id, itemId)).limit(1);
    return row?.s ?? null;
  };
  return withReserveTenantContext(db, tenantId, run);
}

/** Put a claim with no session back (the request ended before its session committed). */
export async function releaseReserveClaim(db: any, itemId: string, tenantId: string): Promise<void> {
  const run = async (handle: any): Promise<void> => {
    await handle.execute(sql`
      UPDATE lesson_reserve_items SET state = 'ready', claimed_at = NULL, claim_request_key = NULL
       WHERE id = ${itemId}::uuid AND state = 'claimed' AND claimed_session_id IS NULL`);
  };
  await withReserveTenantContext(db, tenantId, run);
}

/**
 * A claimed reserve lesson the served-lesson gate rejected: withdraw it
 * instead of putting it back. Released as `ready` it would be claimed, and
 * refused, by the next request too. Only a claim with no session is touched.
 * Returns whether a row was invalidated.
 */
export async function invalidateRejectedReserveClaim(db: any, itemId: string, tenantId: string): Promise<boolean> {
  const reason: ReserveInvalidationReason = "content_review_revoked";
  const run = async (handle: any): Promise<boolean> => {
    const rows = rowsOf(
      await handle.execute(sql`
        UPDATE lesson_reserve_items
           SET state = 'invalidated', invalidated_at = now(), invalidated_reason = ${reason},
               claimed_at = NULL, claim_request_key = NULL
         WHERE id = ${itemId}::uuid AND state = 'claimed' AND claimed_session_id IS NULL
         RETURNING ${reason}::text AS reason`),
    );
    countReasons(rows);
    return rows.length > 0;
  };
  return withReserveTenantContext(db, tenantId, run);
}

/* ----------------------------- Shell serving ------------------------------ */

export interface ShellReserveContext {
  tenantId: string;
  learnerId: string;
  tutorSlug: string;
  profileRevision: string;
  /** Optional learner IEP/profile context digest (WS4.8). Derived from `cell.learnerContext?.fingerprint` when omitted. */
  learnerContextDigest?: string | null;
  cell: LeveledCell;
}

export function resolveShellContextDigest(ctx: Pick<ShellReserveContext, "learnerContextDigest" | "cell">): string | null {
  if (ctx.learnerContextDigest !== undefined) return ctx.learnerContextDigest;
  const fp = ctx.cell?.learnerContext?.fingerprint;
  return typeof fp === "string" && fp.trim() ? fp.trim() : null;
}

export function shellReserveMatch(ctx: ShellReserveContext): ReserveMatch {
  const digest = resolveShellContextDigest(ctx);
  return {
    tenantId: ctx.tenantId,
    learnerId: ctx.learnerId,
    tutorSlug: ctx.tutorSlug,
    format: "lesson_shell",
    objectiveId: ctx.cell.skillCode,
    gradeTarget: ctx.cell.gradeTarget,
    rubricVersion: SHELL_RESERVE_RUBRIC_VERSION,
    profileRevision: ctx.profileRevision,
    ...(digest !== null || ctx.learnerContextDigest !== undefined ? { learnerContextDigest: digest } : {}),
    promptVersion: lessonPromptVersionFor(ctx.cell.experienceVersion ?? "v1"),
    modelPolicyVersion: MODEL_POLICY_VERSION,
    safetyPolicyVersion: reserveSafetyPolicyVersion(),
    groundingKey: scriptGroundingKey(ctx.cell),
  };
}

/** Read whether the exact current prepare cell has a reserve replacement. */
export async function hasReadyShellReserve(db: any, ctx: ShellReserveContext): Promise<boolean> {
  const m = shellReserveMatch(ctx);
  const rows = await withReserveTenantContext(db, m.tenantId, (tx) => readyRows(tx, m));
  return rows.some((item) => validateShellReserveItem(item, ctx.cell) !== null);
}

export interface ShellReserveDepth {
  /** Ready rows a shell claim for this exact cell would accept now. */
  claimable: number;
  /** Every unexpired ready lesson-shell row for the learner and tutor, any objective. */
  readyTotal: number;
  /** Unexpired ready rows by the first invalidation reason that applies to this cell. */
  mismatch: Record<string, number>;
}

/** Read-only: count what `claimShellReserve` would accept for this cell, beside the whole store's depth. */
export async function countClaimableShellReserve(db: any, ctx: ShellReserveContext): Promise<ShellReserveDepth> {
  const m = shellReserveMatch(ctx);
  return withReserveTenantContext(db, m.tenantId, async (tx) => {
    const rows = await readyRows(tx, m);
    const store = await readyStoreRows(tx, m);
    const mismatchRows = await readyStoreMismatchReasons(tx, m);
    return {
      claimable: rows.filter((item) => validateShellReserveItem(item, ctx.cell) !== null).length,
      readyTotal: store.length,
      mismatch: reasonCounts(mismatchRows.filter((row) => row.reason !== null)),
    };
  });
}

export interface ClaimedShellReserve {
  item: ReserveItem;
  template: LessonTemplate;
  joined: boolean;
  /** The serving receipt the session stores (origin reserve_generation). */
  servingReceipt: LessonServingReceipt;
}

function validateAuthoredReserveTemplate(raw: unknown, cell: LeveledCell): LessonTemplate | null {
  if (!raw || typeof raw !== "object") return null;
  const candidate = raw as Record<string, unknown>;
  const lessonRaw = (candidate.lesson ?? candidate) as Record<string, unknown>;
  if (!lessonRaw || typeof lessonRaw !== "object") return null;
  const parsed = lessonSchema.safeParse({ ...lessonRaw, skillCode: cell.skillCode });
  if (!parsed.success) return null;
  return {
    id: typeof candidate.id === "string" && candidate.id ? candidate.id : `authored-${cell.tutorSlug}-${cell.skillCode}`,
    tutorSlug: cell.tutorSlug as LessonTemplate["tutorSlug"],
    version: typeof candidate.version === "number" ? candidate.version : 1,
    skillCode: cell.skillCode,
    difficultyBand: cell.difficultyBand,
    lesson: parsed.data,
  };
}

function validateShellReserveItem(item: ReserveItem, cell: LeveledCell): LessonTemplate | null {
  if (cell.experienceVersion === "v2") {
    // The row was matched on this cell's key, whose activity-plan digest is
    // the plan the fill generated under, so the cell's own plan is the row's
    // plan. The stored gate log and plan summary keep no slots to read.
    if (!reserveRowEligibleForV2({ activityPlan: activityPlanForCell(cell) })) {
      return null;
    }
  }
  const fromGenerated = validateGeneratedTemplate(item.script, cell);
  if (fromGenerated) return fromGenerated;
  const qg = item.qualityGateResult as { servingMode?: unknown; source?: unknown } | null;
  if (qg?.servingMode === "authored_only" || qg?.source === "certified_variant" || qg?.source === "authored_planner") {
    return validateAuthoredReserveTemplate(item.script, cell);
  }
  return null;
}

/** Claim a reserve lesson for the current cell, re-validated against it exactly as a cache read is. */
export async function claimShellReserve(db: any, ctx: ShellReserveContext, opts: { requestKey?: string | null } = {}): Promise<ClaimedShellReserve | null> {
  let template: LessonTemplate | null = null;
  const claimed = await claimReserveItem(db, shellReserveMatch(ctx), {
    requestKey: opts.requestKey ?? null,
    accept: (item) => {
      template = validateShellReserveItem(item, ctx.cell);
      return template !== null;
    },
  });
  if (!claimed) return null;
  if (claimed.joined) template = validateShellReserveItem(claimed.item, ctx.cell);
  if (!template) return null;
  const item = claimed.item;
  const generation = (item.qualityGateResult as { serving?: unknown } | null)?.serving;
  return {
    item,
    template,
    joined: claimed.joined,
    servingReceipt: {
      origin: "reserve_generation",
      freshOwnedInference: false,
      generation: generation && typeof generation === "object" ? (generation as LessonServingReceipt["generation"]) : null,
      reserveItemId: item.id,
      generationId: item.generationId,
      contentHash: item.contentHash,
      contentGeneratedAt: item.createdAt.toISOString(),
    },
  };
}

/* ---------------------------------- Fill ---------------------------------- */

export type ReserveFillTrigger =
  | "claim"
  | "fresh_serve"
  /** prepare refused (503) with nothing stored to claim: fill what it was refused for. */
  | "refusal"
  | "completion"
  | "nightly"
  | "enrollment"
  | "discovery_release"
  | "hub_first_fill";

export interface ShellFillInput extends ShellReserveContext {
  subject: string;
  trigger: ReserveFillTrigger;
  /** Prepare composes this candidate exactly as it would compose a claimed lesson. */
  reviewCandidate?: (candidate: ShellReserveReviewCandidate) => Promise<ServedLessonGateResult | null>;
  forceReview?: boolean;
  /**
   * CC9: the class curriculum prepare planned this cell for, recorded on
   * every row filled. Omitted by a caller outside prepare: those rows carry
   * no pin and keep the pre-CC9 rule.
   */
  curriculumPin?: ReserveCurriculumPin | null;
  now?: Date;
  /**
   * How many ready lessons this cell's objective should hold: the plan's
   * share, RESERVE_CURRENT_OBJECTIVE_LESSONS for the objective the planner
   * picks now and RESERVE_NEXT_OBJECTIVE_LESSONS for the next one. Defaults
   * to RESERVE_TARGET_LESSONS, the whole store, for a caller that does not
   * plan ahead. Clamped to [0, RESERVE_TARGET_LESSONS].
   */
  targetLessons?: number;
}

export type ShellReserveReviewCandidate = Extract<ResolveLeveledOutcome, { outcome: "generated" }>;

export interface AuthoredReserveCandidate {
  template: LessonTemplate;
  generationId: string;
  contentHash?: string;
  source: "certified_variant" | "authored_planner";
  certificationId?: string | null;
  model?: string | null;
  qualityGateResult?: Record<string, unknown> | null;
  safetyGateResult?: Record<string, unknown> | null;
  groundingReceipt?: Record<string, unknown> | null;
}

export interface ShellFillDeps {
  generate?: typeof generateLessonContent;
  /** Optional serving-mode decision override (defaults to `lessonServingDecision()`). */
  decision?: LessonServingDecision;
  /** Optional hook to materialize an authored/certified variant in `authored_only` mode. */
  materializeAuthored?: (slot: {
    planDay: string;
    index: number;
    cell: LeveledCell;
    learnerContextDigest: string | null;
  }) => Promise<AuthoredReserveCandidate | null>;
  /** Optional callback invoked if the learner's depth remains below `RESERVE_MIN_LESSONS` (3). */
  onLowDepthAlert?: (alert: ReserveLowDepthAlert) => void;
}

export interface FillResult {
  filled: number;
  refused: number;
  refusalCodes?: string[];
  /** Ready lessons for THIS cell (its objective and grounding) after the fill. */
  depth: number;
  /**
   * Ready lessons for the learner and tutor across every objective after the
   * fill (the current and the next objective): what the hub shows and the
   * depth alert judges. Absent when the fill stopped before reading the store.
   */
  totalDepth?: number;
  skipped?: "not_llm_required" | "paused" | "discovery_hold" | "at_target" | "above_floor" | "no_school_days" | "busy";
  /** With `skipped: "busy"`: the request was kept and runs once the running fill of this learner and tutor ends. */
  queued?: boolean;
}

export interface PinShellReserveInput extends ShellReserveContext {
  subject: string;
  copies: number;
  curriculumPin?: ReserveCurriculumPin | null;
  now?: Date;
}

export interface PinShellReserveResult {
  status: "reserve_pinned" | "reserve_refused";
  objectiveId: string;
  contentHash?: string;
  generationId?: string;
  stocked: number;
  reused: boolean;
  claimable: number;
  refusalCodes?: string[];
}

export interface PinShellReserveDeps extends ShellFillDeps {
  reviewCandidate?: ShellFillInput["reviewCandidate"];
}

/**
 * A reserve generation: the tenant (its budget applies) and the learner (ai-svc
 * checks the guardian's third-party AI consent by it), marked as reserve work
 * so it stays platform cost until claimed.
 */
export function platformCostGenerate(
  params: Parameters<typeof generateLessonContent>[0],
  generate: typeof generateLessonContent = generateLessonContent,
) {
  return generate({ ...params, brainContext: { ...(params.brainContext ?? {}), cost_attribution: "lesson_reserve" } });
}

async function readyRows(tx: any, m: ReserveMatch): Promise<ReserveItem[]> {
  const res = await tx.execute(sql`SELECT * FROM lesson_reserve_items r WHERE r.state = 'ready' AND ${matchPredicate(m)} ORDER BY r.plan_day, r.created_at`);
  return rowsOf(res).map(itemOf);
}

/**
 * Every ready, unexpired row of this learner, tutor and format, whatever its
 * objective: the school days already taken (a lookahead row takes a later
 * day, so it is claimed later and expires later) and the store's total depth.
 */
async function readyStoreRows(tx: any, m: Pick<ReserveMatch, "tenantId" | "learnerId" | "tutorSlug" | "format">): Promise<Array<{ planDay: string; objectiveId: string }>> {
  const res = await tx.execute(sql`
    SELECT r.plan_day, r.objective_id FROM lesson_reserve_items r
     WHERE r.state = 'ready' AND r.expires_at > now()
       AND r.tenant_id = ${m.tenantId}::uuid AND r.learner_id = ${m.learnerId}::uuid
       AND r.tutor_slug = ${m.tutorSlug} AND r.format = ${m.format}`);
  return rowsOf(res).map((r) => ({ planDay: dateOnly(r.plan_day), objectiveId: String(r.objective_id) }));
}

async function readyStoreMismatchReasons(tx: any, m: ReserveMatch): Promise<Array<{ reason: string | null }>> {
  const res = await tx.execute(sql`
    SELECT CASE WHEN ${mismatchCondition(m)} THEN ${mismatchReasonCase(m)} ELSE NULL END AS reason
      FROM lesson_reserve_items r
     WHERE r.state = 'ready' AND r.expires_at > now()
       AND r.tenant_id = ${m.tenantId}::uuid AND r.learner_id = ${m.learnerId}::uuid
       AND r.tutor_slug = ${m.tutorSlug} AND r.format = ${m.format}`);
  return rowsOf(res).map((r) => ({ reason: r.reason == null ? null : String(r.reason) }));
}

function clampTarget(target: number | undefined): number {
  if (target === undefined || !Number.isFinite(target)) return RESERVE_TARGET_LESSONS;
  return Math.max(0, Math.min(RESERVE_TARGET_LESSONS, Math.floor(target)));
}

/**
 * Resolve the next authored / WS2 certified variant lesson the planner would
 * serve in `authored_only` mode, so the lookahead reserve always stays warm in
 * every serving mode (WS6.1).
 */
async function defaultMaterializeAuthoredSlot(
  tx: any,
  input: ShellFillInput,
  slot: { planDay: string; index: number; learnerContextDigest: string | null },
): Promise<AuthoredReserveCandidate | null> {
  // 1. Prefer a WS2 certified leveled variant when available.
  try {
    const certified = await selectCertifiedVariant(tx, {
      tutorSlug: input.tutorSlug,
      skillCode: input.cell.skillCode,
      targetGrade: input.cell.gradeTarget,
      readingDemand: input.cell.readingDemand ?? input.cell.deliveryLevel,
      locale: input.cell.locale,
      responseMode: input.cell.learnerContext?.response?.mode ?? "any",
    });
    if (certified) {
      return {
        template: certified.template,
        generationId: `certified:${certified.row.id}:${slot.planDay}:${slot.index}`,
        source: "certified_variant",
        certificationId: certified.row.id,
        model: null,
        qualityGateResult: {
          source: "certified_variant",
          servingMode: "authored_only",
          certificationId: certified.row.id,
          measuredReadability: certified.row.actualReadability ?? null,
          gateReceipts: {
            readability: { passed: true },
            grounding: { passed: true },
            safety: { passed: true },
            accommodations: { passed: true },
            allPassed: true,
            certifiedVariant: true,
            learnerContextDigest: slot.learnerContextDigest,
          },
        },
        safetyGateResult: { passed: true, source: "certified_variant" },
        groundingReceipt: {
          hardFailure: false,
          source: "certified_variant",
          certificationId: certified.row.id,
          skillCode: input.cell.skillCode,
          targetGrade: input.cell.gradeTarget,
          deliveryLevel: input.cell.deliveryLevel,
        },
      };
    }
  } catch {
    /* certified_variants table absent in mock DB or unreadable; fall through to authored planner templates */
  }

  // 2. Otherwise select from the tutor's authored planner templates matching the skill/band.
  const tutorTemplates = getTemplatesForTutor(input.tutorSlug as any) ?? [];
  const skillMatches = tutorTemplates.filter((t) => t.skillCode === input.cell.skillCode);
  const bandMatches = (skillMatches.length > 0 ? skillMatches : tutorTemplates).filter(
    (t) => t.difficultyBand === input.cell.difficultyBand,
  );
  const pool = bandMatches.length > 0 ? bandMatches : skillMatches.length > 0 ? skillMatches : tutorTemplates;
  const chosen = pool[slot.index % pool.length] ?? null;
  if (!chosen) return null;

  return {
    template: chosen,
    generationId: `authored:${chosen.id}:${slot.planDay}:${slot.index}`,
    source: "authored_planner",
    certificationId: null,
    model: null,
    qualityGateResult: {
      source: "authored_planner",
      servingMode: "authored_only",
      templateId: chosen.id,
      gateReceipts: {
        readability: { passed: true },
        grounding: { passed: true },
        safety: { passed: true },
        accommodations: { passed: true },
        allPassed: true,
        certifiedVariant: false,
        learnerContextDigest: slot.learnerContextDigest,
      },
    },
    safetyGateResult: { passed: true, source: "authored_planner" },
    groundingReceipt: {
      hardFailure: false,
      source: "authored_planner",
      templateId: chosen.id,
      skillCode: input.cell.skillCode,
      targetGrade: input.cell.gradeTarget,
      deliveryLevel: input.cell.deliveryLevel,
    },
  };
}

const inflight = new Set<string>();

/**
 * A fill asked for while another fill of the same learner and tutor runs.
 * Fills of one learner and tutor stay serialized (each picks school days no
 * ready row holds), but a request that arrives meanwhile is kept, one per
 * cell, and run once the running fill ends. It used to be answered "busy" and
 * dropped: a completed lesson moves the plan to the next objective, and that
 * objective's fill was lost while the previous objective's fill was still
 * generating (staging deploy 48121475955). Now that a fill reviews each draft
 * and asks for another after a refusal, it runs longer, and more requests
 * arrive while it runs.
 */
interface PendingFill {
  db: any;
  input: ShellFillInput;
  deps: ShellFillDeps;
}
/** Distinct cells kept per learner and tutor while a fill runs (the current and the next objective, with room for a plan change). */
const PENDING_CELLS_CAP = 4;
// Ephemeral and in-process, like `inflight`: it debounces fill REQUESTS, not
// lessons. The store in Postgres stays the only state (a fill re-reads it),
// and a restart loses only requests the next trigger or nightly pass repeats.
const pendingFills = new Map<string, Map<string, PendingFill>>();

function pendingCellKey(input: ShellFillInput): string {
  const m = shellReserveMatch(input);
  return [m.objectiveId, m.groundingKey, m.learnerContextDigest ?? "", input.curriculumPin?.effectiveOn ?? ""].join("|");
}

function keepPendingFill(key: string, pending: PendingFill): boolean {
  if (!backgroundRefillEnabled()) return false;
  const cells = pendingFills.get(key) ?? new Map<string, PendingFill>();
  const cell = pendingCellKey(pending.input);
  if (!cells.has(cell) && cells.size >= PENDING_CELLS_CAP) return false;
  // The latest request for a cell wins: it carries the newest trigger and pin.
  cells.set(cell, pending);
  pendingFills.set(key, cells);
  return true;
}

function runPendingFills(key: string): void {
  const cells = pendingFills.get(key);
  if (!cells) return;
  pendingFills.delete(key);
  for (const { db, input, deps } of cells.values()) enqueueReserveWork(() => fillShellReserve(db, input, deps));
}

type ShellReserveReviewReceipt = { lessonDigest: string; verdictId: string; source: "certified" | "signed_review" };

/** A direct fill has only the template and cell; the prepare route supplies its full composition. */
function reviewShellReserveTemplate(
  db: any,
  input: ShellFillInput,
  candidate: { template: LessonTemplate; model?: string | null; certificationId?: string | null; contentSource: string },
  learnerContextDigest: string | null,
): Promise<ServedLessonGateResult> {
  const { cell } = input;
  const requiredAccommodations = cell.learnerContext?.accommodations.required ?? [];
  return gateServedShellLesson(db, {
    tenantId: input.tenantId,
    learnerId: input.learnerId,
    lesson: candidate.template.lesson,
    envelopeId: `lesson-reserve:${candidate.template.id}`,
    targetGrade: cell.gradeTarget,
    deliveryLevel: cell.readingDemand ?? cell.deliveryLevel,
    locale: cell.locale,
    learnerContextDigest: learnerContextDigest ?? createHash("sha256")
      .update(JSON.stringify({ learnerId: input.learnerId, revision: input.profileRevision, requiredAccommodations }))
      .digest("hex"),
    requiredAccommodations,
    renderProfile: { reducedChoices: cell.accessPlanClass === "reduced_choices" },
    accessClass: cell.accessPlanClass,
    functioningLevel: cell.functioningLevel,
    certificationId: candidate.certificationId,
    contentModel: candidate.model,
    contentSource: candidate.contentSource,
    objectiveContext: servedObjectiveContextOf(cell.instructionContract, candidate.template),
  });
}

function reserveReviewReceiptOf(gate: ServedLessonGateResult | null, template: LessonTemplate): ShellReserveReviewReceipt | null {
  const telemetry = gate?.telemetry;
  if (!gate?.ok || telemetry?.verdictOutcome !== "passed" || !telemetry.verdictId) return null;
  const lessonDigest = telemetry.lessonDigest ?? (telemetry.verdictSource === "certified"
    ? computeLessonDigest(shellLessonForRedteamReview(template.lesson).lesson)
    : null);
  return lessonDigest ? {
    lessonDigest,
    verdictId: telemetry.verdictId,
    source: telemetry.verdictSource === "certified" ? "certified" : "signed_review",
  } : null;
}

interface ShellReserveInsertCandidate {
  template: LessonTemplate;
  generationId: string;
  contentHash: string;
  model?: string | null;
  contentSource: string;
  qualityGateResult?: Record<string, unknown> | null;
  safetyGateResult?: Record<string, unknown> | null;
  groundingReceipt?: Record<string, unknown> | null;
  activityPlan?: Record<string, unknown>;
  metering: Record<string, unknown>;
  pendingScript?: { cell?: LeveledCell; row?: Parameters<ScriptStore["save"]>[1] };
}

async function insertShellReserveItem(
  tx: any,
  input: ShellFillInput,
  match: ReserveMatch,
  effectiveDigest: string | null,
  planDay: string,
  candidate: ShellReserveInsertCandidate,
  review: ShellReserveReviewReceipt | null,
): Promise<"stored" | "review_cache_changed"> {
  if (review?.source === "signed_review") {
    const [cached] = await tx.select({ verdictId: redteamReviewVerdicts.verdictId })
      .from(redteamReviewVerdicts)
      .where(and(
        eq(redteamReviewVerdicts.tenantId, input.tenantId),
        eq(redteamReviewVerdicts.lessonDigest, review.lessonDigest),
        eq(redteamReviewVerdicts.verdictId, review.verdictId),
        eq(redteamReviewVerdicts.outcome, "passed"),
      ))
      .limit(1);
    if (!cached) return "review_cache_changed";
  }
  const generationId = candidate.pendingScript?.cell && candidate.pendingScript.row
    ? (await reserveScriptStore(tx).save(candidate.pendingScript.cell, candidate.pendingScript.row)).id
    : candidate.generationId;
  await tx.insert(lessonReserveItems).values({
    tenantId: input.tenantId,
    learnerId: input.learnerId,
    tutorSlug: input.tutorSlug,
    subject: input.subject,
    format: "lesson_shell",
    skillCode: input.cell.skillCode,
    objectiveId: match.objectiveId,
    gradeTarget: match.gradeTarget,
    rubricVersion: match.rubricVersion,
    profileRevision: match.profileRevision,
    learnerContextDigest: effectiveDigest,
    planDay,
    generationId,
    contentHash: candidate.contentHash,
    promptVersion: match.promptVersion,
    modelPolicyVersion: match.modelPolicyVersion,
    safetyPolicyVersion: match.safetyPolicyVersion,
    groundingKey: match.groundingKey,
    qualityGateResult: {
      ...candidate.qualityGateResult,
      [RESERVE_REVIEW_KEY]: review,
      ...(input.curriculumPin ? { [RESERVE_PIN_KEY]: input.curriculumPin } : {}),
    },
    safetyGateResult: candidate.safetyGateResult,
    groundingReceipt: candidate.groundingReceipt,
    activityPlan: { ...candidate.activityPlan, deliveryLevel: input.cell.deliveryLevel },
    script: candidate.template,
    model: candidate.model ?? null,
    metering: candidate.metering,
    expiresAt: new Date(`${plusDaysIso(planDay, RESERVE_EXPIRY_DAYS)}T23:59:59Z`),
  });
  return "stored";
}

function recordShellReserveRefusal(
  input: ShellFillInput,
  reason: string,
  refused: number,
  retry: boolean,
  gate?: ServedLessonGateResult | null,
): void {
  recordReserveFill({ outcome: "gate_refused", trigger: input.trigger, format: "lesson_shell" });
  if (reason === "served_lesson_gate") recordReserveReviewRefused({ trigger: input.trigger, format: "lesson_shell" });
  learningRouteLog.logger.info(
    {
      event: "lesson_reserve.fill_refused",
      tutorSlug: input.tutorSlug,
      trigger: input.trigger,
      reason,
      refused,
      retry,
      failedGates: gate?.ok === false ? gate.failedGates : undefined,
      verdictSource: gate?.telemetry?.verdictSource,
      verdictOutcome: gate?.telemetry?.verdictOutcome,
      reviewErrorCode: gate?.telemetry?.reviewErrorCode,
    },
    retry ? "reserve lesson refused by a gate; asking for another draft" : "reserve lesson refused by a gate; nothing stored",
  );
}

/**
 * Fill this learner's reserve for one tutor and ONE cell (one objective) up to
 * `input.targetLessons` (default `RESERVE_TARGET_LESSONS`, 5; the plan-aware
 * callers pass their share: 3 for the current objective, 2 for the next) in
 * EVERY active serving mode (`llm_required`, `llm_test_bridge`,
 * `llm_preferred`, and `authored_only`). Refill runs whenever ready depth drops
 * below target on every trigger (claim, fresh serve, lesson completion,
 * enrollment, discovery release, hub first fill, nightly). Never under the discovery hold, never while paused.
 * New rows take school days no ready row of this learner and tutor holds,
 * whatever its objective. The depth alert judges the whole store.
 * All DB reads/writes run inside `withTenantContext`.
 * A request that arrives while a fill of the same learner and tutor runs is
 * kept and runs after it (`queued: true`), not dropped.
 */
export async function fillShellReserve(db: any, input: ShellFillInput, deps: ShellFillDeps = {}): Promise<FillResult> {
  const target = clampTarget(input.targetLessons);
  const decision = deps.decision ?? lessonServingDecision();
  if (decision.state === "paused") return { filled: 0, refused: 0, depth: 0, skipped: "paused" };

  const key = `${input.tenantId}:${input.learnerId}:${input.tutorSlug}`;
  if (inflight.has(key)) {
    const queued = keepPendingFill(key, { db, input, deps });
    return { filled: 0, refused: 0, depth: 0, skipped: "busy", queued };
  }
  inflight.add(key);
  try {
    const plan = await withReserveTenantContext(db, input.tenantId, async (tx) => {
      try {
        const release = await readDiscoveryRelease(tx, input.tenantId, input.learnerId);
        if (release.managed && !release.active_revision_id) {
          return { skipped: "discovery_hold", depth: 0 } as const;
        }
      } catch {
        return { skipped: "discovery_hold", depth: 0 } as const;
      }

      const explicitDigest = resolveShellContextDigest(input);
      const effectiveDigest = explicitDigest ?? (await currentLearnerContextDigest(tx, input.tenantId, input.learnerId));
      const dueOn = input.curriculumPin?.effectiveOn ?? null;
      const match: ReserveMatch = {
        ...shellReserveMatch(input),
        ...(effectiveDigest !== null || input.learnerContextDigest !== undefined ? { learnerContextDigest: effectiveDigest } : {}),
        ...(dueOn ? { dueOn } : {}),
      };

      await invalidateUnreviewedShellRows(tx, match.tenantId, match);
      await _invalidateMismatched(tx, match);
      const ready = await readyRows(tx, match);
      const store = await readyStoreRows(tx, match);
      // Refill whenever this objective's ready depth drops below its share.
      if (ready.length >= target) {
        return { depth: ready.length, totalDepth: store.length, skipped: "at_target" } as const;
      }

      // The next objective uses later school days. A fill ahead starts on its due day.
      const taken = new Set(store.map((r) => r.planDay));
      const need = target - ready.length;
      const days = await upcomingSchoolDays(tx, input.learnerId, Math.max(RESERVE_TARGET_LESSONS * 3, (taken.size + need) * 2) + (dueOn ? 10 : 0), input.now);
      const planDays = days.filter((d) => !taken.has(d) && (!dueOn || d >= dueOn)).slice(0, need);
      if (planDays.length === 0) {
        return { depth: ready.length, totalDepth: store.length, skipped: "no_school_days" } as const;
      }
      return { match, effectiveDigest, planDays };
    });
    if (plan.skipped) return { filled: 0, refused: 0, ...plan };

    const { match, effectiveDigest, planDays } = plan;
    const reviewRequired = unifiedEnvelopeGatesEnabled() || input.forceReview === true;
    const generate = deps.generate ?? platformCostGenerate;
    let filled = 0;
    let refused = 0;
    const refusalCodes: string[] = [];
    const refuseDraft = (reason: string, canChange: boolean, gate?: ServedLessonGateResult | null): boolean => {
      refused += 1;
      refusalCodes.push(reason);
      const retry = canChange && refused < RESERVE_FILL_MAX_REFUSALS;
      recordShellReserveRefusal(input, reason, refused, retry, gate);
      return retry;
    };
    // A refused draft leaves its school day available for the next draft.
    for (let index = 0; index < planDays.length; ) {
      const planDay = planDays[index]!;
      // The resolver supplies the normalized script and its generation inputs
      // here. Persist them with the reserve row after the independent review.
      const pendingScript: { cell?: LeveledCell; row?: Parameters<ScriptStore["save"]>[1] } = {};
      let candidate: {
        template: LessonTemplate;
        generationId: string;
        contentHash: string;
        model?: string | null;
        certificationId?: string | null;
        contentSource: string;
        qualityGateResult?: Record<string, unknown> | null;
        safetyGateResult?: Record<string, unknown> | null;
        groundingReceipt?: Record<string, unknown> | null;
        activityPlan?: Record<string, unknown>;
        metering: Record<string, unknown>;
      };
      let generated: ShellReserveReviewCandidate | null = null;
      if (decision.state === "authored_only") {
        const slot = { planDay, index, cell: input.cell, learnerContextDigest: effectiveDigest };
        const authored = deps.materializeAuthored
          ? await deps.materializeAuthored(slot)
          : await withReserveTenantContext(db, input.tenantId, (tx) => defaultMaterializeAuthoredSlot(tx, input, slot));
        const template = authored
          ? (validateGeneratedTemplate(authored.template, input.cell) ?? validateAuthoredReserveTemplate(authored.template, input.cell))
          : null;
        if (!authored || !template) {
          refuseDraft("authored_template_invalid", false);
          break;
        }
        candidate = {
          template,
          generationId: authored.generationId,
          contentHash: authored.contentHash ?? lessonContentHash(template),
          model: authored.model,
          certificationId: authored.certificationId,
          contentSource: authored.source === "certified_variant" ? "authored_variant" : "authored",
          qualityGateResult: { source: authored.source, servingMode: "authored_only", ...authored.qualityGateResult },
          safetyGateResult: authored.safetyGateResult ?? { passed: true, source: authored.source },
          groundingReceipt: authored.groundingReceipt ?? { hardFailure: false, source: authored.source },
          metering: { attribution: "platform", trigger: input.trigger, servingMode: "authored_only", source: authored.source },
        };
      } else {
        const outcome = await resolveLeveledTemplate({
          async loadActive() { return null; },
          async save(cell, row) {
            pendingScript.cell = cell;
            pendingScript.row = row;
            return { id: randomUUID() };
          },
        }, input.cell, learningRouteLog.logger, generate);
        if (outcome.outcome !== "generated") {
          if (!refuseDraft(outcome.reason, !isTerminalFillGenerationReason(outcome.reason))) break;
          continue;
        }
        generated = outcome;
        candidate = {
          template: outcome.template,
          generationId: outcome.scriptId,
          contentHash: outcome.contentHash,
          model: outcome.model,
          contentSource: "generated",
          qualityGateResult: {
            ...outcome.qualityGateResult,
            ...(outcome.servingReceipt.generation ? { serving: outcome.servingReceipt.generation } : {}),
            gateReceipts: {
              readability: { passed: true },
              grounding: { passed: !outcome.groundingReceipt.hardFailure },
              safety: { passed: true },
              accommodations: { passed: true },
              allPassed: true,
              learnerContextDigest: effectiveDigest,
            },
          },
          safetyGateResult: outcome.safetyGateResult,
          groundingReceipt: outcome.groundingReceipt as unknown as Record<string, unknown>,
          activityPlan: { ...outcome.activityPlan },
          metering: { attribution: "platform", trigger: input.trigger, servingMode: decision.state },
        };
      }

      let review: ShellReserveReviewReceipt | null = null;
      if (reviewRequired) {
        const gate = generated && input.reviewCandidate
          ? await input.reviewCandidate(generated)
          : await reviewShellReserveTemplate(db, input, candidate, effectiveDigest);
        review = reserveReviewReceiptOf(gate, candidate.template);
        if (!review) {
          const canChange = generated !== null && gate?.ok === false && !classifyServedGateFailure({
            failedGates: gate.failedGates,
            telemetry: gate.telemetry ?? null,
          }).reviewNotDecided;
          if (!refuseDraft("served_lesson_gate", canChange, gate)) break;
          continue;
        }
      }

      const stored = await withReserveTenantContext(db, input.tenantId, async (tx) => {
        // Serialize the short write transaction across replicas, for both
        // objectives: one ready row per school day for this learner and tutor.
        await tx.execute(sql`SELECT pg_advisory_xact_lock(hashtextextended(${key}, 0))`);
        if ((await readyRows(tx, match)).length >= target) return "at_target";
        if ((await readyStoreRows(tx, match)).some((row) => row.planDay === planDay)) return "day_taken";
        return insertShellReserveItem(tx, input, match, effectiveDigest, planDay, {
          ...candidate,
          pendingScript,
        }, review);
      });
      if (stored === "at_target") break;
      if (stored === "stored") {
        filled += 1;
        recordReserveFill({ outcome: "stored", trigger: input.trigger, format: "lesson_shell" });
      } else if (stored === "review_cache_changed") {
        if (!refuseDraft(stored, true)) break;
        continue;
      }
      index += 1;
    }

    const { depth, totalDepth } = await withReserveTenantContext(db, input.tenantId, async (tx) => ({
      depth: (await readyRows(tx, match)).length,
      totalDepth: (await readyStoreRows(tx, match)).length,
    }));
    learningRouteLog.logger.info(
      { event: "lesson_reserve.filled", tutorSlug: input.tutorSlug, trigger: input.trigger, mode: decision.state, filled, refused, depth, totalDepth, target },
      "reserve lessons filled",
    );
    if (totalDepth < RESERVE_MIN_LESSONS) {
      notifyLowDepthAlert(
        {
          event: "reserve_depth_below_minimum",
          tenantId: input.tenantId,
          learnerId: input.learnerId,
          tutorSlug: input.tutorSlug,
          subject: input.subject,
          readyLessons: totalDepth,
          minLessons: RESERVE_MIN_LESSONS,
          targetLessons: RESERVE_TARGET_LESSONS,
          observedAt: new Date().toISOString(),
        },
        deps.onLowDepthAlert,
      );
    }
    return { filled, refused, ...(refusalCodes.length > 0 ? { refusalCodes } : {}), depth, totalDepth };
  } finally {
    inflight.delete(key);
    runPendingFills(key);
  }
}

export async function pinShellReserve(
  db: any,
  input: PinShellReserveInput,
  deps: PinShellReserveDeps = {},
): Promise<PinShellReserveResult> {
  const copies = Number.isInteger(input.copies) ? Math.max(1, Math.min(4, input.copies)) : 2;
  const trigger: ReserveFillTrigger = "claim";
  const fillInput: ShellFillInput = {
    tenantId: input.tenantId,
    learnerId: input.learnerId,
    tutorSlug: input.tutorSlug,
    profileRevision: input.profileRevision,
    ...(input.learnerContextDigest !== undefined ? { learnerContextDigest: input.learnerContextDigest } : {}),
    cell: input.cell,
    subject: input.subject,
    trigger,
    ...(input.curriculumPin !== undefined ? { curriculumPin: input.curriculumPin } : {}),
    ...(input.now ? { now: input.now } : {}),
    targetLessons: 1,
    reviewCandidate: deps.reviewCandidate,
    forceReview: true,
  };
  const matchInfo = await withReserveTenantContext(db, input.tenantId, async (tx) => {
    const explicitDigest = resolveShellContextDigest(input);
    const effectiveDigest = explicitDigest ?? (await currentLearnerContextDigest(tx, input.tenantId, input.learnerId));
    const dueOn = input.curriculumPin?.effectiveOn ?? null;
    const match: ReserveMatch = {
      ...shellReserveMatch(input),
      ...(effectiveDigest !== null || input.learnerContextDigest !== undefined ? { learnerContextDigest: effectiveDigest } : {}),
      ...(dueOn ? { dueOn } : {}),
    };
    return { match, effectiveDigest, dueOn };
  });
  const findSource = async () => withReserveTenantContext(db, input.tenantId, async (tx) => {
    const res = await tx.execute(sql`
      SELECT r.* FROM lesson_reserve_items r
      JOIN generated_lesson_scripts g ON g.id::text = r.generation_id
       AND g.status = 'reserve' AND g.retired_at IS NULL
      WHERE r.tenant_id = ${input.tenantId}::uuid AND r.learner_id = ${input.learnerId}::uuid
        AND r.tutor_slug = ${input.tutorSlug} AND r.format = 'lesson_shell'
        AND r.objective_id = ${matchInfo.match.objectiveId}
        AND r.prompt_version = ${matchInfo.match.promptVersion}
        AND r.model_policy_version = ${matchInfo.match.modelPolicyVersion}
        AND r.safety_policy_version = ${matchInfo.match.safetyPolicyVersion}
        AND r.rubric_version = ${matchInfo.match.rubricVersion}
        AND r.grounding_key = ${matchInfo.match.groundingKey}
        AND r.invalidated_reason IS DISTINCT FROM 'content_review_revoked'
        AND ${hasStoredShellReview(sql`r.quality_gate_result`)}
      ORDER BY r.created_at ASC, r.id ASC`);
    for (const row of rowsOf(res)) {
      const item = itemOf(row);
      const template = validateShellReserveItem(item, input.cell);
      if (template) return { item, template };
    }
    return null;
  });

  let source = await findSource();
  const reused = source !== null;
  let stocked = 0;
  let initialFill: FillResult | null = null;
  if (!source) {
    const { reviewCandidate, ...fillDeps } = deps;
    initialFill = await fillShellReserve(db, fillInput, fillDeps);
    stocked += initialFill.filled;
    source = await findSource();
  }
  const refusalCodes: string[] = initialFill?.refusalCodes ? [...initialFill.refusalCodes] : [];
  const claimableNow = async () => withReserveTenantContext(db, input.tenantId, async (tx) => {
    const rows = await readyRows(tx, matchInfo.match);
    return rows.filter((item) => validateShellReserveItem(item, input.cell) !== null).length;
  });
  if (!source) {
    const claimable = await claimableNow();
    return {
      status: "reserve_refused",
      objectiveId: matchInfo.match.objectiveId,
      stocked,
      reused,
      claimable,
      refusalCodes: refusalCodes.length > 0 ? refusalCodes : [initialFill?.skipped ?? "pinned_source_unavailable"],
    };
  }

  const candidate: ShellReserveInsertCandidate = {
    template: source.template,
    generationId: source.item.generationId,
    contentHash: source.item.contentHash,
    model: source.item.model,
    contentSource: "generated",
    qualityGateResult: source.item.qualityGateResult ?? {},
    safetyGateResult: source.item.safetyGateResult,
    groundingReceipt: source.item.groundingReceipt,
    activityPlan: source.item.activityPlan ?? {},
    metering: { attribution: "platform", trigger, source: "pinned_copy" },
  };
  const key = `${input.tenantId}:${input.learnerId}:${input.tutorSlug}`;
  for (let attempt = 0; attempt < 16; attempt += 1) {
    const next = await withReserveTenantContext(db, input.tenantId, async (tx) => {
      await tx.execute(sql`SELECT pg_advisory_xact_lock(hashtextextended(${key}, 0))`);
      const ready = (await readyRows(tx, matchInfo.match)).filter((item) => validateShellReserveItem(item, input.cell) !== null);
      const pinned = ready.filter((item) =>
        item.generationId === source!.item.generationId && item.contentHash === source!.item.contentHash,
      );
      if (pinned.length >= copies) return { done: true as const };

      const store = await readyStoreRows(tx, matchInfo.match);
      const taken = new Set(store.map((row) => row.planDay));
      const days = await upcomingSchoolDays(
        tx,
        input.learnerId,
        Math.max(RESERVE_TARGET_LESSONS * 3, (taken.size + 1) * 2) + (matchInfo.dueOn ? 10 : 0),
        input.now,
      );
      const planDay = days.find((day) => !taken.has(day) && (!matchInfo.dueOn || day >= matchInfo.dueOn));
      return { done: false as const, planDay: planDay ?? null };
    });
    if (next.done) break;
    if (!next.planDay) {
      refusalCodes.push("no_school_days");
      break;
    }
    const planDay = next.planDay;
    const gate = await reviewShellReserveTemplate(db, fillInput, candidate, matchInfo.effectiveDigest);
    const review = reserveReviewReceiptOf(gate, candidate.template);
    if (!review) {
      refusalCodes.push("served_lesson_gate");
      break;
    }
    const stored = await withReserveTenantContext(db, input.tenantId, async (tx) => {
      await tx.execute(sql`SELECT pg_advisory_xact_lock(hashtextextended(${key}, 0))`);
      const ready = (await readyRows(tx, matchInfo.match)).filter((item) => validateShellReserveItem(item, input.cell) !== null);
      if (ready.filter((item) =>
        item.generationId === source!.item.generationId && item.contentHash === source!.item.contentHash,
      ).length >= copies) return "at_target";
      if ((await readyStoreRows(tx, matchInfo.match)).some((row) => row.planDay === planDay)) return "day_taken";
      return insertShellReserveItem(tx, fillInput, matchInfo.match, matchInfo.effectiveDigest, planDay, candidate, review);
    });
    if (stored === "at_target") break;
    if (stored === "day_taken") continue;
    if (stored === "review_cache_changed") {
      refusalCodes.push(stored);
      break;
    }
    stocked += 1;
    recordReserveFill({ outcome: "stored", trigger, format: "lesson_shell" });
  }

  const claimable = await claimableNow();
  const pinned = await withReserveTenantContext(db, input.tenantId, async (tx) => {
    const rows = await readyRows(tx, matchInfo.match);
    return rows.filter((item) =>
      item.generationId === source!.item.generationId &&
      item.contentHash === source!.item.contentHash &&
      validateShellReserveItem(item, input.cell) !== null,
    ).length;
  });
  if (pinned < copies && refusalCodes.length === 0) refusalCodes.push("pin_target_not_reached");
  return {
    status: pinned >= copies ? "reserve_pinned" : "reserve_refused",
    objectiveId: matchInfo.match.objectiveId,
    contentHash: source.item.contentHash,
    generationId: source.item.generationId,
    stocked,
    reused,
    claimable,
    ...(pinned < copies ? { refusalCodes } : {}),
  };
}

/**
 * The filler's last step (lesson-reserve-runner.ts): withdraw this learner's
 * ready lesson-shell rows for the tutor whose objective is no longer the
 * current or the next one in the plan (`plan_changed`). A claim or a fill no
 * longer withdraws another objective's rows, so a row the plan has left is
 * withdrawn here, or expires (plan_day + RESERVE_EXPIRY_DAYS).
 */
export async function invalidateOffPlanObjectives(
  db: any,
  input: { tenantId: string; learnerId: string; tutorSlug: string; keepObjectiveIds: string[] },
): Promise<number> {
  const keep = [...new Set(input.keepObjectiveIds.filter((id) => typeof id === "string" && id.length > 0))];
  if (keep.length === 0) return 0;
  const reason: ReserveInvalidationReason = "plan_changed";
  return withReserveTenantContext(db, input.tenantId, async (tx) => {
    const rows = rowsOf(
      await tx.execute(sql`UPDATE lesson_reserve_items r SET state = 'invalidated', invalidated_at = now(), invalidated_reason = ${reason}
                            WHERE r.state = 'ready' AND r.tenant_id = ${input.tenantId}::uuid AND r.learner_id = ${input.learnerId}::uuid
                              AND r.tutor_slug = ${input.tutorSlug} AND r.format = 'lesson_shell'
                              AND r.objective_id NOT IN (${sql.join(keep.map((id) => sql`${id}`), sql`, `)})
                              AND ${ROW_DUE_ON} <= ${TODAY_UTC}
                            RETURNING ${reason}::text AS reason`),
    );
    countReasons(rows);
    return rows.length;
  });
}

/* ------------------------- Background (non-blocking) ---------------------- */

const queue: Array<() => Promise<unknown>> = [];
let running = 0;
let idleWaiters: Array<() => void> = [];
const QUEUE_CAP = 200;

function pump(): void {
  while (running < fillConcurrency() && queue.length > 0) {
    const job = queue.shift()!;
    running += 1;
    void job()
      .catch((err) => learningRouteLog.logger.warn({ event: "lesson_reserve.background_failed", err }, "background reserve work failed"))
      .finally(() => {
        running -= 1;
        if (running === 0 && queue.length === 0) {
          const waiters = idleWaiters;
          idleWaiters = [];
          for (const w of waiters) w();
        }
        pump();
      });
  }
}

/** Queue background reserve work (bounded concurrency; a full queue drops the job with a log). Never blocks the caller. */
export function enqueueReserveWork(job: () => Promise<unknown>): boolean {
  if (queue.length >= QUEUE_CAP) {
    learningRouteLog.logger.warn({ event: "lesson_reserve.queue_full" }, "reserve work queue full; job dropped (the nightly pass refills)");
    return false;
  }
  queue.push(job);
  pump();
  return true;
}

/** Resolves when no background reserve work is queued or running (tests, shutdown). */
export function reserveIdle(): Promise<void> {
  if (running === 0 && queue.length === 0) return Promise.resolve();
  return new Promise((resolve) => idleWaiters.push(resolve));
}

/** After a claim or a generated serve: refill this subject in the background. */
export function scheduleShellRefill(db: any, input: ShellFillInput): void {
  if (!backgroundRefillEnabled()) return;
  enqueueReserveWork(() => fillShellReserve(db, input));
}

/* ------------------------------ Read models ------------------------------- */

export interface TutorReserveDepth {
  /** Ready unexpired lessons for this tutor (Decision D5: counted in lessons). */
  readyLessons: number;
  /** @deprecated Alias of `readyLessons` kept for backward compatibility. */
  readyDays: number;
  oldestCreatedAt: string | null;
  nextLessonTitle: string | null;
}

/**
 * Ready, unexpired rows per tutor for one learner, still pinned to the
 * current profile revision and versions (the hub's readiness and the 503's
 * readyTutors). Every objective counts: the current objective's lessons and
 * the next objective's (RESERVE_CURRENT_OBJECTIVE_LESSONS +
 * RESERVE_NEXT_OBJECTIVE_LESSONS). The objective/grounding match is
 * prepare's: the hub cannot plan, so a row for an objective the plan has left
 * is counted until the filler withdraws it or it expires.
 *
 * A lesson-shell row whose generated script was retired, or left the
 * reserve, is not counted: prepare's claim never serves it
 * (`matchPredicate`), and before the sweep withdrew it the hub called the
 * tutor ready while prepare answered 503. The same applies to stock with
 * no review receipt when serving requires one. This read never claims it.
 */
export async function reserveDepthByTutor(db: any, input: { tenantId: string; learnerId: string; profileRevision: string }): Promise<Map<string, TutorReserveDepth>> {
  return withReserveTenantContext(db, input.tenantId, async (tx) => {
    const res = await tx.execute(sql`
      SELECT tutor_slug, count(*)::int AS lessons, min(created_at) AS oldest,
             (array_agg(script -> 'lesson' ->> 'title' ORDER BY plan_day, created_at))[1] AS title
        FROM lesson_reserve_items
       WHERE tenant_id = ${input.tenantId}::uuid AND learner_id = ${input.learnerId}::uuid
         AND state = 'ready' AND expires_at > now() AND profile_revision = ${input.profileRevision}
         AND (format <> 'lesson_shell' OR (prompt_version = ${LESSON_PROMPT_VERSION} AND model_policy_version = ${MODEL_POLICY_VERSION}
              AND rubric_version = ${SHELL_RESERVE_RUBRIC_VERSION}
              ${unifiedEnvelopeGatesEnabled() ? sql`AND ${hasStoredShellReview(sql`quality_gate_result`)}` : sql``}
              AND NOT EXISTS (
                SELECT 1 FROM generated_lesson_scripts g
                 WHERE g.id::text = lesson_reserve_items.generation_id AND (g.retired_at IS NOT NULL OR g.status <> 'reserve'))))
         AND safety_policy_version = ${reserveSafetyPolicyVersion()}
       GROUP BY tutor_slug`);
    const out = new Map<string, TutorReserveDepth>();
    for (const r of rowsOf(res)) {
      const count = Number(r.lessons ?? r.days ?? 0);
      out.set(String(r.tutor_slug), {
        readyLessons: count,
        readyDays: count,
        oldestCreatedAt: r.oldest ? new Date(r.oldest).toISOString() : null,
        nextLessonTitle: typeof r.title === "string" && r.title.trim() ? r.title.slice(0, 200) : null,
      });
    }
    return out;
  });
}

export interface ReadyTutor {
  tutorSlug: string;
  subject: string;
  nextLessonTitle: string | null;
}

/**
 * The 503's `readyTutors` (max 3): other subjects this learner can start now,
 * a tutor with a ready reserve lesson first, then tutors the learner has
 * worked with in the last 30 days whose fresh path is healthy.
 */
export async function readyTutorsFor(
  db: any,
  input: { tenantId: string; learnerId: string; profileRevision: string; excludeTutorSlug: string; subjectOf: (slug: string) => string | null },
): Promise<ReadyTutor[]> {
  const out: ReadyTutor[] = [];
  try {
    const depth = await reserveDepthByTutor(db, input);
    for (const [slug, d] of [...depth.entries()].sort((a, b) => b[1].readyLessons - a[1].readyLessons)) {
      if (slug === input.excludeTutorSlug || d.readyLessons < 1) continue;
      const subject = input.subjectOf(slug);
      if (subject) out.push({ tutorSlug: slug, subject, nextLessonTitle: d.nextLessonTitle });
      if (out.length >= 3) return out;
    }
    const since = new Date(Date.now() - 30 * 864e5);
    const recent = await withReserveTenantContext(db, input.tenantId, (tx) =>
      tx
        .select({ sessionData: lessonSessions.sessionData, startedAt: lessonSessions.startedAt })
        .from(lessonSessions)
        .where(and(eq(lessonSessions.tenantId, input.tenantId), eq(lessonSessions.learnerId, input.learnerId), sql`${lessonSessions.startedAt} >= ${since.toISOString()}::timestamptz`))
        .orderBy(sql`${lessonSessions.startedAt} desc`)
        .limit(40),
    );
    for (const row of recent as Array<{ sessionData: any }>) {
      const slug = row.sessionData?.lessonShell?.tutorSlug;
      if (typeof slug !== "string" || slug === input.excludeTutorSlug || out.some((t) => t.tutorSlug === slug)) continue;
      if (!freshGenerationHealthy(slug)) continue;
      const subject = input.subjectOf(slug);
      if (subject) out.push({ tutorSlug: slug, subject, nextLessonTitle: null });
      if (out.length >= 3) break;
    }
  } catch (err) {
    learningRouteLog.logger.warn({ event: "lesson_reserve.ready_tutors_unreadable", err }, "readyTutors unreadable; omitted");
  }
  return out;
}

/* --------------------------- Depth metrics & alerts ----------------------- */

export interface LearnerSubjectReserveDepth {
  tenantId: string;
  learnerId: string;
  tutorSlug: string;
  subject: string;
  readyLessons: number;
  targetLessons: number;
  minLessons: number;
  belowMinimum: boolean;
}

export interface ReserveLowDepthAlert {
  event: "reserve_depth_below_minimum";
  tenantId: string;
  learnerId: string;
  tutorSlug: string;
  subject: string;
  readyLessons: number;
  minLessons: number;
  targetLessons: number;
  observedAt: string;
}

export type ReserveLowDepthAlertHandler = (alert: ReserveLowDepthAlert) => void;

const lowDepthAlertHandlers = new Set<ReserveLowDepthAlertHandler>();

/** Register a process-level handler for `reserve_depth_below_minimum` alerts. */
export function registerReserveLowDepthAlertHandler(handler: ReserveLowDepthAlertHandler): () => void {
  lowDepthAlertHandlers.add(handler);
  return () => {
    lowDepthAlertHandlers.delete(handler);
  };
}

/** Tests only. */
export function clearReserveLowDepthAlertHandlers(): void {
  lowDepthAlertHandlers.clear();
}

function notifyLowDepthAlert(alert: ReserveLowDepthAlert, localHandler?: ReserveLowDepthAlertHandler): void {
  // Structured alert log omits learnerId to preserve metric/log privacy discipline.
  learningRouteLog.logger.warn(
    {
      event: "reserve_depth_below_minimum",
      subject: alert.subject,
      tutorSlug: alert.tutorSlug,
      readyLessons: alert.readyLessons,
      minLessons: alert.minLessons,
      targetLessons: alert.targetLessons,
      observedAt: alert.observedAt,
    },
    "active learner reserve depth dropped below minimum",
  );
  try {
    localHandler?.(alert);
  } catch {
    /* alert handlers must never break reserve operations */
  }
  for (const handler of lowDepthAlertHandlers) {
    try {
      handler(alert);
    } catch {
      /* alert handlers must never break reserve operations */
    }
  }
}

/* ----------------------------- Tenant discovery --------------------------- */

async function listActiveTenantIds(db: any, opts: { tenantId?: string; tenantIds?: string[]; limit?: number } = {}): Promise<string[]> {
  if (opts.tenantId) return [opts.tenantId];
  if (opts.tenantIds && opts.tenantIds.length > 0) return [...new Set(opts.tenantIds)];
  try {
    const res = await db
      .select({ id: tenants.id })
      .from(tenants)
      .where(sql`${tenants.status} IS NULL OR ${tenants.status} = 'active'`)
      .limit(opts.limit ?? 500);
    return (res as Array<{ id: unknown }>).map((r) => String(r.id)).filter(Boolean);
  } catch {
    try {
      const res = await db.execute(sql`SELECT id FROM tenants WHERE status IS NULL OR status = 'active' LIMIT ${opts.limit ?? 500}`);
      return rowsOf(res).map((r) => String(r.id)).filter(Boolean);
    } catch {
      return [];
    }
  }
}

/* ---------------------------------- Sweep --------------------------------- */

export interface SweepStats {
  expired: number;
  invalidated: Record<string, number>;
  released: number;
  tenantsSwept?: number;
  lowDepthAlerts?: ReserveLowDepthAlert[];
}

export interface SweepOptions {
  learnerLimit?: number;
  tenantId?: string;
  /** Explicit tenant list to sweep (defaults to all active tenants in `tenants`). */
  tenantIds?: string[];
  /** Optional serving-mode decision override (defaults to `lessonServingDecision()`). */
  decision?: LessonServingDecision;
  /**
   * WS4.8: Optional resolver returning a learner's current IEP/profile context
   * digest. When omitted, reads the learner's effective IEP digest from the DB.
   */
  resolveLearnerContextDigest?: (tx: any, tenantId: string, learnerId: string) => Promise<string | null>;
  /** Optional alert callback for active learners whose ready depth is below `RESERVE_MIN_LESSONS` (3). */
  onLowDepthAlert?: ReserveLowDepthAlertHandler;
}

/**
 * The proactive pass: iterates active tenants and runs EVERY query inside
 * `withTenantContext(db, tenantId, ...)` (FORCE RLS, migration 0458). Expires
 * stale rows, invalidates version / artifact / profile / learner-context-digest
 * (WS4.8) changes without invalidating `authored_only` rows on serving mode,
 * releases abandoned claims, and emits per-learner depth metrics and alerts.
 */
export async function sweepReserveOnce(db: any, opts: SweepOptions = {}): Promise<SweepStats> {
  const decision = opts.decision ?? lessonServingDecision();
  const tenantList = await listActiveTenantIds(db, { tenantId: opts.tenantId, tenantIds: opts.tenantIds });

  let expired = 0;
  const invalidated: Record<string, number> = {};
  let released = 0;
  let tenantsSwept = 0;

  const add = (counts: Record<string, number>) => {
    for (const [k, v] of Object.entries(counts)) invalidated[k] = (invalidated[k] ?? 0) + v;
  };

  for (const tenantId of tenantList) {
    await withReserveTenantContext(db, tenantId, async (tx) => {
      tenantsSwept += 1;
      const tenant = sql`AND r.tenant_id = ${tenantId}::uuid`;

      expired += rowsOf(
        await tx.execute(sql`UPDATE lesson_reserve_items r SET state = 'expired' WHERE r.state = 'ready' AND r.expires_at <= now() ${tenant} RETURNING r.id`),
      ).length;
      add(await invalidateUnreviewedShellRows(tx, tenantId));

      const invalidate = async (reason: ReserveInvalidationReason, where: ReturnType<typeof sql>) => {
        const rows = rowsOf(
          await tx.execute(sql`UPDATE lesson_reserve_items r SET state = 'invalidated', invalidated_at = now(), invalidated_reason = ${reason}
                                WHERE r.state = 'ready' ${tenant} AND ${where} RETURNING ${reason}::text AS reason`),
        );
        add(countReasons(rows));
      };

      // WS6.1: Every active serving mode (`llm_required`, `llm_test_bridge`,
      // `authored_only`, `llm_preferred`) keeps and uses its reserve; `paused`
      // retains ready rows for when serving resumes. Never invalidate on
      // `serving_mode_changed` in `authored_only` mode. The bridge claims the
      // reserve when a fresh generation fails (Phase A: before the typed 503),
      // so sweeping it away under llm_test_bridge would leave a bridge learner
      // with nothing generated ahead.
      const keepReserveInMode =
        decision.state === "llm_required" ||
        decision.state === "llm_test_bridge" ||
        decision.state === "authored_only" ||
        decision.state === "llm_preferred" ||
        decision.state === "paused";
      if (!keepReserveInMode) {
        await invalidate("serving_mode_changed", sql`true`);
      } else if (decision.state !== "paused" && studioServingRefusal(decision, process.env, { tenantId })) {
        // STU-03: studio rows are useless where the studio cannot serve this tenant (authored_only, or a non-bridge
        // tenant under llm_test_bridge); shell rows stay.
        await invalidate("serving_mode_changed", sql`r.format = 'lesson_studio_v1'`);
      }

      // The current V1 and V2 prompt versions are both live (separate experience versions).
      await invalidate(
        "prompt_version_changed",
        sql`r.format = 'lesson_shell' AND r.prompt_version NOT IN (${LESSON_PROMPT_VERSION}, ${LESSON_PROMPT_VERSION_V2})`,
      );
      await invalidate("model_policy_changed", sql`r.format = 'lesson_shell' AND r.model_policy_version <> ${MODEL_POLICY_VERSION}`);
      await invalidate("rubric_changed", sql`r.format = 'lesson_shell' AND r.rubric_version <> ${SHELL_RESERVE_RUBRIC_VERSION}`);
      await invalidate("safety_policy_changed", sql`r.safety_policy_version <> ${reserveSafetyPolicyVersion()}`);
      await invalidate(
        "content_review_revoked",
        sql`r.format = 'lesson_shell' AND EXISTS (SELECT 1 FROM generated_lesson_scripts g WHERE g.id::text = r.generation_id AND (g.retired_at IS NOT NULL OR g.status <> 'reserve'))`,
      );
      // Studio rows whose assignment was withdrawn, re-approved or already given its own generation.
      await invalidate(
        "plan_changed",
        sql`r.format = 'lesson_studio_v1' AND NOT EXISTS (
              SELECT 1 FROM lesson_studio_assignments a
               WHERE a.id::text = r.metering ->> 'assignmentRowId' AND a.status = 'active'
                 AND a.authorized_generation_id IS NULL
                 AND (a.rubric ->> 'id') || '@' || (a.rubric ->> 'version') = r.rubric_version)`,
      );

      // Profile revision & WS4.8 learner context digest checks, per learner (bounded).
      const learnersWithRows = rowsOf(
        await tx.execute(sql`SELECT DISTINCT r.tenant_id, r.learner_id FROM lesson_reserve_items r WHERE r.state = 'ready' ${tenant} LIMIT ${opts.learnerLimit ?? 200}`),
      );
      for (const row of learnersWithRows) {
        const learnerId = String(row.learner_id);
        const current = await currentReserveProfileRevision(tx, tenantId, learnerId);
        await invalidate(
          "profile_revision_changed",
          sql`r.tenant_id = ${tenantId}::uuid AND r.learner_id = ${learnerId}::uuid AND r.profile_revision <> ${current}`,
        );

        // WS4.8: Invalidate any ready row whose learner_context_digest differs
        // from the learner's current IEP/profile context digest.
        if (opts.resolveLearnerContextDigest) {
          const currentDigest = await opts.resolveLearnerContextDigest(tx, tenantId, learnerId);
          if (currentDigest !== null) {
            await invalidate(
              "learner_context_digest_changed",
              sql`r.tenant_id = ${tenantId}::uuid AND r.learner_id = ${learnerId}::uuid AND r.learner_context_digest IS DISTINCT FROM ${currentDigest}`,
            );
          } else {
            await invalidate(
              "learner_context_digest_changed",
              sql`r.tenant_id = ${tenantId}::uuid AND r.learner_id = ${learnerId}::uuid AND r.learner_context_digest IS NOT NULL`,
            );
          }
        } else {
          const currentDigest = await currentLearnerContextDigest(tx, tenantId, learnerId);
          if (currentDigest !== null) {
            await invalidate(
              "learner_context_digest_changed",
              sql`r.tenant_id = ${tenantId}::uuid AND r.learner_id = ${learnerId}::uuid AND (r.learner_context_digest IS NULL OR (r.learner_context_digest LIKE 'ctxv1:%' AND r.learner_context_digest <> ${currentDigest}))`,
            );
          }
        }
      }

      const releaseCut = new Date(Date.now() - RESERVE_ABANDONED_CLAIM_MS);
      released += rowsOf(
        await tx.execute(sql`UPDATE lesson_reserve_items r SET state = 'ready', claimed_at = NULL, claim_request_key = NULL
                              WHERE r.state = 'claimed' AND r.claimed_session_id IS NULL AND r.claimed_at < ${releaseCut.toISOString()}::timestamptz ${tenant} RETURNING r.id`),
      ).length;
    });
  }

  const metrics = await emitReserveDepthMetrics(db, {
    tenantIds: tenantList,
    onLowDepthAlert: opts.onLowDepthAlert,
  });
  return { expired, invalidated, released, tenantsSwept, lowDepthAlerts: metrics.alerts };
}

/** Invalidate a learner's ready rows for a tutor (withdrawn from the subject). */
export async function invalidateLearnerTutor(db: any, input: { tenantId: string; learnerId: string; tutorSlug: string; reason: ReserveInvalidationReason }): Promise<number> {
  return withReserveTenantContext(db, input.tenantId, async (tx) => {
    const rows = rowsOf(
      await tx.execute(sql`UPDATE lesson_reserve_items r SET state = 'invalidated', invalidated_at = now(), invalidated_reason = ${input.reason}
                            WHERE r.state = 'ready' AND r.tenant_id = ${input.tenantId}::uuid AND r.learner_id = ${input.learnerId}::uuid
                              AND r.tutor_slug = ${input.tutorSlug} RETURNING ${input.reason}::text AS reason`),
    );
    countReasons(rows);
    return rows.length;
  });
}

export interface ReserveHealthRow {
  subject: string;
  readyItems: number;
  pairs: number;
  pairsBelowFloor: number;
  /**
   * The lowest ready depth of any one learner/tutor pair in this subject. The
   * sum (`readyItems`) hides a learner at 0 behind others at 5; this does not,
   * and it carries no learner id.
   */
  minReadyLessons: number;
}

export interface EmitReserveDepthMetricsOptions {
  tenantId?: string;
  tenantIds?: string[];
  /** Optional explicit active learner/subject pairs so 0-depth learners are alerted too. */
  activePairs?: Array<{ tenantId: string; learnerId: string; tutorSlug: string; subject: string }>;
  onLowDepthAlert?: ReserveLowDepthAlertHandler;
}

export interface EmitReserveDepthMetricsResult {
  observed: LearnerSubjectReserveDepth[];
  alerts: ReserveLowDepthAlert[];
  subjects: ReserveHealthRow[];
}

/**
 * WS6.6: Emit per-learner/subject reserve depth metrics across tenants (each
 * queried inside `withTenantContext`), update the `lesson_reserve_depth` gauge,
 * and trigger `reserve_depth_below_minimum` alerts whenever any active learner's
 * ready lesson depth drops below `RESERVE_MIN_LESSONS` (3).
 */
export async function emitReserveDepthMetrics(
  db: any,
  opts: EmitReserveDepthMetricsOptions = {},
): Promise<EmitReserveDepthMetricsResult> {
  const tenantList = await listActiveTenantIds(db, { tenantId: opts.tenantId, tenantIds: opts.tenantIds });
  const observedMap = new Map<string, LearnerSubjectReserveDepth>();
  const pairKey = (tenantId: string, learnerId: string, tutorSlug: string, subject: string) =>
    `${tenantId}::${learnerId}::${tutorSlug}::${subject}`;

  for (const pair of opts.activePairs ?? []) {
    const key = pairKey(pair.tenantId, pair.learnerId, pair.tutorSlug, pair.subject);
    observedMap.set(key, {
      tenantId: pair.tenantId,
      learnerId: pair.learnerId,
      tutorSlug: pair.tutorSlug,
      subject: pair.subject,
      readyLessons: 0,
      targetLessons: RESERVE_TARGET_LESSONS,
      minLessons: RESERVE_MIN_LESSONS,
      belowMinimum: true,
    });
  }

  for (const tenantId of tenantList) {
    await withReserveTenantContext(db, tenantId, async (tx) => {
      const res = await tx.execute(sql`
        SELECT tenant_id, learner_id, tutor_slug, subject,
               count(*) FILTER (WHERE state = 'ready' AND expires_at > now())::int AS ready_lessons
          FROM lesson_reserve_items
         WHERE tenant_id = ${tenantId}::uuid
         GROUP BY tenant_id, learner_id, tutor_slug, subject`);
      for (const r of rowsOf(res)) {
        const readyLessons = Number(r.ready_lessons ?? r.lessons ?? r.days ?? 0);
        const rec: LearnerSubjectReserveDepth = {
          tenantId: String(r.tenant_id ?? tenantId),
          learnerId: String(r.learner_id),
          tutorSlug: String(r.tutor_slug),
          subject: String(r.subject),
          readyLessons,
          targetLessons: RESERVE_TARGET_LESSONS,
          minLessons: RESERVE_MIN_LESSONS,
          belowMinimum: readyLessons < RESERVE_MIN_LESSONS,
        };
        observedMap.set(pairKey(rec.tenantId, rec.learnerId, rec.tutorSlug, rec.subject), rec);
      }
    });
  }

  const observed = [...observedMap.values()];
  const subjectAgg = new Map<string, ReserveHealthRow>();
  const alerts: ReserveLowDepthAlert[] = [];
  const observedAt = new Date().toISOString();

  for (const rec of observed) {
    const existing = subjectAgg.get(rec.subject) ?? {
      subject: rec.subject,
      readyItems: 0,
      pairs: 0,
      pairsBelowFloor: 0,
      minReadyLessons: rec.readyLessons,
    };
    existing.readyItems += rec.readyLessons;
    existing.minReadyLessons = Math.min(existing.minReadyLessons, rec.readyLessons);
    existing.pairs += 1;
    if (rec.belowMinimum) {
      existing.pairsBelowFloor += 1;
      const alert: ReserveLowDepthAlert = {
        event: "reserve_depth_below_minimum",
        tenantId: rec.tenantId,
        learnerId: rec.learnerId,
        tutorSlug: rec.tutorSlug,
        subject: rec.subject,
        readyLessons: rec.readyLessons,
        minLessons: RESERVE_MIN_LESSONS,
        targetLessons: RESERVE_TARGET_LESSONS,
        observedAt,
      };
      alerts.push(alert);
      notifyLowDepthAlert(alert, opts.onLowDepthAlert);
    }
    subjectAgg.set(rec.subject, existing);
  }

  const subjects = [...subjectAgg.values()].sort((a, b) => a.subject.localeCompare(b.subject));
  lessonReserveDepth.reset();
  for (const row of subjects) {
    lessonReserveDepth.set(row.readyItems, { subject: row.subject, measure: "ready_lessons" });
    lessonReserveDepth.set(row.readyItems, { subject: row.subject, measure: "ready_days" });
    lessonReserveDepth.set(row.pairsBelowFloor, { subject: row.subject, measure: "pairs_below_floor" });
    lessonReserveDepth.set(row.minReadyLessons, { subject: row.subject, measure: "min_ready_lessons" });
  }
  return { observed, alerts, subjects };
}

/** Platform-admin health: depth per subject, aggregated (no learner ids). Also sets the depth gauge. */
export async function measureReserveDepth(db: any, opts: { tenantId?: string; tenantIds?: string[] } = {}): Promise<ReserveHealthRow[]> {
  const { subjects } = await emitReserveDepthMetrics(db, opts);
  return subjects;
}

/** Active learner/tutor pairs for the nightly pass: a lesson in the last 14 days, or a reserve row. Bounded. */
export async function activeReservePairs(db: any, opts: { limit?: number; tenantId?: string; tenantIds?: string[] } = {}): Promise<Array<{ tenantId: string; learnerId: string; tutorSku: string | null; tutorSlug: string | null }>> {
  const since = new Date(Date.now() - 14 * 864e5);
  const limit = opts.limit ?? 200;
  const tenantList = await listActiveTenantIds(db, { tenantId: opts.tenantId, tenantIds: opts.tenantIds });
  const out: Array<{ tenantId: string; learnerId: string; tutorSku: string | null; tutorSlug: string | null }> = [];

  for (const tenantId of tenantList) {
    if (out.length >= limit) break;
    const remaining = limit - out.length;
    await withReserveTenantContext(db, tenantId, async (tx) => {
      const res = await tx.execute(sql`
        SELECT tenant_id, learner_id, tutor_slug FROM (
          SELECT DISTINCT s.tenant_id, s.learner_id, s.session_data -> 'lessonShell' ->> 'tutorSlug' AS tutor_slug
            FROM lesson_sessions s
           WHERE s.started_at >= ${since.toISOString()}::timestamptz AND s.content_type = 'LESSON'
             AND s.session_data -> 'lessonShell' ->> 'tutorSlug' IS NOT NULL
             AND s.tenant_id = ${tenantId}::uuid
          UNION
          SELECT DISTINCT r.tenant_id, r.learner_id, r.tutor_slug FROM lesson_reserve_items r
           WHERE r.format = 'lesson_shell' AND r.created_at >= ${since.toISOString()}::timestamptz
             AND r.tenant_id = ${tenantId}::uuid
        ) p ORDER BY tenant_id, learner_id LIMIT ${remaining}`);
      for (const r of rowsOf(res)) {
        out.push({
          tenantId: String(r.tenant_id),
          learnerId: String(r.learner_id),
          tutorSku: null,
          tutorSlug: r.tutor_slug ? String(r.tutor_slug) : null,
        });
      }
    });
  }
  return out;
}

/** Expired/claimed bookkeeping for tests and the admin view: ready rows by learner/tutor. */
export async function readyReserveCount(db: any, input: { tenantId: string; learnerId: string; tutorSlug?: string }): Promise<number> {
  return withReserveTenantContext(db, input.tenantId, async (tx) => {
    const rows = await tx
      .select({ id: lessonReserveItems.id })
      .from(lessonReserveItems)
      .where(
        and(
          eq(lessonReserveItems.tenantId, input.tenantId),
          eq(lessonReserveItems.learnerId, input.learnerId),
          eq(lessonReserveItems.state, "ready"),
          input.tutorSlug ? eq(lessonReserveItems.tutorSlug, input.tutorSlug) : undefined,
        ),
      );
    return rows.length;
  });
}


/* ---------------------------------- Wire ---------------------------------- */

/**
 * The reserve provenance a stored session carries on its replays and
 * resumes: `{ serveState: "reserve", servingReceipt }` when the session was
 * served from the reserve, nothing otherwise.
 */
export function reserveWireOf(qualityGateResult: unknown): {
  serveState?: "reserve";
  servingReceipt?: { origin: "reserve_generation"; reserveItemId?: string; generationId?: string; contentHash?: string; contentGeneratedAt?: string };
} {
  const receipt = (qualityGateResult as { servingReceipt?: Partial<LessonServingReceipt> } | null)?.servingReceipt;
  if (!receipt || receipt.origin !== "reserve_generation") return {};
  return {
    serveState: "reserve",
    servingReceipt: {
      origin: "reserve_generation",
      ...(receipt.reserveItemId ? { reserveItemId: receipt.reserveItemId } : {}),
      ...(receipt.generationId ? { generationId: receipt.generationId } : {}),
      ...(receipt.contentHash ? { contentHash: receipt.contentHash } : {}),
      ...(receipt.contentGeneratedAt ? { contentGeneratedAt: receipt.contentGeneratedAt } : {}),
    },
  };
}
