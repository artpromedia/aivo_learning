/**
 * Cross-domain learning transfer — owner-side intake of target-side trials.
 *
 *   POST /api/recommendations/internal/transfer-trials
 *     { trialId, sessionId, tenantId, learnerId, relationId, relationVersion,
 *       sourceSkillId, targetSkillId, targetSubject, sourceEvidenceIds[],
 *       outcome, targetEvidenceIds[], context, at }
 *
 * learning-svc enqueues one `learning.transfer_trial` outbox row per served
 * cross-domain bridge, in the lesson-completion transaction. THIS service —
 * the owner of learner-scoped Main Brain findings — folds it into the ONE
 * `transfer_hypothesis` finding for (learner, relation, target skill) with
 * `@aivo/pedagogy` recordTransferTrial:
 *
 *   - idempotent on trialId (a redelivery answers `applied: false`), including
 *     after the finding was superseded/expired: a late job never recreates a
 *     hypothesis an evidence correction retired;
 *   - refuses a trial whose source evidence was retracted (F1 adjudication),
 *     answering `applied: false, reason: source_evidence_retracted`;
 *   - source evidence ids AND target evidence ids go into evidence_ids, so
 *     the existing evidence-correction route supersedes the hypothesis when
 *     either side is corrected; counterevidence trials go into conflicts;
 *   - nothing here reads or writes mastery. The target observation reached
 *     the mastery owner once, through its own outbox row.
 *
 * Service identity only (learning-svc).
 */
import type { FastifyInstance } from "fastify";
import { and, eq, inArray } from "drizzle-orm";
import { appendAudit, auditEvents, evidenceAdjudications, mainBrainFindings } from "@aivo/db";
import {
  TRANSFER_HYPOTHESIS_SCHEMA,
  proposeHypothesis,
  recordTransferTrial,
  transferHypothesisKey,
  type TransferHypothesis,
  type TrialTargetOutcome,
} from "@aivo/pedagogy";
import { requireServiceFrom } from "./require-service-token.js";
import { recommendationRouteLog } from "../lib/route-log.js";

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const OUTCOMES: readonly TrialTargetOutcome[] = ["independent_success", "independent_failure", "supported_only", "not_observed"];
const strings = (v: unknown, max = 200): string[] =>
  Array.isArray(v) ? [...new Set(v.filter((x): x is string => typeof x === "string" && x.length > 0 && x.length <= 300))].slice(0, max) : [];

export interface TransferTrialInput {
  trialId: string;
  sessionId: string;
  tenantId: string;
  learnerId: string;
  relationId: string;
  relationVersion: number;
  sourceSkillId: string;
  targetSkillId: string;
  targetSubject: string;
  sourceEvidenceIds: string[];
  outcome: TrialTargetOutcome;
  targetEvidenceIds: string[];
  context: { supports: string[]; responseMethod: string | null; instructionLanguage: string };
  at: string;
}

export type TransferTrialResult =
  | { applied: true; findingId: string; status: TransferHypothesis["status"] }
  | { applied: false; reason: "replay" | "source_evidence_retracted" | "hypothesis_retired"; findingId: string | null };

export function parseTransferTrial(body: Record<string, unknown>): TransferTrialInput | string {
  const s = (k: string) => (typeof body[k] === "string" ? (body[k] as string) : "");
  const input: TransferTrialInput = {
    trialId: s("trialId"),
    sessionId: s("sessionId"),
    tenantId: s("tenantId"),
    learnerId: s("learnerId"),
    relationId: s("relationId"),
    relationVersion: Number(body.relationVersion),
    sourceSkillId: s("sourceSkillId"),
    targetSkillId: s("targetSkillId"),
    targetSubject: s("targetSubject"),
    sourceEvidenceIds: strings(body.sourceEvidenceIds),
    outcome: s("outcome") as TrialTargetOutcome,
    targetEvidenceIds: strings(body.targetEvidenceIds, 50),
    context: {
      supports: strings((body.context as Record<string, unknown> | undefined)?.supports, 20),
      responseMethod: typeof (body.context as Record<string, unknown> | undefined)?.responseMethod === "string" ? ((body.context as Record<string, unknown>).responseMethod as string) : null,
      instructionLanguage: typeof (body.context as Record<string, unknown> | undefined)?.instructionLanguage === "string" ? ((body.context as Record<string, unknown>).instructionLanguage as string) : "en",
    },
    at: s("at") || new Date().toISOString(),
  };
  if (!UUID_RE.test(input.tenantId) || !UUID_RE.test(input.learnerId) || !UUID_RE.test(input.sessionId)) return "tenantId, learnerId and sessionId must be uuids";
  if (!input.trialId || !input.relationId || !input.sourceSkillId || !input.targetSkillId || !input.targetSubject) return "trialId, relationId, skills and targetSubject are required";
  if (!(input.relationVersion >= 1)) return "relationVersion must be ≥ 1";
  if (!OUTCOMES.includes(input.outcome)) return `outcome must be one of ${OUTCOMES.join(", ")}`;
  return input;
}

