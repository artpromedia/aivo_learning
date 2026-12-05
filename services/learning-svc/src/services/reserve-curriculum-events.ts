/**
 * CC9 (audit S4), the event side: ready reserve lessons are withdrawn when the
 * class curriculum changes, rather than only when the offline envelope route
 * or the Lesson Shell meets them at serve time.
 *
 * The route (routes/curriculum-event-internal.ts) receives the envelope the
 * curriculum publication outbox sends brain-svc, `{eventType, payload}`:
 *   - `curriculum.assignment.published` and `.scheduled`: lessons of the
 *     subject's tutor planned for a day the new assignment covers (plan_day on
 *     or after effectiveFrom) and written for another version, or for no class
 *     version, are withdrawn;
 *   - `curriculum.assignment.superseded`: lessons written for the old version
 *     and planned after its last day (effectiveTo) are withdrawn;
 *   - `curriculum.assignment.ended`: every lesson written for the version;
 *   - `pacing.plan.rebased` (brain-svc after a pacing refresh): each learner's
 *     lessons are compared with the live unit, as the offline route does.
 * The reason is `curriculum_changed`.
 *
 * Who an assignment covers follows brain-svc's fan-out
 * (`curriculum_event_worker.py`, `resolve_affected_learner_ids`): LEARNER,
 * CLASSROOM (active enrollments), SCHOOL and DISTRICT, inside the event's
 * tenant. Only lesson-shell rows that recorded a pin (`reserveCurriculumPin`)
 * are judged; rows filled before CC9 keep the serve-time rules.
 *
 * Conservative on purpose: a learner covered by another live assignment of the
 * same version, or by a new assignment that a higher-precedence one outranks,
 * can lose lessons that were still right. The filler writes them again. A
 * lesson is never kept because this module could not tell.
 *
 * Not handled here: an assignment with no tenant (platform scope). Its learners
 * span tenants, and the reserve is read under one tenant's row-level security,
 * so the event is acknowledged and the serve-time checks remain the guard.
 */
import { sql } from "drizzle-orm";
import {
  countReserveInvalidations,
  invalidateReserveRows,
  reserveCurriculumPinOf,
  reserveCurriculumStale,
  reserveRowNotYetDue,
  withReserveTenantContext,
} from "./lesson-reserve.js";
import { liveReserveCurriculumPin } from "./reserve-curriculum-check.js";
import { subjectRouting } from "./today-instructional-target.js";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type DbLike = any;

export const CURRICULUM_EVENT_PATH = "/api/learning/internal/curriculum-event";
export const ASSIGNMENT_EVENT_TYPES = [
  "curriculum.assignment.published",
  "curriculum.assignment.scheduled",
  "curriculum.assignment.superseded",
  "curriculum.assignment.ended",
] as const;
export const PACING_REBASED_EVENT = "pacing.plan.rebased";
export const MAX_REBASED_LEARNERS = 500;

type AssignmentEventType = (typeof ASSIGNMENT_EVENT_TYPES)[number];
const SCOPE_TYPES = new Set(["LEARNER", "CLASSROOM", "SCHOOL", "DISTRICT"]);
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

export type ReserveCurriculumEvent =
  | {
      kind: "assignment";
      eventType: AssignmentEventType;
      tenantId: string | null;
      curriculumVersionId: string;
      scopeType: string;
      scopeId: string;
      subject: string;
      effectiveFrom: string | null;
      effectiveTo: string | null;
    }
  | { kind: "rebased"; tenantId: string; learnerIds: string[]; subject: string };

const text = (v: unknown): string => (typeof v === "string" ? v.trim() : "");
const isoDate = (v: unknown): string | null => {
  const s = text(v).slice(0, 10);
  return DATE_RE.test(s) ? s : null;
};

