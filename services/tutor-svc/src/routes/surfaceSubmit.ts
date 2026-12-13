/**
 * Tutor surface-response submit route (Sprint 05).
 *
 * Exposes ``POST /api/tutor/surface-submit`` — invoked by the lesson
 * stage every time a learner submits a Learner Surface (choice grid,
 * scratchpad, geometry workspace, etc.). It runs the SERVER-HELD
 * scoring spec recorded when the surface was served
 * (tutor_served_surfaces, written by the surface-beats route) through
 * ``@aivo/scoring.scoreSurfaceResponse`` and returns a strict, no-demo
 * grading result. Only a verdict computed against that served spec
 * mints a tutor_scoring_receipts row; a surface with no served spec is
 * scored against the request's spec for UX but stays unreceipted, so
 * it can never back mastery evidence (F13).
 *
 * No fallbacks: if the surface spec or response is malformed the
 * route returns 4xx so the client can surface the real failure.
 *
 * Discovery release (owner decision: no learning before discovery is
 * complete): a managed learner whose discovery is not approved is answered
 * 409 { error: "discovery_review_required", state: "missing_brain" } right
 * after the scope gate — before the idempotent replay, scoring and any
 * receipt. An unreadable gate answers 503 discovery_release_unavailable.
 * The operation read (`GET …/surface-submissions/:operationId`) stays open.
 */

import { internalSenderSecret } from "@aivo/security/internal-service-token";
import { createHash } from "node:crypto";
import type { FastifyInstance, FastifyReply, FastifyRequest } from "fastify";
import { and, desc, eq, isNull, or } from "drizzle-orm";
import {
  learners,
  tutorScoringReceipts,
  tutorServedSurfaces,
  tutorSessions,
  tutorSurfaceOperations,
} from "@aivo/db";
import { scoreSurfaceResponse, type SurfaceScoringSpec } from "@aivo/scoring";
import {
  isServiceCaller,
  loadAuthorizedLearner,
  requireNamedServiceCaller,
} from "../lib/scope.js";
import { holdUntilDiscoveryReleased } from "../lib/discovery-release.js";

