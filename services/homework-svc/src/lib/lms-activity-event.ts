/**
 * IX04 — the LMS activity event (contract §D), homework-svc producer side.
 *
 * A completed homework-help session enqueues ONE `aivo.lms-activity-event/1`
 * row (eventType `homework.session.completed`) into the transactional outbox
 * IN THE SAME TRANSACTION as the session's completion write, audience
 * `integration-svc`, target `/internal/lms/events`; the homework outbox drain
 * (src/lib/outbox-drain.ts) delivers it. The integration-svc intake matches it
 * to a teacher's LMS homework assignment; a session done outside an
 * assignment matches nothing and posts nothing.
 *
 * COMPLETION ONLY: homework help never posts a correctness score. The
 * builder strips masteryScore / skillMastery / masteryBasis for this event
 * type, and the homework emitter never even passes them; per-problem
 * correctness, problem text and counts stay inside AIVO.
 *
 * Privacy: built from an EXPLICIT ALLOWLIST (same contract as learning-svc's
 * services/learning-svc/src/services/lms-activity-event.ts and the intake's
 * integration-svc src/passback/event.ts) — the session's profile,
 * adaptation, accommodations, problems and source-item text are never
 * spread into it.
 *
 * No model calls, no network I/O.
 */
import { enqueueAdaptiveEvent } from "@aivo/db";

export const LMS_ACTIVITY_EVENT_SCHEMA = "aivo.lms-activity-event/1" as const;
export const LMS_EVENTS_AUDIENCE = "integration-svc" as const;
export const LMS_EVENTS_TARGET_PATH = "/internal/lms/events" as const;

export const LMS_ACTIVITY_EVENT_TYPES = [
  "learning.lesson_completed",
  "assessment.completed",
  "homework.session.completed",
] as const;
export type LmsActivityEventType = (typeof LMS_ACTIVITY_EVENT_TYPES)[number];

export const LMS_MASTERY_BASES = ["bkt_p_mastery", "assessment_fraction_correct"] as const;
export type LmsMasteryBasis = (typeof LMS_MASTERY_BASES)[number];

/** The ONLY keys the payload may carry (contract §D, exactly these). */
export const LMS_PAYLOAD_KEYS = [
  "schema",
  "eventType",
  "sourceEventId",
  "tenantId",
  "learnerId",
  "occurredAt",
  "activity",
  "completion",
  "masteryScore",
  "skillMastery",
  "masteryBasis",
] as const;
export const LMS_ACTIVITY_KEYS = [
  "tutorSlug",
  "unitId",
  "skillIds",
  "assessmentId",
  "homeworkAssignmentId",
  "lmsAssignmentId",
] as const;

export interface LmsActivityRef {
  tutorSlug?: string;
  unitId?: string;
  skillIds?: string[];
  assessmentId?: string;
  homeworkAssignmentId?: string;
  lmsAssignmentId?: string;
}

export interface LmsActivityEventPayload {
  schema: typeof LMS_ACTIVITY_EVENT_SCHEMA;
  eventType: LmsActivityEventType;
  sourceEventId: string;
  tenantId: string;
  learnerId: string;
  occurredAt: string;
  activity: LmsActivityRef;
  completion: "completed";
  masteryScore?: number;
  skillMastery?: Record<string, number>;
  masteryBasis?: LmsMasteryBasis;
}

export interface BuildLmsActivityEventInput {
  eventType: LmsActivityEventType;
  sourceEventId: string;
  tenantId: string;
  learnerId: string;
  occurredAt: Date | string;
  activity?: LmsActivityRef;
  masteryScore?: number | null;
  skillMastery?: Record<string, number> | null;
  masteryBasis?: LmsMasteryBasis | null;
}

// ---------------------------------------------------------------------------
// Forbidden fields (contract §D) — the same normalised matching the intake
// applies (integration-svc src/passback/event.ts), so a producer test failure
// here predicts a 422 there.
// ---------------------------------------------------------------------------

const FORBIDDEN_EXACT = new Set(
  [
    "accommodations",
    "accommodation",
    "functioningLevel",
    "section504",
    "plan504",
    "disability",
    "disabilities",
    "diagnoses",
    "diagnosis",
    "deliveryBand",
    "deliveryLevel",
    "gradeBand",
    "enrolledGrade",
    "gradeLevel",
    "name",
    "firstName",
    "lastName",
    "displayName",
    "fullName",
    "email",
    "notes",
    "comment",
    "reason",
    "prompt",
    "answer",
    "transcript",
    "independentCorrect",
    "supportedSteps",
    "problemsCorrect",
    "stars",
    "xpEarned",
  ].map(normaliseKey),
);
const FORBIDDEN_PREFIXES = ["iep", "sensory", "accommodation", "disabilit", "section504", "plan504"];

