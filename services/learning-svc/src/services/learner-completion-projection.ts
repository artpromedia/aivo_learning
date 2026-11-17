import { and, eq, inArray } from "drizzle-orm";
import { adaptiveEventOutbox, learnerRecognitionGrants, lessonSessionSummaries, xpEvents } from "@aivo/db";
import type { Database } from "@aivo/db";
import { splitIndependentEvidence, type StepOutcome } from "@aivo/lesson-shell";
import {
  CompletionReceiptSchema, LearnerRecognitionProjectionSchema, RecognitionGrantSchema, deriveCompletionId,
  type CompletionReceipt as LearnerCompletionReceipt, type LearnerRecognitionProjection,
} from "@aivo/tutor-surface-protocol";

type Session = {
  id: string; tenantId: string; learnerId: string; status: string; completedAt: Date | null; sessionData: unknown;
};
type Summary = { masteryDerived?: boolean; masteryFrom?: number; masteryTo?: number };

export function learnerMasteryStatus(summary: Summary, outcomes: readonly StepOutcome[]): LearnerCompletionReceipt["masteryStatus"] {
  if (summary.masteryDerived === false || splitIndependentEvidence(outcomes).independent.length === 0) return "practice-completed";
  if (typeof summary.masteryTo !== "number") return "pending";
  return typeof summary.masteryFrom === "number" && summary.masteryTo > summary.masteryFrom ? "mastered" : "practice-completed";
}

export async function projectLearnerCompletion(
  db: Pick<Database, "select">, session: Session, echoGrant?: unknown,
): Promise<LearnerRecognitionProjection | null> {
  const data = session.sessionData as { lessonShell?: { state?: { outcomes?: StepOutcome[] } } } | null;
  if (session.status !== "COMPLETED" || !session.completedAt || !data?.lessonShell) return null;
  const [stored] = await db.select({ summary: lessonSessionSummaries.summary }).from(lessonSessionSummaries)
    .where(eq(lessonSessionSummaries.lessonSessionId, session.id)).limit(1);
  const summary = (stored?.summary ?? {}) as Summary;
  const receipt = CompletionReceiptSchema.parse({
    completionId: deriveCompletionId(session.tenantId, session.learnerId, session.id), sessionId: session.id,
    completedAt: session.completedAt.toISOString(), masteryStatus: learnerMasteryStatus(summary, data.lessonShell.state?.outcomes ?? []),
  });
  const project = (grant: LearnerRecognitionProjection["grant"]) => LearnerRecognitionProjectionSchema.parse({ receipt, grant });
  if (summary.masteryDerived === false) return project("ineligible");
  const echo = RecognitionGrantSchema.safeParse(echoGrant);
  if (echo.success && echo.data.completionId === receipt.completionId) return project(echo.data);
  const [persisted] = await db.select({ grant: learnerRecognitionGrants, xpAwarded: xpEvents.xpAmount })
    .from(learnerRecognitionGrants).leftJoin(xpEvents, eq(learnerRecognitionGrants.xpEventId, xpEvents.id))
    .where(and(eq(learnerRecognitionGrants.tenantId, session.tenantId), eq(learnerRecognitionGrants.learnerId, session.learnerId),
      eq(learnerRecognitionGrants.completionId, receipt.completionId), eq(learnerRecognitionGrants.sessionId, session.id))).limit(1);
  if (persisted) return project({
    completionId: persisted.grant.completionId, grantedAt: persisted.grant.grantedAt.toISOString(), effortStars: persisted.grant.effortStars,
    ...(persisted.xpAwarded === null ? {} : { xpAwarded: persisted.xpAwarded }),
    earnedCardIds: persisted.grant.earnedCardIds, avatarUnlockIds: persisted.grant.avatarUnlockIds,
  });
  const [legacyXp] = await db.select({ id: xpEvents.id }).from(xpEvents).where(and(
    eq(xpEvents.tenantId, session.tenantId), eq(xpEvents.learnerId, session.learnerId), eq(xpEvents.sourceSessionId, session.id),
    inArray(xpEvents.eventType, ["lesson_completed", "homework_completed"]),
  )).limit(1);
  const [event] = await db.select({ payload: adaptiveEventOutbox.payload }).from(adaptiveEventOutbox).where(and(
    eq(adaptiveEventOutbox.tenantId, session.tenantId), eq(adaptiveEventOutbox.learnerId, session.learnerId),
    eq(adaptiveEventOutbox.idempotencyKey, `lesson-completed:${session.id}`), eq(adaptiveEventOutbox.audience, "engagement-svc"),
  )).limit(1);
  const payload = event?.payload as { completionId?: string } | undefined;
  return project(legacyXp || payload?.completionId !== receipt.completionId ? "ineligible" : "pending");
}

export const learnerRecognitionResponseSchema = {
  type: "object", additionalProperties: false, required: ["receipt", "grant"], properties: {
    receipt: { type: "object", additionalProperties: false, required: ["completionId", "sessionId", "completedAt", "masteryStatus"], properties: {
      completionId: { type: "string", format: "uuid" }, sessionId: { type: "string" }, completedAt: { type: "string", format: "date-time" },
      masteryStatus: { type: "string", enum: ["mastered", "practice-completed", "pending"] },
    } },
    grant: { anyOf: [
      { type: "string", enum: ["pending", "ineligible"] },
      { type: "object", additionalProperties: false, required: ["completionId", "grantedAt", "effortStars", "earnedCardIds", "avatarUnlockIds"], properties: {
        completionId: { type: "string", format: "uuid" }, grantedAt: { type: "string", format: "date-time" },
        effortStars: { type: "integer", minimum: 0, maximum: 3 }, xpAwarded: { type: "integer", minimum: 0 },
        earnedCardIds: { type: "array", items: { type: "string" } }, avatarUnlockIds: { type: "array", items: { type: "string" } },
      } },
    ] },
  },
} as const;
