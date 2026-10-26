/**
 * IX04 — the LMS activity event (contract §D), assessment-svc producer side.
 *
 * A completed assessment attempt enqueues ONE `aivo.lms-activity-event/1`
 * row (eventType `assessment.completed`) into the transactional outbox IN
 * THE SAME TRANSACTION as the COMPLETED flip, audience `integration-svc`,
 * target `/internal/lms/events`. The integration-svc intake matches it to a
 * teacher's LMS assignment (tenant + enrollment + activity scoped); an
 * attempt done outside an assignment matches nothing and posts nothing.
 *
 * Privacy: the payload is built by `buildLmsActivityEventPayload` from an
 * EXPLICIT ALLOWLIST — nothing from the attempt row, its metadata, the
 * learner or the response rows is spread into it (accommodations,
 * functioning level, IEP/504, sensory, delivery/grade bands, names, emails,
 * free text and engagement counts cannot reach an LMS). The builder is the
 * same contract as learning-svc's (services/learning-svc/src/services/
 * lms-activity-event.ts) and the intake's (integration-svc src/passback/
 * event.ts); a shared package would be the right home once one owns it.
 *
 * Score (contract §D): `masteryScore` = total correct / total responses
 * across the attempt's domainScores, basis `assessment_fraction_correct`;
 * `skillMastery[s]` for each skill the attempt was scoped to that also has
 * a scored domain of that id — but ONLY for attempts whose correctness was
 * decided server-side (`correctnessSource:'server'`). The generic
 * /api/assessments route stores the caller's own `correct` flag, so its
 * attempts post COMPLETION ONLY (a graded LMS assignment then reads
 * PendingManual — never a learner-asserted score). Zero-response attempts
 * enqueue nothing. `assessmentKey` counts only when it is a server-defined
 * skill check (`skill-check:<subject>`) AND the attempt was server-scored;
 * a client-scored attempt claiming a skill check (by key or by type)
 * enqueues nothing; otherwise the attempt type is the activity id.
 *
 * No model calls, no network I/O (delivery is the drain worker's job).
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
// Assessment attempt → LMS event
// ---------------------------------------------------------------------------

export type DomainScores = Record<string, { correct?: unknown; total?: unknown } | undefined>;

/** Fraction correct over every scored domain; undefined with no responses. */
export function attemptFractionCorrect(domainScores: DomainScores | null | undefined): number | undefined {
  let correct = 0;
  let total = 0;
  for (const score of Object.values(domainScores ?? {})) {
    const c = Number(score?.correct);
    const t = Number(score?.total);
    if (!Number.isFinite(c) || !Number.isFinite(t) || t <= 0 || c < 0) continue;
    correct += Math.min(c, t);
    total += t;
  }
  return total > 0 ? correct / total : undefined;
}

/** Per-skill fraction for skills that are also scored domains of the attempt. */
export function attemptSkillMastery(
  domainScores: DomainScores | null | undefined,
  skillIds: string[],
): Record<string, number> {
  const out: Record<string, number> = {};
  for (const skill of skillIds) {
    const score = (domainScores ?? {})[skill];
    const c = Number(score?.correct);
    const t = Number(score?.total);
    if (Number.isFinite(c) && Number.isFinite(t) && t > 0 && c >= 0) out[skill] = Math.min(c, t) / t;
  }
  return out;
}

/** The LMS-relevant fields assessment-svc records on an attempt's metadata. */
export interface AttemptLmsMetadata {
  assessmentKey?: string;
  skillIds?: string[];
  lmsAssignmentId?: string;
}

/** Read ONLY the three LMS keys off an attempt's metadata (never spread it). */
export function attemptLmsMetadata(metadata: unknown): AttemptLmsMetadata {
  const m = (metadata && typeof metadata === "object" ? metadata : {}) as Record<string, unknown>;
  const out: AttemptLmsMetadata = {};
  if (typeof m.assessmentKey === "string") out.assessmentKey = m.assessmentKey;
  if (Array.isArray(m.skillIds)) out.skillIds = m.skillIds.filter((s): s is string => typeof s === "string");
  if (typeof m.lmsAssignmentId === "string") out.lmsAssignmentId = m.lmsAssignmentId;
  return out;
}

