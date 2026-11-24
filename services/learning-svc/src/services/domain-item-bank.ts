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
 *   3c. C6: a CAD-NOTE / CAD-BEAT / SAGE-COMP / ECHO-COMM / HAR-ID value is
 *      first read against the item (services/banked-domain-response.ts).
 *      Only a readable answer reaches the scorer; an incomplete or
 *      unreadable one is recorded for repair, and an uncalibrated rhythm,
 *      expressive turn, optional disclosure, private check-in or unscored
 *      alternative is recorded unscored — none of them is ever incorrect,
 *      feeds mastery or counts as a calibration attempt.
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
import { domainScorerFor, PIXEL_CODE_SCHEMA, SCORER_VERSION, type DomainScoreResult } from "./domain-scorers.js";
import type { NumeralLocaleContext } from "@aivo/i18n-contract/numerals";
import { BANKED_RESPONSE_MAX_REPAIRS, type WholeLearnerEvidenceClassification } from "@aivo/lesson-shell";
import {
  bankedResponseEvidence,
  interpretBankedDomainResponse,
  interpretBankedUnscoredAlternate,
  isBankedResponseEvidence,
  servedBankedPayload,
  type BankedResponseEvidence,
  type BankedResponseInterpretation,
} from "./banked-domain-response.js";
import {
  codeRunBindingEquals,
  codeRunSourceDigest,
  isCodeRunLanguage,
  normalizeDeclaredCases,
  parseCodeRunReceipt,
  type CodeRunBinding,
} from "@aivo/security";
import type { CodeRunnerClient } from "./code-run-client.js";
import {
  WHOLE_LEARNER_EVIDENCE_VERSION,
  classifyWholeLearnerEvidence,
  isWholeLearnerSelfReportSchema,
  verifyWholeLearnerItemApproval,
  type WholeLearnerPersistedEvidence,
} from "./whole-learner-approval.js";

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

/**
 * The only shape a client may receive — answerKey stripped by construction.
 * The payload is the row's as stored: a learner-facing caller serves
 * `servedDomainItemForClient` so an unusable stimulus is left off.
 */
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

/** CR-A: the learner-facing projection — `domainItemForClient` with the stimulus check applied. */
export function servedDomainItemForClient(item: DomainItemRow) {
  return { ...domainItemForClient(item), payload: servedBankedPayload(item) };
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
  /**
   * B10 / Whole-Learner: the persisted `domain_item_responses.evidence` for
   * this attempt — for PIXEL-CODE the verified assessed-code receipt; for
   * Whole-Learner schemas the classified WholeLearnerPersistedEvidence.
   */
  evidence?: unknown;
  evidenceClassification?: WholeLearnerEvidenceClassification | null;
  /**
   * C6: how the response was read before scoring (CAD-NOTE / CAD-BEAT /
   * SAGE-COMP / ECHO-COMM / HAR-ID only). `disposition: "repair"` means
   * nothing was scored and the step must stay current. Read back from the
   * persisted row on replay; absent for rows written before C6.
   */
  interpretation?: BankedResponseEvidence | null;
}

/**
 * The C6 interpretation a persisted `evidence` payload carries: the payload
 * itself, or — for a Whole-Learner family (HAR-ID) whose evidence is the
 * classified Whole-Learner record — its `bankedResponse` member.
 */
export function bankedResponseEvidenceOf(evidence: unknown): BankedResponseEvidence | null {
  if (isBankedResponseEvidence(evidence)) return evidence;
  if (isRecord(evidence) && isBankedResponseEvidence(evidence.bankedResponse)) return evidence.bankedResponse;
  return null;
}

