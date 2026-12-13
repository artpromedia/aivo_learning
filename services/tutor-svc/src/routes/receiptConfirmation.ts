/**
 * Receipt confirmation / rescore (D02 contract decisions, item 3).
 *
 * `POST /api/tutor/scoring-receipts/:receiptId/confirmation`
 *   body: { operationId, interpretation: { text } }
 *
 * A surface receipt whose verdict is `needs_confirmation` (uncertain
 * recognition over visible work) is amended by an ATTRIBUTED HUMAN ADULT
 * stating what the learner's work actually says. The amendment:
 *
 *   - never mutates the original receipt — the outcome is a NEW receipt row
 *     linked by confirms_receipt_id, verdict "confirmed", carrying the
 *     confirmer's identity and role;
 *   - re-runs the DETERMINISTIC scorer against the ORIGINAL pinned serve's
 *     spec (receipt.served_surface_id). A legacy receipt without a pin is
 *     refused (422 artifact_unavailable) rather than re-scored against
 *     whatever is served today;
 *   - is idempotent through the same operation table as surface-submit
 *     (replay returns the stored payload; same key + different body is a
 *     409 idempotency_conflict), and at most ONE confirmation exists per
 *     original receipt (a second confirmer gets 409 already_confirmed);
 *   - cannot promote to mastery: confirmation receipts resolve through the
 *     normal observation path where receipt-observation marks them
 *     adult_confirmed_interpretation (unverified for skill-specific
 *     criteria) — participation and visibility, never retroactive
 *     independent performance.
 *
 * Who may confirm: a human authorized for the learner who is NOT the
 * learner (v1 policy — a learner self-attestation returns 403
 * reviewer_required) and not a service principal (a confirmation is a human
 * attestation, not a machine call).
 */
import { createHash } from "node:crypto";
import type { FastifyInstance, FastifyReply, FastifyRequest } from "fastify";
import { and, eq } from "drizzle-orm";
import {
  tutorScoringReceipts,
  tutorServedSurfaces,
  tutorSurfaceOperations,
} from "@aivo/db";
import { scoreSurfaceResponse, type SurfaceScoringSpec } from "@aivo/scoring";
import { isServiceCaller, loadAuthorizedLearner } from "../lib/scope.js";
import { emitTutorAudit } from "../lib/audit.js";

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const OPERATION_ID_RE = /^[^\s:]{1,128}$/;

interface ConfirmationBody {
  operationId?: string;
  /**
   * What the learner's work actually says, attributed to the confirmer.
   * `rubricScores` is the confirmer's criterion scoring for rubric/hybrid
   * specs (the deterministic scorer clamps each value to its criterion's
   * points) — needs_confirmation only arises on non-exact modes, so a
   * rubric-mode confirmation without scores would re-score to zero.
   */
  interpretation?: { text?: unknown; rubricScores?: unknown };
}

function parseRubricScores(raw: unknown): Record<string, number> | undefined {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return undefined;
  const out: Record<string, number> = {};
  for (const [key, value] of Object.entries(raw as Record<string, unknown>)) {
    if (typeof value === "number" && Number.isFinite(value) && value >= 0) out[key] = value;
  }
  return Object.keys(out).length > 0 ? out : undefined;
}

function isValidScoringSpec(spec: unknown): spec is SurfaceScoringSpec {
  if (!spec || typeof spec !== "object") return false;
  const mode = (spec as { mode?: unknown }).mode;
  return mode === "exact" || mode === "rubric" || mode === "process" || mode === "hybrid";
}

