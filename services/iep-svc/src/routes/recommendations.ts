/**
 * Recommendation, decision, and apply-saga routes.
 *
 * Submission: `origin: team_member` via a staff JWT, `origin: brain_engine`
 * via a trusted internal service token (`x-service-token`); `origin:
 * iep_agent` is reserved for the governed agent's `submit_recommendation`
 * tool (`createRecommendationRecord`, called in-process by routes/agent.ts —
 * never settable through this HTTP body).
 *
 * Decision: team-membership authority (`canApprove`); a HUMAN decider only
 * (never a service/agent actor); append-only decision rows; a stale base
 * version (the plan's active version moved since the recommendation was
 * drafted) is a 409, never a silent apply-against-whatever-is-active-now.
 *
 * Approved/modified + a COMPLETE required chain runs the apply saga inline,
 * synchronously, in the same request. When the chain is not yet complete
 * (parent consent / PWN / meeting still outstanding), the decision is
 * still recorded but the saga does not run — see the module-level note in
 * `tryRunApplySaga` for the (documented) limitation this implies.
 */
import { and, desc, eq } from "drizzle-orm";
import type { FastifyInstance, FastifyRequest } from "fastify";
import {
  spedApplySagas,
  spedIepPlans,
  spedIepVersions,
  spedRecommendationDecisions,
  spedRecommendations,
  spedTeamMemberships,
  type Database,
  type SpedApplySagaRow,
  type SpedRecommendationRow,
} from "@aivo/db";
import { EVENTS } from "@aivo/events";
import { matchesInternalServiceToken, verifyJWT } from "@aivo/security";
import { validateRecommendation } from "@aivo/iep-contracts/schema";
import { authenticate, supportReasonFrom } from "../lib/auth.js";
import { requireStaffOnLearner, type AuthClaims } from "../lib/authz.js";
import { assertIepAction, authorizeIepAction, IEP_DENIED_MESSAGE } from "../lib/iep-actions.js";
import { emitIepAudit } from "../lib/audit.js";
import { enqueueOutboxEvent } from "../lib/outbox.js";
import { ApplyChainNotHeldError, resumeApplySaga, toContractRecommendation, tryRunApplySaga, withChain } from "../lib/apply-saga-runner.js";
import { computeRequiredChain } from "../domain/recommendations.js";
import {
  createIepRecommendationSchema,
  decideIepRecommendationSchema,
  getIepRecommendationSchema,
  listIepPlanRecommendationsSchema,
  resumeIepApplySagaSchema,
} from "./schemas.js";
import { BEARER_AUDIENCE } from "../lib/bearer-audience.js";

export interface CreateRecommendationInput {
  planId: string;
  tenantId: string;
  districtId: string;
  schoolId: string;
  learnerId: string;
  baseVersionId: string;
  baseVersionHash: string;
  origin: "team_member" | "brain_engine" | "iep_agent" | "parent_request";
  originAgentTurnId?: string;
  title: string;
  rationale: string;
  reasonCodes?: string[];
  evidence?: unknown[];
  sufficiency: string;
  materiality: "material" | "minor";
  patches: unknown[];
  impact: string;
  expiresAt?: string;
  idempotencyKey: string;
  actorId?: string;
}

/**
 * Thrown by `createRecommendationRecord` when the candidate fails semantic
 * validation — BEFORE anything is persisted. The HTTP route maps it to the
 * existing 400 `{error, issues}` shape; any in-process caller (the agent's
 * `submit_recommendation` tool) inherits the same refusal.
 */
export class RecommendationValidationError extends Error {
  constructor(public readonly issues: string[]) {
    super(`recommendation failed validation: ${issues.join("; ")}`);
    this.name = "RecommendationValidationError";
  }
}

/**
 * Insert a recommendation row (idempotent on tenant + idempotencyKey).
 * Exported so the agent path (routes/agent.ts, `submit_recommendation`
 * tool) can create `origin: iep_agent` recommendations in-process — the
 * HTTP route below never accepts that origin value directly.
 *
 * Semantic validation runs BEFORE the idempotent lookup/insert: an invalid
 * submission persists NOTHING and throws `RecommendationValidationError`,
 * so a retry with the same idempotencyKey re-validates deterministically
 * instead of replaying a laundered invalid row — any row this function ever
 * returns passed validation when it was created. Accepts a transaction
 * handle (cast to `Database`, the house `saveSaga` pattern) so the caller
 * can make row + outbox enqueue atomic.
 */
