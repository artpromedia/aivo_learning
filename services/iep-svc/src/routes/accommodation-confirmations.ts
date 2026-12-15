import { and, eq, gt, isNull, or, sql } from "drizzle-orm";
import type { FastifyInstance } from "fastify";
import {
  accommodationTokenMappings, learners, spedAccommodationConfirmations,
  spedIepPlans, spedTeamMemberships, users, withTenantContext, type Database,
} from "@aivo/db";
import { SUPPORT_TOKENS } from "@aivo/aivo-intelligence-contracts";
import { authenticate } from "../lib/auth.js";
import { notifyParentAccommodationAppliedOnConfirmation } from "../lib/accommodation-notifications.js";

type Item = {
  source: "iep" | "section_504" | "parent";
  planId?: string;
  accommodationText: string;
  supportToken: (typeof SUPPORT_TOKENS)[number];
  mappingId?: string;
};
type Decision = "confirmed" | "declined";

const uuid = { type: "string", format: "uuid" } as const;
const itemProperties = {
  source: { type: "string", enum: ["iep", "section_504", "parent"] },
  planId: uuid,
  accommodationText: { type: "string", minLength: 1, maxLength: 4000 },
  supportToken: { type: "string", enum: SUPPORT_TOKENS },
  mappingId: uuid,
} as const;
const item = { type: "object", required: ["source", "accommodationText", "supportToken"], additionalProperties: false, properties: itemProperties } as const;
const schema = {
  tags: ["IEP"], security: [{ bearerAuth: [] }],
  params: { type: "object", required: ["learnerId"], properties: { learnerId: uuid } },
} as const;
const staffRoles = new Set(["TEACHER", "THERAPIST", "SPED_LEAD", "CASE_MANAGER"]);
const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function registerAccommodationConfirmationRoutes(app: FastifyInstance, db: Database): void {
  const path = "/api/iep/learners/:learnerId/accommodation-confirmations";
  const handler = (write: boolean) => async (req: Parameters<typeof authenticate>[0], reply: Parameters<typeof authenticate>[1]) => {
    const { learnerId } = req.params as { learnerId: string };
    const { source, planId, accommodationText, supportToken, mappingId, decision } =
      (write ? req.body : req.query) as Item & { decision?: Decision };
    const text = accommodationText.trim();
    const parentItem = source === "parent";
    if (!text || parentItem === Boolean(planId)) return reply.code(400).send({ error: "invalid_accommodation_item" });
    const { sub, tenantId, role } = req.auth!;
    const forbidden = { error: "accommodation_confirmation_forbidden" };
    const actorRole = role?.toUpperCase() ?? "";
    if (!tenantId || !uuidPattern.test(tenantId) || !uuidPattern.test(sub) ||
        (parentItem ? actorRole !== "PARENT" : !staffRoles.has(actorRole))) {
      return reply.code(403).send(forbidden);
    }
    const result = await withTenantContext(db, tenantId, async (tx) => {
      const [learner] = await tx.select({ parentId: learners.parentId, releasedAt: learners.districtReleasedAt })
        .from(learners).where(and(eq(learners.id, learnerId), eq(learners.tenantId, tenantId)))
        .for(write ? "no key update" : "share");
      const [actor] = await tx.select({ id: users.id }).from(users)
        .where(and(eq(users.id, sub), eq(users.tenantId, tenantId),
          sql`${users.role}::text = ${actorRole}`, isNull(users.deactivatedAt))).for("share");
      if (!learner || !actor) return { status: 403, body: forbidden };
      if (parentItem) {
        if (learner.parentId !== sub) return { status: 403, body: forbidden };
      } else {
        if (learner.releasedAt) return { status: 403, body: forbidden };
        const [membership] = await tx.select({ id: spedTeamMemberships.id }).from(spedTeamMemberships)
          .innerJoin(spedIepPlans, eq(spedIepPlans.id, spedTeamMemberships.planId))
          .where(and(
            eq(spedIepPlans.id, planId!), eq(spedIepPlans.learnerId, learnerId),
            eq(spedIepPlans.tenantId, tenantId), eq(spedIepPlans.planType, source),
            eq(spedTeamMemberships.tenantId, tenantId), eq(spedTeamMemberships.learnerId, learnerId),
            eq(spedTeamMemberships.personId, sub), eq(spedTeamMemberships.role, "case_manager"),
            eq(spedTeamMemberships.state, "active"), or(isNull(spedTeamMemberships.expiresAt), gt(spedTeamMemberships.expiresAt, new Date())),
          )).limit(1).for("share");
        if (!membership) return { status: 403, body: forbidden };
      }
      const table = spedAccommodationConfirmations;
      const [current] = await tx.select().from(table).where(and(
        eq(table.learnerId, learnerId), eq(table.tenantId, tenantId), eq(table.source, source),
        planId ? eq(table.planId, planId) : isNull(table.planId),
        eq(table.supportToken, supportToken), isNull(table.supersededAt),
        sql`lower(btrim(${table.accommodationText})) = lower(${text})`,
      )).limit(1);
      const ruleId = write ? mappingId : current ? current.mappingId : mappingId;
      const mappings = accommodationTokenMappings;
      const [rule] = ruleId ? await tx.select().from(mappings).where(and(
        eq(mappings.id, ruleId), eq(mappings.supportToken, supportToken),
        write || !current ? eq(mappings.active, true) : undefined,
      )).for("share") : [];
      if (ruleId && !rule && (write || !current)) return { status: 400, body: { error: "invalid_accommodation_mapping" } };

      let live = current;
      if (decision) {
        const decidedAt = new Date();
        if (current) await tx.update(table).set({ supersededAt: decidedAt }).where(eq(table.id, current.id));
        [live] = await tx.insert(table).values({
          tenantId, learnerId, source, planId, accommodationText: text, mappingId,
          supportToken, params: rule?.params ?? {}, decision, decidedBy: sub,
          decidedRole: parentItem ? "parent" : "case_manager", decidedAt,
        }).returning();
        if (decision === "confirmed") {
          await notifyParentAccommodationAppliedOnConfirmation(tx, {
            tenantId,
            learnerId,
            parentId: learner.parentId ?? null,
            planId,
            source,
            accommodationText: text,
            supportToken,
            wasAlreadyConfirmed: current?.decision === "confirmed",
            now: decidedAt,
          });
        }
      }
      return { status: 200, body: {
        confirmationStatus: live?.decision ?? "pending",
        confirmedAt: live?.decision === "confirmed" ? live.decidedAt.toISOString() : null,
        reviewedAt: rule?.reviewedAt?.toISOString() ?? null,
        agentReviewedAt: rule?.agentReviewedAt?.toISOString() ?? null,
      } };
    }, { userId: sub });
    return reply.code(result.status).send(result.body);
  };
  app.get(path, { preHandler: authenticate, schema: { ...schema, operationId: "getIepAccommodationConfirmation", querystring: item } }, handler(false));
  app.put(path, { preHandler: authenticate, schema: {
    ...schema, operationId: "decideIepAccommodationConfirmation",
    body: { ...item, required: [...item.required, "decision"], properties: {
      ...itemProperties, decision: { type: "string", enum: ["confirmed", "declined"] },
    } },
  } }, handler(true));
}
