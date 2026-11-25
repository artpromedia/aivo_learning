/**
 * The generated-lesson reserve (owner-approved design; generated lessons only).
 *
 * Goal: a child is never kept waiting when a fresh generation fails. Each
 * learner keeps two to three SCHOOL DAYS of generated lessons ready per
 * subject (tutor), and prepare serves one when a fresh lesson cannot be
 * produced in time.
 *
 *   Store    `lesson_reserve_items` (migration 0453). One row = one prepared
 *            lesson for one planned school day.
 *   Fill     the SAME generator, gates and answer isolation as a fresh serve
 *            (`resolveLeveledTemplate` over the route's own generation cell,
 *            for the learner's current profile revision), stored through
 *            `reserveScriptStore` (a generated_lesson_scripts row with status
 *            'reserve', never selected by the serving lookup) and copied into
 *            the reserve row. A failed gate stores nothing. Target 3 school
 *            days from the Today planner's calendar (weekends, family rest /
 *            offline days and the effective school breaks skipped); refill
 *            when fewer than 2 are ready. Triggers: after every claim and
 *            every generated serve (async, never blocking the request), a
 *            nightly pass per active learner, and an internal route for
 *            enrollment and the first fill after discovery release (plus the
 *            hub's lazy first fill). Never for a learner under the discovery
 *            hold, never while lessons are paused, never outside llm_required.
 *   Claim    on a fresh failure or a missed deadline (LESSON_FRESH_DEADLINE_MS,
 *            default 8000): `UPDATE … WHERE state = 'ready' … RETURNING` over
 *            the oldest matching row, `FOR UPDATE SKIP LOCKED` (one winner),
 *            matched on objective, grade target, rubric version, profile
 *            revision, the prompt / model-policy / safety-policy versions and
 *            the exact grounding key of the current cell. The claimed session
 *            is bound in the session-create transaction; a retry with the same
 *            Idempotency-Key joins the same claim and the same session.
 *   Invalidate rows that no longer match are invalidated with a typed reason
 *            and never served: at claim time (the match predicates, plus a
 *            proactive pass over the learner's mismatching rows) and by the
 *            sweep (expiry, version and mode changes, retired artifacts,
 *            profile changes, withdrawn subjects, abandoned claims).
 *
 * Metering: ai-svc meters a generation at the call by `brain_context`. A
 * reserve generation is sent with the tenant (the tenant's generation budget
 * applies exactly as for a fresh serve) and WITHOUT the learner id, so it is
 * recorded as platform cost; the learner is charged at claim (the row's
 * `metering` moves to `{ attribution: "learner" }` and the claim is audited
 * as LESSON_RESERVE_CLAIMED).
 *
 * Nothing here logs lesson text, a learner context, a goal statement or a
 * learner identifier in a metric label.
 */
import { and, eq, sql } from "drizzle-orm";
import {
  brainStates,
  breakCovering,
  lessonReserveItems,
  lessonSessions,
  lookupGoverningProfile,
  plusDaysIso,
  resolveEffectiveCalendar,
  resolveLearnerCalendar,
  todayInTimezone,
  type LessonReserveFormat,
} from "@aivo/db";
import type { LessonTemplate } from "@aivo/lesson-shell";
import { generateLessonContent } from "./content-generator.js";
import { GROUNDING_GATES_VERSION } from "./grounding-gates.js";
import {
  reserveScriptStore,
  resolveLeveledTemplate,
  scriptGroundingKey,
  validateGeneratedTemplate,
  type LeveledCell,
  type LessonServingReceipt,
} from "./lesson-script-generator.js";
import { LESSON_PROMPT_VERSION, LESSON_SCHEMA_VERSION, MODEL_POLICY_VERSION } from "./lesson-script-versions.js";
import { lessonServingDecision } from "./lesson-script-mode.js";
import { readDiscoveryRelease } from "./discovery-release.js";
import { learningRouteLog } from "../lib/route-log.js";
import { lessonReserveDepth, recordReserveFill, recordReserveInvalidated } from "../lib/metrics.js";