export async function createRecommendationRecord(
  db: Database,
  input: CreateRecommendationInput,
): Promise<{ row: SpedRecommendationRow; created: boolean }> {
  const requiredChain = computeRequiredChain(input.materiality, {
    staffApproved: false,
    meetingHeldOrWrittenAgreement: false,
    priorWrittenNoticeIssued: false,
    parentConsentGranted: false,
    signaturesComplete: false,
    parentNotified: false,
  });

  const now = new Date();
  const candidate = toContractRecommendation({
    id: crypto.randomUUID(),
    tenantId: input.tenantId,
    districtId: input.districtId,
    schoolId: input.schoolId,
    learnerId: input.learnerId,
    planId: input.planId,
    baseVersionId: input.baseVersionId,
    baseVersionHash: input.baseVersionHash,
    origin: input.origin,
    originAgentTurnId: input.originAgentTurnId ?? null,
    title: input.title,
    rationale: input.rationale,
    reasonCodes: input.reasonCodes ?? [],
    evidence: input.evidence ?? [],
    sufficiency: input.sufficiency,
    materiality: input.materiality,
    patches: input.patches,
    requiredChain,
    impact: input.impact,
    state: "open",
    idempotencyKey: input.idempotencyKey,
    createdAt: now,
    updatedAt: now,
  } as unknown as SpedRecommendationRow);
  const issues = validateRecommendation(candidate);
  if (issues.length > 0) {
    throw new RecommendationValidationError(issues);
  }

  const existing = await db
    .select()
    .from(spedRecommendations)
    .where(and(eq(spedRecommendations.tenantId, input.tenantId), eq(spedRecommendations.idempotencyKey, input.idempotencyKey)));
  if (existing.length > 0) return { row: existing[0]!, created: false };

  const inserted = await db
    .insert(spedRecommendations)
    .values({
      tenantId: input.tenantId,
      districtId: input.districtId,
      schoolId: input.schoolId,
      learnerId: input.learnerId,
      planId: input.planId,
      baseVersionId: input.baseVersionId,
      baseVersionHash: input.baseVersionHash,
      origin: input.origin,
      originAgentTurnId: input.originAgentTurnId,
      title: input.title,
      rationale: input.rationale,
      reasonCodes: input.reasonCodes ?? [],
      evidence: input.evidence ?? [],
      sufficiency: input.sufficiency,
      materiality: input.materiality,
      patches: input.patches,
      requiredChain,
      impact: input.impact,
      expiresAt: input.expiresAt ? new Date(input.expiresAt) : undefined,
      idempotencyKey: input.idempotencyKey,
      createdBy: input.actorId,
      source: "human_entry",
    })
    .onConflictDoNothing({ target: [spedRecommendations.tenantId, spedRecommendations.idempotencyKey] })
    .returning();
  if (inserted.length === 0) {
    const [row] = await db
      .select()
      .from(spedRecommendations)
      .where(and(eq(spedRecommendations.tenantId, input.tenantId), eq(spedRecommendations.idempotencyKey, input.idempotencyKey)));
    return { row: row!, created: false };
  }
  return { row: inserted[0]!, created: true };
}

async function resolveCaller(req: FastifyRequest): Promise<{ claims: AuthClaims | null; isService: boolean }> {
  const token = req.headers["x-service-token"];
  if (matchesInternalServiceToken(Array.isArray(token) ? token[0] : token)) {
    return { claims: null, isService: true };
  }
  const header = req.headers.authorization;
  if (!header?.startsWith("Bearer ")) return { claims: null, isService: false };
  try {
    const claims = await verifyJWT<AuthClaims>(header.slice(7), { audience: BEARER_AUDIENCE });
    return { claims, isService: false };
  } catch {
    return { claims: null, isService: false };
  }
}