function explanationFor(h: TransferHypothesis): Record<string, string> {
  const status: Record<TransferHypothesis["status"], string> = {
    proposed: "proposed, not tried yet",
    tried: "tried; the target check gave no usable signal yet",
    supported_provisional: "helped on the target check so far (early evidence)",
    inconclusive: "mixed results on the target check",
    rejected: "did not help on repeated target checks — no longer offered",
    expired: "not tried recently — expired",
    superseded: "replaced after an evidence correction",
  };
  const line = `A strategy from another subject was tried for this skill: ${status[h.status]}. Target checks: ${h.supportingTrials} independent success(es), ${h.failedTrials} independent miss(es). ${h.limitation}`;
  // The learner's own view gets nothing: a child is never told that another
  // subject shaped the lesson (the lesson's own cue says what to do, plainly).
  return { teacher: line, parent: line, learner: "" };
}

export async function applyTransferTrial(db: any, input: TransferTrialInput, now = new Date()): Promise<TransferTrialResult> {
  return db.transaction(async (tx: any) => {
    const dedupKey = transferHypothesisKey(input.relationId, input.targetSkillId);
    const rows: Array<Record<string, any>> = await tx
      .select()
      .from(mainBrainFindings)
      .where(and(eq(mainBrainFindings.learnerId, input.learnerId), eq(mainBrainFindings.tenantId, input.tenantId), eq(mainBrainFindings.dedupKey, dedupKey)))
      .for("update");
    const hyp = (r: Record<string, any>) => (r.currentState?.hypothesis ?? null) as TransferHypothesis | null;
    // Late/redelivered trial for a retired hypothesis: never resurrect it.
    const retired = rows.find((r) => r.status !== "open" && hyp(r)?.trials?.some((t) => t.trialId === input.trialId));
    if (retired) return { applied: false, reason: "replay", findingId: retired.id };

    if (input.sourceEvidenceIds.length > 0) {
      const retracted = await tx
        .select({ ref: evidenceAdjudications.evidenceRef })
        .from(evidenceAdjudications)
        .where(
          and(
            eq(evidenceAdjudications.learnerId, input.learnerId),
            eq(evidenceAdjudications.adjudication, "retract"),
            inArray(evidenceAdjudications.evidenceRef, input.sourceEvidenceIds),
          ),
        );
      if (retracted.length > 0) return { applied: false, reason: "source_evidence_retracted", findingId: null };
    }

    const open = rows.find((r) => r.status === "open") ?? null;
    const prior = open ? hyp(open) : null;
    if (open && (!prior || prior.schema !== TRANSFER_HYPOTHESIS_SCHEMA)) {
      // An open row under this key that is not a hypothesis is a data error; never overwrite it.
      throw Object.assign(new Error("dedup key collision with a non-hypothesis finding"), { statusCode: 409 });
    }
    const base =
      prior ??
      proposeHypothesis({
        learnerScope: { tenantId: input.tenantId, learnerId: input.learnerId },
        relationId: input.relationId,
        relationVersion: input.relationVersion,
        sourceSkillId: input.sourceSkillId,
        targetSkillId: input.targetSkillId,
        sourceEvidenceIds: input.sourceEvidenceIds,
        now,
      });
    const { hypothesis, applied } = recordTransferTrial(
      base,
      {
        trialId: input.trialId,
        sessionId: input.sessionId,
        at: input.at,
        outcome: input.outcome,
        targetEvidenceIds: input.targetEvidenceIds,
        context: { targetSkillId: input.targetSkillId, ...input.context },
      },
      now,
    );
    if (!applied) {
      return hypothesis.status === "superseded" || hypothesis.status === "expired"
        ? { applied: false, reason: "hypothesis_retired", findingId: open?.id ?? null }
        : { applied: false, reason: "replay", findingId: open?.id ?? null };
    }
    const evidenceIds = [...new Set([...hypothesis.sourceEvidenceIds, ...hypothesis.trials.flatMap((t) => t.targetEvidenceIds)])].sort();
    const decided = hypothesis.supportingTrials + hypothesis.failedTrials;
    const values = {
      tenantId: input.tenantId,
      learnerId: input.learnerId,
      subjectKey: input.targetSubject,
      skillId: input.targetSkillId,
      findingType: "transfer_hypothesis",
      status: "open",
      severity: "info",
      confidence: decided ? hypothesis.supportingTrials / decided : 0,
      evidenceSufficiency: decided >= 3 ? "minimal" : "insufficient",
      currentState: { hypothesis },
      priorState: prior ? { status: prior.status } : {},
      trend: { trials: hypothesis.trials.map((t) => ({ at: t.at, outcome: t.outcome })) },
      evidenceIds,
      conflicts: hypothesis.counterevidence.map((trialId) => ({ trialId, kind: "independent_target_failure" })),
      contributingFactors: [],
      explanation: explanationFor(hypothesis),
      proposedAction: null,
      requiredAudience: ["teacher", "parent"],
      iepRelevant: false,
      modelVersion: TRANSFER_HYPOTHESIS_SCHEMA,
      policyVersion: "transfer-trial-policy/1",
      dedupKey,
      updatedAt: now,
    };
    if (open) {
      await tx.update(mainBrainFindings).set(values).where(eq(mainBrainFindings.id, open.id));
      return { applied: true, findingId: open.id, status: hypothesis.status };
    }
    const [row] = await tx.insert(mainBrainFindings).values(values).returning({ id: mainBrainFindings.id });
    return { applied: true, findingId: row.id, status: hypothesis.status };
  });
}