/** B10: the `evidence` column payload an assessed-code attempt persists. */
export const ASSESSED_CODE_EVIDENCE_VERSION = "assessed-code-evidence@v1";
export type AssessedCodeEvidence =
  | {
      kind: "code_run_receipt";
      evidenceVersion: typeof ASSESSED_CODE_EVIDENCE_VERSION;
      itemId: string;
      itemKey: string;
      itemVersion: number;
      runnerVersion: string;
      receiptId: string;
      receiptDigest: string;
      sourceDigest: string;
      binding: CodeRunBinding;
      /** The full verified receipt (inputs + recorded outputs per case). */
      receipt: unknown;
    }
  | {
      kind: "code_run";
      evidenceVersion: typeof ASSESSED_CODE_EVIDENCE_VERSION;
      itemId: string;
      itemKey: string;
      itemVersion: number;
      /**
       * no_program — the submission carried no program text;
       * language_undeclared — neither the submission nor the key names a runner language;
       * runner_unavailable — tutor-svc's fail-closed runner (or topology) refused → inconclusive;
       * receipt_unverifiable — the returned receipt failed its digest/shape check;
       * binding_mismatch — the receipt was issued for another task/item/version/session;
       * source_mismatch — the receipt ran a different program than submitted.
       */
      status: "no_program" | "language_undeclared" | "runner_unavailable" | "receipt_unverifiable" | "binding_mismatch" | "source_mismatch";
      reason?: string;
      detail?: string;
    };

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
    /**
     * B10: the sandboxed runner a PIXEL-CODE item's declared tests run
     * through (tutor-svc internal route). Absent → the runner is treated as
     * unavailable and the attempt is recorded `inconclusive`, never scored.
     */
    codeRunner?: CodeRunnerClient;
  },
): Promise<DomainScoreOutcome> {
  // Scoped replay: the client-chosen idempotency key (attempt clientEventId)
  // is only authoritative within its (tenant, session, step) — the same key
  // from another learner's session is a different attempt entirely.
  const [prior] = await db
    .select({ id: domainItemResponses.id, result: domainItemResponses.result, itemId: domainItemResponses.itemId, scorerVersion: domainItemResponses.scorerVersion, itemVersion: domainItemResponses.itemVersion, evidence: domainItemResponses.evidence })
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
    const priorClassification =
      isRecord(prior.evidence) && typeof prior.evidence.evidenceClassification === "string"
        ? (prior.evidence.evidenceClassification as WholeLearnerEvidenceClassification)
        : null;
    const feedsMastery =
      priorClassification !== "learner_self_report" &&
      (result === "correct" || result === "incorrect");
    const priorInterpretation = bankedResponseEvidenceOf(prior.evidence);
    return {
      itemId: prior.itemId ?? null,
      itemVersion: prior.itemVersion ?? input.itemVersion,
      scorerVersion: prior.scorerVersion ?? null,
      result,
      feedsMastery,
      correct: feedsMastery ? result === "correct" : null,
      replayed: true,
      responseId: prior.id,
      ...(prior.evidence != null ? { evidence: prior.evidence } : {}),
      ...(priorInterpretation ? { interpretation: priorInterpretation } : {}),
      ...(priorClassification ? { evidenceClassification: priorClassification } : {}),
    };
  }

  const item = await loadDomainItem(db, input.itemKey, input.itemVersion);
  const candidateSchema = item?.schema ?? input.stepSchema ?? input.responseSchema ?? null;
  const wlClassification = classifyWholeLearnerEvidence({
    schema: candidateSchema,
    scoringMode: item?.scoringMode ?? null,
  });
  const buildWlEvidence = (opts: {
    countsTowardMastery: boolean;
    approvalDigest?: string | null;
    rubricDigest?: string | null;
    withheldReason?: string | null;
  }): WholeLearnerPersistedEvidence | undefined => {
    if (!wlClassification || !candidateSchema) return undefined;
    return {
      kind: "whole_learner_evidence",
      evidenceVersion: WHOLE_LEARNER_EVIDENCE_VERSION,
      schema: candidateSchema,
      evidenceClassification: wlClassification,
      practiceOnly: !opts.countsTowardMastery,
      countsTowardMastery: opts.countsTowardMastery,
      approvalDigest: opts.approvalDigest ?? null,
      rubricDigest: opts.rubricDigest ?? null,
      ...(opts.withheldReason ? { withheldReason: opts.withheldReason } : {}),
    };
  };

  const record = async (result: DomainScoreOutcome["result"], scorerVersion: string | null, scoredAt: Date | null, evidence?: unknown) => {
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
        ...(evidence !== undefined ? { evidence } : {}),
      })
      .returning({ id: domainItemResponses.id });
    return row.id as string;
  };

  // The persisted evidence of a response the boundary read but did not
  // score: the interpretation itself, or — for a Whole-Learner family — the
  // classified Whole-Learner record with the interpretation inside it.
  const interpretedEvidence = (
    banked: BankedResponseEvidence,
    countsTowardMastery: boolean,
    binding: { contentDigest?: string | null; rubricDigest?: string | null } | null | undefined,
  ) => {
    const wl = buildWlEvidence({
      countsTowardMastery,
      approvalDigest: binding?.contentDigest ?? null,
      rubricDigest: binding?.rubricDigest ?? null,
    });
    return wl ? { ...wl, bankedResponse: banked } : banked;
  };
  // Record a reading that is not a scored answer. A repair request is
  // bounded: a client that cannot produce a readable response must never be
  // held on the step, so after BANKED_RESPONSE_MAX_REPAIRS requests the
  // attempt closes unscored, saying so. Never a calibration attempt.
  const recordUnscoredReading = async (
    view: { version: number; construct: string; scoringMode: string },
    interpretation: BankedResponseInterpretation,
    binding: { contentDigest?: string | null; rubricDigest?: string | null } | null | undefined,
  ): Promise<DomainScoreOutcome> => {
    let settled: BankedResponseInterpretation = interpretation;
    let attemptsRemaining = 0;
    if (interpretation.disposition === "repair") {
      const priorRepairs = await countBankedRepairs(db, { tenantId: input.tenantId, sessionId: input.sessionId, stepId: input.stepId });
      if (priorRepairs >= BANKED_RESPONSE_MAX_REPAIRS) {
        const { repair: _repair, ...rest } = interpretation;
        settled = { ...rest, disposition: "unscored", reasonCode: "repair_attempts_exhausted" };
      } else {
        attemptsRemaining = BANKED_RESPONSE_MAX_REPAIRS - priorRepairs - 1;
      }
    }
    const banked = bankedResponseEvidence(view, settled, {
      attemptsRemaining,
      unrepairedReason: settled === interpretation ? null : interpretation.reasonCode,
    });
    const unscoredEvidence = interpretedEvidence(banked, false, binding);
    const unscoredResult: DomainScoreResult = settled.status === "malformed" ? "malformed" : "inconclusive";
    const responseId = await record(unscoredResult, SCORER_VERSION, new Date(), unscoredEvidence);
    return {
      itemId: item?.id ?? null,
      itemVersion: item?.version ?? input.itemVersion,
      scorerVersion: SCORER_VERSION,
      result: unscoredResult,
      feedsMastery: false,
      correct: null,
      replayed: false,
      responseId,
      evidence: unscoredEvidence,
      interpretation: banked,
      ...(wlClassification ? { evidenceClassification: wlClassification } : {}),
    };
  };

  // CR-A: the explicitly unscored alternative is read FIRST, for every
  // banked domain schema and whatever state the bank row is in (missing,
  // unapproved, unscored, adult review, no scorer). It is the learner's pass
  // on a task whose renderer cannot be used: never scored, never queued for
  // an adult to grade, never a calibration attempt. It must still be
  // declared under the step's own schema; anything else falls through to
  // the mismatch rule below.
  const alternateSchema = item?.schema ?? input.stepSchema ?? input.responseSchema ?? null;
  const alternateDeclared =
    alternateSchema !== null &&
    (input.responseSchema === undefined || input.responseSchema === alternateSchema) &&
    (input.stepSchema === undefined || input.stepSchema === alternateSchema);
  const alternate = alternateDeclared
    ? interpretBankedUnscoredAlternate({ schema: alternateSchema, construct: item?.construct ?? "" }, input.response)
    : null;
  if (alternate) {
    const approval = item && item.status === "approved" ? verifyWholeLearnerItemApproval(item) : null;
    return recordUnscoredReading(
      { version: item?.version ?? input.itemVersion, construct: item?.construct ?? "", scoringMode: item?.scoringMode ?? "unscored" },
      alternate,
      approval?.ok ? approval.binding : null,
    );
  }

  // Unapproved/missing item or unscored mode → recorded, zero credit.
  if (!item || item.status !== "approved" || item.scoringMode === "unscored") {
    const unscoredApproval =
      item && item.status === "approved" ? verifyWholeLearnerItemApproval(item) : null;
    const wlEvidence = buildWlEvidence({
      countsTowardMastery: false,
      approvalDigest: unscoredApproval?.ok ? (unscoredApproval.binding?.contentDigest ?? null) : null,
      rubricDigest: unscoredApproval?.ok ? (unscoredApproval.binding?.rubricDigest ?? null) : null,
      withheldReason: unscoredApproval && !unscoredApproval.ok ? unscoredApproval.reason : null,
    });
    const responseId = await record("recorded", null, null, wlEvidence);
    return {
      itemId: item?.id ?? null,
      itemVersion: input.itemVersion,
      scorerVersion: null,
      result: "recorded",
      feedsMastery: false,
      correct: null,
      replayed: false,
      responseId,
      ...(wlEvidence ? { evidence: wlEvidence } : {}),
      ...(wlClassification ? { evidenceClassification: wlClassification } : {}),
    };
  }

  // Whole-Learner digest & scope verification: an item whose content, rubric,
  // or pack digest drifted after approval is recorded neutrally, never scored.
  const approvalCheck = verifyWholeLearnerItemApproval(item);
  if (!approvalCheck.ok) {
    const wlEvidence = buildWlEvidence({
      countsTowardMastery: false,
      withheldReason: approvalCheck.reason,
    });
    const responseId = await record("recorded", null, null, wlEvidence);
    return {
      itemId: item.id,
      itemVersion: item.version,
      scorerVersion: null,
      result: "recorded",
      feedsMastery: false,
      correct: null,
      replayed: false,
      responseId,
      ...(wlEvidence ? { evidence: wlEvidence } : {}),
      ...(wlClassification ? { evidenceClassification: wlClassification } : {}),
    };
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
    const wlEvidence = buildWlEvidence({
      countsTowardMastery: false,
      approvalDigest: approvalCheck.binding?.contentDigest ?? null,
      rubricDigest: approvalCheck.binding?.rubricDigest ?? null,
    });
    const responseId = await record("malformed", SCORER_VERSION, new Date(), wlEvidence);
    return {
      itemId: item.id,
      itemVersion: item.version,
      scorerVersion: SCORER_VERSION,
      result: "malformed",
      feedsMastery: false,
      correct: null,
      replayed: false,
      responseId,
      ...(wlEvidence ? { evidence: wlEvidence } : {}),
      ...(wlClassification ? { evidenceClassification: wlClassification } : {}),
    };
  }

  // Self-report Whole-Learner schemas NEVER enter adult grading queues and
  // NEVER feed mastery, even if item metadata wrongly set `adult_review`.
  if (isWholeLearnerSelfReportSchema(item.schema) && item.scoringMode === "adult_review") {
    const wlEvidence = buildWlEvidence({
      countsTowardMastery: false,
      approvalDigest: approvalCheck.binding?.contentDigest ?? null,
      rubricDigest: approvalCheck.binding?.rubricDigest ?? null,
    });
    const responseId = await record("recorded", null, null, wlEvidence);
    return {
      itemId: item.id,
      itemVersion: item.version,
      scorerVersion: null,
      result: "recorded",
      feedsMastery: false,
      correct: null,
      replayed: false,
      responseId,
      ...(wlEvidence ? { evidence: wlEvidence } : {}),
      evidenceClassification: "learner_self_report",
    };
  }

  if (item.scoringMode === "adult_review") {
    const wlEvidence = buildWlEvidence({
      countsTowardMastery: false,
      approvalDigest: approvalCheck.binding?.contentDigest ?? null,
      rubricDigest: approvalCheck.binding?.rubricDigest ?? null,
    });
    const responseId = await record("pending_review", SCORER_VERSION, null, wlEvidence);
    await db.insert(domainResponseReviews).values({
      responseId,
      rubricVersion: item.rubric && typeof item.rubric === "object" ? ((item.rubric as Record<string, unknown>).version as string | undefined) ?? null : null,
      aiSuggestion: null, // §A HYPOTHESIS resolved: no LLM gateway client exists — suggestion stays null.
      status: "pending",
    });
    return {
      itemId: item.id,
      itemVersion: item.version,
      scorerVersion: SCORER_VERSION,
      result: "pending_review",
      feedsMastery: false,
      correct: null,
      replayed: false,
      responseId,
      ...(wlEvidence ? { evidence: wlEvidence } : {}),
      ...(wlClassification ? { evidenceClassification: wlClassification } : {}),
    };
  }

  const scorer = domainScorerFor(item.schema);
  if (!scorer || item.answerKey == null) {
    const wlEvidence = buildWlEvidence({
      countsTowardMastery: false,
      approvalDigest: approvalCheck.binding?.contentDigest ?? null,
      rubricDigest: approvalCheck.binding?.rubricDigest ?? null,
    });
    const responseId = await record("recorded", null, null, wlEvidence);
    return {
      itemId: item.id,
      itemVersion: item.version,
      scorerVersion: null,
      result: "recorded",
      feedsMastery: false,
      correct: null,
      replayed: false,
      responseId,
      ...(wlEvidence ? { evidence: wlEvidence } : {}),
      ...(wlClassification ? { evidenceClassification: wlClassification } : {}),
    };
  }

  // B10: a PIXEL-CODE submission is scored from a receipt the RUNNER issued
  // for this exact program, under this exact task binding — obtained here,
  // server-side, from the item's server-only declared tests. The client's
  // own execution output (or any receipt it sends) is never what is scored.
  let scoredValue: unknown = input.response;
  let evidence: AssessedCodeEvidence | WholeLearnerPersistedEvidence | BankedResponseEvidence | undefined;
  if (item.schema === PIXEL_CODE_SCHEMA) {
    const prepared = await prepareAssessedCodeResponse(
      input.response,
      item,
      {
        tenantId: input.tenantId,
        learnerId: input.learnerId,
        sessionId: input.sessionId,
        stepId: input.stepId,
        itemKey: input.itemKey,
        itemVersion: input.itemVersion,
      },
      input.codeRunner ?? null,
    );
    scoredValue = prepared.value;
    evidence = prepared.evidence;
  }

  // C6: read the value against THIS item before any scorer sees it. A
  // response that is not a readable answer to the item's scored construct
  // is recorded with what it was instead — never scored, never a
  // calibration attempt. A readable one reaches the scorer in the shape the
  // scorer has always read. Other families return null: untouched.
  const interpretation = interpretBankedDomainResponse(item, input.response);
  // The interpretation rides inside the Whole-Learner evidence for a
  // Whole-Learner family (HAR-ID), and is the evidence itself otherwise.
  if (interpretation && interpretation.disposition !== "scored") {
    return recordUnscoredReading(item, interpretation, approvalCheck.binding);
  }
  if (interpretation) scoredValue = interpretation.scorerValue;

  const result = scorer(scoredValue, item.answerKey as Record<string, unknown>, input.numeralLocale);
  const feedsMastery =
    !isWholeLearnerSelfReportSchema(item.schema) &&
    (result === "correct" || result === "incorrect");
  // A readable answer the scorer still could not judge stays unscored.
  const banked = interpretation
    ? bankedResponseEvidence(item, feedsMastery ? interpretation : { ...interpretation, disposition: "unscored" })
    : null;
  if (banked) {
    evidence = interpretedEvidence(banked, feedsMastery, approvalCheck.binding);
  } else if (evidence === undefined) {
    evidence = buildWlEvidence({
      countsTowardMastery: feedsMastery,
      approvalDigest: approvalCheck.binding?.contentDigest ?? null,
      rubricDigest: approvalCheck.binding?.rubricDigest ?? null,
    });
  }
  const responseId = await record(result, SCORER_VERSION, new Date(), evidence);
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
    ...(evidence !== undefined ? { evidence } : {}),
    ...(banked ? { interpretation: banked } : {}),
    ...(wlClassification ? { evidenceClassification: wlClassification } : {}),
  };
}

