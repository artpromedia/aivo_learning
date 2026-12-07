/**
 * DV9 (RS2, DB-06, D6): behavior support records for the IEP team.
 *
 * - A behavior plan is the team's: target and replacement behaviors,
 *   antecedent strategies, reinforcement, and a reference to the team's own
 *   crisis plan. It is never edited; a new plan retires the current one in
 *   the same transaction. Only the case manager writes it.
 * - ABC events, frequency, duration and interval sessions, and incidents are
 *   append-only, recorded by staff on the learner's plan under their own
 *   identity; a correction is a new row naming the one it corrects.
 * - Nothing here records or suggests restraint, seclusion, aversives or an
 *   inferred behavior function (D6): no field exists for them and the bodies
 *   accept no extra properties.
 * All tables have FORCE ROW LEVEL SECURITY: queries run in `withTenantContext`.
 */
import type { FastifyInstance, FastifyReply, FastifyRequest } from "fastify";
import { and, desc, eq, isNull } from "drizzle-orm";
import {
  spedBehaviorEvents,
  spedBehaviorIncidents,
  spedBehaviorPlans,
  spedBehaviorSessions,
  withTenantContext,
  type Database,
} from "@aivo/db";
import { TRIAL_SETTINGS } from "@aivo/aivo-intelligence-contracts";
import { authenticate } from "../lib/auth.js";
import { authorizeIepAction, type IepAction } from "../lib/iep-actions.js";
import { emitIepAudit } from "../lib/audit.js";
import { inlineOperation, type InlineRouteOperationId } from "./schemas.js";

const obj = { type: "object", additionalProperties: true } as const;
const uuid = { type: "string", format: "uuid" } as const;
const iso = { type: "string", format: "date-time" } as const;
const text = (max: number) => ({ type: "string", minLength: 1, maxLength: max }) as const;
const list = { type: "array", maxItems: 40, items: text(500) } as const;
const learnerParams = { type: "object", required: ["learnerId"], properties: { learnerId: uuid } } as const;

function dbErrorCode(err: unknown): string | undefined {
  const e = err as { code?: string; cause?: { code?: string } };
  return e.code ?? e.cause?.code;
}

/**
 * Fastify strips unknown body properties by default; behavior records refuse
 * them instead, so a field such as a restraint type or an inferred function
 * is rejected out loud rather than silently dropped (D6).
 */
function refuseUnknownFields(allowed: readonly string[]) {
  const ok = new Set(allowed);
  return async (req: FastifyRequest, reply: FastifyReply) => {
    const body = req.body;
    if (!body || typeof body !== "object" || Array.isArray(body)) return;
    const unknown = Object.keys(body).filter((k) => !ok.has(k));
    if (unknown.length) return reply.status(400).send({ error: "unknown_field", fields: unknown });
  };
}

async function gate(req: FastifyRequest, reply: FastifyReply, db: Database, action: IepAction) {
  const { learnerId } = req.params as { learnerId: string };
  const access = await authorizeIepAction(req, reply, db, action, { learnerId });
  if (!access) return null;
  if (!access.learner) {
    reply.status(403).send({ error: "forbidden", code: "IEP_CAPABILITY_REQUIRED" });
    return null;
  }
  return { learnerId, tenantId: access.learner.tenantId as string };
}

