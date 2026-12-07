/**
 * DV18 (SF6, D16): a parent sets and clears content exclusions for their own
 * learner in `learner_whole_learner_exclusions` (DB-14, source `parent`).
 * Each change is audited and publishes `learner.content_exclusion.changed`,
 * which the IEP team's surfaces and the support profile read. A parent clears
 * only their own exclusions; one set by an IEP or 504 team stays until the
 * team clears it. An exclusion never lowers academic demand.
 */
import type { FastifyInstance } from "fastify";
import { listLearnerContentExclusionsSchema, setLearnerContentExclusionSchema, clearLearnerContentExclusionSchema } from "./schemas.js";
import { CONTENT_TOPICS } from "@aivo/aivo-intelligence-contracts";
import { enqueueAdaptiveEvent, learnerWholeLearnerExclusions, learners, withTenantContext } from "@aivo/db";
import { EVENTS, subjectFor, supportEventPayloadIssues, type LearnerContentExclusionChanged } from "@aivo/events";
import { and, eq, inArray, isNull } from "drizzle-orm";
import { authenticateRequest, isUuid } from "../auth.js";
import { emitFamilyAudit } from "../lib/audit.js";
import { syncProfileContentExclusions } from "../lib/profile-exclusions.js";

const TOPICS = new Set<string>(CONTENT_TOPICS);
const AUDIENCE = `jetstream:${subjectFor(EVENTS.LEARNER_CONTENT_EXCLUSION_CHANGED)}`;

async function ownLearner(db: any, learnerId: string, parentId: string, tenantId: string) {
  const [row] = await db
    .select({ id: learners.id, tenantId: learners.tenantId, parentId: learners.parentId })
    .from(learners)
    .where(eq(learners.id, learnerId))
    .limit(1);
  return row && row.parentId === parentId && row.tenantId === tenantId ? row : null;
}

