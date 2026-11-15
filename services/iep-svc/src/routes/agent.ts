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
import { spedAgentDrafts, spedAgentSessions, spedAgentTurns, spedIepPlans, spedIepVersions, type Database } from "@aivo/db";
import { EVENTS } from "@aivo/events";
import type { AgentAnswerSegment, AgentProposal, AgentTurnRequest, AgentTurnResponse } from "@aivo/iep-contracts";
import { validateAgentTurnResponse } from "@aivo/iep-contracts/schema";
import { authenticate, supportReasonFrom } from "../lib/auth.js";
import { resolveIepLearnerAccess, STAFF_RELATIONSHIPS } from "../lib/authz.js";
import { assertIepAction, IEP_DENIED_MESSAGE } from "../lib/iep-actions.js";
import { emitIepAudit, type IepAuditEventType } from "../lib/audit.js";
import { enqueueOutboxEvent } from "../lib/outbox.js";
import { deriveAgentAudience } from "../domain/agent-audience.js";
import { runAgentTurn } from "../domain/agent/orchestrator.js";
import { buildEnvelopeResolver } from "../lib/agent-envelope.js";
import { buildAgentToolExecutor } from "../lib/agent-tools.js";
import { buildAgentArtifactWriter, AgentArtifactError } from "../lib/agent-artifacts.js";
import { buildAiSvcModelClient } from "../lib/ai-client.js";
import { buildAgentTurnStore } from "../lib/agent-store.js";
import { contentHashOf } from "../lib/canonical-json.js";
import {
  createIepAgentArtifactSchema,
  createIepAgentSessionSchema,
  createIepAgentTurnSchema,
  getIepAgentDraftSchema,
  getIepAgentSessionSchema,
  listIepAgentSessionsSchema,
} from "./schemas.js";
import { iepRouteLog } from "../lib/route-log.js";

const ARTIFACT_AUDIT_EVENTS: Record<"draft" | "task" | "recommendation", IepAuditEventType> = {
  draft: "IEP_AGENT_DRAFT_SAVED",
  task: "IEP_AGENT_TASK_CREATED",
  recommendation: "IEP_AGENT_RECOMMENDATION_SUBMITTED",
};

/** UI deep link for a committed artifact — stable, never returned before commit. */
function artifactHref(kind: "draft" | "task" | "recommendation", planId: string, id: string): string {
  if (kind === "draft") return `/iep/plans/${planId}/agent-drafts/${id}`;
  if (kind === "task") return `/iep/plans/${planId}/tasks/${id}`;
  return `/iep/plans/${planId}/recommendations/${id}`;
}

