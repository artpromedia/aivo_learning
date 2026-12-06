/**
 * DV18 (TM18, DB-14): content exclusions set by the IEP or 504 team. The case
 * manager records the team's decision against a specific plan, so the row's
 * source is `iep_team` or `504_team` and its `plan_ref` names the plan. An
 * MTSS plan is not a team decision of that kind and is refused.
 *   - Team ownership supersedes a parent's open exclusion on the same topic
 *     (the parent can no longer clear it); the parent row is closed.
 *   - The team clears only its own exclusions; a parent's stays the parent's.
 * Each change is audited, tells the learner's parent in-app, rewrites the
 * support profile's exclusions and publishes `learner.content_exclusion.changed`.
 * FORCE RLS: queries run inside `withTenantContext`.
 */
import type { FastifyInstance } from "fastify";
import { and, eq, isNull } from "drizzle-orm";
import { CONTENT_TOPICS } from "@aivo/aivo-intelligence-contracts";
import { enqueueAdaptiveEvent, learnerWholeLearnerExclusions, learners, parentNotifications, spedIepPlans, withTenantContext, type Database } from "@aivo/db";
import { EVENTS, subjectFor, supportEventPayloadIssues, type LearnerContentExclusionChanged } from "@aivo/events";
import { authenticate } from "../lib/auth.js";
import { authorizeIepAction } from "../lib/iep-actions.js";
import { emitIepAudit } from "../lib/audit.js";
import { inlineOperation } from "./schemas.js";
import { syncProfileContentExclusions } from "../lib/profile-exclusions.js";

const obj = { type: "object", additionalProperties: true } as const;
const uuid = { type: "string", format: "uuid" } as const;
const TOPICS = [...CONTENT_TOPICS] as string[];
const AUDIENCE = `jetstream:${subjectFor(EVENTS.LEARNER_CONTENT_EXCLUSION_CHANGED)}`;
const TEAM_SOURCE: Record<string, "iep_team" | "504_team"> = { iep: "iep_team", section_504: "504_team" };

type Change = "set" | "cleared";