/* --------------------------------- Config --------------------------------- */

export const RESERVE_TARGET_DAYS = 3;
export const RESERVE_MIN_DAYS = 2;
/** A row expires this many days after the school day it was prepared for. */
export const RESERVE_EXPIRY_DAYS = 7;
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
] as const;
export type ReserveInvalidationReason = (typeof RESERVE_INVALIDATION_REASONS)[number];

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
}): string {
  if (input.approvedRevisionId) return `rev:${input.approvedRevisionId}`;
  if (input.brain?.learningProfileRevisionId) return `rev:${input.brain.learningProfileRevisionId}`;
  if (input.brain?.id) return `brain:${input.brain.id}:v${input.brain.version ?? 0}`;
  return "none";
}

/** The same revision, read fresh (the hub, the sweep). */
export async function currentReserveProfileRevision(db: any, tenantId: string, learnerId: string): Promise<string> {
  let approvedRevisionId: string | null = null;
  try {
    const lookup = await lookupGoverningProfile(db, { tenantId, learnerId });
    if (lookup.status === "approved") approvedRevisionId = lookup.revision.id;
  } catch {
    approvedRevisionId = null;
  }
  const [brain] = await db
    .select({ id: brainStates.id, version: brainStates.version, learningProfileRevisionId: brainStates.learningProfileRevisionId })
    .from(brainStates)
    .where(eq(brainStates.learnerId, learnerId))
    .orderBy(sql`${brainStates.version} desc`)
    .limit(1);
  return reserveProfileRevision({ approvedRevisionId, brain });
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
  promptVersion: string;
  modelPolicyVersion: string;
  safetyPolicyVersion: string;
  /** The current cell's grounding key (lesson shell) or the runtime scope (studio). */
  groundingKey: string;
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
  return sql`r.tenant_id = ${m.tenantId}::uuid AND r.learner_id = ${m.learnerId}::uuid AND r.tutor_slug = ${m.tutorSlug}
    AND r.format = ${m.format} AND r.objective_id = ${m.objectiveId} AND r.grade_target = ${m.gradeTarget}
    AND r.rubric_version = ${m.rubricVersion} AND r.profile_revision = ${m.profileRevision}
    AND r.prompt_version = ${m.promptVersion} AND r.model_policy_version = ${m.modelPolicyVersion}
    AND r.safety_policy_version = ${m.safetyPolicyVersion} AND r.grounding_key = ${m.groundingKey}
    AND r.expires_at > now()
    AND (r.format <> 'lesson_shell' OR NOT EXISTS (
      SELECT 1 FROM generated_lesson_scripts g
       WHERE g.id::text = r.generation_id AND (g.retired_at IS NOT NULL OR g.status <> 'reserve')))`;
}

/**
 * Invalidate this learner's READY rows for the tutor and format whose
 * coordinates no longer match the current plan and profile (the claim-time
 * sweep "where events exist": prepare has just computed the current cell).
 * Each row gets the first reason that applies. Returns the count by reason.
 */
export async function invalidateMismatched(db: any, m: ReserveMatch): Promise<Record<string, number>> {
  const res = await db.execute(sql`
    UPDATE lesson_reserve_items r SET state = 'invalidated', invalidated_at = now(),
      invalidated_reason = CASE
        WHEN r.profile_revision <> ${m.profileRevision} THEN 'profile_revision_changed'
        WHEN r.grade_target <> ${m.gradeTarget} THEN 'grade_target_changed'
        WHEN r.rubric_version <> ${m.rubricVersion} THEN 'rubric_changed'
        WHEN r.prompt_version <> ${m.promptVersion} THEN 'prompt_version_changed'
        WHEN r.model_policy_version <> ${m.modelPolicyVersion} THEN 'model_policy_changed'
        WHEN r.safety_policy_version <> ${m.safetyPolicyVersion} THEN 'safety_policy_changed'
        ELSE 'plan_changed' END
     WHERE r.tenant_id = ${m.tenantId}::uuid AND r.learner_id = ${m.learnerId}::uuid
       AND r.tutor_slug = ${m.tutorSlug} AND r.format = ${m.format} AND r.state = 'ready'
       AND (r.profile_revision <> ${m.profileRevision} OR r.grade_target <> ${m.gradeTarget}
         OR r.rubric_version <> ${m.rubricVersion} OR r.prompt_version <> ${m.promptVersion}
         OR r.model_policy_version <> ${m.modelPolicyVersion} OR r.safety_policy_version <> ${m.safetyPolicyVersion}
         OR r.objective_id <> ${m.objectiveId} OR r.grounding_key <> ${m.groundingKey})
     RETURNING r.invalidated_reason AS reason`);
  return countReasons(rowsOf(res));
}

