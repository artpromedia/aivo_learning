/**
 * abc-design §A — domain item bank access layer.
 *
 * THE answer-key rule: `domainItemForClient` is the ONLY projection a client
 * response may use — it drops `answerKey` and every review/admin-only field.
 * Scoring paths read the row directly and never serialize it.
 *
 * Scoring pipeline (`scoreBankedDomainResponse`):
 *   1. idempotent replay — an already-recorded `idempotency_key` returns the
 *      same persisted outcome (no double credit);
 *   2. the item must be `approved` — draft/in_review/retired items stay
 *      recorded-unscored (zero mastery/stars);
 *   2b. the submitted envelope's schema (and the serving step's) must equal
 *      the item's schema — a mismatch is recorded `malformed`, never scored;
 *   3. `scoring_mode = 'auto'` runs the schema scorer and feeds mastery on
 *      correct/incorrect; `adult_review` records the response + enqueues a
 *      pending review row; `unscored` records only.
 *   3b. a P8 whole-learner `not_yet` (BH-02) is persisted as its own result:
 *      never incorrect, never mastery, never a calibration attempt — the
 *      answer route keeps the step current and offers the next hint.
 *   4. auto scores update `domain_item_stats` (p-value calibration flagging
 *      at >=30 attempts, p<0.10 or p>0.95 — flag only, never auto-retire).
 */
import { and, desc, eq, sql } from "drizzle-orm";
import {
  WHOLE_LEARNER_LITERACY_SCHEMA,
  WHOLE_LEARNER_SENSITIVE_TOPICS,
  domainItems,
  domainItemResponses,
  domainItemStats,
  domainResponseReviews,
  isWholeLearnerSensitiveTopic,
} from "@aivo/db";
import { domainScorerFor, SCORER_VERSION, type DomainScoreResult } from "./domain-scorers.js";
import type { NumeralLocaleContext } from "@aivo/i18n-contract/numerals";

export interface WholeLearnerItemIssue {
  code: "policy_topic_required" | "policy_topic_mismatch";
  /** `payload.policyTopic` or `answerKey.payload.policyTopic`. */
  path: string;
  message: string;
}

const isRecord = (v: unknown): v is Record<string, unknown> => !!v && typeof v === "object" && !Array.isArray(v);

/**
 * BH-09 governance for health-literacy items (VIG-LIT@v1): a SENSITIVE card
 * — any `sensitivity` other than "general"; a missing one is sensitive,
 * never the other way — must name the district-policy topic the resolver
 * gates it on (`policyTopic`, one of the six sensitive topics) in the
 * learner-visible payload the step carries after hydration and, when the
 * server-only answer key carries a payload, there too; the two must agree.
 * A sensitive card the bank let through without a topic would only ever be
 * withheld (`topic_unknown`), so it never reaches review or approval.
 * Checked at create, submit and approve like the task-support validator;
 * empty = valid. Every other schema: no issues.
 */
export function wholeLearnerItemIssues(row: { schema: string; payload: unknown; answerKey: unknown }): WholeLearnerItemIssue[] {
  if (row.schema !== WHOLE_LEARNER_LITERACY_SCHEMA) return [];
  const issues: WholeLearnerItemIssue[] = [];
  const views: Array<[string, unknown]> = [
    ["payload", row.payload],
    ["answerKey.payload", isRecord(row.answerKey) ? row.answerKey.payload : undefined],
  ];
  const named = new Map<string, string>();
  for (const [path, value] of views) {
    if (!isRecord(value)) continue;
    if (value.sensitivity === "general") continue;
    if (isWholeLearnerSensitiveTopic(value.policyTopic)) {
      named.set(path, value.policyTopic);
      continue;
    }
    issues.push({
      code: "policy_topic_required",
      path: `${path}.policyTopic`,
      message: `a sensitive ${WHOLE_LEARNER_LITERACY_SCHEMA} item must name its district-policy topic (one of ${WHOLE_LEARNER_SENSITIVE_TOPICS.join(", ")})`,
    });
  }
  if (named.size === 2 && new Set(named.values()).size !== 1) {
    issues.push({
      code: "policy_topic_mismatch",
      path: "answerKey.payload.policyTopic",
      message: `policyTopic differs between payload (${named.get("payload")}) and answerKey.payload (${named.get("answerKey.payload")})`,
    });
  }
  return issues;
}


export type DomainItemStatus = "draft" | "in_review" | "approved" | "retired";
export type DomainScoringMode = "auto" | "adult_review" | "unscored";

export interface DomainItemRow {
  id: string;
  itemKey: string;
  version: number;
  schema: string;
  construct: string;
  payload: unknown;
  answerKey: unknown;
  scoringMode: string;
  rubric: unknown;
  status: string;
  authoredBy: string | null;
  reviewedBy: string | null;
}

