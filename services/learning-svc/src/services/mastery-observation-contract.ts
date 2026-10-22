/**
 * Server-side adjudication of the versioned completion payload (CC-08).
 *
 * Web/mobile submit OBSERVATIONS (item responses, timings, attempt id,
 * content version, evidence hash) — never mastery. This module is the
 * learning-svc half of the defence, run against the SESSION THIS SERVICE
 * SERVED before anything reaches a store or an owner:
 *
 *   - any client-mastery key on the body   → CLIENT_MASTERY_REJECTED
 *   - unsupported / malformed contract       → OBSERVATION_CONTRACT_VERSION_UNSUPPORTED
 *   - content version ≠ the served plan      → STALE_CONTENT_VERSION
 *   - curriculum version ≠ the session's     → STALE_CURRICULUM_VERSION
 *   - item id not in the served plan         → UNKNOWN_ITEM
 *   - skill id not known to the session      → UNKNOWN_SKILL
 *   - clocks / durations that cannot be      → IMPOSSIBLE_TIMING
 *   - same (item, capture time) twice        → DUPLICATE_OBSERVATION
 *   - same attempt, different evidence       → EVIDENCE_HASH_MISMATCH (tamper)
 *   - new attempt on a completed session     → DUPLICATE_COMPLETION
 *   - learner/tenant echo ≠ the session row  → CROSS_TENANT_ID
 *
 * Grading is RECOMPUTED here: when the served beat carries an answer key
 * (`surface.choices[].correct` / `surface.correctAnswer`) the server's
 * verdict replaces the client's advisory `correct`; items without a key are
 * accepted as engagement evidence but never become model evidence
 * (`verifiable: false`). Pure — no IO — so it unit-tests without a DB.
 *
 * The WIRE body is the observation PLUS engagement siblings: the web
 * runtime sends `{ beatsCompleted, beatsTotal, ...observation }`
 * (apps/web `buildCompletionRequestBody`). `splitCompletionBody` separates
 * the contract keys (LESSON_COMPLETION_OBSERVATION_KEYS) from the closed
 * engagement allow-list (COMPLETION_ENGAGEMENT_KEYS) before the strict
 * schema runs; any OTHER top-level key is still refused (fail closed).
 *
 * Stage-plan grading (F05): `stageplan-builder.ts` now serves server-keyed
 * `recall-*` items (choices[].correct + gradingKey, keys held server-side
 * and redacted on every wire read) whenever the generated content yields
 * verifiable recall, so this validator's re-grade is what moves mastery on
 * the stage surface. The closing dignity-first self-rating stays ungraded,
 * and a plan whose content yields no key still completes with
 * `servedGradableItems: 0`, `verified: null` and NO mastery movement. The
 * verdict reports `servedGradableItems` so the receipt distinguishes
 * "nothing gradable was served" from "the learner answered nothing".
 */
import {
  LESSON_COMPLETION_OBSERVATION_CONTRACT_VERSION,
  LESSON_COMPLETION_OBSERVATION_KEYS,
  OBSERVATION_TIMING_BOUNDS,
  computeContentVersion,
  computeObservationEvidenceHash,
  type LessonCompletionObservation,
  type LessonItemObservation,
  type MasteryObservationRejectionCode,
} from "@aivo/aivo-intelligence-contracts";
import {
  findClientMasteryKeys,
  lessonCompletionObservationSchema,
} from "@aivo/aivo-intelligence-contracts/schema";

export interface ServedBeat {
  id: string;
  type?: string;
  surface?: {
    type?: string;
    correctAnswer?: unknown;
    choices?: Array<{ id: string; correct?: boolean }>;
  };
}

/** The session facts the validator checks the payload against. */
export interface ServedSessionFacts {
  sessionId: string;
  learnerId: string;
  tenantId: string;
  status: string;
  startedAt: Date;
  /** Beats/steps the learner was actually shown (sessionData.stagePlan.beats). */
  servedItems: ServedBeat[];
  /** Skill ids the session may legitimately report (subject keys + objective ids). */
  knownSkillIds: string[];
  curriculumVersionId?: string | null;
  /** Prior accepted attempt on this session, if any. */
  priorCompletion?: { attemptId: string; evidenceHash: string } | null;
}

export interface GradedObservation extends LessonItemObservation {
  /** Server verdict: true/false when an answer key exists, else undefined. */
  serverCorrect?: boolean;
  /** False when the served item carries no answer key. */
  verifiable: boolean;
  /** True when the client's advisory `correct` disagreed with the server. */
  clientDisagreed: boolean;
}

