/**
 * DV2-11 (SE-03): Serving lesson skill picker & reference resolver for IEP
 * goal and objective authoring.
 *
 * Gated on the same `section.author` permission a goal write checks
 * (`routes/goals.ts:106`). Holds no learner data.
 */
import type { FastifyInstance } from "fastify";
import { and, eq } from "drizzle-orm";
import { spedIepPlans, type Database } from "@aivo/db";
import { authenticate } from "../lib/auth.js";
import { emitIepAudit } from "../lib/audit.js";
import { authorizeIepAction } from "../lib/iep-actions.js";
import {
  listServingSkills,
  resolveServingSkillRefs,
  type SkillRefInput,
} from "../lib/serving-skills.js";

const listPlanSkillsSchema = {
  tags: ["IEP Skills"],
  summary: "List serving lesson skills for IEP goal authoring (and optionally resolve stored refs)",
  params: {
    type: "object",
    required: ["planId"],
    properties: { planId: { type: "string", format: "uuid" } },
  },
  querystring: {
    type: "object",
    properties: {
      subject: { type: "string" },
      gradeBand: { type: "string" },
      q: { type: "string" },
      limit: { type: "integer", minimum: 1, maximum: 100 },
      offset: { type: "integer", minimum: 0 },
      refs: { type: "string" },
    },
  },
} as const;

const resolvePlanSkillsSchema = {
  tags: ["IEP Skills"],
  summary: "Resolve stored skillRefs against serving lesson skills",
  params: {
    type: "object",
    required: ["planId"],
    properties: { planId: { type: "string", format: "uuid" } },
  },
  body: {
    type: "object",
    required: ["refs"],
    properties: {
      refs: {
        type: "array",
        maxItems: 200,
        items: {
          type: "object",
          required: ["skillGraphId", "skillId"],
          properties: {
            skillGraphId: { type: "string", minLength: 1 },
            skillId: { type: "string", minLength: 1 },
          },
          additionalProperties: false,
        },
      },
    },
    additionalProperties: false,
  },
} as const;

function parseRefsQuery(raw: string | undefined): SkillRefInput[] {
  if (!raw || !raw.trim()) return [];
  const trimmed = raw.trim();
  if (trimmed.startsWith("[")) {
    try {
      const parsed = JSON.parse(trimmed);
      if (Array.isArray(parsed)) {
        return parsed
          .filter(
            (r): r is SkillRefInput =>
              Boolean(r) &&
              typeof r === "object" &&
              typeof (r as Record<string, unknown>).skillGraphId === "string" &&
              typeof (r as Record<string, unknown>).skillId === "string",
          )
          .slice(0, 200);
      }
    } catch {
      return [];
    }
  }
  return trimmed
    .split(",")
    .map((part) => part.trim())
    .filter(Boolean)
    .map((part) => {
      const idx = part.indexOf("::");
      if (idx > 0) {
        return { skillGraphId: part.slice(0, idx), skillId: part.slice(idx + 2) };
      }
      const colon = part.indexOf(":");
      if (colon > 0) {
        return { skillGraphId: part.slice(0, colon), skillId: part.slice(colon + 1) };
      }
      return null;
    })
    .filter((r): r is SkillRefInput => r !== null && r.skillGraphId.length > 0 && r.skillId.length > 0)
    .slice(0, 200);
}

export function registerSkillsRoutes(app: FastifyInstance, db: Database): void {
  app.get(
    "/api/iep/plans/:planId/skills",
    { schema: listPlanSkillsSchema, preHandler: authenticate },
    async (req, reply) => {
      const claims = req.auth!;
      const { planId } = req.params as { planId: string };
      const [plan] = await db
        .select({ id: spedIepPlans.id, tenantId: spedIepPlans.tenantId, learnerId: spedIepPlans.learnerId })
        .from(spedIepPlans)
        .where(and(eq(spedIepPlans.id, planId), eq(spedIepPlans.tenantId, claims.tenantId ?? "")))
        .limit(1);
      if (!plan) return reply.status(404).send({ error: "Not found" });

      const access = await authorizeIepAction(req, reply, db, "section.author", {
        learnerId: plan.learnerId,
        planId: plan.id,
      });
      if (!access) return;

      const query = req.query as {
        subject?: string;
        gradeBand?: string;
        q?: string;
        limit?: number | string;
        offset?: number | string;
        refs?: string;
      };
      const limit = query.limit !== undefined ? Number(query.limit) : undefined;
      const offset = query.offset !== undefined ? Number(query.offset) : undefined;
      const page = listServingSkills({
        subject: query.subject,
        gradeBand: query.gradeBand,
        q: query.q,
        limit,
        offset,
      });
      const parsedRefs = parseRefsQuery(query.refs);
      return reply.send({
        ...page,
        ...(parsedRefs.length > 0 ? { resolved: resolveServingSkillRefs(parsedRefs) } : {}),
      });
    },
  );

  app.post(
    "/api/iep/plans/:planId/skills/resolve",
    { schema: resolvePlanSkillsSchema, preHandler: authenticate },
    async (req, reply) => {
      const claims = req.auth!;
      const { planId } = req.params as { planId: string };
      const [plan] = await db
        .select({ id: spedIepPlans.id, tenantId: spedIepPlans.tenantId, learnerId: spedIepPlans.learnerId })
        .from(spedIepPlans)
        .where(and(eq(spedIepPlans.id, planId), eq(spedIepPlans.tenantId, claims.tenantId ?? "")))
        .limit(1);
      if (!plan) return reply.status(404).send({ error: "Not found" });

      const access = await authorizeIepAction(req, reply, db, "section.author", {
        learnerId: plan.learnerId,
        planId: plan.id,
      });
      if (!access) return;

      const { refs } = req.body as { refs: SkillRefInput[] };
      const resolved = resolveServingSkillRefs(refs);
      await emitIepAudit({
        db,
        request: req,
        eventType: "IEP_SKILL_REFS_RESOLVED",
        tenantId: plan.tenantId,
        learnerId: plan.learnerId,
        resourceId: plan.id,
        resourceType: "sped_plan",
        details: { refCount: refs.length },
      });
      return reply.send({ resolved });
    },
  );
}
