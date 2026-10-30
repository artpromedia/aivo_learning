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
 */

import { createHash } from "node:crypto";
import type { FastifyInstance, FastifyReply, FastifyRequest } from "fastify";
import { and, desc, eq } from "drizzle-orm";
import { learners, tutorScoringReceipts, tutorServedSurfaces } from "@aivo/db";
import { scoreSurfaceResponse, type SurfaceScoringSpec } from "@aivo/scoring";
import {
  isServiceCaller,
  loadAuthorizedLearner,
  requireNamedServiceCaller,
} from "../lib/scope.js";

interface SurfaceSubmitBody {
  learnerId: string;
  /** Agent tutor session this submission belongs to — binds the receipt. */
  sessionId?: string;
  tutorKey?: string;
  /** Plan segment the surface served, carried onto the receipt when known. */
  segmentId?: string;
  surface: {
    id: string;
    type?: string;
    scoring: SurfaceScoringSpec;
  };
  response: {
    surfaceId: string;
    answer?: string | number | boolean;
    selectedChoiceId?: string;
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
  process.env.INTERNAL_SERVICE_TOKEN ||
  (process.env.NODE_ENV === "production" ? "" : "aivo-internal-dev-token");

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

      // F13: a receipt-bearing verdict derives ONLY from server-held truth.
      // The scoring spec the verdict runs against is the one tutor-svc
      // recorded when IT served this surface (tutor_served_surfaces, latest
      // serve wins) — never the request body, which a learner-authorized
      // caller controls end to end (client-chosen answer key = mintable
      // correct=true receipts, the exact fabrication F13 forbids).
      const [servedRow] = await db
        .select()
        .from(tutorServedSurfaces)
        .where(
          and(
            eq(tutorServedSurfaces.surfaceId, body.surface.id),
            eq(tutorServedSurfaces.learnerId, body.learnerId),
            eq(tutorServedSurfaces.tenantId, tenantId),
          ),
        )
        .orderBy(desc(tutorServedSurfaces.createdAt))
        .limit(1);
      const servedSpec: SurfaceScoringSpec | null =
        servedRow && isValidScoringSpec(servedRow.scoring) ? servedRow.scoring : null;

      // No served spec → the client's spec still scores the response for
      // UX, but the result is UNRECEIPTED: no tutor_scoring_receipts row is
      // persisted, so it can never back mastery evidence (non-evidence per
      // F13). With a served spec, the client's spec is ignored entirely.
      const scoringSpec = servedSpec ?? body.surface.scoring;
      const result = scoreSurfaceResponse(scoringSpec, {
        surfaceId: body.response.surfaceId,
        answer: body.response.answer,
        selectedChoiceId: body.response.selectedChoiceId,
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
      // cannot back evidence.
      let receiptId: string | null = null;
      if (servedSpec) {
        const responseDigest = createHash("sha256")
          .update(JSON.stringify(body.response))
          .digest("hex");
        const [receipt] = await db
          .insert(tutorScoringReceipts)
          .values({
            tenantId,
            learnerId: body.learnerId,
            sessionId: body.sessionId ?? null,
            tutorKey: body.tutorKey ?? null,
            surfaceId: body.surface.id,
            segmentId:
              typeof body.segmentId === "string" ? body.segmentId.slice(0, 64) : null,
            scoringMode: servedSpec.mode,
            // PF04: copied from the served row — never from the body.
            activityId: typeof servedRow?.activityId === "string" ? servedRow.activityId : null,
            contentPackId: typeof servedRow?.contentPackId === "string" ? servedRow.contentPackId : null,
            contentPackVersion:
              typeof servedRow?.contentPackVersion === "string" ? servedRow.contentPackVersion : null,
            correct: result.correct,
            verdict,
            score: typeof result.score === "number" ? result.score : null,
            responseDigest,
          })
          .returning();
        receiptId = receipt?.id ?? null;
      }

      if (body.response.scratchPadSessionId && result.feedback) {
        void postScratchPadFeedback({
          scratchPadSessionId: body.response.scratchPadSessionId,
          tutorKey: body.tutorKey ?? null,
          feedback: result.feedback,
        });
      }

      return reply.send({
        surfaceId: body.surface.id,
        learnerId: body.learnerId,
        sessionId: body.sessionId ?? null,
        tutorKey: body.tutorKey ?? null,
        receiptId,
        ...result,
        verdict,
        // A needs_confirmation response is neither right nor wrong to the
        // client — the UI must not render a miss for uncertain perception.
        ...(verdict === "needs_confirmation" ? { correct: null } : {}),
      });
    },
  );
}
