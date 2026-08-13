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
  spedConsents,
  spedIepPlans,
  spedIepVersions,
  spedMeetings,
  spedNotices,
  spedPriorWrittenNotices,
  spedRecommendationDecisions,
  spedRecommendations,
  spedSignatures,
  spedTeamMemberships,
  type Database,
  type SpedApplySagaRow,
  type SpedIepPlanRow,
  type SpedRecommendationDecisionRow,
  type SpedRecommendationRow,
} from "@aivo/db";
import { EVENTS } from "@aivo/events";
import { matchesInternalServiceToken, verifyJWT } from "@aivo/security";
import { validateRecommendation } from "@aivo/iep-contracts/schema";
import type { IepPatch, IepRecommendation, RecommendationMateriality } from "@aivo/iep-contracts";
import { authenticate, supportReasonFrom } from "../lib/auth.js";
import { requireStaffOnLearner, requireTeamMembership, type AuthClaims } from "../lib/authz.js";
import { emitIepAudit } from "../lib/audit.js";
import { enqueueOutboxEvent } from "../lib/outbox.js";
import { runApplySaga, type SagaRecord } from "../domain/apply-saga.js";
import { buildApplySagaExecutors } from "../lib/apply-saga-executors.js";
import type { AmendmentDbLike } from "../lib/amendment.js";
import { computeRequiredChain, isChainComplete, type ChainSatisfactionContext } from "../domain/recommendations.js";
import {
  createIepRecommendationSchema,
  decideIepRecommendationSchema,
  getIepRecommendationSchema,
  listIepPlanRecommendationsSchema,
  resumeIepApplySagaSchema,
} from "./schemas.js";

/** Shape a `sped_recommendations` row into the contracts type the pure validator checks. */
function toContractRecommendation(row: SpedRecommendationRow): IepRecommendation {
  return {
    ...row,
    origin: row.origin as IepRecommendation["origin"],
    materiality: row.materiality as RecommendationMateriality,
    reasonCodes: row.reasonCodes as IepRecommendation["reasonCodes"],
    evidence: row.evidence as IepRecommendation["evidence"],
    requiredChain: row.requiredChain as IepRecommendation["requiredChain"],
    patches: row.patches as unknown[],
    state: row.state as IepRecommendation["state"],
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  } as unknown as IepRecommendation;
}

async function resolveChainContext(
  db: Database,
  recommendation: SpedRecommendationRow,
  staffApproved: boolean,
  resultingVersionId?: string | null,
): Promise<ChainSatisfactionContext> {
  const [heldMeeting] = await db
    .select({ id: spedMeetings.id })
    .from(spedMeetings)
    .where(and(eq(spedMeetings.planId, recommendation.planId), eq(spedMeetings.meetingType, "amendment"), eq(spedMeetings.status, "held")))
    .limit(1);

  const pwnRows = await db.select().from(spedPriorWrittenNotices).where(eq(spedPriorWrittenNotices.linkedRecommendationId, recommendation.id));
  let pwnIssued = false;
  for (const pwn of pwnRows) {
    const [notice] = await db.select({ deliveryState: spedNotices.deliveryState }).from(spedNotices).where(eq(spedNotices.id, pwn.noticeId));
    if (notice && notice.deliveryState !== "draft") {
      pwnIssued = true;
      break;
    }
  }

  const [consent] = await db
    .select({ state: spedConsents.state })
    .from(spedConsents)
    .where(and(eq(spedConsents.planId, recommendation.planId), eq(spedConsents.kind, "amendment")))
    .orderBy(desc(spedConsents.requestedAt))
    .limit(1);

  let signaturesComplete = false;
  if (resultingVersionId) {
    const [required, signatures] = await Promise.all([
      db
        .select({ personId: spedTeamMemberships.personId })
        .from(spedTeamMemberships)
        .where(and(eq(spedTeamMemberships.planId, recommendation.planId), eq(spedTeamMemberships.state, "active"), eq(spedTeamMemberships.signatureRequired, true))),
      db.select({ signerPersonId: spedSignatures.signerPersonId }).from(spedSignatures).where(and(eq(spedSignatures.versionId, resultingVersionId), eq(spedSignatures.validity, "valid"))),
    ]);
    const signed = new Set(signatures.map((s) => s.signerPersonId));
    signaturesComplete = required.every((r) => signed.has(r.personId));
  }

  return {
    staffApproved,
    meetingHeldOrWrittenAgreement: !!heldMeeting,
    priorWrittenNoticeIssued: pwnIssued,
    parentConsentGranted: consent?.state === "granted",
    signaturesComplete,
    // sped_notices carries no linkedRecommendationId (only the PWN detail
    // row does) — a generic (non-PWN) parent notification cannot yet be
    // bound to one specific recommendation. Approximated as satisfied once
    // staff approves; flagged in the wave-2 report as a follow-up schema
    // addition (a `linked_recommendation_id` column on `sped_notices`).
    parentNotified: staffApproved,
  };
}

