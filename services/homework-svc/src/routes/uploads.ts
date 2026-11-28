import type { FastifyInstance } from "fastify";
import {
  type HomeworkOcrProvider,
  type OcrExtractInput,
} from "../services/homework-ocr.js";
import { defaultOcrOrchestrator } from "../services/ocr/orchestrator.js";
import { loadHomeworkSessionState, persistHomeworkSessionState } from "../lib/session-store.js";
import { requireLearnerAccess, readClaims } from "../lib/learner-access.js";
import { emitHomeworkAudit } from "../lib/audit.js";
import { checkOcrInput, OCR_BODY_LIMIT } from "../lib/ocr-input.js";
import { ocrUploadSchema } from "./schemas.js";
import { getHomeworkSessionForTest } from "./homework-sessions.js";
import {
  applyHomeworkHelperGate,
  homeworkHelperGateFor,
  isServiceCaller,
  type HomeworkHelperGate,
} from "../lib/homework-helper.js";

async function bindExtractedProblems(
  db: any | null | undefined,
  session: Awaited<ReturnType<typeof loadHomeworkSessionState>> & object,
  detectedProblems: Array<{ id: string; prompt: string }>,
): Promise<void> {
  if (!Array.isArray(detectedProblems) || detectedProblems.length === 0) return;
  const nextProblems = detectedProblems.map((p) => ({
    id: p.id,
    prompt: p.prompt,
    evidenceRole: "practice_only" as const,
  }));
  session.problems = nextProblems;
  const inMemory = getHomeworkSessionForTest(session.id);
  if (inMemory) inMemory.problems = nextProblems.map((p) => ({ ...p }));
  await persistHomeworkSessionState(db, session).catch(() => undefined);
}

export function registerUploadRoutes(
  app: FastifyInstance,
  // Default to the multi-provider OCR orchestrator. With no image engines
  // registered it is behaviorally safe (text uploads get full post-processing;
  // image uploads return a safe empty result). Register a real cloud engine via
  // `defaultOcrOrchestrator.registerOcrEngine(...)` — see orchestrator.ts header.
  provider: HomeworkOcrProvider = defaultOcrOrchestrator,
  db: any | null | undefined = null,
  // Homework Helper gate (plan + monthly allowance); see lib/homework-helper.ts.
  helperGate: HomeworkHelperGate = homeworkHelperGateFor(db),
): void {
  app.post<{ Params: { id: string }; Body: OcrExtractInput }>(
    "/api/homework-sessions/:id/upload",
    { schema: ocrUploadSchema, bodyLimit: OCR_BODY_LIMIT },
    async (request, reply) => {
      const body = request.body;
      if (!body || !body.mimeType || !body.learnerId) {
        return reply.code(400).send({ error: "mimeType and learnerId are required" });
      }
      const input = checkOcrInput(body as unknown as Record<string, unknown>);
      if (!input.ok) return reply.code(input.status).send({ error: input.error, message: input.message });
      // Verify the caller may act on this learner AND the session belongs to
      // that learner. Without both, an authenticated user could attach OCR
      // payloads to someone else's homework session.
      const ownership = await requireLearnerAccess(db, request, reply, body.learnerId);
      if (!ownership) return;
      // Homework Helper gate (read-only), before any recognition is spent.
      // An upload and its recognition time are never charged.
      if (
        !isServiceCaller(request) &&
        !applyHomeworkHelperGate(
          reply,
          await helperGate.check({ db, learnerId: ownership.learnerId, tenantId: ownership.tenantId }),
        )
      ) {
        return;
      }
      const session =
        getHomeworkSessionForTest(request.params.id) ??
        (await loadHomeworkSessionState(db, request.params.id));
      if (!session) return reply.code(404).send({ error: "Not found" });
      if (
        session.learnerId !== ownership.learnerId ||
        (session.tenantId && session.tenantId !== ownership.tenantId)
      ) {
        return reply.code(403).send({ error: "Forbidden" });
      }
      // HW-14: extracted problems carry no `expectedAnswer`, so an answer to
      // one is always recorded as `participation_only` (homework-sessions.ts
      // /answer). Image engines are text-only unless OCR_TESSERACT=on; the
      // live photo path is tutor-svc -> ai-svc aivo-vision.
      const result = await provider.extract(body);
      await bindExtractedProblems(db, session, result.detectedProblems);
      await emitHomeworkAudit({
        request,
        eventType: "HOMEWORK_UPLOAD_RECEIVED",
        tenantId: ownership.tenantId,
        learnerId: ownership.learnerId,
        resourceId: request.params.id,
        details: {
          mimeType: body.mimeType,
          detectedProblems: result.detectedProblems.length,
        },
      });
      return reply.send(result);
    },
  );

  app.post<{ Params: { id: string }; Body: OcrExtractInput }>(
    "/api/homework-sessions/:id/extract",
    { schema: ocrUploadSchema, bodyLimit: OCR_BODY_LIMIT },
    async (request, reply) => {
      const body = request.body;
      if (!body) {
        return reply.code(400).send({ error: "Missing body" });
      }
      const input = checkOcrInput(body as unknown as Record<string, unknown>);
      if (!input.ok) return reply.code(input.status).send({ error: input.error, message: input.message });
      // /extract may be called without a learnerId in the body when the
      // session itself is the access anchor. Look up the session and require
      // the caller to be the learner, parent, or in-tenant care-team for it.
      const claims = readClaims(request);
      if (!claims.sub) return reply.code(401).send({ error: "Authentication required" });
      const session =
        getHomeworkSessionForTest(request.params.id) ??
        (await loadHomeworkSessionState(db, request.params.id));
      if (!session) return reply.code(404).send({ error: "Not found" });
      // Re-use requireLearnerAccess for the role checks against the session's learner.
      const ownership = await requireLearnerAccess(db, request, reply, session.learnerId);
      if (!ownership) return;
      if (body.learnerId && body.learnerId !== session.learnerId && body.learnerId !== ownership.learnerId) {
        return reply.code(403).send({ error: "Forbidden" });
      }
      if (
        !isServiceCaller(request) &&
        !applyHomeworkHelperGate(
          reply,
          await helperGate.check({ db, learnerId: ownership.learnerId, tenantId: ownership.tenantId }),
        )
      ) {
        return;
      }
      const result = await provider.extract(body);
      await bindExtractedProblems(db, session, result.detectedProblems);
      return reply.send(result);
    },
  );
}
