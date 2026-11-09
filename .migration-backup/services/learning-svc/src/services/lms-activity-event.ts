/**
 * IX04 — the LMS activity event (contract §D), learning-svc producer side.
 *
 * Every completed AIVO lesson (and every homework-help session finished in
 * the lesson shell) enqueues ONE `aivo.lms-activity-event/1` row into the
 * transactional outbox, IN THE SAME TRANSACTION as the completion claim,
 * with audience `integration-svc` and target `/internal/lms/events`. The
 * integration-svc intake matches it against the teacher's LMS assignments
 * (tenant + enrollment + activity scoped) and, only when it matches, queues
 * a gradebook passback. Work done outside an assignment matches nothing and
 * posts nothing — the intake decides that, the producer never guesses.
 *
 * Privacy (the reason this module exists): the payload is built by
 * `buildLmsActivityEventPayload` from an EXPLICIT ALLOWLIST — a fresh object
 * whose keys are written one by one below. Nothing from the caller's
 * session, learner or completion objects is spread into it, so
 * accommodations, functioning level, IEP/504 data, sensory profile, the
 * delivery/grade bands, names, emails, free text and the engagement counts
 * (independentCorrect, supportedSteps, stars, xp) cannot reach an LMS even
 * when the source data carries them. `findForbiddenLmsField` re-checks the
 * built payload (defence in depth; the tests pin both).
 *
 * Mastery (contract §D): for a lesson, `skillMastery[s]` is the learner's
 * `learner_skill_mastery.p_mastery` for each of the session's graph skills,
 * read INSIDE the completion transaction — the BKT estimate at the child's
 * own delivery level (`masteryBasis:'bkt_p_mastery'`). When NO skill has a
 * BKT row (production's default: the mastery model is off), the session's
 * own server-scored number per graph skill — which the completion route
 * computed in the same transaction and passes as `sessionSkillMastery`:
 * the post-completion fold for a skill that started from a real prior, the
 * skill's own independent accuracy for one that started from the neutral
 * prior — is used instead (`masteryBasis:'session_mastery_fold'`). The payload
 * carries the number only, never the level. `masteryScore` is the mean of
 * the values; all three fields are omitted when neither source has a value
 * (the intake then records a completion with no fabricated score).
 * Homework-help sessions carry NO mastery field at all — completion only.
 *
 * No model calls, no network I/O (delivery is the drain worker's job).
 */
import { and, eq, inArray, isNull, or } from "drizzle-orm";
import { enqueueAdaptiveEvent, learnerSkillMastery } from "@aivo/db";

export const LMS_ACTIVITY_EVENT_SCHEMA = "aivo.lms-activity-event/1" as const;
export const LMS_EVENTS_AUDIENCE = "integration-svc" as const;
export const LMS_EVENTS_TARGET_PATH = "/internal/lms/events" as const;

export const LMS_ACTIVITY_EVENT_TYPES = [
  "learning.lesson_completed",
  "assessment.completed",
  "homework.session.completed",
] as const;
export type LmsActivityEventType = (typeof LMS_ACTIVITY_EVENT_TYPES)[number];

/**
 * `session_mastery_fold` (IX04, contract §D): the lesson's own server-scored
 * number per graph skill, used only when no BKT row exists for any of the
 * session's skills — production runs with AIVO_MASTERY_MODEL_ENABLED unset,
 * so learner_skill_mastery holds no graph-skill rows there. Per skill it is
 * the post-completion fold (lesson-shell's `signalMovements[].after`) when
 * the skill started from a real prior (its own evidence or the brain's
 * subject aggregate), else its independent accuracy this session (correct /
 * answered, 0..1) — a fold from the neutral prior is a number the child's
 * work did not produce. A skill with no independent item has no value. The
 * integration-svc intake lists it in MASTERY_BASES.
 */
export const LMS_MASTERY_BASES = ["bkt_p_mastery", "assessment_fraction_correct", "session_mastery_fold"] as const;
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
// Lesson completion → LMS event
// ---------------------------------------------------------------------------

/**
 * The learner's BKT mastery for `skillIds`, read on `tx` (same snapshot as
 * the completion). Tenant-scoped: a row stamped with another tenant is never
 * read (rows mastery-svc wrote before a tenant resolved carry NULL).
 */