/**
 * Engagement siblings the wire body may carry NEXT TO a v2 observation.
 * XP / completion-quality signals only — never a mastery input. Closed:
 * a top-level key outside this list and the contract keys is refused.
 */
export const COMPLETION_ENGAGEMENT_KEYS = [
  "beatsCompleted",
  "beatsTotal",
  "xpEarned",
  "engagementBeats",
  "breaksUsed",
  /** DEPRECATED client-claimed counts (XP/quality only; stripped by the web runtime). */
  "correctAnswers",
  "attemptedAnswers",
] as const;

export interface SplitCompletionBody {
  /** The contract keys only — what the strict schema validates. */
  observation: Record<string, unknown>;
  /** The engagement siblings (closed allow-list). */
  engagement: Record<string, unknown>;
  /** Top-level keys that are neither — refused by the validator. */
  unknownKeys: string[];
}

/** Split the wire body into contract keys, engagement siblings and the rest. */
export function splitCompletionBody(body: unknown): SplitCompletionBody {
  const observation: Record<string, unknown> = {};
  const engagement: Record<string, unknown> = {};
  const unknownKeys: string[] = [];
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    return { observation, engagement, unknownKeys };
  }
  for (const [key, value] of Object.entries(body as Record<string, unknown>)) {
    if ((LESSON_COMPLETION_OBSERVATION_KEYS as readonly string[]).includes(key)) {
      observation[key] = value;
    } else if ((COMPLETION_ENGAGEMENT_KEYS as readonly string[]).includes(key)) {
      engagement[key] = value;
    } else {
      unknownKeys.push(key);
    }
  }
  return { observation, engagement, unknownKeys: unknownKeys.sort() };
}

/** Whether a served beat carries a server-held answer key (choice flags or correctAnswer). */
export function servedItemHasAnswerKey(beat: ServedBeat | undefined): boolean {
  const surface = beat?.surface;
  if (!surface) return false;
  if (surface.correctAnswer !== undefined && surface.correctAnswer !== null) return true;
  return (
    Array.isArray(surface.choices) &&
    surface.choices.some((c) => typeof (c as { correct?: unknown })?.correct === "boolean")
  );
}

export type CompletionObservationVerdict =
  | {
      ok: true;
      payload: LessonCompletionObservation;
      contentVersion: string;
      observations: GradedObservation[];
      /** Correctness derived ONLY from server-verifiable items. */
      verified: { correct: number; attempted: number } | null;
      /** Correctness over every graded item (client-advisory where unverifiable). */
      reported: { correct: number; attempted: number } | null;
      /** True when this is a byte-identical replay of the accepted attempt. */
      replay: boolean;
      /**
       * How many SERVED items carried an answer key at all. 0 means the
       * plan this session served had nothing the server could grade (the
       * stage surface today) — mastery cannot move regardless of the client.
       */
      servedGradableItems: number;
      /** The engagement siblings that travelled next to the observation. */
      engagement: Record<string, unknown>;
    }
  | {
      ok: false;
      reasonCode: MasteryObservationRejectionCode;
      detail: string;
      httpStatus: 400 | 409;
    };

function refuse(
  reasonCode: MasteryObservationRejectionCode,
  detail: string,
  httpStatus: 400 | 409 = 400,
): CompletionObservationVerdict {
  return { ok: false, reasonCode, detail, httpStatus };
}

/** Whether a body is a v2 observation payload (vs the legacy count-only body). */
export function isObservationContractBody(body: unknown): boolean {
  return (
    !!body &&
    typeof body === "object" &&
    (body as Record<string, unknown>).contractVersion ===
      LESSON_COMPLETION_OBSERVATION_CONTRACT_VERSION
  );
}

/** Content version the server issues for the beats it served. */
export function servedContentVersion(servedItems: unknown[]): string {
  return computeContentVersion(servedItems.map(withoutDerivedAnnotations));
}

/**
 * task-support@v1: `taskUnderstanding` is a server-DERIVED annotation over a
 * step's own prompt (relation-word anchors), not content. It is excluded so
 * an unchanged template keeps the content version — and any correction
 * quarantine recorded against it — that it had before annotations existed.
 * A bound task-support STEP is content and does change the version.
 */
function withoutDerivedAnnotations(item: unknown): unknown {
  if (!item || typeof item !== "object" || Array.isArray(item) || !("taskUnderstanding" in item)) return item;
  const { taskUnderstanding: _derived, ...rest } = item as Record<string, unknown>;
  return rest;
}