export function registerReceiptConfirmationRoute(app: FastifyInstance, db: any): void {
  app.post<{ Params: { receiptId: string }; Body: ConfirmationBody }>(
    "/api/tutor/scoring-receipts/:receiptId/confirmation",
    async (
      req: FastifyRequest<{ Params: { receiptId: string }; Body: ConfirmationBody }>,
      reply: FastifyReply,
    ) => {
      const { receiptId } = req.params;
      if (!UUID_RE.test(receiptId)) {
        return reply.code(400).send({ error: "malformed receiptId" });
      }
      const body = req.body ?? {};
      const interpretation =
        typeof body.interpretation?.text === "string" ? body.interpretation.text.trim() : "";
      if (!interpretation || interpretation.length > 4000) {
        return reply
          .code(422)
          .send({ error: "interpretation.text is required (1-4000 chars)", code: "invalid_response" });
      }
      const rubricScores = parseRubricScores(body.interpretation?.rubricScores);
      const headerKeyRaw = req.headers["idempotency-key"];
      const headerKey = Array.isArray(headerKeyRaw) ? headerKeyRaw[0] : headerKeyRaw;
      const operationId =
        (typeof body.operationId === "string" && body.operationId) ||
        (typeof headerKey === "string" && headerKey) ||
        null;
      if (!operationId || !OPERATION_ID_RE.test(operationId)) {
        return reply.code(400).send({
          error: "operationId (body or Idempotency-Key header) is required: 1-128 chars, no whitespace or colon",
        });
      }
      if (
        typeof body.operationId === "string" &&
        typeof headerKey === "string" &&
        headerKey &&
        body.operationId !== headerKey
      ) {
        return reply.code(400).send({ error: "operationId and Idempotency-Key header disagree" });
      }

      // A confirmation is a human attestation: no service principals.
      if (isServiceCaller(req)) {
        return reply
          .code(403)
          .send({ error: "a confirmation must come from a human reviewer", code: "reviewer_required" });
      }

      const [original] = await db
        .select()
        .from(tutorScoringReceipts)
        .where(eq(tutorScoringReceipts.id, receiptId))
        .limit(1);
      if (!original) return reply.code(404).send({ error: "receipt not found" });

      // Authorization over THE RECEIPT'S learner, with the same relationship
      // resolution as every learner-scoped read; the learner themself may
      // not self-certify in v1 policy.
      const auth = (req as { auth?: { sub?: string; role?: string } }).auth ?? {};
      const authedLearner = await loadAuthorizedLearner(db, req, reply, original.learnerId);
      if (!authedLearner) return;
      if (auth.role === "LEARNER") {
        return reply
          .code(403)
          .send({ error: "an authorized adult must confirm this work", code: "reviewer_required" });
      }

      // Replay / conflict through the shared operation table.
      const bodyHash = createHash("sha256")
        .update(JSON.stringify({ receiptId, interpretation, rubricScores: rubricScores ?? null }))
        .digest("hex");
      const [existingOp] = await db
        .select()
        .from(tutorSurfaceOperations)
        .where(
          and(
            eq(tutorSurfaceOperations.tenantId, original.tenantId),
            eq(tutorSurfaceOperations.learnerId, original.learnerId),
            eq(tutorSurfaceOperations.operationId, operationId),
          ),
        )
        .limit(1);
      if (existingOp) {
        if (existingOp.bodyHash !== bodyHash) {
          return reply.code(409).send({
            error: "this operationId was already used with a different body",
            code: "idempotency_conflict",
          });
        }
        return reply.send(existingOp.response);
      }

      if (original.verdict !== "needs_confirmation") {
        return reply.code(409).send({
          error: `receipt verdict is "${original.verdict}" — only needs_confirmation receipts take a confirmation`,
          code: "not_confirmable",
        });
      }
      const [alreadyConfirmed] = await db
        .select({ id: tutorScoringReceipts.id })
        .from(tutorScoringReceipts)
        .where(eq(tutorScoringReceipts.confirmsReceiptId, receiptId))
        .limit(1);
      if (alreadyConfirmed) {
        return reply.code(409).send({
          error: "this receipt already has a confirmation",
          code: "already_confirmed",
          confirmationReceiptId: alreadyConfirmed.id,
        });
      }

      // The ORIGINAL pinned spec — never whatever is served today. A legacy
      // receipt without a durable pin is refused rather than guessed.
      if (!original.servedSurfaceId) {
        return reply.code(422).send({
          error: "this receipt predates durable serve pinning; its original spec cannot be re-run",
          code: "artifact_unavailable",
        });
      }
      const [servedRow] = await db
        .select()
        .from(tutorServedSurfaces)
        .where(eq(tutorServedSurfaces.id, original.servedSurfaceId))
        .limit(1);
      if (!servedRow || !isValidScoringSpec(servedRow.scoring)) {
        return reply.code(422).send({
          error: "the pinned serve's scoring spec is no longer readable",
          code: "artifact_unavailable",
        });
      }

      // Deterministic re-score of the ADULT-ATTRIBUTED interpretation
      // against the pinned spec. The original artifact digest rides along
      // via confirms_receipt_id → original.responseDigest.
      const result = scoreSurfaceResponse(servedRow.scoring as SurfaceScoringSpec, {
        surfaceId: original.surfaceId,
        answer: interpretation,
        rubricScores,
      });

      const persist = async (handle: any) => {
        let confirmationId: string | null = null;
        if (result.correct !== null) {
          const [confirmation] = await handle
            .insert(tutorScoringReceipts)
            .values({
              tenantId: original.tenantId,
              learnerId: original.learnerId,
              sessionId: original.sessionId,
              tutorKey: original.tutorKey,
              surfaceId: original.surfaceId,
              segmentId: original.segmentId,
              scoringMode: (servedRow.scoring as SurfaceScoringSpec).mode,
              activityId: original.activityId,
              contentPackId: original.contentPackId,
              contentPackVersion: original.contentPackVersion,
              correct: result.correct,
              verdict: "confirmed",
              score: typeof result.score === "number" ? result.score : null,
              responseDigest: createHash("sha256")
                .update(JSON.stringify({ interpretation, rubricScores: rubricScores ?? null }))
                .digest("hex"),
              servedSurfaceId: original.servedSurfaceId,
              confirmsReceiptId: original.id,
              confirmedBy: String(auth.sub ?? "").slice(0, 128),
              confirmedByRole: String(auth.role ?? "").slice(0, 32),
            })
            .returning();
          confirmationId = confirmation?.id ?? null;
        }
        const payload: Record<string, unknown> = {
          surfaceId: original.surfaceId,
          learnerId: original.learnerId,
          sessionId: original.sessionId,
          tutorKey: original.tutorKey,
          receiptId: confirmationId,
          originalReceiptId: original.id,
          servedSurfaceId: original.servedSurfaceId,
          operationId,
          correct: result.correct,
          score: result.score,
          feedback: result.feedback,
          misconceptions: result.misconceptions,
          mode: result.mode,
          outcome: result.outcome,
          ...(result.participation ? { participation: result.participation } : {}),
          verdict: "confirmed",
        };
        await handle.insert(tutorSurfaceOperations).values({
          tenantId: original.tenantId,
          learnerId: original.learnerId,
          operationId,
          bodyHash,
          receiptId: confirmationId,
          response: payload,
        });
        return payload;
      };

      try {
        const payload =
          typeof db.transaction === "function" ? await db.transaction(persist) : await persist(db);
        // Hash-chained audit row: who confirmed which receipt, attribution
        // only (the interpretation text never enters the audit trail).
        await emitTutorAudit({
          db,
          request: req,
          eventType: "TUTOR_RECEIPT_CONFIRMED",
          tenantId: original.tenantId ?? null,
          learnerId: original.learnerId,
          sessionId: original.sessionId ?? null,
          resourceType: "scoring_receipt",
          details: {
            originalReceiptId: original.id,
            confirmationReceiptId: payload.receiptId,
            operationId,
            correct: payload.correct,
          },
        });
        return reply.send(payload);
      } catch (err: any) {
        if (err?.code === "23505" || err?.cause?.code === "23505") {
          // Concurrent duplicate (same operation, or a racing confirmer on
          // the unique confirms index): replay or report honestly.
          const [winner] = await db
            .select()
            .from(tutorSurfaceOperations)
            .where(
              and(
                eq(tutorSurfaceOperations.tenantId, original.tenantId),
                eq(tutorSurfaceOperations.learnerId, original.learnerId),
                eq(tutorSurfaceOperations.operationId, operationId),
              ),
            )
            .limit(1);
          if (winner && winner.bodyHash === bodyHash) return reply.send(winner.response);
          return reply.code(409).send({
            error: "this receipt was confirmed concurrently",
            code: "already_confirmed",
          });
        }
        throw err;
      }
    },
  );
}