/** The only shape a client may receive — answerKey stripped by construction. */
export function domainItemForClient(item: DomainItemRow) {
  return {
    itemId: item.id,
    itemKey: item.itemKey,
    version: item.version,
    schema: item.schema,
    construct: item.construct,
    payload: item.payload,
    scoringMode: item.scoringMode,
  };
}

export interface DomainScoreOutcome {
  /** Null when the response was recorded against a missing/unapproved item. */
  itemId: string | null;
  itemVersion: number;
  scorerVersion: string | null;
  result: DomainScoreResult | "recorded" | "pending_review";
  /** Only correct/incorrect feed mastery via the existing evidence path. */
  feedsMastery: boolean;
  correct: boolean | null;
  replayed: boolean;
  responseId: string;
}

const CALIBRATION_MIN_ATTEMPTS = 30;
const CALIBRATION_LOW = 0.1;
const CALIBRATION_HIGH = 0.95;

/**
 * One atomic upsert — attempts/correct increment in SQL (no read-then-write
 * race), then the flag is computed from the POST-update row inside the same
 * statement's RETURNING read.
 */
export async function updateCalibrationStats(db: any, item: DomainItemRow, correct: boolean): Promise<void> {
  const [row] = await db
    .insert(domainItemStats)
    .values({
      itemId: item.id,
      itemVersion: item.version,
      attempts: 1,
      correct: correct ? 1 : 0,
      pValue: correct ? 1 : 0,
    })
    .onConflictDoUpdate({
      target: domainItemStats.itemId,
      set: {
        itemVersion: item.version,
        attempts: sql`${domainItemStats.attempts} + 1`,
        correct: sql`${domainItemStats.correct} + ${correct ? 1 : 0}`,
        pValue: sql`(${domainItemStats.correct} + ${correct ? 1 : 0})::float / (${domainItemStats.attempts} + 1)`,
        updatedAt: new Date(),
      },
    })
    .returning({ attempts: domainItemStats.attempts, correct: domainItemStats.correct, flaggedAt: domainItemStats.flaggedAt, flagReason: domainItemStats.flagReason });
  const attempts = row?.attempts ?? 1;
  const correctCount = row?.correct ?? 0;
  const p = correctCount / attempts;
  if (attempts >= CALIBRATION_MIN_ATTEMPTS && (p < CALIBRATION_LOW || p > CALIBRATION_HIGH) && !row?.flaggedAt) {
    await db
      .update(domainItemStats)
      .set({
        flaggedAt: new Date(),
        flagReason: p < CALIBRATION_LOW ? "calibration_low_p" : "calibration_high_p",
      })
      .where(eq(domainItemStats.itemId, item.id));
  }
}

/**
 * Resolve a banked item for serving/scoring: itemKey + version, approved
 * items only count for scoring; missing/unapproved → null (recorded path).
 */
export async function loadDomainItem(
  db: any,
  itemKey: string,
  version: number,
): Promise<DomainItemRow | null> {
  const [row] = await db
    .select()
    .from(domainItems)
    .where(and(eq(domainItems.itemKey, itemKey), eq(domainItems.version, version)))
    .limit(1);
  return (row as DomainItemRow | undefined) ?? null;
}

/**
 * Score (or record) a banked domain response inside the answer transaction.
 * `idempotencyKey` is the attempt's clientEventId — a replay returns the
 * persisted outcome verbatim.
 */