function normalizeKey(value: unknown): string {
  return String(value ?? "")
    .trim()
    .toLowerCase();
}

/** Re-grade one observation against the served beat's answer key. */
export function gradeAgainstServedItem(
  beat: ServedBeat | undefined,
  observation: LessonItemObservation,
): { serverCorrect?: boolean; verifiable: boolean } {
  const surface = beat?.surface;
  if (!surface) return { verifiable: false };
  if (observation.responseKind === "choice") {
    const choice = surface.choices?.find((c) => c.id === observation.responseKey);
    if (choice && typeof choice.correct === "boolean") {
      return { serverCorrect: choice.correct, verifiable: true };
    }
    if (surface.correctAnswer !== undefined && surface.correctAnswer !== null) {
      return {
        serverCorrect: normalizeKey(observation.responseKey) === normalizeKey(surface.correctAnswer),
        verifiable: true,
      };
    }
    return { verifiable: false };
  }
  if (observation.responseKind === "math" || observation.responseKind === "number_line") {
    if (surface.correctAnswer === undefined || surface.correctAnswer === null) {
      return { verifiable: false };
    }
    return {
      serverCorrect: normalizeKey(observation.responseKey) === normalizeKey(surface.correctAnswer),
      verifiable: true,
    };
  }
  // Voice / free text / scratch pad are process evidence — never auto-graded.
  return { verifiable: false };
}

/**
 * Validate + re-grade a completion body against the served session.
 * Never throws; every refusal is a closed reason code.
 */