/**
 * C6: how many repair requests this (tenant, session, step) already holds.
 * Read from the persisted interpretations, so a replay or another device
 * counts the same.
 */
async function countBankedRepairs(
  db: any,
  input: { tenantId: string; sessionId: string; stepId: string },
): Promise<number> {
  const rows = await db
    .select({ evidence: domainItemResponses.evidence })
    .from(domainItemResponses)
    .where(and(
      eq(domainItemResponses.tenantId, input.tenantId),
      eq(domainItemResponses.sessionId, input.sessionId),
      eq(domainItemResponses.stepId, input.stepId),
    ));
  return rows.filter((row: { evidence: unknown }) => bankedResponseEvidenceOf(row.evidence)?.disposition === "repair").length;
}

/**
 * B10 — obtain and verify the assessed-code receipt for one PIXEL-CODE
 * submission. Returns the value the scorer reads (the submission with the
 * verified `receipt` attached, or marked `runnerUnavailable`) and the
 * evidence row payload. Nothing here decides correctness: the scorer judges
 * the receipt's recorded outputs against the key's declared cases.
 *
 *   - no `program` string → the scorer's `malformed` (evidence no_program);
 *   - no runner language on the submission or the key → malformed;
 *   - invalid declared tests on the key → the scorer's `invalid` (no run);
 *   - runner absent/unavailable/unreachable → `inconclusive`;
 *   - a receipt whose digest, binding or source digest does not match →
 *     the scorer's `malformed` (the receipt is dropped, its reason kept).
 */