export function registerBehaviorRoutes(app: FastifyInstance, db: Database): void {
  const base = "/api/iep/learners/:learnerId/behavior";

  app.post(
    `${base}/plan`,
    {
      preHandler: authenticate,
      preValidation: refuseUnknownFields(["planId", "targetBehaviors", "replacementBehaviors", "antecedentStrategies", "reinforcement", "crisisPlanRef"]),
      schema: {
        tags: ["Behavior"],
        operationId: inlineOperation("createBehaviorPlan"),
        summary: "Write the team's behavior plan; the current one is retired",
        security: [{ bearerAuth: [] }],
        params: learnerParams,
        body: {
          type: "object",
          required: ["targetBehaviors"],
          additionalProperties: false,
          properties: {
            planId: uuid,
            targetBehaviors: { ...list, minItems: 1 },
            replacementBehaviors: list,
            antecedentStrategies: list,
            reinforcement: list,
            crisisPlanRef: text(500),
          },
        },
        response: { 201: obj, 400: obj, 403: obj },
      },
    },
    async (req, reply) => {
      const scope = await gate(req, reply, db, "progress.draft");
      if (!scope) return;
      const claims = req.auth!;
      const b = req.body as { planId?: string; targetBehaviors: string[]; replacementBehaviors?: string[]; antecedentStrategies?: string[]; reinforcement?: string[]; crisisPlanRef?: string };
      const plan = await withTenantContext(db, scope.tenantId, async (tx) => {
        const retired = await tx
          .update(spedBehaviorPlans)
          .set({ retiredAt: new Date() })
          .where(and(eq(spedBehaviorPlans.tenantId, scope.tenantId), eq(spedBehaviorPlans.learnerId, scope.learnerId), isNull(spedBehaviorPlans.retiredAt)))
          .returning({ id: spedBehaviorPlans.id });
        const [row] = await tx
          .insert(spedBehaviorPlans)
          .values({
            tenantId: scope.tenantId,
            learnerId: scope.learnerId,
            planId: b.planId ?? null,
            targetBehaviors: b.targetBehaviors,
            replacementBehaviors: b.replacementBehaviors ?? [],
            antecedentStrategies: b.antecedentStrategies ?? [],
            reinforcement: b.reinforcement ?? [],
            crisisPlanRef: b.crisisPlanRef ?? null,
            createdBy: claims.sub,
          })
          .returning();
        return { ...row!, retiredPlanIds: retired.map((r) => r.id) };
      });
      await emitIepAudit({ db, request: req, eventType: "IEP_BEHAVIOR_PLAN_CREATED", tenantId: scope.tenantId, learnerId: scope.learnerId, resourceType: "sped_behavior_plan", resourceId: plan.id, details: { retired: plan.retiredPlanIds.length } });
      return reply.status(201).send(plan);
    },
  );

  app.get(
    `${base}/plan`,
    {
      preHandler: authenticate,
      schema: {
        tags: ["Behavior"],
        operationId: inlineOperation("getBehaviorPlan"),
        summary: "Read the learner's current behavior plan",
        security: [{ bearerAuth: [] }],
        params: learnerParams,
        response: { 200: obj, 403: obj },
      },
    },
    async (req, reply) => {
      const scope = await gate(req, reply, db, "implementation.read");
      if (!scope) return;
      const [plan] = await withTenantContext(db, scope.tenantId, (tx) =>
        tx.select().from(spedBehaviorPlans).where(and(eq(spedBehaviorPlans.tenantId, scope.tenantId), eq(spedBehaviorPlans.learnerId, scope.learnerId), isNull(spedBehaviorPlans.retiredAt))).limit(1),
      );
      await emitIepAudit({ db, request: req, eventType: "IEP_BEHAVIOR_READ", tenantId: scope.tenantId, learnerId: scope.learnerId, details: { kind: "plan" } });
      reply.header("cache-control", "private, no-store");
      return { plan: plan ?? null };
    },
  );

  type Kind = "event" | "session" | "incident";
  const tables = { event: spedBehaviorEvents, session: spedBehaviorSessions, incident: spedBehaviorIncidents } as const;
  const orderCol = { event: spedBehaviorEvents.observedAt, session: spedBehaviorSessions.startedAt, incident: spedBehaviorIncidents.occurredAt } as const;
  const bodies: Record<Kind, Record<string, unknown>> = {
    event: {
      type: "object",
      required: ["antecedent", "behavior", "consequence", "setting", "observedAt"],
      additionalProperties: false,
      properties: { behaviorPlanId: uuid, targetBehaviorRef: text(160), antecedent: text(2000), behavior: text(2000), consequence: text(2000), setting: { type: "string", enum: [...TRIAL_SETTINGS] }, observedAt: iso, correctsId: uuid },
    },
    session: {
      type: "object",
      required: ["kind", "targetBehaviorRef", "startedAt", "endedAt"],
      additionalProperties: false,
      properties: {
        behaviorPlanId: uuid,
        kind: { type: "string", enum: ["frequency", "duration", "interval"] },
        targetBehaviorRef: text(160),
        startedAt: iso,
        endedAt: iso,
        count: { type: "integer", minimum: 0, maximum: 100000 },
        durationSeconds: { type: "integer", minimum: 0, maximum: 86400 },
        intervals: { type: "array", minItems: 1, maxItems: 1000, items: { type: "boolean" } },
        correctsId: uuid,
      },
    },
    incident: {
      type: "object",
      required: ["occurredAt", "description"],
      additionalProperties: false,
      properties: { occurredAt: iso, description: text(4000), correctsId: uuid },
    },
  };
  const ops: Record<Kind, [InlineRouteOperationId, InlineRouteOperationId]> = {
    event: [inlineOperation("recordBehaviorEvent"), inlineOperation("listBehaviorEvents")],
    session: [inlineOperation("recordBehaviorSession"), inlineOperation("listBehaviorSessions")],
    incident: [inlineOperation("recordBehaviorIncident"), inlineOperation("listBehaviorIncidents")],
  };
  const DATE_FIELDS = ["observedAt", "startedAt", "endedAt", "occurredAt"];

  for (const kind of ["event", "session", "incident"] as Kind[]) {
    const path = `${base}/${kind}s`;
    app.post(
      path,
      {
        preHandler: authenticate,
        preValidation: refuseUnknownFields(Object.keys((bodies[kind] as { properties: Record<string, unknown> }).properties)),
        schema: { tags: ["Behavior"], operationId: ops[kind][0], summary: `Record a behavior ${kind} (append-only)`, security: [{ bearerAuth: [] }], params: learnerParams, body: bodies[kind], response: { 201: obj, 400: obj, 403: obj, 409: obj } },
      },
      async (req, reply) => {
        const scope = await gate(req, reply, db, "observation.create");
        if (!scope) return;
        const claims = req.auth!;
        const values: Record<string, unknown> = { ...(req.body as Record<string, unknown>) };
        for (const f of DATE_FIELDS) if (typeof values[f] === "string") values[f] = new Date(values[f] as string);
        Object.assign(values, { tenantId: scope.tenantId, learnerId: scope.learnerId, recorderRole: String(claims.role).toLowerCase(), recordedBy: claims.sub });
        let row;
        try {
          [row] = await withTenantContext(db, scope.tenantId, (tx) => tx.insert(tables[kind]).values(values as never).returning());
        } catch (err) {
          const code = dbErrorCode(err);
          if (code === "23505") return reply.status(409).send({ error: "already_corrected", detail: "That record already has a correction." });
          if (code === "23514" || code === "23503" || code === "P0001") return reply.status(400).send({ error: `invalid_behavior_${kind}` });
          throw err;
        }
        await emitIepAudit({ db, request: req, eventType: "IEP_BEHAVIOR_RECORDED", tenantId: scope.tenantId, learnerId: scope.learnerId, resourceType: `sped_behavior_${kind}`, resourceId: (row as { id: string }).id, details: { kind } });
        return reply.status(201).send(row);
      },
    );
    app.get(
      path,
      {
        preHandler: authenticate,
        schema: { tags: ["Behavior"], operationId: ops[kind][1], summary: `List behavior ${kind}s, newest first`, security: [{ bearerAuth: [] }], params: learnerParams, response: { 200: obj, 403: obj } },
      },
      async (req, reply) => {
        const scope = await gate(req, reply, db, "implementation.read");
        if (!scope) return;
        const t = tables[kind];
        const rows = await withTenantContext(db, scope.tenantId, (tx) =>
          tx.select().from(t).where(and(eq(t.tenantId, scope.tenantId), eq(t.learnerId, scope.learnerId))).orderBy(desc(orderCol[kind])).limit(500),
        );
        await emitIepAudit({ db, request: req, eventType: "IEP_BEHAVIOR_READ", tenantId: scope.tenantId, learnerId: scope.learnerId, details: { kind, count: rows.length } });
        reply.header("cache-control", "private, no-store");
        return { [`${kind}s`]: rows };
      },
    );
  }
}