function normaliseKey(key: string): string {
  return key.toLowerCase().replace(/[^a-z0-9]/g, "");
}

export function isForbiddenLmsKey(key: string): boolean {
  const k = normaliseKey(key);
  return FORBIDDEN_EXACT.has(k) || FORBIDDEN_PREFIXES.some((p) => k.startsWith(p));
}

/**
 * First forbidden field anywhere in `value` (dotted path), or null.
 * `skillMastery`'s own keys are skill ids (data, not field names).
 */
export function findForbiddenLmsField(value: unknown, path = "", depth = 0): string | null {
  if (depth > 8 || value === null || typeof value !== "object") return null;
  if (Array.isArray(value)) {
    for (let i = 0; i < value.length; i++) {
      const hit = findForbiddenLmsField(value[i], `${path}[${i}]`, depth + 1);
      if (hit) return hit;
    }
    return null;
  }
  for (const [key, child] of Object.entries(value as Record<string, unknown>)) {
    const childPath = path ? `${path}.${key}` : key;
    if (path === "" && key === "skillMastery") continue;
    if (isForbiddenLmsKey(key)) return childPath;
    const hit = findForbiddenLmsField(child, childPath, depth + 1);
    if (hit) return hit;
  }
  return null;
}

// ---------------------------------------------------------------------------
// Allowlisted builder
// ---------------------------------------------------------------------------

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
/** Ids only: slugs, uuids, skill-graph ids — never free text. */
const ID_RE = /^[A-Za-z0-9_.:\-/]{1,256}$/;
const MAX_SKILLS = 50;

function idOrUndefined(value: unknown): string | undefined {
  return typeof value === "string" && ID_RE.test(value) ? value : undefined;
}

function unitInterval(value: unknown): number | undefined {
  if (typeof value !== "number" || !Number.isFinite(value)) return undefined;
  if (value < 0 || value > 1) return undefined;
  return Math.round(value * 10_000) / 10_000;
}

/**
 * Build the LMS-bound payload from explicit fields only. Returns null when
 * the required identity fields are not well-formed (the caller then skips the
 * enqueue — an LMS event is never worth aborting a learner's completion for).
 * Homework events drop every mastery field regardless of input.
 */
export function buildLmsActivityEventPayload(
  input: BuildLmsActivityEventInput,
): LmsActivityEventPayload | null {
  if (!(LMS_ACTIVITY_EVENT_TYPES as readonly string[]).includes(input.eventType)) return null;
  const sourceEventId = idOrUndefined(input.sourceEventId);
  if (!sourceEventId) return null;
  if (typeof input.tenantId !== "string" || !UUID_RE.test(input.tenantId)) return null;
  if (typeof input.learnerId !== "string" || !UUID_RE.test(input.learnerId)) return null;
  const occurred = input.occurredAt instanceof Date ? input.occurredAt : new Date(String(input.occurredAt));
  if (Number.isNaN(occurred.getTime())) return null;

  const src = input.activity ?? {};
  const activity: LmsActivityRef = {};
  const tutorSlug = idOrUndefined(src.tutorSlug);
  if (tutorSlug) activity.tutorSlug = tutorSlug;
  const unitId = idOrUndefined(src.unitId);
  if (unitId) activity.unitId = unitId;
  if (Array.isArray(src.skillIds)) {
    const skillIds = [...new Set(src.skillIds.map(idOrUndefined).filter((s): s is string => !!s))].slice(0, MAX_SKILLS);
    if (skillIds.length > 0) activity.skillIds = skillIds;
  }
  const assessmentId = idOrUndefined(src.assessmentId);
  if (assessmentId) activity.assessmentId = assessmentId;
  const homeworkAssignmentId = idOrUndefined(src.homeworkAssignmentId);
  if (homeworkAssignmentId) activity.homeworkAssignmentId = homeworkAssignmentId;
  if (typeof src.lmsAssignmentId === "string" && UUID_RE.test(src.lmsAssignmentId)) {
    activity.lmsAssignmentId = src.lmsAssignmentId;
  }

  const payload: LmsActivityEventPayload = {
    schema: LMS_ACTIVITY_EVENT_SCHEMA,
    eventType: input.eventType,
    sourceEventId,
    tenantId: input.tenantId,
    learnerId: input.learnerId,
    occurredAt: occurred.toISOString(),
    activity,
    completion: "completed",
  };

  // Homework-help sessions post completion only — never a correctness score.
  if (input.eventType === "homework.session.completed") return payload;

  const masteryScore = unitInterval(input.masteryScore);
  const skillMastery: Record<string, number> = {};
  if (input.skillMastery && typeof input.skillMastery === "object") {
    for (const [skill, value] of Object.entries(input.skillMastery).slice(0, MAX_SKILLS)) {
      const id = idOrUndefined(skill);
      const v = unitInterval(value);
      if (id && v !== undefined) skillMastery[id] = v;
    }
  }
  const hasSkillMastery = Object.keys(skillMastery).length > 0;
  if (masteryScore !== undefined) payload.masteryScore = masteryScore;
  if (hasSkillMastery) payload.skillMastery = skillMastery;
  if (
    (masteryScore !== undefined || hasSkillMastery) &&
    input.masteryBasis &&
    (LMS_MASTERY_BASES as readonly string[]).includes(input.masteryBasis)
  ) {
    payload.masteryBasis = input.masteryBasis;
  }
  return payload;
}