export async function registerContentExclusionRoutes(app: FastifyInstance) {
  const db = (app as unknown as { db: any }).db;

  const gate = async (request: any, reply: any, claims: any) => {
    const { learnerId } = request.params as { learnerId: string };
    if (String(claims.role).toUpperCase() !== "PARENT" || !isUuid(learnerId)) {
      reply.code(403).send({ error: "FORBIDDEN", code: "policy.denied_no_grant" });
      return null;
    }
    const learner = await ownLearner(db, learnerId, claims.sub, claims.tenantId);
    if (!learner) {
      reply.code(403).send({ error: "FORBIDDEN", code: "policy.denied_no_grant" });
      return null;
    }
    return { claims, learner };
  };

  app.get("/api/family/learners/:learnerId/content-exclusions", { schema: listLearnerContentExclusionsSchema }, async (request, reply) => {
    const claims = await authenticateRequest(request, reply);
    if (!claims) return;
    const ok = await gate(request, reply, claims);
    if (!ok) return;
    const rows = await withTenantContext(db, ok.learner.tenantId, (tx: any) => tx
      .select({ topic: learnerWholeLearnerExclusions.topic, source: learnerWholeLearnerExclusions.source, setAt: learnerWholeLearnerExclusions.setAt })
      .from(learnerWholeLearnerExclusions)
      .where(and(eq(learnerWholeLearnerExclusions.learnerId, ok.learner.id), isNull(learnerWholeLearnerExclusions.clearedAt), inArray(learnerWholeLearnerExclusions.topic, [...TOPICS]))));
    reply.header("cache-control", "private, no-store");
    return { exclusions: rows };
  });

  const change = async (request: any, reply: any, kind: "set" | "cleared", claimsIn: any) => {
    const ok = await gate(request, reply, claimsIn);
    if (!ok) return;
    const { topic } = request.params as { topic: string };
    if (!TOPICS.has(topic)) return reply.code(400).send({ error: "unknown_topic", topics: [...TOPICS] });
    const { claims, learner } = ok;
    const now = new Date();
    const result = await withTenantContext(db, learner.tenantId, async (tx: any) => {
      const open = and(eq(learnerWholeLearnerExclusions.learnerId, learner.id), eq(learnerWholeLearnerExclusions.topic, topic), isNull(learnerWholeLearnerExclusions.clearedAt));
      const [existing] = await tx.select().from(learnerWholeLearnerExclusions).where(open).limit(1);
      if (kind === "set") {
        if (existing) return { status: 200, source: existing.source, changed: false };
        await tx.insert(learnerWholeLearnerExclusions).values({ tenantId: learner.tenantId, learnerId: learner.id, topic, source: "parent", setBy: claims.sub, setAt: now });
      } else {
        if (!existing) return { status: 404, changed: false };
        if (existing.source !== "parent") return { status: 409, source: existing.source, changed: false };
        await tx.update(learnerWholeLearnerExclusions).set({ clearedAt: now, clearedBy: claims.sub }).where(eq(learnerWholeLearnerExclusions.id, existing.id));
      }
      const payload: LearnerContentExclusionChanged = {
        learnerId: learner.id,
        tenantId: learner.tenantId,
        topic,
        source: "parent",
        change: kind as LearnerContentExclusionChanged["change"],
        actorId: claims.sub,
        actorRole: "parent",
        occurredAt: now.toISOString(),
      };
      const issues = supportEventPayloadIssues(payload);
      if (issues.length) throw new Error(`content exclusion payload: ${issues.join("; ")}`);
      await enqueueAdaptiveEvent(tx, {
        tenantId: learner.tenantId,
        learnerId: learner.id,
        eventType: EVENTS.LEARNER_CONTENT_EXCLUSION_CHANGED,
        aggregateType: "learner_content_exclusion",
        aggregateId: learner.id,
        payload: payload as unknown as Record<string, unknown>,
        sourceService: "family-svc",
        audience: AUDIENCE,
        idempotencyKey: `learner.content_exclusion.changed:${learner.id}:${topic}:${kind}:${now.getTime()}`,
      });
      await syncProfileContentExclusions(tx, { tenantId: learner.tenantId, learnerId: learner.id, actorId: claims.sub, actorRole: "parent", updateSource: "parent_edit", provenanceSource: "parent", sourceService: "family-svc", now });
      return { status: kind === "set" ? 201 : 200, source: "parent", changed: true };
    });
    if (result.changed) {
      await emitFamilyAudit({
        db,
        request,
        eventType: kind === "set" ? "CONTENT_EXCLUSION_SET" : "CONTENT_EXCLUSION_CLEARED",
        tenantId: learner.tenantId,
        learnerId: learner.id,
        actor: { userId: claims.sub, role: claims.role },
        details: { topic, source: "parent" },
      });
    }
    if (result.status === 409) return reply.code(409).send({ error: "set_by_team", source: result.source, detail: "The IEP or 504 team set this exclusion; the team clears it." });
    if (result.status === 404) return reply.code(404).send({ error: "not_excluded" });
    return reply.code(result.status).send({ topic, source: result.source, change: kind, changed: result.changed });
  };

  app.put("/api/family/learners/:learnerId/content-exclusions/:topic", { schema: setLearnerContentExclusionSchema }, async (request, reply) => {
    const claims = await authenticateRequest(request, reply);
    if (!claims) return;
    if (!claims.tenantId) return reply.code(403).send({ error: "FORBIDDEN", code: "policy.denied_no_grant" });
    return change(request, reply, "set", claims);
  });
  app.delete("/api/family/learners/:learnerId/content-exclusions/:topic", { schema: clearLearnerContentExclusionSchema }, async (request, reply) => {
    const claims = await authenticateRequest(request, reply);
    if (!claims) return;
    if (!claims.tenantId) return reply.code(403).send({ error: "FORBIDDEN", code: "policy.denied_no_grant" });
    return change(request, reply, "cleared", claims);
  });
}