export function registerRecommendationsRoutes(app: FastifyInstance, db: Database): void {
  app.post("/api/iep/plans/:planId/recommendations", { schema: createIepRecommendationSchema }, async (req, reply) => {
    const { planId } = req.params as { planId: string };
    const body = req.body as {
      baseVersionId: string;
      origin?: "team_member" | "brain_engine";
      title: string;
      rationale: string;
      reasonCodes?: string[];
      evidence?: unknown[];
      sufficiency: string;
      materiality: "material" | "minor";
      patches: unknown[];
      impact: string;
      expiresAt?: string;
      idempotencyKey: string;
    };

    const { claims, isService } = await resolveCaller(req);
    if (!isService && !claims) return reply.status(401).send({ error: "Unauthorized" });

    let plan;
    let actorId: string | undefined;
    if (isService) {
      if (body.origin && body.origin !== "brain_engine") {
        return reply.status(400).send({ error: "Service-token callers may only submit origin=brain_engine.", code: "invalid_origin" });
      }
      const [row] = await db.select().from(spedIepPlans).where(eq(spedIepPlans.id, planId));
      plan = row ?? null;
      actorId = "system:brain_engine";
    } else {
      if (body.origin && body.origin !== "team_member") {
        return reply.status(400).send({ error: "Only origin=team_member is settable from the staff API.", code: "invalid_origin" });
      }
      const [row] = await db.select().from(spedIepPlans).where(and(eq(spedIepPlans.id, planId), eq(spedIepPlans.tenantId, claims!.tenantId ?? "")));
      plan = row ?? null;
      if (plan) {
        const access = await assertIepAction(db, claims!, "recommendation.propose", { learnerId: plan.learnerId, planId });
        if (!access.allow) {
          await emitIepAudit({ db, request: req, eventType: "IEP_ACCESS_DENIED", tenantId: claims!.tenantId ?? null, learnerId: plan.learnerId, details: { action: access.action, policyVersion: access.policyVersion, reason: access.reason, denialCode: access.denialCode, planId } });
          return reply.status(403).send({ error: IEP_DENIED_MESSAGE, code: access.denialCode ?? "IEP_CAPABILITY_REQUIRED" });
        }
      }
      actorId = claims!.sub;
    }
    if (!plan) return reply.status(404).send({ error: "Not found" });

    const [baseVersion] = await db.select().from(spedIepVersions).where(and(eq(spedIepVersions.id, body.baseVersionId), eq(spedIepVersions.planId, planId)));
    if (!baseVersion) return reply.status(400).send({ error: "baseVersionId does not belong to this plan.", code: "invalid_base_version" });

    let row: SpedRecommendationRow;
    let created: boolean;
    try {
      // Row + outbox event commit atomically: a crash between them can never
      // leave a recommendation whose creation event was silently lost (the
      // idempotent replay would otherwise skip the enqueue forever).
      ({ row, created } = await db.transaction(async (tx) => {
        const result = await createRecommendationRecord(tx as unknown as Database, {
          planId,
          tenantId: plan.tenantId,
          districtId: plan.districtId,
          schoolId: plan.schoolId,
          learnerId: plan.learnerId,
          baseVersionId: body.baseVersionId,
          baseVersionHash: baseVersion.contentHash,
          origin: isService ? "brain_engine" : "team_member",
          title: body.title,
          rationale: body.rationale,
          reasonCodes: body.reasonCodes,
          evidence: body.evidence,
          sufficiency: body.sufficiency,
          materiality: body.materiality,
          patches: body.patches,
          impact: body.impact,
          expiresAt: body.expiresAt,
          idempotencyKey: body.idempotencyKey,
          actorId,
        });
        if (result.created) {
          await enqueueOutboxEvent(tx, {
            eventType: EVENTS.IEP_RECOMMENDATION_CREATED,
            tenantId: plan.tenantId,
            learnerId: plan.learnerId,
            correlationId: req.id,
            payload: { recommendationId: result.row.id, planId, materiality: body.materiality, origin: result.row.origin },
          });
        }
        return result;
      }));
    } catch (err) {
      // Semantic validation refused the candidate BEFORE any insert: no row,
      // no outbox side effect, and the identical retry gets the identical
      // refusal (never a laundered 200 replay of an invalid row).
      if (err instanceof RecommendationValidationError) {
        return reply.status(400).send({ error: "Recommendation failed validation.", issues: err.issues });
      }
      throw err;
    }

    if (!created) return reply.status(200).send(row);

    await emitIepAudit({ db, request: req, eventType: "IEP_RECOMMENDATION_CREATED", tenantId: plan.tenantId, learnerId: plan.learnerId, resourceId: row.id, resourceType: "sped_recommendation", details: { origin: row.origin, materiality: body.materiality } });
    return reply.status(201).send(row);
  });

  app.get(
    "/api/iep/plans/:planId/recommendations",
    { schema: listIepPlanRecommendationsSchema, preHandler: authenticate },
    async (req, reply) => {
      const claims = req.auth!;
      const { planId } = req.params as { planId: string };
      const [plan] = await db.select().from(spedIepPlans).where(and(eq(spedIepPlans.id, planId), eq(spedIepPlans.tenantId, claims.tenantId ?? "")));
      if (!plan) return reply.status(404).send({ error: "Not found" });
      const access = await requireStaffOnLearner(db, claims, plan.learnerId, "iep_recommendation_list", { supportReason: supportReasonFrom(req) });
      if (!access.allow) return reply.status(403).send({ error: "Forbidden" });

      const rows = await db.select().from(spedRecommendations).where(eq(spedRecommendations.planId, planId)).orderBy(desc(spedRecommendations.createdAt));
      const withChains = await Promise.all(rows.map((r) => withChain(db, r)));
      return reply.send(withChains);
    },
  );

  app.get(
    "/api/iep/recommendations/:id",
    { schema: getIepRecommendationSchema, preHandler: authenticate },
    async (req, reply) => {
      const claims = req.auth!;
      const { id } = req.params as { id: string };
      const [row] = await db.select().from(spedRecommendations).where(and(eq(spedRecommendations.id, id), eq(spedRecommendations.tenantId, claims.tenantId ?? "")));
      if (!row) return reply.status(404).send({ error: "Not found" });
      const access = await requireStaffOnLearner(db, claims, row.learnerId, "iep_recommendation_read", { supportReason: supportReasonFrom(req) });
      if (!access.allow) return reply.status(403).send({ error: "Forbidden" });
      return reply.send(await withChain(db, row));
    },
  );

  app.post(
    "/api/iep/recommendations/:id/decision",
    { schema: decideIepRecommendationSchema, preHandler: authenticate },
    async (req, reply) => {
      const claims = req.auth!;
      const { id } = req.params as { id: string };
      const body = req.body as { outcome: "approved" | "modified" | "deferred" | "rejected"; reason: string; modifiedPatches?: unknown[] };
      if (!claims.sub || claims.sub === "service") {
        return reply.status(403).send({ error: "Recommendation decisions must be recorded by a human team member.", code: "human_actor_required" });
      }

      const [recommendation] = await db.select().from(spedRecommendations).where(and(eq(spedRecommendations.id, id), eq(spedRecommendations.tenantId, claims.tenantId ?? "")));
      if (!recommendation) return reply.status(404).send({ error: "Not found" });
      if (recommendation.state !== "open" && recommendation.state !== "in_review" && recommendation.state !== "decided") {
        return reply.status(409).send({ error: `Recommendation is already ${recommendation.state}.`, code: "already_terminal" });
      }

      // `recommendation.decide`: the plan's case manager, or a team member
      // whose ACTIVE membership carries the named `canApprove` capability.
      const membership = await authorizeIepAction(req, reply, db, "recommendation.decide", { learnerId: recommendation.learnerId, planId: recommendation.planId });
      if (!membership) return;
      // The decision receipt names the exact roster row that carried the
      // authority (case manager or named approver) — the policy's
      // authorityBasis is the fallback label, never a substitute for it.
      const [membershipRow] = await db
        .select({ id: spedTeamMemberships.id, role: spedTeamMemberships.role })
        .from(spedTeamMemberships)
        .where(and(eq(spedTeamMemberships.planId, recommendation.planId), eq(spedTeamMemberships.personId, claims.sub), eq(spedTeamMemberships.state, "active")))
        .limit(1);

      const [plan] = await db.select().from(spedIepPlans).where(eq(spedIepPlans.id, recommendation.planId));
      if (!plan) return reply.status(404).send({ error: "Not found" });
      const [activeVersion] = await db.select().from(spedIepVersions).where(and(eq(spedIepVersions.planId, plan.id), eq(spedIepVersions.state, "active")));
      if (!activeVersion || activeVersion.id !== recommendation.baseVersionId || activeVersion.contentHash !== recommendation.baseVersionHash) {
        return reply.status(409).send({ error: "The plan's active version has moved since this recommendation was drafted.", code: "stale_base" });
      }

      const decidedAt = new Date();
      const [decision] = await db
        .insert(spedRecommendationDecisions)
        .values({
          tenantId: recommendation.tenantId,
          districtId: recommendation.districtId,
          schoolId: recommendation.schoolId,
          learnerId: recommendation.learnerId,
          recommendationId: id,
          outcome: body.outcome,
          decidedBy: claims.sub,
          decidedByRole: membershipRow?.role ?? membership.relationship ?? "case_manager",
          authorityBasis: membershipRow ? `sped_team_memberships:${membershipRow.id}` : `iep_action_policy:${membership.authorityBasis ?? "case_manager"}`,
          reason: body.reason,
          modifiedPatches: body.outcome === "modified" ? body.modifiedPatches : undefined,
          decidedAt,
          createdBy: claims.sub,
        })
        .returning();

      // Every decision outcome (approved/modified/rejected/deferred) moves
      // the recommendation to "decided" — only a saga that runs to
      // completion moves it on to "applied" (see tryRunApplySaga below).
      await db.update(spedRecommendations).set({ state: "decided", updatedAt: decidedAt }).where(eq(spedRecommendations.id, id));

      await enqueueOutboxEvent(db, {
        eventType: EVENTS.IEP_RECOMMENDATION_DECIDED,
        tenantId: recommendation.tenantId,
        learnerId: recommendation.learnerId,
        correlationId: req.id,
        payload: { recommendationId: id, decisionId: decision!.id, outcome: body.outcome },
      });
      await emitIepAudit({ db, request: req, eventType: "IEP_RECOMMENDATION_DECIDED", tenantId: recommendation.tenantId, learnerId: recommendation.learnerId, resourceId: id, resourceType: "sped_recommendation", details: { outcome: body.outcome } });

      let saga: SpedApplySagaRow | null = null;
      if (body.outcome === "approved" || body.outcome === "modified") {
        try {
          saga = await tryRunApplySaga(db, recommendation, decision!, plan, req.id);
          if (saga) {
            await emitIepAudit({ db, request: req, eventType: saga.state === "completed" ? "IEP_APPLY_SAGA_COMPLETED" : "IEP_APPLY_SAGA_STARTED", tenantId: recommendation.tenantId, learnerId: recommendation.learnerId, resourceId: saga.id, resourceType: "sped_apply_saga", details: { state: saga.state } });
          }
        } catch (err) {
          req.log.error({ err: String(err), recommendationId: id }, "[iep-svc] apply saga failed to start");
          // An approved-but-unapplied decision is a durable, auditable fact —
          // tryRunApplySaga already persisted a state:'failed' saga row bound
          // to the decision; this makes it visible in the audit trail too.
          await emitIepAudit({
            db,
            request: req,
            eventType: "IEP_APPLY_SAGA_FAILED",
            tenantId: recommendation.tenantId,
            learnerId: recommendation.learnerId,
            resourceId: id,
            resourceType: "sped_recommendation",
            details: { decisionId: decision!.id, error: String(err) },
          });
        }
      }

      return reply.status(201).send({ decision, saga });
    },
  );

  app.post(
    "/api/iep/sagas/:id/resume",
    { schema: resumeIepApplySagaSchema, preHandler: authenticate },
    async (req, reply) => {
      const claims = req.auth!;
      const { id } = req.params as { id: string };
      const [sagaRow] = await db.select().from(spedApplySagas).where(and(eq(spedApplySagas.id, id), eq(spedApplySagas.tenantId, claims.tenantId ?? "")));
      if (!sagaRow) return reply.status(404).send({ error: "Not found" });
      if (sagaRow.state !== "waiting_signatures") {
        return reply.status(409).send({ error: `Saga is "${sagaRow.state}", not waiting on signatures.`, code: "not_waiting" });
      }
      const access = await authorizeIepAction(req, reply, db, "plan.transition", { learnerId: sagaRow.learnerId, planId: sagaRow.planId });
      if (!access) return;

      let result: Awaited<ReturnType<typeof resumeApplySaga>>;
      try {
        result = await resumeApplySaga(db, sagaRow, req.id);
      } catch (err) {
        // C07: the chain that admitted this saga no longer holds at apply
        // time (e.g. the parent consent was revoked while the saga waited on
        // signatures). Nothing was written; the saga stays parked and the
        // operator is told which step is outstanding — never a silent 200.
        if (err instanceof ApplyChainNotHeldError) {
          await emitIepAudit({ db, request: req, eventType: "IEP_APPLY_SAGA_RESUMED", tenantId: sagaRow.tenantId, learnerId: sagaRow.learnerId, resourceId: sagaRow.id, resourceType: "sped_apply_saga", details: { state: sagaRow.state, refused: err.code, missingSteps: err.missingSteps } });
          return reply.status(409).send({
            error: "The amendment cannot be activated: a step of its required chain no longer holds (for example, the parent consent was revoked or no longer describes the current record).",
            code: err.code,
            missingSteps: err.missingSteps,
          });
        }
        throw err;
      }
      if (!result) return reply.status(404).send({ error: "Not found" });

      await emitIepAudit({ db, request: req, eventType: "IEP_APPLY_SAGA_RESUMED", tenantId: sagaRow.tenantId, learnerId: sagaRow.learnerId, resourceId: sagaRow.id, resourceType: "sped_apply_saga", details: { state: result.state } });
      return reply.send(result);
    },
  );
}