export interface CompletedAttemptFacts {
  id: string;
  tenantId: string;
  learnerId: string;
  type: string;
  completedAt?: Date | string | null;
  domainScores?: DomainScores | null;
  metadata?: unknown;
  /** Responses recorded on the attempt. Fewer than one → no LMS event. */
  responseCount: number;
  /**
   * Who decided each response's correctness. `client` (the generic
   * /api/assessments responses route stores the caller's `correct` flag)
   * → the event carries completion ONLY: a learner-asserted correctness
   * must never become a district gradebook score. `server` (a path that
   * scores responses against server-held keys) → masteryScore/skillMastery
   * from domainScores. Default is the safe one.
   */
  correctnessSource?: "client" | "server";
}

/**
 * The assessment keys an attempt may claim for LMS matching: the
 * server-defined per-subject skill checks integration-svc's deep-link
 * catalogue offers (`skill-check:<subject>`, src/lti/activity-catalog.ts).
 * Anything else a caller stored as `assessmentKey` is ignored and the
 * attempt's type is used, so a hand-built key cannot target an arbitrary
 * LMS assignment's activity id. A skill-check id is honoured ONLY for a
 * server-scored attempt (see `lmsAssessmentActivityId`).
 */
const SKILL_CHECK_KEY_RE = /^skill-check:[a-z][a-z0-9_-]{0,63}$/;
export function isServerDefinedAssessmentKey(key: unknown): key is string {
  return typeof key === "string" && SKILL_CHECK_KEY_RE.test(key);
}

/**
 * The activity id an attempt may present to the LMS intake, or null when it
 * may present none (→ no LMS event).
 *
 * A `skill-check:<subject>` id — from `assessmentKey` or from the attempt
 * `type`, both chosen by the caller at start — names a SERVER-defined skill
 * check, so it is honoured only when the attempt was scored server-side
 * (`correctnessSource:'server'`), i.e. a path that served that check's items
 * and graded them against server-held keys. A client-scored attempt that
 * claims one gets null: its `correct` flags and its content are the
 * caller's own, so it must not earn even completion credit on a district
 * skill-check assignment (IX04 review). Today no server-scored skill-check
 * path exists, so skill-check assignments receive nothing from
 * assessment-svc until one does — the fail-closed side.
 * Any other id is the attempt type (completion only for client scoring).
 */
export function lmsAssessmentActivityId(
  attempt: Pick<CompletedAttemptFacts, "type" | "metadata" | "correctnessSource">,
): string | null {
  const serverScored = attempt.correctnessSource === "server";
  const meta = attemptLmsMetadata(attempt.metadata);
  if (isServerDefinedAssessmentKey(meta.assessmentKey)) return serverScored ? meta.assessmentKey : null;
  if (typeof attempt.type === "string" && attempt.type.startsWith("skill-check:")) {
    return serverScored && isServerDefinedAssessmentKey(attempt.type) ? attempt.type : null;
  }
  return typeof attempt.type === "string" && attempt.type.length > 0 ? attempt.type : null;
}

/**
 * Enqueue `assessment.completed` for a just-completed attempt on `tx`.
 * Zero-response attempts enqueue nothing (no work → nothing posts, not even
 * completion credit); client-scored attempts post completion only and can
 * never claim a server-defined skill check (`lmsAssessmentActivityId`).
 */
export async function emitAssessmentCompletedLmsEvent(
  tx: LmsOutboxDbLike,
  attempt: CompletedAttemptFacts,
  options: { correlationId?: string } = {},
): Promise<{ enqueued: boolean; payload: LmsActivityEventPayload | null }> {
  if (!(Number.isFinite(attempt.responseCount) && attempt.responseCount >= 1)) {
    return { enqueued: false, payload: null };
  }
  const assessmentId = lmsAssessmentActivityId(attempt);
  if (!assessmentId) return { enqueued: false, payload: null };
  const meta = attemptLmsMetadata(attempt.metadata);
  const skillIds = meta.skillIds ?? [];
  const serverScored = attempt.correctnessSource === "server";
  const masteryScore = serverScored ? attemptFractionCorrect(attempt.domainScores) : undefined;
  const skillMastery = serverScored ? attemptSkillMastery(attempt.domainScores, skillIds) : {};
  const scored = masteryScore !== undefined || Object.keys(skillMastery).length > 0;
  return emitLmsActivityEvent(tx, {
    sourceService: "assessment-svc",
    correlationId: options.correlationId,
    eventType: "assessment.completed",
    sourceEventId: attempt.id,
    tenantId: attempt.tenantId,
    learnerId: attempt.learnerId,
    occurredAt: attempt.completedAt ?? new Date(),
    activity: {
      assessmentId,
      skillIds,
      lmsAssignmentId: meta.lmsAssignmentId,
    },
    masteryScore,
    skillMastery,
    masteryBasis: scored ? "assessment_fraction_correct" : undefined,
  });
}