export function validateCompletionObservations(
  body: unknown,
  session: ServedSessionFacts,
  now: Date = new Date(),
): CompletionObservationVerdict {
  const smuggled = findClientMasteryKeys(body);
  if (smuggled.length > 0) {
    return refuse("CLIENT_MASTERY_REJECTED", `client-supplied mastery keys: ${smuggled.join(",")}`);
  }
  // The wire body carries engagement siblings (beatsCompleted, beatsTotal,
  // …) next to the observation; split them off before the strict schema.
  // Anything outside the two closed lists is still refused.
  const split = splitCompletionBody(body);
  if (split.unknownKeys.length > 0) {
    return refuse(
      "OBSERVATION_CONTRACT_VERSION_UNSUPPORTED",
      `unrecognized key(s) in completion body: ${split.unknownKeys.join(",")}`,
    );
  }
  const parsed = lessonCompletionObservationSchema.safeParse(split.observation);
  if (!parsed.success) {
    const issue = parsed.error.issues[0];
    const path = issue?.path.join(".") ?? "";
    const message = issue?.message ?? "invalid";
    if (/evidenceHash/.test(message)) {
      return refuse("EVIDENCE_HASH_MISMATCH", message);
    }
    if (/duplicate observation/.test(message)) {
      return refuse("DUPLICATE_OBSERVATION", message);
    }
    if (path === "attemptId") return refuse("ATTEMPT_ID_MISSING", message);
    if (path === "contentVersion") return refuse("CONTENT_VERSION_MISSING", message);
    if (path.startsWith("timings") || /responseMs|capturedAt/.test(path)) {
      return refuse("IMPOSSIBLE_TIMING", `${path}: ${message}`);
    }
    return refuse("OBSERVATION_CONTRACT_VERSION_UNSUPPORTED", `${path}: ${message}`);
  }
  const payload = parsed.data as LessonCompletionObservation;

  // Identity echoes must match the session this service served.
  if (payload.sessionId !== session.sessionId) {
    return refuse("CROSS_TENANT_ID", "sessionId does not match the session being completed");
  }
  if (payload.learnerId && payload.learnerId !== session.learnerId) {
    return refuse("CROSS_TENANT_ID", "learnerId does not match the session's learner");
  }
  if (payload.tenantId && payload.tenantId !== session.tenantId) {
    return refuse("CROSS_TENANT_ID", "tenantId does not match the session's tenant");
  }

  // Idempotency + tamper: an accepted attempt replays byte-for-byte or not at all.
  if (session.priorCompletion) {
    if (session.priorCompletion.attemptId === payload.attemptId) {
      if (session.priorCompletion.evidenceHash !== payload.evidenceHash) {
        return refuse(
          "EVIDENCE_HASH_MISMATCH",
          "replay of an accepted attempt with a different evidence body",
          409,
        );
      }
    } else {
      return refuse("DUPLICATE_COMPLETION", "session already completed by another attempt", 409);
    }
  } else if (session.status === "COMPLETED") {
    return refuse("DUPLICATE_COMPLETION", "session already completed", 409);
  }
  if (!session.priorCompletion && session.status !== "IN_PROGRESS" && session.status !== "CONTENT_READY") {
    return refuse("SESSION_NOT_ACTIVE", `session status ${session.status}`);
  }

  // Content the client rendered must be the content this service served.
  const contentVersion = servedContentVersion(session.servedItems);
  if (payload.contentVersion !== contentVersion) {
    return refuse("STALE_CONTENT_VERSION", "payload was built against a different served plan");
  }
  if (
    payload.curriculumVersionId !== undefined &&
    payload.curriculumVersionId !== null &&
    (session.curriculumVersionId ?? null) !== payload.curriculumVersionId
  ) {
    return refuse("STALE_CURRICULUM_VERSION", "curriculumVersionId differs from the session's");
  }

  // Timings: the session's own clock is the reference.
  const skew = OBSERVATION_TIMING_BOUNDS.clockSkewMs;
  const startedAt = Date.parse(payload.timings.startedAt);
  const completedAt = Date.parse(payload.timings.completedAt);
  if (startedAt < session.startedAt.getTime() - skew) {
    return refuse("IMPOSSIBLE_TIMING", "startedAt precedes the session start");
  }
  if (completedAt > now.getTime() + skew) {
    return refuse("IMPOSSIBLE_TIMING", "completedAt is in the future");
  }
  if (completedAt - startedAt > OBSERVATION_TIMING_BOUNDS.maxSessionMs) {
    return refuse("IMPOSSIBLE_TIMING", "session span exceeds the maximum");
  }

  const servedById = new Map(session.servedItems.map((b) => [b.id, b] as const));
  const known = new Set(session.knownSkillIds);
  let totalResponseMs = 0;
  const graded: GradedObservation[] = [];
  for (const o of payload.observations) {
    const beat = servedById.get(o.itemId);
    if (!beat) return refuse("UNKNOWN_ITEM", `item ${o.itemId} was not served in this session`);
    if (o.skillId && !known.has(o.skillId)) {
      return refuse("UNKNOWN_SKILL", `skill ${o.skillId} is not known to this session`);
    }
    const capturedAt = Date.parse(o.capturedAt);
    if (capturedAt < startedAt - skew || capturedAt > completedAt + skew) {
      return refuse("IMPOSSIBLE_TIMING", `item ${o.itemId} captured outside the session window`);
    }
    const isGraded = typeof o.correct === "boolean";
    if (isGraded && o.responseMs < OBSERVATION_TIMING_BOUNDS.minResponseMs) {
      return refuse("IMPOSSIBLE_TIMING", `item ${o.itemId} answered in ${o.responseMs}ms`);
    }
    totalResponseMs += o.responseMs;
    const verdict = gradeAgainstServedItem(beat, o);
    graded.push({
      ...o,
      serverCorrect: verdict.serverCorrect,
      verifiable: verdict.verifiable,
      clientDisagreed:
        verdict.verifiable && typeof o.correct === "boolean" && o.correct !== verdict.serverCorrect,
    });
  }
  if (totalResponseMs > payload.timings.activeMs + skew) {
    return refuse("IMPOSSIBLE_TIMING", "sum of item response times exceeds activeMs");
  }

  const verifiableItems = graded.filter((g) => g.verifiable);
  const reportedItems = graded.filter((g) => typeof g.correct === "boolean" || g.verifiable);
  const verified =
    verifiableItems.length > 0
      ? {
          correct: verifiableItems.filter((g) => g.serverCorrect === true).length,
          attempted: verifiableItems.length,
        }
      : null;
  const reported =
    reportedItems.length > 0
      ? {
          correct: reportedItems.filter((g) =>
            g.verifiable ? g.serverCorrect === true : g.correct === true,
          ).length,
          attempted: reportedItems.length,
        }
      : null;

  return {
    ok: true,
    payload,
    contentVersion,
    observations: graded,
    verified,
    reported,
    replay: !!session.priorCompletion && session.priorCompletion.attemptId === payload.attemptId,
    servedGradableItems: session.servedItems.filter((b) => servedItemHasAnswerKey(b)).length,
    engagement: split.engagement,
  };
}

/** Re-export for callers that build a client-side payload in tests. */
export { computeObservationEvidenceHash };