/** Turn states a draft may be built from — validated content only, honest fallbacks included. */
const DRAFTABLE_STATES = new Set(["done", "conflicting_evidence", "recommendation_submitted", "deterministic_fallback"]);
/** Turn states a follow-up task may reference (denials/refusals are not actionable material). */
const TASKABLE_BLOCKED_STATES = new Set(["policy_refusal", "access_denied", "stale_base_version"]);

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

      // The in-turn auto-submit of a validated proposal (propose_patch) must
      // hold the SAME recommendation.propose capability the typed artifacts
      // route asserts — resolved here per request, refused inside the writer,
      // and recorded by the orchestrator as an honest artifact-write block
      // (no sped_recommendations row, no fabricated id) when it does not hold.
      const proposeDecision = staff
        ? await assertIepAction(db, claims, "recommendation.propose", { learnerId: session.learnerId, planId: session.planId ?? undefined })
        : null;

      const scope = { tenantId: session.tenantId, districtId: session.districtId, schoolId: session.schoolId, learnerId: session.learnerId, planId: session.planId! };
      const response = await runAgentTurn(
        {
          envelopes: buildEnvelopeResolver(db, id, scope),
          tools: buildAgentToolExecutor(db, scope, staff),
          model: buildAiSvcModelClient(),
          // Why the model did not serve this turn — code only, on the
          // request log beside the correlation id. The turn itself still
          // answers deterministically.
          onModelUnavailable: (code, turn) => {
            iepRouteLog.logger.warn({ reason: code, mode: turn.mode, audience: turn.audience, sessionId: turn.sessionId }, "[iep-svc] IEP Agent model turn not served — deterministic response returned");
          },
          validate: validateAgentTurnResponse,
          store: buildAgentTurnStore(db, id, scope),
          // Durable artifacts under THIS caller's live authority: staff-ness
          // and the propose capability were resolved this request (never read
          // from the stored session), and the turn's requestKey keys every
          // write for idempotency.
          artifacts: buildAgentArtifactWriter(db, scope, {
            sessionId: id,
            requestKey: body.requestKey,
            actorId: claims.sub,
            staff,
            canProposeRecommendation: proposeDecision?.allow ?? false,
            correlationId: req.id,
          }),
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
      for (const artifact of response.createdArtifacts) {
        await emitIepAudit({
          db,
          request: req,
          eventType: ARTIFACT_AUDIT_EVENTS[artifact.kind],
          tenantId: session.tenantId,
          learnerId: session.learnerId,
          resourceId: artifact.id,
          resourceType: artifact.kind === "recommendation" ? "sped_recommendation" : artifact.kind === "task" ? "sped_task" : "sped_agent_draft",
          details: { sessionId: id, turnId: response.turnId, kind: artifact.kind, via: "agent_turn" },
        });
      }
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

  /**
   * F09 — typed artifact action. Replaces the natural-language "Save this as
   * a draft." / "Create a task…" / "Submit this as a recommendation…" button
   * turns: the action references an IMMUTABLE VALIDATED SOURCE TURN (by
   * stored turn id or the turn's request key), the exact plan/version it was
   * drafted against, and the turn's content hash — the server builds the
   * entity from the STORED validated content only (never client-supplied
   * text), transactionally, and returns the stable id only after commit.
   * Idempotent on `requestKey`: concurrent identical actions commit exactly
   * one entity and every retry returns the same id. Scope, permissions and
   * version are ALL rechecked here (F04 helpers) — a revoked relationship,
   * changed audience, foreign plan/version, or moved active version refuses
   * before anything is written.
   */
  app.post(
    "/api/iep/agent/sessions/:id/artifacts",
    { schema: createIepAgentArtifactSchema, preHandler: authenticate },
    async (req, reply) => {
      const claims = req.auth!;
      const { id } = req.params as { id: string };
      const body = req.body as {
        kind: "draft" | "task" | "recommendation";
        turnId?: string;
        turnRequestKey?: string;
        proposalHash?: string;
        planId: string;
        baseVersionId: string;
        requestKey: string;
        title?: string;
      };

      const [session] = await db.select().from(spedAgentSessions).where(and(eq(spedAgentSessions.id, id), eq(spedAgentSessions.tenantId, claims.tenantId ?? "")));
      if (!session) return reply.status(404).send({ error: "Not found" });
      if (session.createdBy !== claims.sub) return reply.status(403).send({ error: "Forbidden" });
      if (session.state !== "active") return reply.status(409).send({ error: `Session is ${session.state}.`, code: "session_not_active" });

      // Same per-request reauthorization as a turn: stored session state is
      // never standing authority for a write.
      const access = await resolveIepLearnerAccess(db, claims, session.learnerId, { supportReason: supportReasonFrom(req) });
      if (!access.allow) {
        await emitIepAudit({ db, request: req, eventType: "IEP_ACCESS_DENIED", tenantId: session.tenantId, learnerId: session.learnerId, resourceId: id, resourceType: "sped_agent_session", details: { route: "createIepAgentArtifact", reason: access.reason } });
        return reply.status(403).send({ error: "Forbidden" });
      }
      const staff = access.relationships.some((r) => STAFF_RELATIONSHIPS.has(r));
      const currentAudience = deriveAgentAudience(access.relationship!, claims.role);
      if (currentAudience !== session.audience) {
        return reply.status(409).send({ error: "Your verified audience no longer matches this session. Open a new session.", code: "audience_changed" });
      }

      // Exact plan binding — the action must name the session's own plan.
      if (!session.planId || body.planId !== session.planId) {
        return reply.status(400).send({ error: "planId does not match this session's plan.", code: "wrong_plan" });
      }

      // Resolve the immutable source turn WITHIN this session only.
      if (!body.turnId && !body.turnRequestKey) {
        return reply.status(400).send({ error: "Provide turnId or turnRequestKey.", code: "turn_reference_required" });
      }
      const [turn] = await db
        .select()
        .from(spedAgentTurns)
        .where(
          and(
            eq(spedAgentTurns.sessionId, id),
            eq(spedAgentTurns.tenantId, session.tenantId),
            body.turnId ? eq(spedAgentTurns.id, body.turnId) : eq(spedAgentTurns.requestKey, body.turnRequestKey!),
          ),
        );
      if (!turn) return reply.status(404).send({ error: "Not found" });

      const envelope = turn.envelope as { baseVersionId?: string };
      if (body.baseVersionId !== envelope.baseVersionId) {
        return reply.status(400).send({ error: "baseVersionId does not match the version this turn was drafted against.", code: "invalid_base_version" });
      }

      // Action-level authority for recommendations comes FIRST: staff
      // audience + the same table-driven capability the recommendations
      // routes enforce (submit_recommendation is registry-bound to STAFF /
      // iep:recommend — enforced server-side, never only in the UI).
      let canProposeRecommendation = false;
      if (body.kind === "recommendation") {
        if (!staff) return reply.status(403).send({ error: IEP_DENIED_MESSAGE, code: "IEP_CAPABILITY_REQUIRED" });
        const decision = await assertIepAction(db, claims, "recommendation.propose", { learnerId: session.learnerId, planId: session.planId });
        if (!decision.allow) {
          await emitIepAudit({ db, request: req, eventType: "IEP_ACCESS_DENIED", tenantId: session.tenantId, learnerId: session.learnerId, resourceId: id, resourceType: "sped_agent_session", details: { route: "createIepAgentArtifact", action: decision.action, reason: decision.reason, denialCode: decision.denialCode } });
          return reply.status(403).send({ error: IEP_DENIED_MESSAGE, code: decision.denialCode ?? "IEP_CAPABILITY_REQUIRED" });
        }
        // The writer re-checks this capability (one enforcement contract for
        // both the typed lane and the in-turn auto-submit); it held here.
        canProposeRecommendation = true;
      }

      // The stored VALIDATED response is the only content source. Rows
      // persisted before the response column cannot honestly reconstruct
      // their full content — refuse rather than rebuild from a truncation.
      const stored = turn.response as AgentTurnResponse | null;
      if (!stored) {
        return reply.status(409).send({ error: "This turn predates stored validated content and cannot back an artifact. Re-run the turn.", code: "no_stored_content" });
      }
      const storedAnswer = stored.answer as AgentAnswerSegment[];
      const storedProposal = (stored.proposal ?? null) as AgentProposal | null;

      // Content-hash binding: the client proves it is acting on exactly the
      // stored validated content, never a paraphrase or an edited copy.
      const expectedHash = contentHashOf({ answer: storedAnswer, proposal: storedProposal });
      if (body.kind !== "task" || body.proposalHash !== undefined) {
        if (!body.proposalHash) {
          return reply.status(400).send({ error: "proposalHash is required for this action.", code: "proposal_hash_required" });
        }
        if (body.proposalHash !== expectedHash) {
          return reply.status(409).send({ error: "proposalHash does not match the stored validated content. Refresh the turn.", code: "content_hash_mismatch", expectedHash });
        }
      }

      // Version recheck: a draft or recommendation drawn against a
      // superseded version conflicts — the client refreshes safely, edits
      // preserved (D2 SaveResult conflict shape). Tasks stay allowed: a
      // follow-up task remains meaningful after a version moves.
      if (body.kind !== "task") {
        const [activeVersion] = await db
          .select({ id: spedIepVersions.id })
          .from(spedIepVersions)
          .where(and(eq(spedIepVersions.planId, session.planId), eq(spedIepVersions.tenantId, session.tenantId), eq(spedIepVersions.state, "active")));
        if (activeVersion && activeVersion.id !== envelope.baseVersionId) {
          return reply.status(409).send({ error: "The plan's active version has moved since this turn was drafted.", code: "stale_base_version", activeVersionId: activeVersion.id });
        }
      }

      // Turn-state eligibility per kind — refusals and denials are never
      // artifact material.
      if (body.kind === "recommendation") {
        if (!storedProposal) {
          return reply.status(409).send({ error: "This turn carries no validated proposal to submit.", code: "no_proposal" });
        }
      } else if (body.kind === "draft") {
        if (!DRAFTABLE_STATES.has(turn.state) || storedAnswer.length === 0) {
          return reply.status(409).send({ error: `A "${turn.state}" turn cannot back a draft.`, code: "turn_not_draftable" });
        }
      } else if (TASKABLE_BLOCKED_STATES.has(turn.state)) {
        return reply.status(409).send({ error: `A "${turn.state}" turn cannot back a follow-up task.`, code: "turn_not_actionable" });
      }

      // Same-turn same-kind replay: the entity already exists — return its
      // stable id (a reload with a fresh requestKey reconstructs the same
      // committed state, never a duplicate).
      const existingArtifacts = (turn.createdArtifacts ?? []) as { kind: string; id: string }[];
      const already = existingArtifacts.find((a) => a.kind === body.kind);
      if (already) {
        return reply.status(200).send({ state: "committed", kind: body.kind, entityId: already.id, href: artifactHref(body.kind, session.planId, already.id), turnId: turn.id, created: false });
      }

      const writer = buildAgentArtifactWriter(
        db,
        { tenantId: session.tenantId, districtId: session.districtId, schoolId: session.schoolId, learnerId: session.learnerId, planId: session.planId },
        { sessionId: id, requestKey: body.requestKey, actorId: claims.sub, staff, canProposeRecommendation, correlationId: req.id },
      );

      let result: { id: string; created: boolean };
      try {
        if (body.kind === "recommendation") {
          result = await writer.submitRecommendation({
            turnId: turn.id,
            proposal: storedProposal!,
            sufficiency: stored.sufficiency,
            baseVersionId: envelope.baseVersionId!,
          });
        } else if (body.kind === "task") {
          result = await writer.createTask({
            turnId: turn.id,
            title: body.title?.trim() || `IEP agent follow-up review (${turn.mode})`,
            description: storedAnswer[0]?.text ?? turn.explanation,
          });
        } else {
          result = await writer.saveDraft({
            turnId: turn.id,
            mode: turn.mode as AgentTurnRequest["mode"],
            title: body.title?.trim() || `Agent draft (${turn.mode})`,
            segments: storedAnswer,
            proposal: storedProposal,
            baseVersionId: envelope.baseVersionId!,
            contentHash: expectedHash,
          });
        }
      } catch (err) {
        if (err instanceof AgentArtifactError) {
          const status = err.code === "staff_required" || err.code === "capability_required" ? 403 : err.code === "validation_failed" ? 400 : 502;
          // Non-2xx on writer failure so the BFF write audit reads Blocked.
          return reply.status(status).send({ error: err.message, code: err.code, ...(err.issues.length ? { issues: err.issues } : {}) });
        }
        throw err;
      }

      // Bind the committed artifact back onto the immutable source turn so
      // replay/refresh renders the committed state. The bind re-reads the
      // array under a row lock in its own transaction — never from the turn
      // row read at request start — so two overlapping actions of DIFFERENT
      // kinds each append their own binding (a plain overwrite from that
      // stale read would drop one, and the lost binding would let a reload
      // commit a duplicate entity). A same-kind overlap binds exactly one id.
      await db.transaction(async (tx) => {
        const [locked] = await tx
          .select({ createdArtifacts: spedAgentTurns.createdArtifacts })
          .from(spedAgentTurns)
          .where(eq(spedAgentTurns.id, turn.id))
          .for("update");
        const current = (locked?.createdArtifacts ?? []) as { kind: string; id: string }[];
        if (current.some((a) => a.kind === body.kind)) return;
        await tx
          .update(spedAgentTurns)
          .set({ createdArtifacts: [...current, { kind: body.kind, id: result.id }], updatedAt: new Date() })
          .where(eq(spedAgentTurns.id, turn.id));
      });

      await emitIepAudit({
        db,
        request: req,
        eventType: ARTIFACT_AUDIT_EVENTS[body.kind],
        tenantId: session.tenantId,
        learnerId: session.learnerId,
        resourceId: result.id,
        resourceType: body.kind === "recommendation" ? "sped_recommendation" : body.kind === "task" ? "sped_task" : "sped_agent_draft",
        details: { sessionId: id, turnId: turn.id, kind: body.kind, requestKey: body.requestKey, created: result.created, via: "typed_action" },
      });

      return reply
        .status(result.created ? 201 : 200)
        .send({ state: "committed", kind: body.kind, entityId: result.id, href: artifactHref(body.kind, session.planId, result.id), turnId: turn.id, created: result.created });
    },
  );

  /**
   * Read one committed agent draft — the durable entity a typed save action
   * created. Family callers see only drafts they created; staff on the
   * learner see all (tenant-scoped either way).
   */
  app.get(
    "/api/iep/agent/drafts/:id",
    { schema: getIepAgentDraftSchema, preHandler: authenticate },
    async (req, reply) => {
      const claims = req.auth!;
      const { id } = req.params as { id: string };
      const [draft] = await db.select().from(spedAgentDrafts).where(and(eq(spedAgentDrafts.id, id), eq(spedAgentDrafts.tenantId, claims.tenantId ?? "")));
      if (!draft) return reply.status(404).send({ error: "Not found" });
      const access = await resolveIepLearnerAccess(db, claims, draft.learnerId, { supportReason: supportReasonFrom(req) });
      if (!access.allow) return reply.status(403).send({ error: "Forbidden" });
      const isStaff = access.relationships.some((r) => STAFF_RELATIONSHIPS.has(r));
      if (!isStaff && draft.createdBy !== claims.sub) return reply.status(403).send({ error: "Forbidden" });
      return reply.send(draft);
    },
  );
}