export function registerTeamContentExclusionRoutes(app: FastifyInstance, db: Database): void {
  const topicParams = { type: "object", required: ["learnerId", "topic"], properties: { learnerId: uuid, topic: { type: "string", enum: TOPICS } } } as const;

  app.get(
    "/api/iep/learners/:learnerId/content-exclusions",
    {
      preHandler: authenticate,
      schema: {
        tags: ["Content exclusions"],
        operationId: inlineOperation("listTeamContentExclusions"),
        summary: "Open content exclusions for a learner, from the family and the team",
        security: [{ bearerAuth: [] }],
        params: { type: "object", required: ["learnerId"], properties: { learnerId: uuid } },
        response: { 200: obj, 403: obj },
      },
    },
    async (req, reply) => {
      const { learnerId } = req.params as { learnerId: string };
      const access = await authorizeIepAction(req, reply, db, "implementation.read", { learnerId });
      if (!access) return;
      if (!access.learner) return reply.status(403).send({ error: "forbidden", code: "IEP_CAPABILITY_REQUIRED" });
      const tenantId = access.learner.tenantId;
      const exclusions = await withTenantContext(db, tenantId, (tx) =>
        tx
          .select({ topic: learnerWholeLearnerExclusions.topic, source: learnerWholeLearnerExclusions.source, planRef: learnerWholeLearnerExclusions.planRef, setAt: learnerWholeLearnerExclusions.setAt })
          .from(learnerWholeLearnerExclusions)
          .where(and(eq(learnerWholeLearnerExclusions.tenantId, tenantId), eq(learnerWholeLearnerExclusions.learnerId, learnerId), isNull(learnerWholeLearnerExclusions.clearedAt))),
      );
      await emitIepAudit({ db, request: req, eventType: "IEP_CONTENT_EXCLUSIONS_READ", tenantId, learnerId, details: { count: exclusions.length } });
      return { exclusions };
    },
  );

  const applyChange = (kind: Change, actorId: string, tenantId: string, learnerId: string, topic: string, planId: string) => {
    const now = new Date();
    return withTenantContext(db, tenantId, async (tx) => {
      const [plan] = await tx
        .select({ id: spedIepPlans.id, planType: spedIepPlans.planType })
        .from(spedIepPlans)
        .where(and(eq(spedIepPlans.id, planId), eq(spedIepPlans.tenantId, tenantId), eq(spedIepPlans.learnerId, learnerId)))
        .limit(1);
      if (!plan) return { status: 404, body: { error: "plan_not_found" } };
      const source = TEAM_SOURCE[plan.planType];
      if (!source) return { status: 409, body: { error: "not_a_team_plan", planType: plan.planType } };
      const open = and(eq(learnerWholeLearnerExclusions.learnerId, learnerId), eq(learnerWholeLearnerExclusions.topic, topic), isNull(learnerWholeLearnerExclusions.clearedAt));
      const [existing] = await tx.select().from(learnerWholeLearnerExclusions).where(open).limit(1);
      if (kind === "set") {
        if (existing && existing.source !== "parent") return { status: 200, body: { topic, source: existing.source, planRef: existing.planRef, changed: false } };
        if (existing) await tx.update(learnerWholeLearnerExclusions).set({ clearedAt: now, clearedBy: actorId }).where(eq(learnerWholeLearnerExclusions.id, existing.id));
        await tx.insert(learnerWholeLearnerExclusions).values({ tenantId, learnerId, topic, source, planRef: plan.id, setBy: actorId, setAt: now });
      } else {
        if (!existing) return { status: 404, body: { error: "not_excluded" } };
        if (existing.source === "parent") return { status: 409, body: { error: "set_by_parent", detail: "The family set this exclusion; only the family can clear it." } };
        await tx.update(learnerWholeLearnerExclusions).set({ clearedAt: now, clearedBy: actorId }).where(eq(learnerWholeLearnerExclusions.id, existing.id));
      }
      const payload: LearnerContentExclusionChanged = {
        learnerId,
        tenantId,
        topic,
        source,
        change: kind as LearnerContentExclusionChanged["change"],
        actorId,
        actorRole: "case_manager",
        occurredAt: now.toISOString(),
      };
      const issues = supportEventPayloadIssues(payload);
      if (issues.length) throw new Error(`content exclusion payload: ${issues.join("; ")}`);
      await enqueueAdaptiveEvent(tx, {
        tenantId,
        learnerId,
        eventType: EVENTS.LEARNER_CONTENT_EXCLUSION_CHANGED,
        aggregateType: "learner_content_exclusion",
        aggregateId: learnerId,
        payload: payload as unknown as Record<string, unknown>,
        sourceService: "iep-svc",
        audience: AUDIENCE,
        idempotencyKey: `learner.content_exclusion.changed:${learnerId}:${topic}:${kind}:${now.getTime()}`,
      });
      const [owner] = await tx.select({ parentId: learners.parentId }).from(learners).where(and(eq(learners.id, learnerId), eq(learners.tenantId, tenantId))).limit(1);
      if (owner?.parentId) {
        const label = topic.replace(/_/g, " ");
        await tx.insert(parentNotifications).values({
          parentId: owner.parentId,
          learnerId,
          type: kind === "set" ? "content_exclusion_team_set" : "content_exclusion_team_cleared",
          title: kind === "set" ? `The school team turned off lessons about ${label}` : `The school team turned lessons about ${label} back on`,
          body:
            kind === "set"
              ? `Your child's ${source === "504_team" ? "504" : "IEP"} team recorded this as part of the plan. Ask the case manager if you have questions.`
              : `Your child's ${source === "504_team" ? "504" : "IEP"} team removed this exclusion from the plan. You can still turn the topic off yourself in family settings.`,
          urgency: "normal",
        });
      }
      const profileVersion = await syncProfileContentExclusions(tx, { tenantId, learnerId, actorId, actorRole: "case_manager", updateSource: "plan_activation", provenanceSource: `plan:${plan.id}`, sourceService: "iep-svc", now });
      return { status: kind === "set" ? 201 : 200, body: { topic, source, planRef: plan.id, change: kind, changed: true, supersededParent: kind === "set" && !!existing, supportProfileVersion: profileVersion } };
    });
  };

  const body = { type: "object", required: ["planId"], additionalProperties: false, properties: { planId: uuid } } as const;
  app.put(
    "/api/iep/learners/:learnerId/content-exclusions/:topic",
    { preHandler: authenticate, schema: { tags: ["Content exclusions"], operationId: inlineOperation("setTeamContentExclusion"), summary: "Record the IEP or 504 team's content exclusion", security: [{ bearerAuth: [] }], params: topicParams, body, response: { 200: obj, 201: obj, 403: obj, 404: obj, 409: obj } } },
    async (req: any, reply: any) => {
      const { learnerId, topic } = req.params as { learnerId: string; topic: string };
      const { planId } = req.body as { planId: string };
      const access = await authorizeIepAction(req, reply, db, "section.author", { learnerId });
      if (!access) return;
      if (!access.learner) return reply.status(403).send({ error: "forbidden", code: "IEP_CAPABILITY_REQUIRED" });
      const tenantId = access.learner.tenantId;
      const result = await applyChange("set", req.auth!.sub, tenantId, learnerId, topic, planId);
      if (result.status < 300 && (result.body as { changed?: boolean }).changed) {
        await emitIepAudit({
          db,
          request: req,
          eventType: "IEP_CONTENT_EXCLUSION_SET",
          tenantId,
          learnerId,
          resourceType: "learner_content_exclusion",
          resourceId: planId,
          details: { topic, source: (result.body as { source?: string }).source, planId },
        });
      }
      return reply.status(result.status).send(result.body);
    },
  );
  app.delete(
    "/api/iep/learners/:learnerId/content-exclusions/:topic",
    { preHandler: authenticate, schema: { tags: ["Content exclusions"], operationId: inlineOperation("clearTeamContentExclusion"), summary: "Clear an exclusion the team set", security: [{ bearerAuth: [] }], params: topicParams, body, response: { 200: obj, 403: obj, 404: obj, 409: obj } } },
    async (req: any, reply: any) => {
      const { learnerId, topic } = req.params as { learnerId: string; topic: string };
      const { planId } = req.body as { planId: string };
      const access = await authorizeIepAction(req, reply, db, "section.author", { learnerId });
      if (!access) return;
      if (!access.learner) return reply.status(403).send({ error: "forbidden", code: "IEP_CAPABILITY_REQUIRED" });
      const tenantId = access.learner.tenantId;
      const result = await applyChange("cleared", req.auth!.sub, tenantId, learnerId, topic, planId);
      if (result.status < 300 && (result.body as { changed?: boolean }).changed) {
        await emitIepAudit({
          db,
          request: req,
          eventType: "IEP_CONTENT_EXCLUSION_CLEARED",
          tenantId,
          learnerId,
          resourceType: "learner_content_exclusion",
          resourceId: planId,
          details: { topic, source: (result.body as { source?: string }).source, planId },
        });
      }
      return reply.status(result.status).send(result.body);
    },
  );
}