async function withChain(db: Database, row: SpedRecommendationRow) {
  const [latestDecision] = await db
    .select()
    .from(spedRecommendationDecisions)
    .where(eq(spedRecommendationDecisions.recommendationId, row.id))
    .orderBy(desc(spedRecommendationDecisions.decidedAt))
    .limit(1);
  const staffApproved = latestDecision ? latestDecision.outcome === "approved" || latestDecision.outcome === "modified" : false;
  const ctx = await resolveChainContext(db, row, staffApproved, latestDecision?.resultingVersionId);
  const requiredChain = computeRequiredChain(row.materiality as RecommendationMateriality, ctx);
  return { ...row, requiredChain };
}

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
 * Insert a recommendation row (idempotent on tenant + idempotencyKey).
 * Exported so the agent path (routes/agent.ts, `submit_recommendation`
 * tool) can create `origin: iep_agent` recommendations in-process — the
 * HTTP route below never accepts that origin value directly.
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
      source: input.origin === "iep_agent" ? "human_entry" : "human_entry",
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

async function loadSagaRecord(row: SpedApplySagaRow): Promise<SagaRecord> {
  return {
    id: row.id,
    recommendationId: row.recommendationId,
    decisionId: row.decisionId,
    state: row.state as SagaRecord["state"],
    journal: row.steps as SagaRecord["journal"],
    resultingVersionId: row.resultingVersionId ?? undefined,
  };
}

async function saveSaga(db: Database | AmendmentDbLike, saga: SagaRecord): Promise<void> {
  const now = new Date();
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  await (db as any)
    .update(spedApplySagas)
    .set({
      state: saga.state,
      steps: saga.journal,
      currentStep: saga.journal.at(-1)?.step,
      resultingVersionId: saga.resultingVersionId,
      ...(saga.state === "completed" ? { completedAt: now } : {}),
      ...(saga.state === "failed" ? { failedAt: now } : {}),
      ...(saga.state === "voided" ? { compensatedAt: now } : {}),
      updatedAt: now,
    })
    .where(eq(spedApplySagas.id, saga.id));
}

/**
 * Run (or resume) the apply saga for a decided recommendation. Returns null
 * when the required chain is not yet complete — the saga simply does not
 * start; nothing re-triggers it automatically once outstanding steps (e.g.
 * a later-granted parent consent) complete. A future wave should add an
 * event-driven or polling re-check; flagged in the wave-2 report.
 */
async function tryRunApplySaga(
  db: Database,
  recommendation: SpedRecommendationRow,
  decision: SpedRecommendationDecisionRow,
  plan: SpedIepPlanRow,
  correlationId: string | undefined,
): Promise<SpedApplySagaRow | null> {
  const ctx = await resolveChainContext(db, recommendation, true, null);
  // The saga's OWN `signature_wait` step is what collects re-signatures for
  // material changes — no amendment version (and so no content to sign)
  // exists until `create_amendment` runs, so gating the saga's START on
  // `signaturesComplete` would be circular and the saga could never begin.
  // Treat that one step as satisfied for the START gate; the saga enforces
  // it for real before it ever activates the new version. The DISPLAYED
  // chain (`withChain`, used by the GET routes) still reports the true
  // value once a resultingVersionId exists.
  const chain = computeRequiredChain(recommendation.materiality as RecommendationMateriality, { ...ctx, signaturesComplete: true });
  if (!isChainComplete(chain)) return null;

  const patchValidation = validateRecommendation(toContractRecommendation({ ...recommendation, patches: (decision.modifiedPatches ?? recommendation.patches) as unknown as SpedRecommendationRow["patches"] }));
  if (patchValidation.length > 0) {
    throw new Error(`cannot apply recommendation: ${patchValidation.join("; ")}`);
  }
  const effectivePatches = (decision.modifiedPatches ?? recommendation.patches) as unknown as IepPatch[];

  const [sagaRow] = await db
    .insert(spedApplySagas)
    .values({
      tenantId: recommendation.tenantId,
      districtId: recommendation.districtId,
      schoolId: recommendation.schoolId,
      learnerId: recommendation.learnerId,
      planId: plan.id,
      recommendationId: recommendation.id,
      decisionId: decision.id,
      state: "running",
      steps: [],
      startedAt: new Date(),
    })
    .returning();

  return db.transaction(async (tx) => {
    const executors = buildApplySagaExecutors({
      tx,
      recommendation,
      decision,
      plan,
      effectivePatches,
      correlationId,
      now: () => new Date(),
    });
    const saga = await loadSagaRecord(sagaRow!);
    const result = await runApplySaga({ executors, saveJournal: (s) => saveSaga(tx, s), now: () => new Date().toISOString() }, saga);

    if (result.state === "completed") {
      await tx
        .update(spedRecommendations)
        .set({ state: "applied", updatedAt: new Date() })
        .where(eq(spedRecommendations.id, recommendation.id));
      await tx
        .update(spedRecommendationDecisions)
        .set({ applySagaId: result.id, resultingVersionId: result.resultingVersionId })
        .where(eq(spedRecommendationDecisions.id, decision.id));
    } else if (result.state === "waiting_signatures") {
      await tx
        .update(spedRecommendationDecisions)
        .set({ applySagaId: result.id, resultingVersionId: result.resultingVersionId })
        .where(eq(spedRecommendationDecisions.id, decision.id));
    }
    const [finalRow] = await tx.select().from(spedApplySagas).where(eq(spedApplySagas.id, result.id));
    return finalRow!;
  });
}

