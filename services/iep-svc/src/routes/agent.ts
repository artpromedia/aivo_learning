/**
 * Governed IEP Agent session routes.
 *
 * Audience is NEVER client-chosen: `deriveAgentAudience` resolves it from
 * the caller's verified relationship to the learner (parents get
 * `parent_guardian`, the eligible learner `eligible_student`, staff their
 * mapped staff audience) at session-open time, and every turn in the
 * session reuses that same audience. `TOOL_REGISTRY` audiences (wired in
 * `lib/agent-tools.ts`) then purpose-scope which tools — and therefore
 * which family-vs-staff data — each turn may touch.
 */
import { and, desc, eq } from "drizzle-orm";
import type { FastifyInstance } from "fastify";
import { spedAgentSessions, spedAgentTurns, spedIepPlans, spedIepVersions, type Database } from "@aivo/db";
import { EVENTS } from "@aivo/events";
import type { AgentTurnRequest } from "@aivo/iep-contracts";
import { validateAgentTurnResponse } from "@aivo/iep-contracts/schema";
import { authenticate, supportReasonFrom } from "../lib/auth.js";
import { resolveIepLearnerAccess, STAFF_RELATIONSHIPS } from "../lib/authz.js";
import { emitIepAudit } from "../lib/audit.js";
import { enqueueOutboxEvent } from "../lib/outbox.js";
import { deriveAgentAudience } from "../domain/agent-audience.js";
import { runAgentTurn } from "../domain/agent/orchestrator.js";
import { buildEnvelopeResolver } from "../lib/agent-envelope.js";
import { buildAgentToolExecutor } from "../lib/agent-tools.js";
import { buildAiSvcModelClient } from "../lib/ai-client.js";
import { buildAgentTurnStore } from "../lib/agent-store.js";
import { createIepAgentSessionSchema, createIepAgentTurnSchema, getIepAgentSessionSchema, listIepAgentSessionsSchema } from "./schemas.js";