export async function scoreBankedDomainResponse(
  db: any,
  input: {
    tenantId: string;
    learnerId: string;
    sessionId: string;
    stepId: string;
    itemKey: string;
    itemVersion: number;
    /**
     * The bare value the schema scorer reads — `domainResponse.value`,
     * NEVER the `{ schema, value }` envelope (CHR-SEQ reads `value.order`).
     */
    response: unknown;
    /**
     * The schema the submitted envelope declares (`domainResponse.schema`).
     * When given, it must equal the item's schema before any scorer runs.
     * The answer route always passes it.
     */
    responseSchema?: string;
    /**
     * The serving step's `domainTask.schema`. When given, it must equal the
     * item's schema too (a step bound to another schema is never scored).
     */
    stepSchema?: string;
    /**
     * What `domain_item_responses.response` keeps for audit. The answer
     * route passes the full submitted envelope; defaults to `response`.
     */
    persistedResponse?: unknown;
    idempotencyKey: string;
    /** K-T3: the answer locale and the learner's response language (typed numeric cells). */
    numeralLocale?: NumeralLocaleContext;
  },
): Promise<DomainScoreOutcome> {
  // Scoped replay: the client-chosen idempotency key (attempt clientEventId)
  // is only authoritative within its (tenant, session, step) — the same key
  // from another learner's session is a different attempt entirely.
  const [prior] = await db
    .select({ id: domainItemResponses.id, result: domainItemResponses.result, itemId: domainItemResponses.itemId, scorerVersion: domainItemResponses.scorerVersion, itemVersion: domainItemResponses.itemVersion })
    .from(domainItemResponses)
    .where(and(
      eq(domainItemResponses.tenantId, input.tenantId),
      eq(domainItemResponses.sessionId, input.sessionId),
      eq(domainItemResponses.stepId, input.stepId),
      eq(domainItemResponses.idempotencyKey, input.idempotencyKey),
    ))
    .limit(1);
  if (prior) {
    const result = prior.result as DomainScoreOutcome["result"];
    return {
      itemId: prior.itemId ?? null,
      itemVersion: prior.itemVersion ?? input.itemVersion,
      scorerVersion: prior.scorerVersion ?? null,
      result,
      feedsMastery: result === "correct" || result === "incorrect",
      correct: result === "correct" ? true : result === "incorrect" ? false : null,
      replayed: true,
      responseId: prior.id,
    };
  }

  const item = await loadDomainItem(db, input.itemKey, input.itemVersion);
  const record = async (result: DomainScoreOutcome["result"], scorerVersion: string | null, scoredAt: Date | null) => {
    const [row] = await db
      .insert(domainItemResponses)
      .values({
        tenantId: input.tenantId,
        learnerId: input.learnerId,
        sessionId: input.sessionId,
        stepId: input.stepId,
        itemId: item?.id ?? null,
        itemVersion: input.itemVersion,
        scorerVersion,
        response: (input.persistedResponse !== undefined ? input.persistedResponse : input.response) ?? {},
        result,
        scoredAt,
        idempotencyKey: input.idempotencyKey,
      })
      .returning({ id: domainItemResponses.id });
    return row.id as string;
  };

  // Unapproved/missing item or unscored mode → recorded, zero credit.
  if (!item || item.status !== "approved" || item.scoringMode === "unscored") {
    const responseId = await record("recorded", null, null);
    return { itemId: item?.id ?? null, itemVersion: input.itemVersion, scorerVersion: null, result: "recorded", feedsMastery: false, correct: null, replayed: false, responseId };
  }

  // A response declared under another schema than the item's (or served by
  // a step bound to another schema) is not an answer to this item: it is
  // never scored, never queued for review and never credited — recorded as
  // `malformed`, with no calibration update. Schema ids are compared
  // exactly, version included ("CHR-SEQ@v1").
  const schemaMismatch =
    (input.responseSchema !== undefined && input.responseSchema !== item.schema) ||
    (input.stepSchema !== undefined && input.stepSchema !== item.schema);
  if (schemaMismatch) {
    const responseId = await record("malformed", SCORER_VERSION, new Date());
    return { itemId: item.id, itemVersion: item.version, scorerVersion: SCORER_VERSION, result: "malformed", feedsMastery: false, correct: null, replayed: false, responseId };
  }

  if (item.scoringMode === "adult_review") {
    const responseId = await record("pending_review", SCORER_VERSION, null);
    await db.insert(domainResponseReviews).values({
      responseId,
      rubricVersion: item.rubric && typeof item.rubric === "object" ? ((item.rubric as Record<string, unknown>).version as string | undefined) ?? null : null,
      aiSuggestion: null, // §A HYPOTHESIS resolved: no LLM gateway client exists — suggestion stays null.
      status: "pending",
    });
    return { itemId: item.id, itemVersion: item.version, scorerVersion: SCORER_VERSION, result: "pending_review", feedsMastery: false, correct: null, replayed: false, responseId };
  }

  const scorer = domainScorerFor(item.schema);
  if (!scorer || item.answerKey == null) {
    const responseId = await record("recorded", null, null);
    return { itemId: item.id, itemVersion: item.version, scorerVersion: null, result: "recorded", feedsMastery: false, correct: null, replayed: false, responseId };
  }

  const result = scorer(input.response, item.answerKey as Record<string, unknown>, input.numeralLocale);
  const feedsMastery = result === "correct" || result === "incorrect";
  const responseId = await record(result, SCORER_VERSION, new Date());
  if (feedsMastery) await updateCalibrationStats(db, item, result === "correct");
  return {
    itemId: item.id,
    itemVersion: item.version,
    scorerVersion: SCORER_VERSION,
    result,
    feedsMastery,
    correct: feedsMastery ? result === "correct" : null,
    replayed: false,
    responseId,
  };
}