async function resolveCaller(req: FastifyRequest): Promise<{ claims: AuthClaims | null; isService: boolean }> {
  const token = req.headers["x-service-token"];
  if (matchesInternalServiceToken(Array.isArray(token) ? token[0] : token)) {
    return { claims: null, isService: true };
  }
  const header = req.headers.authorization;
  if (!header?.startsWith("Bearer ")) return { claims: null, isService: false };
  try {
    const claims = await verifyJWT<AuthClaims>(header.slice(7));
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
        const access = await requireStaffOnLearner(db, claims!, plan.learnerId, "iep_recommendation_create", { supportReason: supportReasonFrom(req) });
        if (!access.allow) return reply.status(403).send({ error: "Forbidden" });
      }
      actorId = claims!.sub;
    }
    if (!plan) return reply.status(404).send({ error: "Not found" });

    const [baseVersion] = await db.select().from(spedIepVersions).where(and(eq(spedIepVersions.id, body.baseVersionId), eq(spedIepVersions.planId, planId)));
    if (!baseVersion) return reply.status(400).send({ error: "baseVersionId does not belong to this plan.", code: "invalid_base_version" });

    const { row, created } = await createRecommendationRecord(db, {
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

    if (!created) return reply.status(200).send(row);

    const validation = validateRecommendation(toContractRecommendation(row));
    if (validation.length > 0) {
      return reply.status(400).send({ error: "Recommendation failed validation.", issues: validation });
    }

    await enqueueOutboxEvent(db, {
      eventType: EVENTS.IEP_RECOMMENDATION_CREATED,
      tenantId: plan.tenantId,
      learnerId: plan.learnerId,
      correlationId: req.id,
      payload: { recommendationId: row.id, planId, materiality: body.materiality, origin: row.origin },
    });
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

      const membership = await requireTeamMembership(db, claims, recommendation.learnerId, recommendation.planId, { supportReason: supportReasonFrom(req) });
      if (!membership.allow) return reply.status(403).send({ error: "Forbidden" });
      const [membershipRow] = await db
        .select()
        .from(spedTeamMemberships)
        .where(and(eq(spedTeamMemberships.planId, recommendation.planId), eq(spedTeamMemberships.personId, claims.sub), eq(spedTeamMemberships.state, "active"), eq(spedTeamMemberships.canApprove, true)));
      if (!membershipRow) {
        return reply.status(403).send({ error: "Deciding a recommendation requires approval authority on the team.", code: "no_approval_authority" });
      }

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
          decidedByRole: membershipRow.role,
          authorityBasis: `sped_team_memberships:${membershipRow.id}`,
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
      const access = await requireStaffOnLearner(db, claims, sagaRow.learnerId, "iep_apply_saga_resume", { supportReason: supportReasonFrom(req) });
      if (!access.allow) return reply.status(403).send({ error: "Forbidden" });

      const [recommendation] = await db.select().from(spedRecommendations).where(eq(spedRecommendations.id, sagaRow.recommendationId));
      const [decision] = await db.select().from(spedRecommendationDecisions).where(eq(spedRecommendationDecisions.id, sagaRow.decisionId));
      const [plan] = await db.select().from(spedIepPlans).where(eq(spedIepPlans.id, sagaRow.planId));
      if (!recommendation || !decision || !plan) return reply.status(404).send({ error: "Not found" });

      const effectivePatches = (decision.modifiedPatches ?? recommendation.patches) as unknown as IepPatch[];
      const result = await db.transaction(async (tx) => {
        const executors = buildApplySagaExecutors({ tx, recommendation, decision, plan, effectivePatches, correlationId: req.id, now: () => new Date() });
        const saga = await loadSagaRecord(sagaRow);
        const next = await runApplySaga({ executors, saveJournal: (s) => saveSaga(tx, s), now: () => new Date().toISOString() }, saga);
        if (next.state === "completed") {
          await tx.update(spedRecommendations).set({ state: "applied", updatedAt: new Date() }).where(eq(spedRecommendations.id, recommendation.id));
          await tx.update(spedRecommendationDecisions).set({ resultingVersionId: next.resultingVersionId }).where(eq(spedRecommendationDecisions.id, decision.id));
        }
        const [row] = await tx.select().from(spedApplySagas).where(eq(spedApplySagas.id, next.id));
        return row!;
      });

      await emitIepAudit({ db, request: req, eventType: "IEP_APPLY_SAGA_RESUMED", tenantId: sagaRow.tenantId, learnerId: sagaRow.learnerId, resourceId: sagaRow.id, resourceType: "sped_apply_saga", details: { state: result.state } });
      return reply.send(result);
    },
  );
}