function countReasons(rows: Array<Record<string, any>>): Record<string, number> {
  const counts: Record<string, number> = {};
  for (const row of rows) counts[String(row.reason)] = (counts[String(row.reason)] ?? 0) + 1;
  for (const [reason, n] of Object.entries(counts)) {
    recordReserveInvalidated(reason, n);
    learningRouteLog.logger.info({ event: "lesson_reserve_invalidated", reason, count: n }, "reserve lessons invalidated");
  }
  return counts;
}

/** The row a same-key retry already claimed, when there is one. */
async function claimedForRequest(db: any, m: Pick<ReserveMatch, "tenantId" | "learnerId" | "tutorSlug" | "format">, requestKey: string): Promise<ReserveItem | null> {
  const res = await db.execute(sql`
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
  /** Re-checks the claimed artifact (schema / compile) before it is served; false invalidates it and claims the next. */
  accept?: (item: ReserveItem) => boolean | Promise<boolean>;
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
  const requestKey = opts.requestKey ?? null;
  if (requestKey) {
    const joined = await claimedForRequest(db, m, requestKey);
    if (joined) return { item: joined, joined: true };
  }
  await invalidateMismatched(db, m);
  for (let attempt = 0; attempt < 4; attempt += 1) {
    let rows: Array<Record<string, any>>;
    try {
      rows = rowsOf(
        await db.execute(sql`
          UPDATE lesson_reserve_items SET state = 'claimed', claimed_at = now(), claim_request_key = ${requestKey}
           WHERE id = (
             SELECT r.id FROM lesson_reserve_items r
              WHERE r.state = 'ready' AND ${matchPredicate(m)}
              ORDER BY r.plan_day ASC, r.created_at ASC
              LIMIT 1
              FOR UPDATE SKIP LOCKED)
             AND state = 'ready'
           RETURNING *`),
      );
    } catch (err) {
      // 23505: a concurrent request with the same Idempotency-Key claimed first.
      if (requestKey && String((err as { code?: unknown })?.code ?? (err as { cause?: { code?: unknown } })?.cause?.code) === "23505") {
        const joined = await claimedForRequest(db, m, requestKey);
        if (joined) return { item: joined, joined: true };
      }
      throw err;
    }
    const row = rows[0];
    if (!row) return null;
    const item = itemOf(row);
    if (!opts.accept || (await opts.accept(item))) return { item, joined: false };
    // The stored artifact no longer passes the current checks: never served.
    await db.execute(sql`
      UPDATE lesson_reserve_items SET state = 'invalidated', invalidated_at = now(), invalidated_reason = 'rubric_changed',
             claim_request_key = NULL, claimed_at = NULL
       WHERE id = ${item.id}::uuid`);
    countReasons([{ reason: "rubric_changed" }]);
  }
  return null;
}

/**
 * In the session-create transaction: bind the claimed session and move the
 * generation cost to the learner. False when another request with the same
 * Idempotency-Key already bound its session (the caller replays that one).
 */
export async function bindReserveSession(tx: any, itemId: string, sessionId: string): Promise<boolean> {
  const rows = rowsOf(
    await tx.execute(sql`
      UPDATE lesson_reserve_items
         SET claimed_session_id = ${sessionId}::uuid,
             metering = metering || jsonb_build_object('attribution', 'learner', 'chargedAt', now())
       WHERE id = ${itemId}::uuid AND state = 'claimed' AND claimed_session_id IS NULL
       RETURNING id`),
  );
  return rows.length === 1;
}

/** The session a claimed row is bound to (a joined retry replays it). */
export async function boundReserveSession(db: any, itemId: string): Promise<string | null> {
  const [row] = await db.select({ s: lessonReserveItems.claimedSessionId }).from(lessonReserveItems).where(eq(lessonReserveItems.id, itemId)).limit(1);
  return row?.s ?? null;
}

/** Put a claim with no session back (the request ended before its session committed). */
export async function releaseReserveClaim(db: any, itemId: string): Promise<void> {
  await db.execute(sql`
    UPDATE lesson_reserve_items SET state = 'ready', claimed_at = NULL, claim_request_key = NULL
     WHERE id = ${itemId}::uuid AND state = 'claimed' AND claimed_session_id IS NULL`);
}

/* ----------------------------- Shell serving ------------------------------ */

export interface ShellReserveContext {
  tenantId: string;
  learnerId: string;
  tutorSlug: string;
  profileRevision: string;
  cell: LeveledCell;
}

export function shellReserveMatch(ctx: ShellReserveContext): ReserveMatch {
  return {
    tenantId: ctx.tenantId,
    learnerId: ctx.learnerId,
    tutorSlug: ctx.tutorSlug,
    format: "lesson_shell",
    objectiveId: ctx.cell.skillCode,
    gradeTarget: ctx.cell.gradeTarget,
    rubricVersion: SHELL_RESERVE_RUBRIC_VERSION,
    profileRevision: ctx.profileRevision,
    promptVersion: LESSON_PROMPT_VERSION,
    modelPolicyVersion: MODEL_POLICY_VERSION,
    safetyPolicyVersion: reserveSafetyPolicyVersion(),
    groundingKey: scriptGroundingKey(ctx.cell),
  };
}

export interface ClaimedShellReserve {
  item: ReserveItem;
  template: LessonTemplate;
  joined: boolean;
  /** The serving receipt the session stores (origin reserve_generation). */
  servingReceipt: LessonServingReceipt;
}

/** Claim a reserve lesson for the current cell, re-validated against it exactly as a cache read is. */
export async function claimShellReserve(db: any, ctx: ShellReserveContext, opts: { requestKey?: string | null } = {}): Promise<ClaimedShellReserve | null> {
  let template: LessonTemplate | null = null;
  const claimed = await claimReserveItem(db, shellReserveMatch(ctx), {
    requestKey: opts.requestKey ?? null,
    accept: (item) => {
      template = validateGeneratedTemplate(item.script, ctx.cell);
      return template !== null;
    },
  });
  if (!claimed) return null;
  if (claimed.joined) template = validateGeneratedTemplate(claimed.item.script, ctx.cell);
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

export type ReserveFillTrigger = "claim" | "fresh_serve" | "nightly" | "enrollment" | "discovery_release" | "hub_first_fill";

export interface ShellFillInput extends ShellReserveContext {
  subject: string;
  trigger: ReserveFillTrigger;
  now?: Date;
}

export interface FillResult {
  filled: number;
  refused: number;
  depth: number;
  skipped?: "not_llm_required" | "discovery_hold" | "at_target" | "above_floor" | "no_school_days" | "busy";
}

/** ai-svc meters by brain_context: a reserve generation carries the tenant (its budget applies) and no learner (platform cost until claimed). */
function platformCostGenerate(params: Parameters<typeof generateLessonContent>[0]) {
  const { learner_id: _learner, ...rest } = (params.brainContext ?? {}) as Record<string, unknown>;
  return generateLessonContent({ ...params, brainContext: { ...rest, cost_attribution: "lesson_reserve" } });
}

async function readyRows(db: any, m: ReserveMatch): Promise<ReserveItem[]> {
  const res = await db.execute(sql`SELECT * FROM lesson_reserve_items r WHERE r.state = 'ready' AND ${matchPredicate(m)} ORDER BY r.plan_day, r.created_at`);
  return rowsOf(res).map(itemOf);
}

const inflight = new Set<string>();

/**
 * Fill this learner's reserve for one tutor up to three school days, with
 * the cell prepare just planned (the same generator, gates and answer
 * isolation as a fresh serve). Refill-type triggers (a claim, a serve) act
 * only below the two-day floor. Bounded: at most RESERVE_TARGET_DAYS
 * generations per call, one fill per learner/tutor at a time in-process.
 */
export async function fillShellReserve(db: any, input: ShellFillInput, deps: { generate?: typeof generateLessonContent } = {}): Promise<FillResult> {
  const decision = lessonServingDecision();
  if (decision.state !== "llm_required") return { filled: 0, refused: 0, depth: 0, skipped: "not_llm_required" };
  try {
    const release = await readDiscoveryRelease(db, input.tenantId, input.learnerId);
    if (release.managed && !release.active_revision_id) return { filled: 0, refused: 0, depth: 0, skipped: "discovery_hold" };
  } catch {
    return { filled: 0, refused: 0, depth: 0, skipped: "discovery_hold" };
  }
  const key = `${input.tenantId}:${input.learnerId}:${input.tutorSlug}`;
  if (inflight.has(key)) return { filled: 0, refused: 0, depth: 0, skipped: "busy" };
  inflight.add(key);
  try {
    const m = shellReserveMatch(input);
    await invalidateMismatched(db, m);
    const ready = await readyRows(db, m);
    const refillOnly = input.trigger === "claim" || input.trigger === "fresh_serve" || input.trigger === "hub_first_fill";
    if (ready.length >= RESERVE_TARGET_DAYS) return { filled: 0, refused: 0, depth: ready.length, skipped: "at_target" };
    if (refillOnly && ready.length >= RESERVE_MIN_DAYS) return { filled: 0, refused: 0, depth: ready.length, skipped: "above_floor" };
    const taken = new Set(ready.map((r) => r.planDay));
    const days = (await upcomingSchoolDays(db, input.learnerId, RESERVE_TARGET_DAYS * 3, input.now)).filter((d) => !taken.has(d));
    const need = RESERVE_TARGET_DAYS - ready.length;
    const planDays = days.slice(0, need);
    if (planDays.length === 0) return { filled: 0, refused: 0, depth: ready.length, skipped: "no_school_days" };
    let filled = 0;
    let refused = 0;
    const generate = deps.generate ?? platformCostGenerate;
    for (const planDay of planDays) {
      const outcome = await resolveLeveledTemplate(reserveScriptStore(db), input.cell, learningRouteLog.logger, generate);
      if (outcome.outcome !== "generated") {
        // A failed gate (or an unreachable model) stores nothing.
        refused += 1;
        recordReserveFill({ outcome: "gate_refused", trigger: input.trigger, format: "lesson_shell" });
        learningRouteLog.logger.info(
          { event: "lesson_reserve.fill_refused", tutorSlug: input.tutorSlug, trigger: input.trigger, reason: outcome.reason },
          "reserve lesson generation refused by a gate; nothing stored",
        );
        break;
      }
      // Re-check against a concurrent fill (another replica) before storing.
      const depthNow = (await readyRows(db, m)).length;
      if (depthNow >= RESERVE_TARGET_DAYS) break;
      await db.insert(lessonReserveItems).values({
        tenantId: input.tenantId,
        learnerId: input.learnerId,
        tutorSlug: input.tutorSlug,
        subject: input.subject,
        format: "lesson_shell",
        skillCode: input.cell.skillCode,
        objectiveId: m.objectiveId,
        gradeTarget: m.gradeTarget,
        rubricVersion: m.rubricVersion,
        profileRevision: m.profileRevision,
        planDay,
        generationId: outcome.scriptId,
        contentHash: outcome.contentHash,
        promptVersion: m.promptVersion,
        modelPolicyVersion: m.modelPolicyVersion,
        safetyPolicyVersion: m.safetyPolicyVersion,
        groundingKey: m.groundingKey,
        qualityGateResult: {
          ...(outcome.qualityGateResult ?? {}),
          ...(outcome.servingReceipt.generation ? { serving: outcome.servingReceipt.generation } : {}),
        },
        safetyGateResult: outcome.safetyGateResult,
        groundingReceipt: outcome.groundingReceipt as unknown as Record<string, unknown>,
        activityPlan: outcome.activityPlan as unknown as Record<string, unknown>,
        script: outcome.template,
        model: outcome.model,
        metering: { attribution: "platform", trigger: input.trigger },
        expiresAt: new Date(`${plusDaysIso(planDay, RESERVE_EXPIRY_DAYS)}T23:59:59Z`),
      });
      filled += 1;
      recordReserveFill({ outcome: "stored", trigger: input.trigger, format: "lesson_shell" });
    }
    learningRouteLog.logger.info(
      { event: "lesson_reserve.filled", tutorSlug: input.tutorSlug, trigger: input.trigger, filled, refused, depth: ready.length + filled },
      "reserve lessons filled",
    );
    return { filled, refused, depth: ready.length + filled };
  } finally {
    inflight.delete(key);
  }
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
  readyDays: number;
  oldestCreatedAt: string | null;
  nextLessonTitle: string | null;
}

/**
 * Ready, unexpired rows per tutor for one learner, still pinned to the
 * current profile revision and versions (the hub's readiness and the 503's
 * readyTutors). The objective/grounding match is prepare's: the hub cannot
 * plan, so a row for a stale objective is counted until prepare invalidates it.
 */
export async function reserveDepthByTutor(db: any, input: { tenantId: string; learnerId: string; profileRevision: string }): Promise<Map<string, TutorReserveDepth>> {
  const res = await db.execute(sql`
    SELECT tutor_slug, count(DISTINCT plan_day)::int AS days, min(created_at) AS oldest,
           (array_agg(script -> 'lesson' ->> 'title' ORDER BY plan_day, created_at))[1] AS title
      FROM lesson_reserve_items
     WHERE tenant_id = ${input.tenantId}::uuid AND learner_id = ${input.learnerId}::uuid
       AND state = 'ready' AND expires_at > now() AND profile_revision = ${input.profileRevision}
       AND (format <> 'lesson_shell' OR (prompt_version = ${LESSON_PROMPT_VERSION} AND model_policy_version = ${MODEL_POLICY_VERSION}
            AND rubric_version = ${SHELL_RESERVE_RUBRIC_VERSION}))
       AND safety_policy_version = ${reserveSafetyPolicyVersion()}
     GROUP BY tutor_slug`);
  const out = new Map<string, TutorReserveDepth>();
  for (const r of rowsOf(res)) {
    out.set(String(r.tutor_slug), {
      readyDays: Number(r.days ?? 0),
      oldestCreatedAt: r.oldest ? new Date(r.oldest).toISOString() : null,
      nextLessonTitle: typeof r.title === "string" && r.title.trim() ? r.title.slice(0, 200) : null,
    });
  }
  return out;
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
    for (const [slug, d] of [...depth.entries()].sort((a, b) => b[1].readyDays - a[1].readyDays)) {
      if (slug === input.excludeTutorSlug || d.readyDays < 1) continue;
      const subject = input.subjectOf(slug);
      if (subject) out.push({ tutorSlug: slug, subject, nextLessonTitle: d.nextLessonTitle });
      if (out.length >= 3) return out;
    }
    const since = new Date(Date.now() - 30 * 864e5);
    const recent = await db
      .select({ sessionData: lessonSessions.sessionData, startedAt: lessonSessions.startedAt })
      .from(lessonSessions)
      .where(and(eq(lessonSessions.tenantId, input.tenantId), eq(lessonSessions.learnerId, input.learnerId), sql`${lessonSessions.startedAt} >= ${since.toISOString()}::timestamptz`))
      .orderBy(sql`${lessonSessions.startedAt} desc`)
      .limit(40);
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

/* ---------------------------------- Sweep --------------------------------- */

export interface SweepStats {
  expired: number;
  invalidated: Record<string, number>;
  released: number;
}

/**
 * The proactive pass: expire, invalidate on version / mode / artifact /
 * profile changes, release abandoned claims and re-measure the depth gauge.
 * Bounded: the per-learner profile check reads at most `learnerLimit`
 * learners per pass.
 */
export async function sweepReserveOnce(db: any, opts: { learnerLimit?: number; tenantId?: string } = {}): Promise<SweepStats> {
  const tenant = opts.tenantId ? sql`AND r.tenant_id = ${opts.tenantId}::uuid` : sql``;
  const expired = rowsOf(
    await db.execute(sql`UPDATE lesson_reserve_items r SET state = 'expired' WHERE r.state = 'ready' AND r.expires_at <= now() ${tenant} RETURNING r.id`),
  ).length;
  const invalidated: Record<string, number> = {};
  const add = (counts: Record<string, number>) => {
    for (const [k, v] of Object.entries(counts)) invalidated[k] = (invalidated[k] ?? 0) + v;
  };
  const invalidate = async (reason: ReserveInvalidationReason, where: ReturnType<typeof sql>) => {
    const rows = rowsOf(
      await db.execute(sql`UPDATE lesson_reserve_items r SET state = 'invalidated', invalidated_at = now(), invalidated_reason = ${reason}
                            WHERE r.state = 'ready' ${tenant} AND ${where} RETURNING ${reason}::text AS reason`),
    );
    add(countReasons(rows));
  };
  if (lessonServingDecision().state === "llm_required") {
    // nothing: a paused deployment keeps its reserve for when lessons resume
  } else if (lessonServingDecision().state !== "paused") {
    await invalidate("serving_mode_changed", sql`true`);
  }
  await invalidate("prompt_version_changed", sql`r.format = 'lesson_shell' AND r.prompt_version <> ${LESSON_PROMPT_VERSION}`);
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
  // Profile revision changes, per learner (bounded).
  const learnersWithRows = rowsOf(
    await db.execute(sql`SELECT DISTINCT r.tenant_id, r.learner_id FROM lesson_reserve_items r WHERE r.state = 'ready' ${tenant} LIMIT ${opts.learnerLimit ?? 200}`),
  );
  for (const row of learnersWithRows) {
    const current = await currentReserveProfileRevision(db, String(row.tenant_id), String(row.learner_id));
    await invalidate(
      "profile_revision_changed",
      sql`r.tenant_id = ${String(row.tenant_id)}::uuid AND r.learner_id = ${String(row.learner_id)}::uuid AND r.profile_revision <> ${current}`,
    );
  }
  const releaseCut = new Date(Date.now() - RESERVE_ABANDONED_CLAIM_MS);
  const released = rowsOf(
    await db.execute(sql`UPDATE lesson_reserve_items r SET state = 'ready', claimed_at = NULL, claim_request_key = NULL
                          WHERE r.state = 'claimed' AND r.claimed_session_id IS NULL AND r.claimed_at < ${releaseCut.toISOString()}::timestamptz ${tenant} RETURNING r.id`),
  ).length;
  await measureReserveDepth(db);
  return { expired, invalidated, released };
}

/** Invalidate a learner's ready rows for a tutor (withdrawn from the subject). */
export async function invalidateLearnerTutor(db: any, input: { tenantId: string; learnerId: string; tutorSlug: string; reason: ReserveInvalidationReason }): Promise<number> {
  const rows = rowsOf(
    await db.execute(sql`UPDATE lesson_reserve_items r SET state = 'invalidated', invalidated_at = now(), invalidated_reason = ${input.reason}
                          WHERE r.state = 'ready' AND r.tenant_id = ${input.tenantId}::uuid AND r.learner_id = ${input.learnerId}::uuid
                            AND r.tutor_slug = ${input.tutorSlug} RETURNING ${input.reason}::text AS reason`),
  );
  countReasons(rows);
  return rows.length;
}

export interface ReserveHealthRow {
  subject: string;
  readyItems: number;
  pairs: number;
  pairsBelowFloor: number;
}

/** Platform-admin health: depth per subject, aggregated (no learner ids). Also sets the depth gauge. */
export async function measureReserveDepth(db: any): Promise<ReserveHealthRow[]> {
  const res = await db.execute(sql`
    WITH pairs AS (
      SELECT subject, tenant_id, learner_id, tutor_slug, count(DISTINCT plan_day)::int AS days
        FROM lesson_reserve_items WHERE state = 'ready' AND expires_at > now()
       GROUP BY subject, tenant_id, learner_id, tutor_slug)
    SELECT subject, sum(days)::int AS ready_items, count(*)::int AS pairs,
           count(*) FILTER (WHERE days < ${RESERVE_MIN_DAYS})::int AS below_floor
      FROM pairs GROUP BY subject ORDER BY subject`);
  const out = rowsOf(res).map((r) => ({
    subject: String(r.subject),
    readyItems: Number(r.ready_items ?? 0),
    pairs: Number(r.pairs ?? 0),
    pairsBelowFloor: Number(r.below_floor ?? 0),
  }));
  lessonReserveDepth.reset();
  for (const row of out) {
    lessonReserveDepth.set(row.readyItems, { subject: row.subject, measure: "ready_days" });
    lessonReserveDepth.set(row.pairsBelowFloor, { subject: row.subject, measure: "pairs_below_floor" });
  }
  return out;
}

/** Active learner/tutor pairs for the nightly pass: a lesson in the last 14 days, or a reserve row. Bounded. */
export async function activeReservePairs(db: any, opts: { limit?: number; tenantId?: string } = {}): Promise<Array<{ tenantId: string; learnerId: string; tutorSku: string | null; tutorSlug: string | null }>> {
  const since = new Date(Date.now() - 14 * 864e5);
  const tenant = opts.tenantId ? sql`AND s.tenant_id = ${opts.tenantId}::uuid` : sql``;
  const tenantR = opts.tenantId ? sql`AND r.tenant_id = ${opts.tenantId}::uuid` : sql``;
  const res = await db.execute(sql`
    SELECT tenant_id, learner_id, tutor_slug FROM (
      SELECT DISTINCT s.tenant_id, s.learner_id, s.session_data -> 'lessonShell' ->> 'tutorSlug' AS tutor_slug
        FROM lesson_sessions s
       WHERE s.started_at >= ${since.toISOString()}::timestamptz AND s.content_type = 'LESSON' AND s.session_data -> 'lessonShell' ->> 'tutorSlug' IS NOT NULL ${tenant}
      UNION
      SELECT DISTINCT r.tenant_id, r.learner_id, r.tutor_slug FROM lesson_reserve_items r
       WHERE r.format = 'lesson_shell' AND r.created_at >= ${since.toISOString()}::timestamptz ${tenantR}
    ) p ORDER BY tenant_id, learner_id LIMIT ${opts.limit ?? 200}`);
  return rowsOf(res).map((r) => ({ tenantId: String(r.tenant_id), learnerId: String(r.learner_id), tutorSku: null, tutorSlug: r.tutor_slug ? String(r.tutor_slug) : null }));
}

/** Expired/claimed bookkeeping for tests and the admin view: ready rows by learner/tutor. */
export async function readyReserveCount(db: any, input: { tenantId: string; learnerId: string; tutorSlug?: string }): Promise<number> {
  const rows = await db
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