/**
 * BH-02: how many `not_yet` responses this (tenant, session, step) already
 * holds — the answer route walks the step's own hint ladder with it (the
 * count INCLUDES the row the current attempt just wrote, so the first
 * not_yet reads 1 → hint 0). Never a grade: a not_yet row is kept work.
 */
export async function countNotYetResponses(
  db: any,
  input: { tenantId: string; sessionId: string; stepId: string },
): Promise<number> {
  const rows = await db
    .select({ id: domainItemResponses.id })
    .from(domainItemResponses)
    .where(and(
      eq(domainItemResponses.tenantId, input.tenantId),
      eq(domainItemResponses.sessionId, input.sessionId),
      eq(domainItemResponses.stepId, input.stepId),
      eq(domainItemResponses.result, "not_yet"),
    ));
  return rows.length;
}

/**
 * Adult review confirm/reject. A CONFIRMED decision REQUIRES an explicit
 * boolean `score.correct` — a missing score is a 400, never a silent
 * incorrect — and emits one mastery observation through the SAME outbox
 * path the lesson uses (source `adult_review`, reviewer id + rubric version
 * in the evidence). A repeated decide still 409s before any emit.
 */
export async function decideDomainReview(
  db: any,
  input: {
    responseId: string;
    reviewerId: string;
    decision: "confirmed" | "rejected";
    score?: { correct?: unknown };
    /** Skill the original lesson step exercised — the observation's skill_id. */
    skillId: string;
    learnerId: string;
    tenantId: string;
    sessionId: string;
    stepId: string;
    itemId: string | null;
    itemVersion: number;
  },
): Promise<{ ok: true; confirmedResult: boolean | null } | { ok: false; status: number; error: string }> {
  const [review] = await db
    .select()
    .from(domainResponseReviews)
    .where(eq(domainResponseReviews.responseId, input.responseId))
    .limit(1);
  if (!review) return { ok: false, status: 404, error: "review_not_found" };
  if (review.status !== "pending") return { ok: false, status: 409, error: "review_already_decided" };

  if (input.decision === "confirmed" && typeof input.score?.correct !== "boolean") {
    return { ok: false, status: 400, error: "score_required" };
  }

  await db
    .update(domainResponseReviews)
    .set({ status: input.decision, reviewerId: input.reviewerId, score: input.score ?? null, reviewedAt: new Date() })
    .where(eq(domainResponseReviews.id, review.id));

  if (input.decision === "confirmed") {
    const correct = input.score!.correct === true;
    await db
      .update(domainItemResponses)
      .set({ result: correct ? "correct" : "incorrect", scoredAt: new Date() })
      .where(eq(domainItemResponses.id, input.responseId));
    // Adult-confirmed scores reach mastery through the existing observation
    // path — the same learning.mastery_observations outbox event the lesson
    // completion emits, tagged source=adult_review with reviewer + rubric.
    // event_id keys off the step so this can never double-count.
    const { emitMasteryObservations } = await import("./mastery-signal-emitter.js");
    await emitMasteryObservations({
      db,
      tenantId: input.tenantId,
      learnerId: input.learnerId,
      sessionId: input.sessionId,
      movements: [],
      steps: [{
        stepId: input.stepId,
        skillId: input.skillId,
        correct,
        source: "adult_review",
        ...(input.itemId ? { itemId: input.itemId, itemVersion: input.itemVersion } : {}),
        meta: { reviewerId: input.reviewerId, rubricVersion: review.rubricVersion ?? null },
      }],
    });
    return { ok: true, confirmedResult: correct };
  }
  await db
    .update(domainItemResponses)
    .set({ result: "recorded" })
    .where(eq(domainItemResponses.id, input.responseId));
  return { ok: true, confirmedResult: null };
}

/**
 * Hydrate step.domainTask payloads from the bank before client projection:
 * a step whose domainTask carries an itemRef gets the APPROVED item's
 * learner-visible payload (answer_key never leaves the bank row). Missing,
 * unapproved or retired items leave the stored payload unchanged — the
 * surface still renders and the response lands as recorded/unscored.
 */
export async function hydrateDomainItemPayloads(db: any, lesson: { steps: Array<{ domainTask?: { itemRef?: { itemKey: string; version: number }; payload?: Record<string, unknown> } }> }): Promise<void> {
  for (const step of lesson.steps) {
    const ref = step.domainTask?.itemRef;
    if (!ref) continue;
    const item = await loadDomainItem(db, ref.itemKey, ref.version);
    if (item?.status === "approved") {
      step.domainTask!.payload = (item.payload ?? {}) as Record<string, unknown>;
    }
  }
}