export function registerInternalTransferTrialRoutes(app: FastifyInstance, db: any): void {
  app.post(
    "/api/recommendations/internal/transfer-trials",
    { preHandler: requireServiceFrom(["learning-svc"]) },
    async (req, reply) => {
      if (!db) return reply.status(503).send({ error: "recommendation-svc: database is not provisioned" });
      const parsed = parseTransferTrial((req.body ?? {}) as Record<string, unknown>);
      if (typeof parsed === "string") return reply.status(400).send({ error: parsed });
      const result = await applyTransferTrial(db, parsed);
      recommendationRouteLog.logger.info({ event: "recommendation.transfer_trial", applied: result.applied, findingId: result.findingId }, "transfer trial folded");
      // A folded trial changes a learner's Main Brain finding; record who
      // changed it and from which trial. A failed audit write is logged and
      // does not undo the fold, which has already committed.
      if (result.applied) {
        try {
          await appendAudit(db, "audit_events", auditEvents, {
            tenantId: parsed.tenantId,
            userId: null,
            onBehalfOfId: null,
            eventType: "TRANSFER_TRIAL_RECORDED",
            resourceType: "main_brain_finding",
            resourceId: result.findingId,
            details: {
              learnerId: parsed.learnerId,
              callerService: "learning-svc",
              trialId: parsed.trialId,
              relationId: parsed.relationId,
              targetSkillId: parsed.targetSkillId,
              outcome: parsed.outcome,
              hypothesisStatus: result.status,
            },
            ipAddress: null,
            userAgent: null,
          });
        } catch (err) {
          recommendationRouteLog.logger.warn({ findingId: result.findingId, err }, "recommendation-svc transfer-trial audit append failed");
        }
      }
      return reply.send(result);
    },
  );
}
