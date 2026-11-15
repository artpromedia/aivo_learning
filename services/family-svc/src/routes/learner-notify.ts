/**
 * "Get my adult" (design handoff D5).
 *
 *   POST /api/family/notify { learnerId, reason } -> 201 { requestId, ... }
 *
 * The regulation hub's adult-help tool, the emergency-assist button and the
 * PIN-gate help line all land here. The existing pin-gate route
 * (guardian-and-pin-help.ts) does the same job from the PARENT session,
 * because the learner had not signed in yet; this one runs on a LEARNER token
 * and resolves the adult from learners.parent_id.
 *
 * Two rules shape the contract:
 *
 *   NO FREE TEXT, ever. `reason` is a closed enum. A learner asking for help
 *   is never asked why, and nothing they could type reaches an adult inbox.
 *
 *   The response is unambiguous about acceptance. The learner surface has to
 *   show an honest queued state when it is offline, so this route either
 *   returns 201 with a real notification id, or it fails with a status the
 *   client can queue on. It never returns a soft success for a request no
 *   adult will see.
 */
import { FastifyInstance } from "fastify";
import { eq } from "drizzle-orm";
import { learners, parentNotifications } from "@aivo/db";
import { authenticateRequest, isUuid, resolveLearnerRowId } from "../auth.js";
import { emitFamilyAudit } from "../lib/audit.js";
import { learnerNotifySchema } from "./schemas.js";
import { familyRouteLog } from "../lib/route-log.js";

export const LEARNER_NOTIFY_REASONS = ["get_my_adult", "need_help", "pin_help"] as const;
export type LearnerNotifyReason = (typeof LEARNER_NOTIFY_REASONS)[number];

/**
 * Closed mapping from reason to the parent-inbox row. The type strings are
 * what the parent inbox groups on, so `pin_help` reuses the type the existing
 * pin-gate route already writes rather than inventing a second one for the
 * same event. Titles name the learner and the ask, nothing else: the adult
 * finds out what is going on by being there.
 */
const NOTIFICATION_BY_REASON: Record<
  LearnerNotifyReason,
  { type: string; urgency: "high" | "normal"; title: (who: string) => string }
> = {
  get_my_adult: {
    type: "learner_adult_request",
    urgency: "high",
    title: (who) => `${who} is asking for you`,
  },
  need_help: {
    type: "learner_help_request",
    urgency: "normal",
    title: (who) => `${who} asked for help`,
  },
  pin_help: {
    // Same type the parent-session pin-gate route writes, so both paths land
    // in one row shape in the inbox.
    type: "pin_gate_help_requested",
    urgency: "high",
    title: (who) => `${who} needs help signing in`,
  },
};

export async function registerLearnerNotifyRoutes(app: FastifyInstance) {
  const db = (app as any).db;

  app.post("/api/family/notify", { schema: learnerNotifySchema }, async (request: any, reply: any) => {
    const claims = await authenticateRequest(request, reply);
    if (!claims) return;
    if (claims.role !== "LEARNER") {
      return reply.code(403).send({ error: "Learner access required" });
    }

    const body = (request.body ?? {}) as { learnerId?: string; reason?: string };
    const learnerId = typeof body.learnerId === "string" ? body.learnerId : "";
    if (!isUuid(learnerId)) {
      return reply.code(400).send({ error: "learnerId is required" });
    }
    const reason = String(body.reason ?? "");
    if (!(LEARNER_NOTIFY_REASONS as readonly string[]).includes(reason)) {
      return reply.code(400).send({ error: "Invalid reason" });
    }

    // Explicit learner-self gate: the token's sub is the learner's users.id,
    // so the row id has to be resolved before it can be compared.
    const self = await resolveLearnerRowId(db, claims);
    if (!self || self !== learnerId) {
      return reply.code(403).send({ error: "Learner access required" });
    }

    const [learnerRow] = await db
      .select({ tenantId: learners.tenantId, parentId: learners.parentId, name: learners.name })
      .from(learners)
      .where(eq(learners.id, learnerId))
      .limit(1);
    if (!learnerRow) {
      return reply.code(404).send({ error: "Learner not found" });
    }
    // No adult on file means nobody would ever see this. Say so rather than
    // returning a 201 the learner surface would render as "an adult is coming".
    if (!learnerRow.parentId || !isUuid(learnerRow.parentId)) {
      return reply.code(409).send({ error: "no_adult_to_notify" });
    }

    const spec = NOTIFICATION_BY_REASON[reason as LearnerNotifyReason];
    const who = learnerRow.name && learnerRow.name.length > 0 ? learnerRow.name : "Your learner";

    let row: { id: string; createdAt: Date | string | null } | undefined;
    try {
      [row] = await db
        .insert(parentNotifications)
        .values({
          parentId: learnerRow.parentId,
          learnerId,
          type: spec.type,
          title: spec.title(who),
          actionUrl: `/parent/learners/${learnerId}`,
          urgency: spec.urgency,
        })
        .returning();
    } catch (err: any) {
      familyRouteLog.logger.warn({ err: err?.message }, "learner adult-notify insert failed");
    }
    // Fail loud. The learner surface queues on a non-2xx and keeps showing
    // "will send", which is true; a fabricated success would not be.
    if (!row) {
      return reply.code(503).send({ error: "notify_unavailable" });
    }

    await emitFamilyAudit({
      db,
      request,
      eventType: "LEARNER_ADULT_NOTIFY",
      tenantId: learnerRow.tenantId,
      learnerId,
      resourceId: row.id,
      actor: { userId: claims.sub, role: claims.role },
      details: { reason, urgency: spec.urgency, notificationType: spec.type },
    });

    return reply.code(201).send({
      requestId: row.id,
      // Explicit acceptance flag: the row exists and the adult's inbox has it.
      accepted: true,
      reason,
      urgency: spec.urgency,
      createdAt:
        row.createdAt instanceof Date
          ? row.createdAt.toISOString()
          : typeof row.createdAt === "string"
            ? row.createdAt
            : null,
    });
  });
}
