/**
 * Tutor surface-response submit route (Sprint 05).
 *
 * Exposes ``POST /api/tutor/surface-submit`` — invoked by the lesson
 * stage every time a learner submits a Learner Surface (choice grid,
 * scratchpad, geometry workspace, etc.). It runs the surface's
 * declared scoring spec through ``@aivo/scoring.scoreSurfaceResponse``
 * and returns a strict, no-demo grading result.
 *
 * No fallbacks: if the surface spec or response is malformed the
 * route returns 4xx so the client can surface the real failure.
 */

import type { FastifyInstance, FastifyReply, FastifyRequest } from "fastify";
import { scoreSurfaceResponse, type SurfaceScoringSpec } from "@aivo/scoring";
import { isServiceCaller, loadAuthorizedLearner } from "../lib/scope.js";

interface SurfaceSubmitBody {
  learnerId: string;
  sessionId?: string;
  tutorKey?: string;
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
      // Scope gate: BFF/service callers pass with x-service-token; human
      // callers must own the learner. Without this any authenticated user
      // could submit + grade a surface response for any learnerId.
      if (!isServiceCaller(req)) {
        const authedLearner = await loadAuthorizedLearner(db, req, reply, body.learnerId);
        if (!authedLearner) return;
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

      const result = scoreSurfaceResponse(body.surface.scoring, {
        surfaceId: body.response.surfaceId,
        answer: body.response.answer,
        selectedChoiceId: body.response.selectedChoiceId,
        inkStrokes: body.response.inkStrokes,
        geometryActions: body.response.geometryActions,
        durationMs: body.response.durationMs,
        rubricScores: body.response.rubricScores,
      });

      // Guardrail: a low-confidence recognition band can never flip a
      // process-scored scratch pad response to incorrect — visible work
      // stays credited and the band routes to confirmation instead.
      if (
        body.response.recognitionBand &&
        body.response.recognitionBand !== "recognized" &&
        body.surface.scoring.mode !== "exact" &&
        result.correct === false &&
        (body.response.inkStrokes?.length ?? 0) > 0
      ) {
        result.correct = true;
        result.feedback = `${result.feedback} (Recognition was uncertain — kept as credit; tutor will confirm.)`.trim();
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
        ...result,
      });
    },
  );
}
