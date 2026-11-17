import type { FastifyInstance, FastifyReply, FastifyRequest } from "fastify";
import { and, desc, eq } from "drizzle-orm";
import { learnerAccessibilityPrefs, learnerRecognitionGrants, learnerRecognitionStamps } from "@aivo/db";
import { SendStampSchema } from "@aivo/tutor-surface-protocol";
import { authenticateRequest, verifyLearnerAccess } from "../auth.js";
import { emitFamilyAudit } from "../lib/audit.js";
import { sendLearnerReadDenied } from "../lib/learner-read-access.js";
import { stampDto } from "./recognition.js";
import { errorResponse } from "./schemas.js";
import { sendStampBodySchema, stampResponseSchema, stampTargetsResponseSchema } from "./recognition-schemas.js";

const params = { type: "object", required: ["learnerId"], properties: { learnerId: { type: "string", format: "uuid" } } } as const;
const stampAccess = { actions: [], allowTeacher: true } as const;

async function requireStampSender(db: any, request: FastifyRequest, reply: FastifyReply, learnerId: string) {
  const claims = await authenticateRequest(request, reply);
  if (!claims) return null;
  const support = claims as typeof claims & { imp?: boolean; impersonatedBy?: string };
  if (support.imp || support.impersonatedBy || !["PARENT", "TEACHER"].includes(claims.role)) {
    sendLearnerReadDenied(reply, { allow: false, reason: "policy.denied_not_in_scope" });
    return null;
  }
  const access = await verifyLearnerAccess(db, claims, learnerId, stampAccess);
  if (!access.allow || (claims.role === "PARENT" ? access.via !== "owner" : access.via !== "teacher")) {
    sendLearnerReadDenied(reply, access.allow ? { allow: false, reason: "policy.denied_not_in_scope" } : access);
    return null;
  }
  return claims;
}

export async function registerRecognitionStampRoutes(app: FastifyInstance) {
  const db = (app as any).db;
  app.post("/api/family/learners/:learnerId/recognition/stamps", {
    schema: {
      tags: ["Family"], operationId: "sendLearnerRecognitionStamp", summary: "Send a preset encouragement stamp",
      params, body: sendStampBodySchema,
      response: { 200: stampResponseSchema, 400: errorResponse, 401: errorResponse, 403: errorResponse, 404: errorResponse, 409: errorResponse },
    },
  }, async (request, reply) => {
    const { learnerId } = request.params as { learnerId: string };
    const claims = await requireStampSender(db, request, reply, learnerId);
    if (!claims) return;
    const parsed = SendStampSchema.safeParse(request.body);
    if (!parsed.success) return reply.code(400).send({ error: "invalid_stamp" });
    const { completionId, commandId, preset } = parsed.data;
    const result = await db.transaction(async (tx: any) => {
      const [grant] = await tx.select().from(learnerRecognitionGrants).where(and(
        eq(learnerRecognitionGrants.learnerId, learnerId), eq(learnerRecognitionGrants.completionId, completionId),
      )).limit(1);
      if (!grant) return { status: 404, body: { error: "completion_not_eligible" } };
      const [settings] = await tx.select().from(learnerAccessibilityPrefs).where(eq(learnerAccessibilityPrefs.learnerId, learnerId)).limit(1);
      if (settings?.prefs?.encouragementStamps === false) return { status: 403, body: { error: "stamps_disabled" } };
      const [created] = await tx.insert(learnerRecognitionStamps).values({
        tenantId: grant.tenantId, learnerId, completionId, commandId, preset, senderUserId: claims.sub,
        senderRole: claims.role === "TEACHER" ? "teacher" : "family",
      }).onConflictDoNothing().returning();
      if (created) {
        await emitFamilyAudit({
          db: tx, request, eventType: "RECOGNITION_STAMP_SENT", tenantId: grant.tenantId, learnerId,
          resourceId: created.id, actor: { userId: claims.sub, role: claims.role }, strict: true,
          details: { stampId: created.id, completionId, preset },
        });
        return { status: 200, body: stampDto(created) };
      }
      const [replay] = await tx.select().from(learnerRecognitionStamps).where(and(
        eq(learnerRecognitionStamps.senderUserId, claims.sub), eq(learnerRecognitionStamps.commandId, commandId),
      )).limit(1);
      if (replay) {
        if (replay.learnerId !== learnerId || replay.completionId !== completionId || replay.preset !== preset) {
          return { status: 409, body: { error: "command_conflict" } };
        }
        return { status: 200, body: stampDto(replay) };
      }
      return { status: 409, body: { error: "stamp_already_sent" } };
    });
    return reply.code(result.status).send(result.body);
  });

  app.get("/api/family/learners/:learnerId/recognition/stamp-targets", {
    schema: {
      tags: ["Family"], operationId: "getLearnerRecognitionStampTargets", summary: "List recent eligible completions for encouragement",
      params, response: { 200: stampTargetsResponseSchema, 401: errorResponse, 403: errorResponse },
    },
  }, async (request, reply) => {
    const { learnerId } = request.params as { learnerId: string };
    const claims = await requireStampSender(db, request, reply, learnerId);
    if (!claims) return;
    const grants = await db.select().from(learnerRecognitionGrants).where(eq(learnerRecognitionGrants.learnerId, learnerId))
      .orderBy(desc(learnerRecognitionGrants.grantedAt), desc(learnerRecognitionGrants.id)).limit(10);
    const sent = await db.select({ completionId: learnerRecognitionStamps.completionId }).from(learnerRecognitionStamps).where(and(
      eq(learnerRecognitionStamps.learnerId, learnerId), eq(learnerRecognitionStamps.senderUserId, claims.sub),
    ));
    const sentIds = new Set(sent.map((stamp: { completionId: string }) => stamp.completionId));
    return { learnerId, targets: grants.map((grant: typeof learnerRecognitionGrants.$inferSelect) => ({
      completionId: grant.completionId, sessionId: grant.sessionId, grantedAt: grant.grantedAt.toISOString(), alreadySent: sentIds.has(grant.completionId),
    })) };
  });
}