/** Every reason this delivery can never succeed (the route answers 400, the drain dead-letters it). */
export function parseReserveCurriculumEvent(
  eventType: unknown,
  payload: unknown,
): { ok: true; event: ReserveCurriculumEvent } | { ok: false; problems: string[] } {
  const type = text(eventType);
  if (!type) return { ok: false, problems: ["eventType is required"] };
  if (!payload || typeof payload !== "object" || Array.isArray(payload)) return { ok: false, problems: ["payload must be an object"] };
  const p = payload as Record<string, unknown>;
  const problems: string[] = [];
  if (type === PACING_REBASED_EVENT) {
    const tenantId = text(p.tenantId);
    if (!UUID_RE.test(tenantId)) problems.push("payload.tenantId must be a uuid");
    const ids = Array.isArray(p.learnerIds) ? p.learnerIds.map(text) : null;
    if (!ids || ids.length === 0) problems.push("payload.learnerIds must be a non-empty array");
    else if (ids.length > MAX_REBASED_LEARNERS) problems.push(`payload.learnerIds holds at most ${MAX_REBASED_LEARNERS} ids`);
    else if (!ids.every((id) => UUID_RE.test(id))) problems.push("payload.learnerIds must be uuids");
    if (!text(p.subject)) problems.push("payload.subject is required");
    if (problems.length > 0) return { ok: false, problems };
    return { ok: true, event: { kind: "rebased", tenantId, learnerIds: [...new Set(ids!)], subject: text(p.subject) } };
  }
  if (!(ASSIGNMENT_EVENT_TYPES as readonly string[]).includes(type)) return { ok: false, problems: [`unsupported eventType: ${type}`] };
  if (!text(p.assignmentId)) problems.push("payload.assignmentId is required");
  const versionId = text(p.curriculumVersionId);
  if (!UUID_RE.test(versionId)) problems.push("payload.curriculumVersionId must be a uuid");
  const scopeType = text(p.scopeType);
  if (!SCOPE_TYPES.has(scopeType)) problems.push(`payload.scopeType must be one of ${[...SCOPE_TYPES].join(", ")}`);
  if (!text(p.scopeId)) problems.push("payload.scopeId is required");
  if (!text(p.subject)) problems.push("payload.subject is required");
  const tenantId = p.tenantId === null || p.tenantId === undefined ? null : text(p.tenantId);
  if (tenantId !== null && !UUID_RE.test(tenantId)) problems.push("payload.tenantId must be a uuid or null");
  if (problems.length > 0) return { ok: false, problems };
  return {
    ok: true,
    event: {
      kind: "assignment",
      eventType: type as AssignmentEventType,
      tenantId,
      curriculumVersionId: versionId,
      scopeType,
      scopeId: text(p.scopeId),
      subject: text(p.subject),
      effectiveFrom: isoDate(p.effectiveFrom),
      effectiveTo: isoDate(p.effectiveTo),
    },
  };
}

export type ReserveCurriculumEventOutcome =
  | { status: "applied"; invalidated: number; learners: number }
  | { status: "skipped"; reason: "platform_scope" | "unknown_subject" }
  | { status: "unavailable"; invalidated: number; unresolvedLearners: number };

/** SQL: the learners an assignment scope covers inside `tenantId`, mirroring brain-svc's fan-out. */
function scopeLearners(scopeType: string, scopeId: string, tenantId: string) {
  switch (scopeType) {
    case "LEARNER":
      return sql`SELECT l.id FROM learners l WHERE l.id::text = ${scopeId} AND l.tenant_id = ${tenantId}::uuid`;
    case "CLASSROOM":
      return sql`SELECT e.learner_id FROM classroom_enrollments e JOIN learners l ON l.id = e.learner_id
                  WHERE e.classroom_id::text = ${scopeId} AND e.removed_at IS NULL AND l.tenant_id = ${tenantId}::uuid`;
    case "SCHOOL":
      return sql`SELECT l.id FROM learners l WHERE l.school_id::text = ${scopeId} AND l.tenant_id = ${tenantId}::uuid`;
    default:
      return sql`SELECT l.id FROM learners l WHERE l.district_id::text = ${scopeId} AND l.tenant_id = ${tenantId}::uuid`;
  }
}

const PIN_VERSION = sql`r.quality_gate_result #>> '{reserveCurriculumPin,curriculumVersionId}'`;

