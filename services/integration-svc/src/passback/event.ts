/**
 * IX04 — the LMS activity event (contract §D/§E) as integration-svc reads it.
 *
 * Producers (learning-svc, assessment-svc, homework-svc) enqueue one
 * `aivo.lms-activity-event/1` payload per completed activity into their
 * transactional outbox with audience `integration-svc`; the drain delivers
 * it to POST /internal/lms/events. This module is the intake's ONLY reader
 * of that body:
 *
 *   1. `findForbiddenField` scans the whole body (any depth) for a field the
 *      privacy rule forbids (accommodations, functioning level, IEP/504,
 *      disability, sensory, delivery/grade bands, names/emails, free text,
 *      engagement counts). Present → the intake answers 422 and records
 *      nothing (fail closed; the producer dead-letters, visibly).
 *   2. `parseLmsActivityEvent` validates the shape and PICKS the allowlisted
 *      fields into a fresh object. Nothing else in the body survives, so
 *      nothing else can reach the ledger or a writer.
 *
 * No model calls, no I/O.
 */
import { LMS_SOURCE_EVENT_TYPES, type LmsSourceEventType } from "@aivo/db";

export const LMS_ACTIVITY_EVENT_SCHEMA = "aivo.lms-activity-event/1";

/**
 * Where a lesson/assessment mastery value came from (contract §D). Every
 * basis is computed server-side by its producer, never asserted by a client,
 * and all are scored alike — the score rule reads the number, not the basis:
 *   - bkt_p_mastery                learner_skill_mastery.p_mastery per graph skill;
 *   - session_mastery_fold         learning-svc's fallback when no BKT row exists:
 *                                  the lesson's own post-completion fold per graph skill;
 *   - assessment_fraction_correct  correct / responses of a server-scored attempt.
 */
export const MASTERY_BASES = ["bkt_p_mastery", "assessment_fraction_correct", "session_mastery_fold"] as const;
export type MasteryBasis = (typeof MASTERY_BASES)[number];

/** The allowlisted activity reference (contract §D). */
export interface LmsActivityRef {
  tutorSlug?: string;
  unitId?: string;
  skillIds?: string[];
  assessmentId?: string;
  homeworkAssignmentId?: string;
  lmsAssignmentId?: string;
}

/** A validated, allowlist-picked LMS activity event. */
export interface LmsActivityEvent {
  schema: typeof LMS_ACTIVITY_EVENT_SCHEMA;
  eventType: LmsSourceEventType;
  sourceEventId: string;
  tenantId: string;
  learnerId: string;
  occurredAt: Date;
  activity: LmsActivityRef;
  completion: "completed";
  masteryScore?: number;
  skillMastery?: Record<string, number>;
  masteryBasis?: MasteryBasis;
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function isUuid(value: unknown): value is string {
  return typeof value === "string" && UUID_RE.test(value);
}

// ---------------------------------------------------------------------------
// Forbidden fields (contract §D) — matched on a normalised key (lower-case,
// separators removed) so `functioning_level`, `FunctioningLevel` and
// `functioning-level` are all caught.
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

/** Any key starting with one of these (normalised) is forbidden. */
const FORBIDDEN_PREFIXES = ["iep", "sensory", "accommodation", "disabilit", "section504", "plan504"];

function normaliseKey(key: string): string {
  return key.toLowerCase().replace(/[^a-z0-9]/g, "");
}

export function isForbiddenKey(key: string): boolean {
  const k = normaliseKey(key);
  if (FORBIDDEN_EXACT.has(k)) return true;
  return FORBIDDEN_PREFIXES.some((p) => k.startsWith(p));
}

/**
 * First forbidden field found anywhere in `value` (dotted path), or null.
 * `skillMastery`'s own keys are skill ids (data, not field names) and are
 * not judged as field names; its values must be numbers anyway.
 */
export function findForbiddenField(value: unknown, path = "", depth = 0): string | null {
  if (depth > 8 || value === null || typeof value !== "object") return null;
  if (Array.isArray(value)) {
    for (let i = 0; i < value.length; i++) {
      const hit = findForbiddenField(value[i], `${path}[${i}]`, depth + 1);
      if (hit) return hit;
    }
    return null;
  }
  for (const [key, child] of Object.entries(value as Record<string, unknown>)) {
    const childPath = path ? `${path}.${key}` : key;
    if (isForbiddenKey(key)) return childPath;
    if (path === "" && key === "skillMastery") {
      // Values only (a nested object here fails validation later anyway).
      if (child && typeof child === "object" && !Array.isArray(child)) {
        for (const [skill, v] of Object.entries(child as Record<string, unknown>)) {
          const hit = findForbiddenField(v, `${childPath}.${skill}`, depth + 2);
          if (hit) return hit;
        }
      }
      continue;
    }
    const hit = findForbiddenField(child, childPath, depth + 1);
    if (hit) return hit;
  }
  return null;
}

// ---------------------------------------------------------------------------
// Validation + allowlist pick
// ---------------------------------------------------------------------------

export type ParseResult =
  | { ok: true; event: LmsActivityEvent }
  | { ok: false; status: 400 | 422; error: "invalid_event" | "forbidden_field"; field: string };

function shortString(value: unknown, max = 256): value is string {
  return typeof value === "string" && value.length >= 1 && value.length <= max;
}

function unitInterval(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value) && value >= 0 && value <= 1;
}