export async function readSkillMasteryInTx(
  tx: LmsOutboxDbLike,
  input: { tenantId: string; learnerId: string; skillIds: string[] },
): Promise<Record<string, number>> {
  const skillIds = [...new Set(input.skillIds.filter((s) => typeof s === "string" && ID_RE.test(s)))].slice(0, MAX_SKILLS);
  if (skillIds.length === 0) return {};
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const rows = (await (tx as any)
    .select({ skillId: learnerSkillMastery.skillId, pMastery: learnerSkillMastery.pMastery })
    .from(learnerSkillMastery)
    .where(
      and(
        eq(learnerSkillMastery.learnerId, input.learnerId),
        inArray(learnerSkillMastery.skillId, skillIds),
        or(eq(learnerSkillMastery.tenantId, input.tenantId), isNull(learnerSkillMastery.tenantId)),
      ),
    )) as Array<{ skillId: string; pMastery: number }> | undefined;
  const out: Record<string, number> = {};
  for (const row of rows ?? []) {
    const v = unitInterval(Number(row.pMastery));
    if (v !== undefined && skillIds.includes(row.skillId)) out[row.skillId] = v;
  }
  return out;
}

/** Optional LMS provenance the completion route can pass (coordinator wiring). */
export interface LessonLmsContext {
  /** The completion instant (defaults to enqueue time). */
  occurredAt?: Date | string;
  /** The session's curriculum unit id, when it had one. */
  unitId?: string | null;
  /** The LMS assignment the session was started from (provenance only). */
  lmsAssignmentId?: string | null;
  /**
   * The session's own number per graph skill (0..1, independent work only;
   * see `session_mastery_fold`: the fold from a real prior, else the skill's
   * accuracy). Used ONLY when no BKT row exists for any session skill; keys
   * that are not the session's graph skills are dropped.
   */
  sessionSkillMastery?: Record<string, number> | null;
}

/** The slice of the BX04 lesson-completed payload this event reads. */
export interface LessonCompletionFacts {
  sessionId: string;
  tenantId: string;
  learnerId: string;
  tutorSlug: string | null;
  mode: "lesson" | "homework";
  graphSkillIds: string[];
}

/**
 * The lesson-shell completion's LMS event: `learning.lesson_completed` for a
 * lesson (mastery read in-tx), `homework.session.completed` for homework mode
 * (no mastery at all). Reads only the identity/activity fields of `facts` —
 * the bands, counts and stars on the BX04 payload never reach this event.
 */
export async function emitLessonLmsActivityEvent(
  tx: LmsOutboxDbLike,
  facts: LessonCompletionFacts,
  context: LessonLmsContext & { correlationId?: string } = {},
): Promise<{ enqueued: boolean; payload: LmsActivityEventPayload | null }> {
  const occurredAt = context.occurredAt ?? new Date();
  const common = {
    sourceService: "learning-svc",
    sourceEventId: facts.sessionId,
    tenantId: facts.tenantId,
    learnerId: facts.learnerId,
    occurredAt,
    correlationId: context.correlationId,
  };
  if (facts.mode === "homework") {
    return emitLmsActivityEvent(tx, {
      ...common,
      eventType: "homework.session.completed",
      activity: {
        tutorSlug: facts.tutorSlug ?? undefined,
        lmsAssignmentId: context.lmsAssignmentId ?? undefined,
      },
    });
  }
  const skillIds = facts.graphSkillIds ?? [];
  const bkt = await readSkillMasteryInTx(tx, {
    tenantId: facts.tenantId,
    learnerId: facts.learnerId,
    skillIds,
  });
  let skillMastery = bkt;
  let masteryBasis: LmsMasteryBasis = "bkt_p_mastery";
  if (Object.keys(bkt).length === 0) {
    skillMastery = sessionFoldMastery(context.sessionSkillMastery, skillIds);
    masteryBasis = "session_mastery_fold";
  }
  const values = Object.values(skillMastery);
  const masteryScore = values.length > 0 ? values.reduce((a, b) => a + b, 0) / values.length : undefined;
  return emitLmsActivityEvent(tx, {
    ...common,
    eventType: "learning.lesson_completed",
    activity: {
      tutorSlug: facts.tutorSlug ?? undefined,
      unitId: context.unitId ?? undefined,
      skillIds,
      lmsAssignmentId: context.lmsAssignmentId ?? undefined,
    },
    masteryScore,
    skillMastery: values.length > 0 ? skillMastery : undefined,
    masteryBasis: values.length > 0 ? masteryBasis : undefined,
  });
}

/** The session's numbers restricted to the session's graph skills, 0..1 only. */
export function sessionFoldMastery(
  fold: Record<string, number> | null | undefined,
  skillIds: string[],
): Record<string, number> {
  const out: Record<string, number> = {};
  if (!fold || typeof fold !== "object") return out;
  const allowed = new Set(skillIds);
  for (const [skill, value] of Object.entries(fold)) {
    if (!allowed.has(skill) || !ID_RE.test(skill)) continue;
    const v = unitInterval(value);
    if (v !== undefined) out[skill] = v;
  }
  return out;
}