async function applyAssignmentEvent(db: DbLike, ev: Extract<ReserveCurriculumEvent, { kind: "assignment" }>): Promise<ReserveCurriculumEventOutcome> {
  if (!ev.tenantId) return { status: "skipped", reason: "platform_scope" };
  const tenantId = ev.tenantId;
  let rule;
  if (ev.eventType === "curriculum.assignment.ended") {
    rule = sql`${PIN_VERSION} = ${ev.curriculumVersionId}`;
  } else if (ev.eventType === "curriculum.assignment.superseded") {
    // The old assignment still holds through effectiveTo; only lessons planned after it are stale.
    rule = ev.effectiveTo
      ? sql`${PIN_VERSION} = ${ev.curriculumVersionId} AND r.plan_day > ${ev.effectiveTo}::date`
      : sql`${PIN_VERSION} = ${ev.curriculumVersionId}`;
  } else {
    const routing = subjectRouting(ev.subject);
    if (!routing) return { status: "skipped", reason: "unknown_subject" };
    const fromDay = ev.effectiveFrom ? sql`AND r.plan_day >= ${ev.effectiveFrom}::date` : sql``;
    rule = sql`r.tutor_slug = ${routing.tutorSlug}
               AND coalesce(${PIN_VERSION}, '') <> ${ev.curriculumVersionId}
               ${fromDay}`;
  }
  const rows: Array<{ reason: string; learner_id: string }> = await withReserveTenantContext(db, tenantId, async (tx: DbLike) => {
    const res = await tx.execute(sql`
      UPDATE lesson_reserve_items r
         SET state = 'invalidated', invalidated_at = now(), invalidated_reason = 'curriculum_changed'
       WHERE r.tenant_id = ${tenantId}::uuid
         AND r.state = 'ready'
         AND r.format = 'lesson_shell'
         AND r.quality_gate_result ? 'reserveCurriculumPin'
         AND r.learner_id IN (${scopeLearners(ev.scopeType, ev.scopeId, tenantId)})
         AND ${rule}
       RETURNING 'curriculum_changed'::text AS reason, r.learner_id::text AS learner_id`);
    return Array.isArray(res) ? res : res.rows;
  });
  countReserveInvalidations(rows);
  return { status: "applied", invalidated: rows.length, learners: new Set(rows.map((r) => r.learner_id)).size };
}

async function applyRebasedEvent(
  db: DbLike,
  ev: Extract<ReserveCurriculumEvent, { kind: "rebased" }>,
  opts: { today?: string; correlationId?: string | null },
): Promise<ReserveCurriculumEventOutcome> {
  const routing = subjectRouting(ev.subject);
  if (!routing) return { status: "skipped", reason: "unknown_subject" };
  const today = opts.today ?? new Date().toISOString().slice(0, 10);
  let invalidated = 0;
  let learners = 0;
  let unresolved = 0;
  for (const learnerId of ev.learnerIds) {
    const rows: Array<{ id: string; quality_gate_result: unknown }> = await withReserveTenantContext(db, ev.tenantId, async (tx: DbLike) => {
      const res = await tx.execute(sql`
        SELECT r.id, r.quality_gate_result FROM lesson_reserve_items r
         WHERE r.tenant_id = ${ev.tenantId}::uuid AND r.learner_id = ${learnerId}::uuid
           AND r.tutor_slug = ${routing.tutorSlug} AND r.state = 'ready' AND r.format = 'lesson_shell'
           AND r.quality_gate_result ? 'reserveCurriculumPin'`);
      return Array.isArray(res) ? res : res.rows;
    });
    // A lesson filled ahead for the next unit waits for its day, as on the offline route.
    const judged = rows.filter((row) => !reserveRowNotYetDue(reserveCurriculumPinOf(row.quality_gate_result), today));
    if (judged.length === 0) continue;
    const live = await liveReserveCurriculumPin(db, { tenantId: ev.tenantId, learnerId, tutorSlug: routing.tutorSlug, correlationId: opts.correlationId ?? null });
    if (!live) {
      unresolved += 1;
      continue;
    }
    const stale = judged.filter((row) => reserveCurriculumStale(reserveCurriculumPinOf(row.quality_gate_result), live)).map((row) => row.id);
    const n = await invalidateReserveRows(db, { tenantId: ev.tenantId, learnerId, ids: stale, reason: "curriculum_changed" });
    invalidated += n;
    if (n > 0) learners += 1;
  }
  // The live curriculum could not be read for some learners: the caller retries (invalidation is idempotent).
  if (unresolved > 0) return { status: "unavailable", invalidated, unresolvedLearners: unresolved };
  return { status: "applied", invalidated, learners };
}

export async function applyReserveCurriculumEvent(
  db: DbLike,
  ev: ReserveCurriculumEvent,
  opts: { today?: string; correlationId?: string | null } = {},
): Promise<ReserveCurriculumEventOutcome> {
  return ev.kind === "rebased" ? applyRebasedEvent(db, ev, opts) : applyAssignmentEvent(db, ev);
}