const invalid = (field: string): ParseResult => ({ ok: false, status: 400, error: "invalid_event", field });

export function parseLmsActivityEvent(body: unknown): ParseResult {
  if (!body || typeof body !== "object" || Array.isArray(body)) return invalid("body");

  const forbidden = findForbiddenField(body);
  if (forbidden) return { ok: false, status: 422, error: "forbidden_field", field: forbidden };

  const b = body as Record<string, unknown>;
  if (b.schema !== LMS_ACTIVITY_EVENT_SCHEMA) return invalid("schema");
  if (!(LMS_SOURCE_EVENT_TYPES as readonly unknown[]).includes(b.eventType)) return invalid("eventType");
  const eventType = b.eventType as LmsSourceEventType;
  if (!shortString(b.sourceEventId)) return invalid("sourceEventId");
  if (!isUuid(b.tenantId)) return invalid("tenantId");
  if (!isUuid(b.learnerId)) return invalid("learnerId");
  if (typeof b.occurredAt !== "string" || b.occurredAt.length > 64) return invalid("occurredAt");
  const occurredAt = new Date(b.occurredAt);
  if (Number.isNaN(occurredAt.getTime())) return invalid("occurredAt");
  if (b.completion !== "completed") return invalid("completion");

  // activity — allowlisted keys only.
  const rawActivity = b.activity;
  if (!rawActivity || typeof rawActivity !== "object" || Array.isArray(rawActivity)) {
    return invalid("activity");
  }
  const a = rawActivity as Record<string, unknown>;
  const activity: LmsActivityRef = {};
  for (const key of ["tutorSlug", "unitId", "assessmentId", "homeworkAssignmentId"] as const) {
    if (a[key] === undefined || a[key] === null) continue;
    if (!shortString(a[key])) return invalid(`activity.${key}`);
    activity[key] = a[key] as string;
  }
  if (a.skillIds !== undefined && a.skillIds !== null) {
    if (!Array.isArray(a.skillIds) || a.skillIds.length > 200 || !a.skillIds.every((s) => shortString(s))) {
      return invalid("activity.skillIds");
    }
    activity.skillIds = [...(a.skillIds as string[])];
  }
  if (a.lmsAssignmentId !== undefined && a.lmsAssignmentId !== null) {
    if (!isUuid(a.lmsAssignmentId)) return invalid("activity.lmsAssignmentId");
    activity.lmsAssignmentId = a.lmsAssignmentId;
  }

  const event: LmsActivityEvent = {
    schema: LMS_ACTIVITY_EVENT_SCHEMA,
    eventType,
    sourceEventId: b.sourceEventId,
    tenantId: b.tenantId,
    learnerId: b.learnerId,
    occurredAt,
    activity,
    completion: "completed",
  };

  const isHomework = eventType === "homework.session.completed";
  if (b.masteryScore !== undefined && b.masteryScore !== null) {
    // Homework-help sessions post completion only — a correctness score on
    // one is a producer bug and is refused, never silently dropped.
    if (isHomework || !unitInterval(b.masteryScore)) return invalid("masteryScore");
    event.masteryScore = b.masteryScore;
  }
  if (b.skillMastery !== undefined && b.skillMastery !== null) {
    if (isHomework) return invalid("masteryScore");
    if (typeof b.skillMastery !== "object" || Array.isArray(b.skillMastery)) return invalid("skillMastery");
    const entries = Object.entries(b.skillMastery as Record<string, unknown>);
    if (entries.length > 200) return invalid("skillMastery");
    const picked: Record<string, number> = {};
    for (const [skill, value] of entries) {
      if (!shortString(skill) || !unitInterval(value)) return invalid("skillMastery");
      picked[skill] = value;
    }
    event.skillMastery = picked;
  }
  if (b.masteryBasis !== undefined && b.masteryBasis !== null) {
    if (isHomework) return invalid("masteryBasis");
    if (!(MASTERY_BASES as readonly unknown[]).includes(b.masteryBasis)) return invalid("masteryBasis");
    event.masteryBasis = b.masteryBasis as MasteryBasis;
  }
  return { ok: true, event };
}