export function registerAgentRoutes(app: FastifyInstance, db: Database): void {
  app.post(
    "/api/iep/learners/:learnerId/agent/sessions",
    { schema: createIepAgentSessionSchema, preHandler: authenticate },
    async (req, reply) => {
      const claims = req.auth!;
      const { learnerId } = req.params as { learnerId: string };
      const body = req.body as { mode: string; planId?: string; language?: string };

      const access = await resolveIepLearnerAccess(db, claims, learnerId, { supportReason: supportReasonFrom(req) });
      if (!access.allow || !access.learner) {
        await emitIepAudit({ db, request: req, eventType: "IEP_ACCESS_DENIED", tenantId: claims.tenantId ?? null, learnerId, details: { route: "createIepAgentSession", reason: access.reason } });
        return reply.status(403).send({ error: "Forbidden" });
      }
      const { learner } = access;
      if (!learner.schoolId) return reply.status(400).send({ error: "Learner has no school assignment.", code: "no_school_assignment" });

      // A supplied planId must be the AUTHORIZED learner's own plan in the
      // learner's tenant. A foreign/unknown planId gets the byte-identical
      // response as the no-plan path — never a hint that the plan exists.
      let planId: string | undefined;
      if (body.planId) {
        const [plan] = await db
          .select({ id: spedIepPlans.id })
          .from(spedIepPlans)
          .where(and(eq(spedIepPlans.id, body.planId), eq(spedIepPlans.tenantId, learner.tenantId), eq(spedIepPlans.learnerId, learner.id)));
        planId = plan?.id;
      } else {
        const [latestPlan] = await db.select({ id: spedIepPlans.id }).from(spedIepPlans).where(and(eq(spedIepPlans.tenantId, learner.tenantId), eq(spedIepPlans.learnerId, learner.id))).orderBy(desc(spedIepPlans.createdAt)).limit(1);
        planId = latestPlan?.id;
      }
      if (!planId) return reply.status(404).send({ error: "Learner has no IEP plan to open a session against.", code: "no_plan" });

      const audience = deriveAgentAudience(access.relationship!, claims.role);

      const [session] = await db
        .insert(spedAgentSessions)
        .values({
          tenantId: learner.tenantId,
          districtId: learner.tenantId,
          schoolId: learner.schoolId,
          learnerId: learner.id,
          planId,
          audience,
          mode: body.mode,
          language: body.language,
          state: "active",
          createdBy: claims.sub,
        })
        .returning();

      await emitIepAudit({ db, request: req, eventType: "IEP_AGENT_SESSION_CREATED", tenantId: learner.tenantId, learnerId: learner.id, resourceId: session!.id, resourceType: "sped_agent_session", details: { audience, mode: body.mode } });
      return reply.status(201).send(session);
    },
  );

  app.get(
    "/api/iep/learners/:learnerId/agent/sessions",
    { schema: listIepAgentSessionsSchema, preHandler: authenticate },
    async (req, reply) => {
      const claims = req.auth!;
      const { learnerId } = req.params as { learnerId: string };
      const access = await resolveIepLearnerAccess(db, claims, learnerId, { supportReason: supportReasonFrom(req) });
      if (!access.allow) return reply.status(403).send({ error: "Forbidden" });

      // Audience-projected: a family caller sees only their own sessions; a
      // staff caller sees every session on the learner (still tenant-scoped).
      const isStaff = access.relationships.some((r) => STAFF_RELATIONSHIPS.has(r));
      const rows = await db
        .select()
        .from(spedAgentSessions)
        .where(
          and(
            eq(spedAgentSessions.learnerId, learnerId),
            eq(spedAgentSessions.tenantId, claims.tenantId ?? ""),
            ...(isStaff ? [] : [eq(spedAgentSessions.createdBy, claims.sub)]),
          ),
        )
        .orderBy(desc(spedAgentSessions.createdAt));
      return reply.send(rows);
    },
  );

  app.get(
    "/api/iep/agent/sessions/:id",
    { schema: getIepAgentSessionSchema, preHandler: authenticate },
    async (req, reply) => {
      const claims = req.auth!;
      const { id } = req.params as { id: string };
      const [session] = await db.select().from(spedAgentSessions).where(and(eq(spedAgentSessions.id, id), eq(spedAgentSessions.tenantId, claims.tenantId ?? "")));
      if (!session) return reply.status(404).send({ error: "Not found" });
      const access = await resolveIepLearnerAccess(db, claims, session.learnerId, { supportReason: supportReasonFrom(req) });
      if (!access.allow) return reply.status(403).send({ error: "Forbidden" });
      const isStaff = access.relationships.some((r) => STAFF_RELATIONSHIPS.has(r));
      if (!isStaff && session.createdBy !== claims.sub) return reply.status(403).send({ error: "Forbidden" });

      const turns = await db.select().from(spedAgentTurns).where(eq(spedAgentTurns.sessionId, id)).orderBy(spedAgentTurns.createdAt);
      return reply.send({ ...session, turns });
    },
  );

  app.post(
    "/api/iep/agent/sessions/:id/turns",
    { schema: createIepAgentTurnSchema, preHandler: authenticate },
    async (req, reply) => {
      const claims = req.auth!;
      const { id } = req.params as { id: string };
      const body = req.body as { input: string; requestKey: string; baseVersionId: string; mode: string; language?: string };

      const [session] = await db.select().from(spedAgentSessions).where(and(eq(spedAgentSessions.id, id), eq(spedAgentSessions.tenantId, claims.tenantId ?? "")));
      if (!session) return reply.status(404).send({ error: "Not found" });
      if (session.createdBy !== claims.sub) return reply.status(403).send({ error: "Forbidden" });
      if (session.state !== "active") return reply.status(409).send({ error: `Session is ${session.state}.`, code: "session_not_active" });

      // EVERY turn reauthorizes against the learner — the session's stored
      // audience is never permanent authority. A revoked relationship denies
      // the turn (idempotent replays included: this runs before the request-
      // key lookup), and a resolver failure surfaces as an error, never as a
      // silent staff=false.
      const access = await resolveIepLearnerAccess(db, claims, session.learnerId, { supportReason: supportReasonFrom(req) });
      if (!access.allow) {
        await emitIepAudit({ db, request: req, eventType: "IEP_ACCESS_DENIED", tenantId: session.tenantId, learnerId: session.learnerId, resourceId: id, resourceType: "sped_agent_session", details: { route: "createIepAgentTurn", reason: access.reason } });
        return reply.status(403).send({ error: "Forbidden" });
      }
      const staff = access.relationships.some((r) => STAFF_RELATIONSHIPS.has(r));

      // A role/relationship change re-derives a DIFFERENT audience than the
      // one this session was opened with: the session is no longer usable —
      // distinct code so the UI opens a fresh session instead of retrying.
      const currentAudience = deriveAgentAudience(access.relationship!, claims.role);
      if (currentAudience !== session.audience) {
        return reply.status(409).send({ error: "Your verified audience no longer matches this session. Open a new session.", code: "audience_changed" });
      }

      // The session's mode fixed its purpose (and tool plan) at open time —
      // a turn cannot swap to another mode's tool plan mid-session.
      if (body.mode !== session.mode) {
        return reply.status(409).send({ error: "Turn mode must match the session's mode.", code: "mode_mismatch" });
      }

      // baseVersionId must be a version OF THIS SESSION'S PLAN — a foreign
      // version id would otherwise flow into the envelope and every
      // version-keyed tool read via the `?? baseVersionId` fallbacks.
      const [baseVersion] = session.planId
        ? await db
            .select({ id: spedIepVersions.id })
            .from(spedIepVersions)
            .where(and(eq(spedIepVersions.id, body.baseVersionId), eq(spedIepVersions.planId, session.planId), eq(spedIepVersions.tenantId, session.tenantId)))
        : [];
      if (!baseVersion) {
        return reply.status(400).send({ error: "baseVersionId does not belong to this session's plan.", code: "invalid_base_version" });
      }

      const request: AgentTurnRequest = {
        sessionId: id,
        mode: session.mode as AgentTurnRequest["mode"],
        audience: session.audience as AgentTurnRequest["audience"],
        input: body.input,
        requestKey: body.requestKey,
        baseVersionId: body.baseVersionId,
        language: body.language ?? session.language ?? undefined,
      };

      const scope = { tenantId: session.tenantId, districtId: session.districtId, schoolId: session.schoolId, learnerId: session.learnerId, planId: session.planId! };
      const response = await runAgentTurn(
        {
          envelopes: buildEnvelopeResolver(db, id, scope),
          tools: buildAgentToolExecutor(db, scope, staff),
          model: buildAiSvcModelClient(),
          validate: validateAgentTurnResponse,
          store: buildAgentTurnStore(db, id, scope),
        },
        request,
      );

      await emitIepAudit({
        db,
        request: req,
        eventType: response.refusal ? "IEP_AGENT_REFUSAL_RECORDED" : "IEP_AGENT_TURN_COMPLETED",
        tenantId: session.tenantId,
        learnerId: session.learnerId,
        resourceId: id,
        resourceType: "sped_agent_session",
        details: { mode: body.mode, state: response.state, action: response.action },
      });
      await enqueueOutboxEvent(db, {
        eventType: response.refusal ? EVENTS.IEP_AGENT_REFUSAL_RECORDED : EVENTS.IEP_AGENT_TURN_COMPLETED,
        tenantId: session.tenantId,
        learnerId: session.learnerId,
        correlationId: req.id,
        payload: { sessionId: id, mode: body.mode, state: response.state, action: response.action, refusalCode: response.refusal?.code },
      });

      return reply.send(response);
    },
  );
}