/** Deterministic outbox key: one LMS event per source event, ever. */
export function lmsEventIdempotencyKey(eventType: LmsActivityEventType, sourceEventId: string): string {
  return `lms:${eventType}:${sourceEventId}`;
}

const AGGREGATE_TYPE: Record<LmsActivityEventType, string> = {
  "learning.lesson_completed": "lesson_session",
  "assessment.completed": "assessment_attempt",
  "homework.session.completed": "homework_session",
};

/** Structural slice of the Drizzle handle (a transaction in practice). */
export interface LmsOutboxDbLike {
  insert: (...args: never[]) => unknown;
  select: (...args: never[]) => unknown;
  update: (...args: never[]) => unknown;
}

/**
 * Enqueue the LMS activity event on `tx` (the completion's transaction).
 * Returns `{ enqueued:false }` (no write) when the payload cannot be built.
 */
export async function emitLmsActivityEvent(
  tx: LmsOutboxDbLike,
  input: BuildLmsActivityEventInput & { sourceService: string; correlationId?: string },
): Promise<{ enqueued: boolean; id?: string; payload: LmsActivityEventPayload | null }> {
  const payload = buildLmsActivityEventPayload(input);
  if (!payload) return { enqueued: false, payload: null };
  const forbidden = findForbiddenLmsField(payload);
  if (forbidden) {
    // Unreachable by construction; refuse rather than ship it.
    throw new Error(`lms_activity_event_forbidden_field:${forbidden}`);
  }
  const result = await enqueueAdaptiveEvent(tx as never, {
    tenantId: payload.tenantId,
    learnerId: payload.learnerId,
    eventType: payload.eventType,
    aggregateType: AGGREGATE_TYPE[payload.eventType],
    aggregateId: payload.sourceEventId,
    payload: payload as unknown as Record<string, unknown>,
    sourceService: input.sourceService,
    audience: LMS_EVENTS_AUDIENCE,
    targetPath: LMS_EVENTS_TARGET_PATH,
    correlationId: input.correlationId,
    idempotencyKey: lmsEventIdempotencyKey(payload.eventType, payload.sourceEventId),
  });
  return { ...result, payload };
}


// ---------------------------------------------------------------------------
// Homework session → LMS event (completion only)
// ---------------------------------------------------------------------------

export interface CompletedHomeworkFacts {
  sessionId: string;
  tenantId: string;
  learnerId: string;
  /** homework_assignments.id, when the session has one. */
  homeworkAssignmentId?: string | null;
  tutorSlug?: string | null;
  lmsAssignmentId?: string | null;
  occurredAt?: Date | string;
}

/** Enqueue `homework.session.completed` on `tx` — NO score fields, ever. */
export async function emitHomeworkCompletedLmsEvent(
  tx: LmsOutboxDbLike,
  facts: CompletedHomeworkFacts,
  options: { correlationId?: string } = {},
): Promise<{ enqueued: boolean; payload: LmsActivityEventPayload | null }> {
  return emitLmsActivityEvent(tx, {
    sourceService: "homework-svc",
    correlationId: options.correlationId,
    eventType: "homework.session.completed",
    sourceEventId: facts.sessionId,
    tenantId: facts.tenantId,
    learnerId: facts.learnerId,
    occurredAt: facts.occurredAt ?? new Date(),
    activity: {
      homeworkAssignmentId: facts.homeworkAssignmentId ?? undefined,
      tutorSlug: facts.tutorSlug ?? undefined,
      lmsAssignmentId: facts.lmsAssignmentId ?? undefined,
    },
  });
}