async function prepareAssessedCodeResponse(
  value: unknown,
  item: DomainItemRow,
  binding: CodeRunBinding,
  runner: CodeRunnerClient | null,
): Promise<{ value: unknown; evidence: AssessedCodeEvidence }> {
  const base = { evidenceVersion: ASSESSED_CODE_EVIDENCE_VERSION, itemId: item.id, itemKey: item.itemKey, itemVersion: item.version } as const;
  const submitted = isRecord(value) ? value : {};
  const program = typeof submitted.program === "string" && submitted.program.trim() !== "" ? submitted.program : null;
  if (!program) {
    return { value: { ...submitted, receipt: null }, evidence: { kind: "code_run", ...base, status: "no_program" } };
  }
  const key = isRecord(item.answerKey) ? item.answerKey : {};
  const language = isCodeRunLanguage(submitted.language) ? submitted.language : isCodeRunLanguage(key.language) ? key.language : null;
  if (!language) {
    return { value: { ...submitted, receipt: null }, evidence: { kind: "code_run", ...base, status: "language_undeclared" } };
  }
  const declared = normalizeDeclaredCases(key.tests);
  if (!declared) {
    // The scorer reports the key defect (`invalid`); nothing is run for it.
    return { value: { ...submitted, receipt: null }, evidence: { kind: "code_run", ...base, status: "runner_unavailable", reason: "key_tests_invalid" } };
  }
  if (!runner) {
    return {
      value: { ...submitted, receipt: null, runnerUnavailable: true },
      evidence: { kind: "code_run", ...base, status: "runner_unavailable", reason: "no_runner_configured" },
    };
  }
  let outcome: Awaited<ReturnType<CodeRunnerClient["run"]>>;
  try {
    outcome = await runner.run({ language, source: program, binding, cases: declared });
  } catch (err) {
    outcome = { ok: false, code: "code_runner_unreachable", detail: err instanceof Error ? err.message : String(err) };
  }
  if (!outcome.ok) {
    return {
      value: { ...submitted, receipt: null, runnerUnavailable: true },
      evidence: {
        kind: "code_run",
        ...base,
        status: "runner_unavailable",
        reason: outcome.code,
        ...(outcome.detail ? { detail: outcome.detail.slice(0, 300) } : {}),
      },
    };
  }
  const receipt = parseCodeRunReceipt(outcome.receipt);
  if (!receipt) {
    return { value: { ...submitted, receipt: null }, evidence: { kind: "code_run", ...base, status: "receipt_unverifiable" } };
  }
  if (!codeRunBindingEquals(receipt.binding, binding)) {
    return { value: { ...submitted, receipt: null }, evidence: { kind: "code_run", ...base, status: "binding_mismatch" } };
  }
  if (receipt.sourceDigest !== codeRunSourceDigest(program) || receipt.language !== language) {
    return { value: { ...submitted, receipt: null }, evidence: { kind: "code_run", ...base, status: "source_mismatch" } };
  }
  return {
    value: { ...submitted, language, receipt },
    evidence: {
      kind: "code_run_receipt",
      ...base,
      runnerVersion: receipt.runnerVersion,
      receiptId: receipt.receiptId,
      receiptDigest: receipt.digest,
      sourceDigest: receipt.sourceDigest,
      binding: receipt.binding,
      receipt,
    },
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
 * B03 — the canonical skill binding of a reviewed response, resolved from the
 * ORIGINAL lesson session the response was recorded in, never from the
 * response's step id. `domain_item_responses.step_id` is a shell step id
 * ("s3"); the mastery graph keys on skill ids, so an observation written
 * under a step id credited a node that does not exist.
 *
 * Resolution (the same rule the lesson completion fold uses —
 * resolveGraphEvidenceKeying): the step's own `constructId` (a bridge/target
 * construct IS a graph skill) → the served template's primary graph skill →
 * the legacy display skillCode (pre-BX01 sessions only; flagged, never
 * silently). Consistency checks before anything is decided:
 *   - the session exists and belongs to the response's tenant AND learner;
 *   - the step exists in the served lesson;
 *   - the step's banked itemRef (key + version) matches the response's
 *     item id/version — a response cannot be confirmed against a different
 *     item version than the one it answered;
 *   - the item's rubric version equals the rubric the review was queued
 *     under, so a reviewer never scores under a rubric the learner was not
 *     assessed with.
 */
export type ReviewSkillBinding = {
  skillId: string;
  /** How the skill was resolved — recorded in the observation meta. */
  binding: "construct" | "graph_primary" | "legacy_display_code";
  /** practice_only sessions carry no graph evidence; the review is recorded but never moves mastery. */
  feedsMastery: boolean;
  subject: string | null;
  templateId: string | null;
  lessonVersion: number | null;
  sessionId: string;
  stepId: string;
};

export type ReviewBindingFailure = { ok: false; status: 404 | 409; error: string; detail?: string };

export async function resolveReviewSkillBinding(
  db: any,
  input: { tenantId: string; learnerId: string; sessionId: string; stepId: string; itemId: string | null; itemVersion: number; reviewRubricVersion: string | null },
): Promise<{ ok: true; binding: ReviewSkillBinding } | ReviewBindingFailure> {
  const { lessonSessions } = await import("@aivo/db");
  const [row] = await db
    .select({ id: lessonSessions.id, tenantId: lessonSessions.tenantId, learnerId: lessonSessions.learnerId, subject: lessonSessions.subject, sessionData: lessonSessions.sessionData })
    .from(lessonSessions)
    .where(eq(lessonSessions.id, input.sessionId))
    .limit(1);
  if (!row) return { ok: false, status: 404, error: "session_not_found" };
  if (row.tenantId !== input.tenantId || row.learnerId !== input.learnerId) {
    return { ok: false, status: 409, error: "response_session_mismatch", detail: "the response's tenant/learner do not match its lesson session" };
  }
  const shell = (row.sessionData as { lessonShell?: Record<string, unknown> } | null)?.lessonShell ?? null;
  const lesson = shell?.lesson as { skillCode?: string; steps?: Array<Record<string, unknown>> } | undefined;
  if (!shell || !lesson || !Array.isArray(lesson.steps)) return { ok: false, status: 409, error: "session_has_no_lesson" };
  const step = lesson.steps.find((st) => st.id === input.stepId);
  if (!step) return { ok: false, status: 409, error: "step_not_in_session", detail: `step ${input.stepId} is not part of session ${input.sessionId}` };

  const itemRef = (step.domainTask as { itemRef?: { itemKey?: string; version?: number } } | undefined)?.itemRef ?? null;
  if (input.itemId) {
    const [item] = await db
      .select({
        id: domainItems.id,
        itemKey: domainItems.itemKey,
        version: domainItems.version,
        schema: domainItems.schema,
        construct: domainItems.construct,
        scoringMode: domainItems.scoringMode,
        payload: domainItems.payload,
        answerKey: domainItems.answerKey,
        rubric: domainItems.rubric,
        authoredBy: domainItems.authoredBy,
      })
      .from(domainItems)
      .where(eq(domainItems.id, input.itemId))
      .limit(1);
    if (!item) return { ok: false, status: 409, error: "item_not_found" };
    if (isWholeLearnerSelfReportSchema(item.schema)) {
      return { ok: false, status: 409, error: "self_report_not_gradable", detail: "learner self-report items never enter adult grading" };
    }
    if (!itemRef || itemRef.itemKey !== item.itemKey) return { ok: false, status: 409, error: "item_binding_mismatch", detail: "the step's banked item is not the item this response answered" };
    if (itemRef.version !== item.version || item.version !== input.itemVersion) {
      return { ok: false, status: 409, error: "item_version_mismatch", detail: `step serves v${itemRef.version}, response recorded v${input.itemVersion}, item row is v${item.version}` };
    }
    const rubricVersion = isRecord(item.rubric) && typeof item.rubric.version === "string" ? item.rubric.version : null;
    if ((rubricVersion ?? null) !== (input.reviewRubricVersion ?? null)) {
      return { ok: false, status: 409, error: "rubric_version_changed", detail: `review queued under ${input.reviewRubricVersion ?? "no rubric"}, item now carries ${rubricVersion ?? "no rubric"}` };
    }
    const approvalCheck = verifyWholeLearnerItemApproval(item);
    if (!approvalCheck.ok) {
      return { ok: false, status: 409, error: "approval_digest_mismatch", detail: `item approval binding failed (${approvalCheck.reason})` };
    }
  }

  const { resolveGraphEvidenceKeying } = await import("./graph-evidence.js");
  const keying = resolveGraphEvidenceKeying({
    lesson: lesson as never,
    templateId: String(shell.templateId ?? ""),
    graphSkillIds: (shell.graphSkillIds as string[] | null | undefined) ?? null,
    evidenceRole: (shell.evidenceRole as "graph" | "practice_only" | null | undefined) ?? null,
  });
  const constructId = typeof step.constructId === "string" && step.constructId.length > 0 ? step.constructId : null;
  const skillId = keying.keyOf({ stepId: input.stepId });
  const binding: ReviewSkillBinding["binding"] = keying.practiceOnly
    ? "legacy_display_code"
    : constructId
      ? "construct"
      : keying.primaryGraphSkillId
        ? "graph_primary"
        : "legacy_display_code";
  if (!skillId || skillId === input.stepId) {
    return { ok: false, status: 409, error: "skill_binding_unresolved", detail: "no canonical skill could be resolved for this step" };
  }
  return {
    ok: true,
    binding: {
      skillId,
      binding,
      feedsMastery: !keying.practiceOnly,
      subject: typeof shell.subjectKey === "string" ? shell.subjectKey : (row.subject ?? null),
      templateId: typeof shell.templateId === "string" ? shell.templateId : null,
      lessonVersion: typeof shell.lessonVersion === "number" ? shell.lessonVersion : null,
      sessionId: input.sessionId,
      stepId: input.stepId,
    },
  };
}

/**
 * Adult review confirm/reject (B04: ATOMIC). A CONFIRMED decision REQUIRES
 * an explicit boolean `score.correct` — a missing score is a 400, never a
 * silent incorrect.
 *
 * One transaction holds: the pending→decided compare-and-set on the review
 * row (SELECT … FOR UPDATE, then UPDATE … WHERE status = 'pending' — two
 * concurrent confirm/reject calls get exactly one winner, the loser 409s),
 * the response result write, and the mastery observation OUTBOX row. A crash
 * anywhere rolls all three back: there is never a decided review without its
 * evidence, nor evidence without its decision.
 *
 * Evidence identity is REVIEW-scoped: the outbox idempotency key is
 * `mastery-observations:<session>:<learner>:review:<reviewId>` and the
 * observation event_id is `<session>:step:<stepId>:review:<reviewId>`, so
 * two reviewed steps in one session both reach mastery (the old
 * session-level key let the first review's row suppress the second) and a
 * replay of one review deduplicates on its own key. `skillId` must be the
 * CANONICAL skill from `resolveReviewSkillBinding`, never a step id.
 */
export async function decideDomainReview(
  db: any,
  input: {
    responseId: string;
    reviewerId: string;
    decision: "confirmed" | "rejected";
    score?: { correct?: unknown };
    /** Canonical graph skill the reviewed step exercised (B03) — the observation's skill_id. */
    skillId: string;
    /** How skillId was resolved; recorded in the observation evidence. */
    skillBinding?: ReviewSkillBinding["binding"];
    /** False for practice_only sessions: decided and recorded, but no mastery row. */
    feedsMastery?: boolean;
    subject?: string | null;
    learnerId: string;
    tenantId: string;
    sessionId: string;
    stepId: string;
    itemId: string | null;
    itemVersion: number;
  },
): Promise<
  | { ok: true; confirmedResult: boolean | null; reviewId: string; masteryEnqueued: boolean; outboxIdempotencyKey: string | null }
  | { ok: false; status: number; error: string }
> {
  if (input.skillId === input.stepId) {
    return { ok: false, status: 409, error: "skill_binding_unresolved" };
  }
  if (input.decision === "confirmed" && typeof input.score?.correct !== "boolean") {
    return { ok: false, status: 400, error: "score_required" };
  }
  const { emitMasteryObservations } = await import("./mastery-signal-emitter.js");

  return db.transaction(async (tx: any) => {
    const [review] = await tx
      .select()
      .from(domainResponseReviews)
      .where(eq(domainResponseReviews.responseId, input.responseId))
      .limit(1)
      .for("update");
    if (!review) return { ok: false as const, status: 404, error: "review_not_found" };
    if (review.status !== "pending") return { ok: false as const, status: 409, error: "review_already_decided" };

    const [respRow] = await tx
      .select({ evidence: domainItemResponses.evidence })
      .from(domainItemResponses)
      .where(eq(domainItemResponses.id, input.responseId))
      .limit(1);
    if (
      isRecord(respRow?.evidence) &&
      respRow.evidence.evidenceClassification === "learner_self_report"
    ) {
      return { ok: false as const, status: 409, error: "self_report_not_gradable" };
    }

    const decidedAt = new Date();
    const [won] = await tx
      .update(domainResponseReviews)
      .set({ status: input.decision, reviewerId: input.reviewerId, score: input.score ?? null, reviewedAt: decidedAt })
      .where(and(eq(domainResponseReviews.id, review.id), eq(domainResponseReviews.status, "pending")))
      .returning({ id: domainResponseReviews.id });
    if (!won) return { ok: false as const, status: 409, error: "review_already_decided" };

    if (input.decision === "rejected") {
      await tx
        .update(domainItemResponses)
        .set({ result: "recorded" })
        .where(eq(domainItemResponses.id, input.responseId));
      return { ok: true as const, confirmedResult: null, reviewId: review.id as string, masteryEnqueued: false, outboxIdempotencyKey: null };
    }

    const correct = input.score!.correct === true;
    const feedsMasteryNow = input.feedsMastery !== false;
    const updatedEvidence =
      isRecord(respRow?.evidence) && respRow.evidence.kind === "whole_learner_evidence"
        ? {
            ...respRow.evidence,
            countsTowardMastery: feedsMasteryNow,
            practiceOnly: !feedsMasteryNow,
          }
        : undefined;
    await tx
      .update(domainItemResponses)
      .set({
        result: correct ? "correct" : "incorrect",
        scoredAt: decidedAt,
        ...(updatedEvidence ? { evidence: updatedEvidence } : {}),
      })
      .where(eq(domainItemResponses.id, input.responseId));

    if (!feedsMasteryNow) {
      return { ok: true as const, confirmedResult: correct, reviewId: review.id as string, masteryEnqueued: false, outboxIdempotencyKey: null };
    }
    const scope = `review:${review.id}`;
    const enqueued = await emitMasteryObservations({
      db: tx,
      tenantId: input.tenantId,
      learnerId: input.learnerId,
      sessionId: input.sessionId,
      movements: [],
      subject: input.subject ?? undefined,
      idempotencyScope: scope,
      steps: [{
        stepId: input.stepId,
        skillId: input.skillId,
        correct,
        source: "adult_review",
        eventId: `${input.sessionId}:step:${input.stepId}:${scope}`,
        ...(input.itemId ? { itemId: input.itemId, itemVersion: input.itemVersion } : {}),
        meta: {
          reviewerId: input.reviewerId,
          reviewId: review.id,
          responseId: input.responseId,
          rubricVersion: review.rubricVersion ?? null,
          skillBinding: input.skillBinding ?? null,
        },
      }],
    });
    return {
      ok: true as const,
      confirmedResult: correct,
      reviewId: review.id as string,
      masteryEnqueued: enqueued.enqueued,
      outboxIdempotencyKey: `mastery-observations:${input.sessionId}:${input.learnerId}:${scope}`,
    };
  });
}

/**
 * Hydrate step.domainTask payloads from the bank before client projection:
 * a step whose domainTask carries an itemRef gets the APPROVED item's
 * learner-visible payload (answer_key never leaves the bank row) ONLY when
 * its approval digest binding still holds. Missing, unapproved, retired, or
 * digest-drifted items leave the stored payload unchanged.
 *
 * CR-A: an authored `payload.stimulus` is served only when it passes the
 * bank's stimulus check against the row's own key (`servedBankedPayload`);
 * a stimulus that names the keyed answer is left off, never served.
 */
export async function hydrateDomainItemPayloads(db: any, lesson: { steps: Array<{ domainTask?: { itemRef?: { itemKey: string; version: number }; payload?: Record<string, unknown> } }> }): Promise<void> {
  for (const step of lesson.steps) {
    const ref = step.domainTask?.itemRef;
    if (!ref) continue;
    const item = await loadDomainItem(db, ref.itemKey, ref.version);
    if (item?.status === "approved" && verifyWholeLearnerItemApproval(item).ok) {
      step.domainTask!.payload = servedBankedPayload(item);
    }
  }
}