interface SurfaceSubmitBody {
  learnerId: string;
  /** Agent tutor session this submission belongs to — binds the receipt. */
  sessionId?: string;
  tutorKey?: string;
  /** Plan segment the surface served, carried onto the receipt when known. */
  segmentId?: string;
  /**
   * D02 contract decisions: idempotency key for this submission (1–128
   * chars, no whitespace/colon; also accepted as the Idempotency-Key
   * header). A replay with the SAME body returns the SAME receipt; the same
   * key with a different body is a 409 idempotency_conflict.
   */
  operationId?: string;
  /**
   * D02 contract decisions: pin to the EXACT serve (tutor_served_surfaces
   * row id) this response answers. With a pin, "latest serve wins" never
   * applies; a pin that does not belong to this tenant/learner/surface is a
   * 409 stale_surface_revision. Omitted = latest-serve resolution (rollout
   * compatibility).
   */
  servedSurfaceId?: string;
  surface: {
    id: string;
    type?: string;
    scoring: SurfaceScoringSpec;
  };
  response: {
    surfaceId: string;
    answer?: string | number | boolean;
    selectedChoiceId?: string;
    pairs?: Record<string, string>;
    inkStrokes?: unknown[];
    geometryActions?: unknown[];
    durationMs?: number;
    rubricScores?: Record<string, number>;
    /** Durable scratch pad session backing this response (learning-svc). */
    scratchPadSessionId?: string;
    /** Recognition confidence band from submit-time recognition. */
    recognitionBand?: string;
  };
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const LEARNING_SVC_URL = process.env.LEARNING_SVC_URL ?? "http://localhost:3005";
const INTERNAL_SERVICE_TOKEN =
  internalSenderSecret("INTERNAL_SERVICE_TOKEN");

/**
 * Fire-and-forget: attach the tutor's grading outcome as feedback on the
 * durable scratch pad session so parents/teachers reviewing the artifact see
 * what the tutor said. Errors are swallowed — feedback must never break the
 * grading response.
 */
async function postScratchPadFeedback(input: {
  scratchPadSessionId: string;
  tutorKey: string | null;
  feedback: string;
}): Promise<void> {
  if (!INTERNAL_SERVICE_TOKEN || !input.feedback) return;
  try {
    await fetch(
      `${LEARNING_SVC_URL}/api/learning/scratch-pad/sessions/${encodeURIComponent(input.scratchPadSessionId)}/feedback`,
      {
        method: "POST",
        headers: {
          "content-type": "application/json",
          "x-service-token": INTERNAL_SERVICE_TOKEN,
          "x-internal-service": "tutor-svc",
        },
        body: JSON.stringify({
          feedbackText: input.feedback,
          actorType: "tutor",
          rubric: input.tutorKey ? { tutorKey: input.tutorKey } : {},
        }),
        signal: AbortSignal.timeout(2000),
      },
    );
  } catch {
    /* best-effort */
  }
}

function isValidScoringSpec(spec: unknown): spec is SurfaceScoringSpec {
  if (!spec || typeof spec !== "object") return false;
  const mode = (spec as { mode?: unknown }).mode;
  return mode === "exact" || mode === "rubric" || mode === "process" || mode === "hybrid";
}

/** Attempt-key rules shared with lesson-shell: 1–128 chars, no whitespace/colon. */
const OPERATION_ID_RE = /^[^\s:]{1,128}$/;

function sha256(value: string): string {
  return createHash("sha256").update(value).digest("hex");
}

export function registerTutorSurfaceSubmitRoute(app: FastifyInstance, db: any): void {
  app.post<{ Body: SurfaceSubmitBody }>(
    "/api/tutor/surface-submit",
    async (req: FastifyRequest<{ Body: SurfaceSubmitBody }>, reply: FastifyReply) => {
      const body = req.body ?? ({} as SurfaceSubmitBody);
      if (!body.learnerId) {
        return reply.code(400).send({ error: "learnerId is required" });
      }
      // Scope gate: service callers must be attributable (named
      // x-internal-service — the wave-1 pre-gate this route now shares with
      // plan/surface-beats/recommendation-candidates); human callers must
      // own the learner. Without this any authenticated user could submit +
      // grade a surface response for any learnerId.
      let tenantId: string;
      if (isServiceCaller(req)) {
        if (!requireNamedServiceCaller(req, reply, body.learnerId)) return;
        if (!UUID_RE.test(body.learnerId)) {
          return reply.code(400).send({ error: "learnerId must be a UUID" });
        }
        const [learner] = await db
          .select()
          .from(learners)
          .where(eq(learners.id, body.learnerId));
        if (!learner) {
          return reply.code(404).send({ error: "Learner not found" });
        }
        tenantId = learner.tenantId;
      } else {
        const authedLearner = await loadAuthorizedLearner(db, req, reply, body.learnerId);
        if (!authedLearner) return;
        tenantId = authedLearner.tenantId;
      }
      // Discovery release, before the replay, scoring and any receipt.
      if (await holdUntilDiscoveryReleased(db, reply, body.learnerId, tenantId)) return;
      if (!body.surface || typeof body.surface !== "object" || !body.surface.id) {
        return reply.code(400).send({ error: "surface is required" });
      }
      if (!isValidScoringSpec(body.surface.scoring)) {
        return reply.code(422).send({ error: "surface.scoring is invalid" });
      }
      if (!body.response || typeof body.response !== "object") {
        return reply.code(400).send({ error: "response is required" });
      }
      if (body.response.surfaceId !== body.surface.id) {
        return reply.code(422).send({ error: "response.surfaceId does not match surface.id" });
      }

      // D02 contract decisions: resolve the idempotency key from the body or
      // the Idempotency-Key header (both present must agree), then replay a
      // completed operation verbatim — a retry can never mint a second
      // receipt, and the same key under a different body is a typed conflict.
      const headerKeyRaw = req.headers["idempotency-key"];
      const headerKey = Array.isArray(headerKeyRaw) ? headerKeyRaw[0] : headerKeyRaw;
      let operationId: string | null = null;
      if (body.operationId !== undefined || (typeof headerKey === "string" && headerKey)) {
        const bodyKey = typeof body.operationId === "string" ? body.operationId : null;
        if (bodyKey && headerKey && bodyKey !== headerKey) {
          return reply
            .code(400)
            .send({ error: "operationId and Idempotency-Key header disagree" });
        }
        operationId = bodyKey ?? (typeof headerKey === "string" ? headerKey : null);
        if (!operationId || !OPERATION_ID_RE.test(operationId)) {
          return reply.code(400).send({
            error: "operationId must be 1-128 characters with no whitespace or colon",
          });
        }
      }
      const bodyHash = sha256(JSON.stringify(body));
      if (operationId) {
        const [existing] = await db
          .select()
          .from(tutorSurfaceOperations)
          .where(
            and(
              eq(tutorSurfaceOperations.tenantId, tenantId),
              eq(tutorSurfaceOperations.learnerId, body.learnerId),
              eq(tutorSurfaceOperations.operationId, operationId),
            ),
          )
          .limit(1);
        if (existing) {
          if (existing.bodyHash !== bodyHash) {
            return reply.code(409).send({
              error: "this operationId was already used with a different body",
              code: "idempotency_conflict",
            });
          }
          return reply.send(existing.response);
        }
      }

      // F13: a receipt-bearing verdict derives ONLY from server-held truth.
      // The scoring spec the verdict runs against is the one tutor-svc
      // recorded when IT served this surface (tutor_served_surfaces) — never
      // the request body, which a learner-authorized caller controls end to
      // end (client-chosen answer key = mintable correct=true receipts, the
      // exact fabrication F13 forbids). A servedSurfaceId pin names the
      // EXACT serve; without one, the latest serve resolves (rollout
      // compatibility).
      let servedRow: Record<string, unknown> | undefined;
      if (body.servedSurfaceId !== undefined) {
        const pin = String(body.servedSurfaceId);
        if (!UUID_RE.test(pin)) {
          return reply.code(422).send({ error: "servedSurfaceId must be a UUID" });
        }
        const [pinned] = await db
          .select()
          .from(tutorServedSurfaces)
          .where(eq(tutorServedSurfaces.id, pin))
          .limit(1);
        if (
          !pinned ||
          pinned.tenantId !== tenantId ||
          pinned.learnerId !== body.learnerId ||
          pinned.surfaceId !== body.surface.id
        ) {
          return reply.code(409).send({
            error: "servedSurfaceId does not name a serve of this surface for this learner",
            code: "stale_surface_revision",
          });
        }
        // P2 (D02): a serve bound to a canonical scope grades only submits
        // from that scope. A binding the serve row states must be matched
        // exactly (absent counts as a mismatch — fail closed); a null
        // binding keeps the legacy tenant/learner/surface check for rows
        // that predate migration 0363.
        if (pinned.sessionId != null && (body.sessionId ?? null) !== pinned.sessionId) {
          return reply.code(409).send({
            error: "this serve is bound to a different session",
            code: "stale_surface_revision",
          });
        }
        if (pinned.segmentId != null && (body.segmentId ?? null) !== pinned.segmentId) {
          return reply.code(409).send({
            error: "this serve is bound to a different step",
            code: "stale_surface_revision",
          });
        }
        servedRow = pinned as Record<string, unknown>;
      } else {
        // P2 (D02): stage surface ids are plan-local, so a session-bound
        // serve may only resolve for a submit naming THAT session — an
        // unbound (legacy) serve resolves for any. Prevents another
        // session's serve of the same surface id becoming "latest".
        const sessionScope =
          typeof body.sessionId === "string" && body.sessionId
            ? or(
                isNull(tutorServedSurfaces.sessionId),
                eq(tutorServedSurfaces.sessionId, body.sessionId),
              )
            : isNull(tutorServedSurfaces.sessionId);
        const [latest] = await db
          .select()
          .from(tutorServedSurfaces)
          .where(
            and(
              eq(tutorServedSurfaces.surfaceId, body.surface.id),
              eq(tutorServedSurfaces.learnerId, body.learnerId),
              eq(tutorServedSurfaces.tenantId, tenantId),
              sessionScope,
            ),
          )
          .orderBy(desc(tutorServedSurfaces.createdAt))
          .limit(1);
        servedRow = latest as Record<string, unknown> | undefined;
      }
      const servedSpec: SurfaceScoringSpec | null =
        servedRow && isValidScoringSpec(servedRow.scoring) ? (servedRow.scoring as SurfaceScoringSpec) : null;

      // No served spec → the client's spec still scores the response for
      // UX, but the result is UNRECEIPTED: no tutor_scoring_receipts row is
      // persisted, so it can never back mastery evidence (non-evidence per
      // F13). With a served spec, the client's spec is ignored entirely.
      const scoringSpec = servedSpec ?? body.surface.scoring;
      const result = scoreSurfaceResponse(scoringSpec, {
        surfaceId: body.response.surfaceId,
        answer: body.response.answer,
        selectedChoiceId: body.response.selectedChoiceId,
        pairs: body.response.pairs,
        inkStrokes: body.response.inkStrokes,
        geometryActions: body.response.geometryActions,
        durationMs: body.response.durationMs,
        rubricScores: body.response.rubricScores,
      });

      // B05 (BR06): uncertain recognition is a TYPED state, never a verdict.
      // The old guardrail coerced result.correct to true here — a caller
      // that named an uncertain band and supplied ink could mint a
      // correct=true receipt from an incorrect response. Now the response
      // and receipt carry verdict="needs_confirmation": the work and
      // participation are retained (the artifact stays, nothing is marked
      // wrong because perception failed), but the receipt is not assessment
      // evidence in either direction until someone confirms it.
      let verdict: "confirmed" | "needs_confirmation" = "confirmed";
      if (
        body.response.recognitionBand &&
        body.response.recognitionBand !== "recognized" &&
        scoringSpec.mode !== "exact" &&
        result.correct === false &&
        (body.response.inkStrokes?.length ?? 0) > 0
      ) {
        verdict = "needs_confirmation";
        result.feedback =
          `${result.feedback} (Recognition was uncertain — your work is saved and your tutor will confirm it.)`.trim();
      }

      // F13: persist the verdict as an immutable scoring receipt BEFORE it
      // is returned — the outcome route accepts only references to these
      // rows, never client-asserted correctness. Minted ONLY when the
      // verdict ran against the served (server-held) spec above. The insert
      // is load-bearing (a failure is a 500), unlike the best-effort
      // scratch-pad feedback below: a verdict that was never recorded
      // cannot back evidence. With an operationId, the receipt and the
      // operation row commit in ONE transaction: a concurrent duplicate
      // loses on the unique index, rolls its receipt back, and replays the
      // winner's stored response — one receipt per operation, always.
      // The receipt's session_id column references tutor_sessions: it may
      // only carry a sessionId that names a REAL tutor session. A lesson
      // session id (or anything else) stays on the serve row's binding and
      // in the response payload — never forged into the tutor FK.
      let receiptSessionId: string | null = null;
      if (typeof body.sessionId === "string" && UUID_RE.test(body.sessionId)) {
        const [tutorSession] = await db
          .select({ id: tutorSessions.id })
          .from(tutorSessions)
          .where(eq(tutorSessions.id, body.sessionId))
          .limit(1);
        receiptSessionId = tutorSession?.id ?? null;
      }

      const persist = async (
        handle: any,
      ): Promise<{ receiptId: string | null; payload: Record<string, unknown> }> => {
        let receiptId: string | null = null;
        if (servedSpec && result.correct !== null) {
          const responseDigest = sha256(JSON.stringify(body.response));
          const [receipt] = await handle
            .insert(tutorScoringReceipts)
            .values({
              tenantId,
              learnerId: body.learnerId,
              sessionId: receiptSessionId,
              tutorKey: body.tutorKey ?? null,
              surfaceId: body.surface.id,
              segmentId:
                typeof body.segmentId === "string" ? body.segmentId.slice(0, 64) : null,
              scoringMode: servedSpec.mode,
              // PF04: copied from the served row — never from the body.
              activityId: typeof servedRow?.activityId === "string" ? servedRow.activityId : null,
              contentPackId:
                typeof servedRow?.contentPackId === "string" ? servedRow.contentPackId : null,
              contentPackVersion:
                typeof servedRow?.contentPackVersion === "string"
                  ? servedRow.contentPackVersion
                  : null,
              correct: result.correct,
              verdict,
              score: typeof result.score === "number" ? result.score : null,
              responseDigest,
              // D02 decisions: the durable pin a confirmation re-scores against.
              servedSurfaceId: typeof servedRow?.id === "string" ? servedRow.id : null,
            })
            .returning();
          receiptId = receipt?.id ?? null;
        }
        const payload: Record<string, unknown> = {
          surfaceId: body.surface.id,
          learnerId: body.learnerId,
          sessionId: body.sessionId ?? null,
          tutorKey: body.tutorKey ?? null,
          receiptId,
          servedSurfaceId: typeof servedRow?.id === "string" ? servedRow.id : null,
          ...(operationId ? { operationId } : {}),
          ...result,
          verdict,
          // A needs_confirmation response is neither right nor wrong to the
          // client — the UI must not render a miss for uncertain perception.
          ...(verdict === "needs_confirmation" ? { correct: null } : {}),
        };
        if (operationId) {
          await handle.insert(tutorSurfaceOperations).values({
            tenantId,
            learnerId: body.learnerId,
            operationId,
            bodyHash,
            receiptId,
            response: payload,
          });
        }
        return { receiptId, payload };
      };

      let payload: Record<string, unknown>;
      try {
        if (operationId && typeof db.transaction === "function") {
          ({ payload } = await db.transaction(persist));
        } else {
          ({ payload } = await persist(db));
        }
      } catch (err: any) {
        // Concurrent duplicate of the same operation: the loser's transaction
        // rolled back (receipt included); serve the winner's stored response.
        if (operationId && (err?.code === "23505" || err?.cause?.code === "23505")) {
          const [winner] = await db
            .select()
            .from(tutorSurfaceOperations)
            .where(
              and(
                eq(tutorSurfaceOperations.tenantId, tenantId),
                eq(tutorSurfaceOperations.learnerId, body.learnerId),
                eq(tutorSurfaceOperations.operationId, operationId),
              ),
            )
            .limit(1);
          if (winner && winner.bodyHash === bodyHash) return reply.send(winner.response);
          if (winner) {
            return reply.code(409).send({
              error: "this operationId was already used with a different body",
              code: "idempotency_conflict",
            });
          }
        }
        throw err;
      }

      if (body.response.scratchPadSessionId && result.feedback) {
        void postScratchPadFeedback({
          scratchPadSessionId: body.response.scratchPadSessionId,
          tutorKey: body.tutorKey ?? null,
          feedback: result.feedback,
        });
      }

      return reply.send(payload);
    },
  );

  // D02 contract decisions: recover a lost submit response. Scope-gated
  // exactly like the submit; a found operation is "confirmed" with the exact
  // payload the first delivery returned, and absence is a typed 404 (with
  // the idempotent POST above, an exact-body replay after a 404 is safe).
  app.get<{ Params: { operationId: string }; Querystring: { learnerId?: string } }>(
    "/api/tutor/surface-submissions/:operationId",
    async (
      req: FastifyRequest<{ Params: { operationId: string }; Querystring: { learnerId?: string } }>,
      reply: FastifyReply,
    ) => {
      const operationId = req.params.operationId;
      const learnerId = req.query.learnerId?.trim() || "";
      if (!learnerId) return reply.code(400).send({ error: "learnerId is required" });
      if (!OPERATION_ID_RE.test(operationId)) {
        return reply.code(400).send({ error: "malformed operationId" });
      }
      let tenantId: string;
      if (isServiceCaller(req)) {
        if (!requireNamedServiceCaller(req, reply, learnerId)) return;
        if (!UUID_RE.test(learnerId)) {
          return reply.code(400).send({ error: "learnerId must be a UUID" });
        }
        const [learner] = await db.select().from(learners).where(eq(learners.id, learnerId));
        if (!learner) return reply.code(404).send({ error: "Learner not found" });
        tenantId = learner.tenantId;
      } else {
        const authedLearner = await loadAuthorizedLearner(db, req, reply, learnerId);
        if (!authedLearner) return;
        tenantId = authedLearner.tenantId;
      }
      const [row] = await db
        .select()
        .from(tutorSurfaceOperations)
        .where(
          and(
            eq(tutorSurfaceOperations.tenantId, tenantId),
            eq(tutorSurfaceOperations.learnerId, learnerId),
            eq(tutorSurfaceOperations.operationId, operationId),
          ),
        )
        .limit(1);
      if (!row) {
        return reply.code(404).send({ error: "operation not found", code: "operation_not_found" });
      }
      return reply.send({
        contractVersion: "surface-operation.v1",
        operationId,
        status: "confirmed",
        receipt: row.response,
      });
    },
  );
}
