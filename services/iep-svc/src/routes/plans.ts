/**
 * IEP plan-head routes: create, read, and lifecycle-transition
 * `sped_iep_plans`. iep-svc is the SOLE writer of this table.
 *
 * Scope-chain note: `sped_iep_plans.district_id` is a NOT-NULL uuid with no
 * canonical UUID "district" entity anywhere upstream — `learners.districtId`
 * is a free-text legacy varchar, and the core `schools` table (which
 * `learners.schoolId` FKs to) carries no district column at all. This
 * service stamps `districtId = tenantId`, matching the equivalence
 * `resolveLearnerAccess` already uses for DISTRICT_ADMIN authority (a
 * district IS the tenant boundary elsewhere in this platform). Flagged in
 * the wave-1 report for follow-up if/when a true multi-district-per-tenant
 * model lands.
 */
import { and, desc, eq, isNull } from "drizzle-orm";
import type { FastifyInstance } from "fastify";
import { assessmentEvidence, spedIepPlans, spedIepVersions, spedLifecycleTransitions, spedNotices, spedTeamMemberships, type Database } from "@aivo/db";
import { EVENTS } from "@aivo/events";
import { authenticate, supportReasonFrom } from "../lib/auth.js";
import { requireStaffOnLearner } from "../lib/authz.js";
import { actionAuditStamp, authorizeIepAction, IEP_DENIED_MESSAGE } from "../lib/iep-actions.js";
import { emitIepAudit } from "../lib/audit.js";
import { ingestEvidence } from "../lib/evidence-ingestion.js";
import { enqueueOutboxEvent } from "../lib/outbox.js";
import { validateTransition } from "../domain/lifecycle.js";
import {
  ensureExampleStateOverlaySeeded,
  ensureFederalBaselinePackSeeded,
  exampleStateOverlaySeedAllowed,
} from "../lib/compliance-pack-seed.js";
import {
  createIepPlanSchema,
  getIepPlanSchema,
  listLearnerIepPlansSchema,
  recordIepRightsTransferSchema,
  transitionIepPlanSchema,
} from "./schemas.js";

interface CreatePlanBody {
  learnerId: string;
  effectivePeriod?: { start: string; end?: string };
  annualReviewDue?: string;
  reevaluationDue?: string;
  compliancePackVersionId?: string;
}

interface TransitionBody {
  toState: string;
  reason: string;
  expectedFromState?: string;
  versionId?: string;
}

export function registerPlansRoutes(app: FastifyInstance, db: Database): void {
  app.post(
    "/api/iep/plans",
    { schema: createIepPlanSchema, preHandler: authenticate },
    async (req, reply) => {
      const claims = req.auth!;
      const body = req.body as CreatePlanBody;

      // plan.create is a case-manager action: the actor must already hold an
      // active case_manager membership for THIS learner (granted by a school
      // admin / SPED lead through `team.bootstrap_case_manager`, which also
      // creates the learner's first plan head — routes/team.ts). A roster
      // teacher, a therapist, or an admin's bare role never creates the
      // legal record (red-team P0-01).
      const access = await authorizeIepAction(req, reply, db, "plan.create", { learnerId: body.learnerId });
      if (!access) return;
      if (!access.learner) return reply.status(403).send({ error: IEP_DENIED_MESSAGE, code: "IEP_CAPABILITY_REQUIRED" });
      const { learner } = access;
      if (!learner.schoolId) {
        return reply
          .status(400)
          .send({ error: "Learner has no school assignment; an IEP plan requires one.", code: "no_school_assignment" });
      }

      const plan = await db.transaction(async (tx) => {
        const [row] = await tx
          .insert(spedIepPlans)
          .values({
            tenantId: learner.tenantId,
            districtId: learner.tenantId,
            schoolId: learner.schoolId!,
            learnerId: learner.id,
            lifecycleState: "evidence_collecting",
            effectiveStart: body.effectivePeriod?.start,
            effectiveEnd: body.effectivePeriod?.end,
            annualReviewDue: body.annualReviewDue,
            reevaluationDue: body.reevaluationDue,
            compliancePackVersionId: body.compliancePackVersionId,
            createdBy: claims.sub,
            source: "human_entry",
          })
          .returning();
        // The creating case manager's capability is plan-specific: carry it
        // onto the new head in the same transaction (a new plan period never
        // silently drops the learner's case manager), with the prior plan's
        // membership as the recorded basis. Reassignment stays a school
        // oversight action (`team.bootstrap_case_manager`, routes/case-manager.ts).
        await tx.insert(spedTeamMemberships).values({
          tenantId: learner.tenantId,
          districtId: learner.tenantId,
          schoolId: learner.schoolId!,
          learnerId: learner.id,
          planId: row!.id,
          personId: claims.sub,
          role: "case_manager",
          relationshipBasis: `carried_from_plan:${access.teamMemberships?.find((m) => m.role === "case_manager")?.planId ?? "prior"}`,
          canReview: true,
          canApprove: true,
          signatureRequired: true,
          effectiveAt: new Date(),
          state: "active",
          createdBy: claims.sub,
          source: "human_entry",
        });
        await enqueueOutboxEvent(tx, {
          eventType: EVENTS.IEP_PLAN_CREATED,
          tenantId: learner.tenantId,
          learnerId: learner.id,
          correlationId: req.id,
          payload: { planId: row!.id, learnerId: learner.id, lifecycleState: row!.lifecycleState, caseManagerId: claims.sub, authorityBasis: access.authorityBasis },
        });

        // IEP-02: Reconcile pre-plan canonical assessment/baseline evidence
        // already recorded for this learner into parked unlinked observations
        // + human review tasks on the newly created plan (preserving original
        // observed timestamp and stable canonical sourceEventId).
        const priorEvidenceRows = await tx
          .select({
            sourceAssessmentId: assessmentEvidence.sourceAssessmentId,
            sourceKind: assessmentEvidence.sourceKind,
            observedTo: assessmentEvidence.observedTo,
            createdAt: assessmentEvidence.createdAt,
          })
          .from(assessmentEvidence)
          .where(and(eq(assessmentEvidence.tenantId, learner.tenantId), eq(assessmentEvidence.learnerId, learner.id)))
          .orderBy(desc(assessmentEvidence.createdAt))
          .limit(50);
        const seenSources = new Set<string>();
        for (const ev of priorEvidenceRows) {
          if (!ev.sourceAssessmentId) continue;
          const kind = ev.sourceKind ?? "assessment_evidence";
          const sourceKey = `canonical:${kind}:${ev.sourceAssessmentId}:iep`;
          if (seenSources.has(sourceKey)) continue;
          seenSources.add(sourceKey);
          const observedAt = (ev.observedTo ?? ev.createdAt ?? new Date()).toISOString();
          await ingestEvidence(tx, {
            tenantId: learner.tenantId,
            learnerId: learner.id,
            planId: row!.id,
            sourceKind: "external_assessment",
            instrument: kind,
            observerRole: "system",
            setting: "external",
            channel: "supported",
            supportDetail: "reconciled_from_pre_plan_canonical_evidence",
            quality: "medium",
            observedAt,
            evidenceArtifact: { evidenceId: ev.sourceAssessmentId, kind: "assessment" as const },
            sourceEventId: sourceKey,
            allowDraftPlanParking: true,
            recordSource: "integration_sync",
            correlationId: req.id,
          });
        }

        return row!;
      });

      await emitIepAudit({
        db,
        request: req,
        eventType: "IEP_PLAN_CREATED",
        tenantId: learner.tenantId,
        learnerId: learner.id,
        resourceId: plan.id,
        resourceType: "sped_iep_plan",
        details: actionAuditStamp(access, { learnerId: body.learnerId }),
      });

      // First-touch seed of the tenant's federal-baseline compliance pack
      // (draft state) — idempotent, best-effort, never blocks plan
      // creation. The activation gate seeds it too (belt-and-suspenders for
      // tenants whose first plan predates this wave).
      await ensureFederalBaselinePackSeeded(db, learner.tenantId, claims.sub).catch((err) => {
        req.log.error({ err: String(err), tenantId: learner.tenantId }, "[iep-svc] federal-baseline pack seed failed");
      });

      // The FICTIONAL US-ZZ overlay pack (conformance-testing proof of the
      // overlay resolver, domain/compliance/packs/example-state-overlay.ts)
      // is seeded ALONGSIDE the federal baseline in non-production only —
      // `exampleStateOverlaySeedAllowed()` guards it exactly like other
      // dev-only seed paths (reports-svc `seedDataAllowed()`), so a
      // production deploy never even attempts the insert.
      if (exampleStateOverlaySeedAllowed()) {
        await ensureExampleStateOverlaySeeded(db, learner.tenantId, claims.sub).catch((err) => {
          req.log.error({ err: String(err), tenantId: learner.tenantId }, "[iep-svc] example US-ZZ overlay pack seed failed");
        });
      }
      return reply.status(201).send(plan);
    },
  );

  app.get(
    "/api/iep/learners/:learnerId/plans",
    { schema: listLearnerIepPlansSchema, preHandler: authenticate },
    async (req, reply) => {
      const claims = req.auth!;
      const { learnerId } = req.params as { learnerId: string };
      const access = await requireStaffOnLearner(db, claims, learnerId, "iep_plan_list", {
        supportReason: supportReasonFrom(req),
      });
      if (!access.allow) return reply.status(403).send({ error: "Forbidden" });

      const rows = await db
        .select()
        .from(spedIepPlans)
        .where(and(eq(spedIepPlans.tenantId, claims.tenantId!), eq(spedIepPlans.learnerId, learnerId)))
        .orderBy(desc(spedIepPlans.createdAt));

      if (access.reason === "granted_support_access") {
        await emitIepAudit({
          db,
          request: req,
          eventType: "IEP_DRILLDOWN_READ",
          tenantId: claims.tenantId ?? null,
          learnerId,
          details: { route: "listLearnerIepPlans", supportReason: supportReasonFrom(req) },
        });
      }
      return reply.send(rows);
    },
  );

  app.get(
    "/api/iep/plans/:planId",
    { schema: getIepPlanSchema, preHandler: authenticate },
    async (req, reply) => {
      const claims = req.auth!;
      const { planId } = req.params as { planId: string };
      const [plan] = await db
        .select()
        .from(spedIepPlans)
        .where(and(eq(spedIepPlans.id, planId), eq(spedIepPlans.tenantId, claims.tenantId ?? "")));
      if (!plan) return reply.status(404).send({ error: "Not found" });

      const access = await requireStaffOnLearner(db, claims, plan.learnerId, "iep_plan_read", {
        supportReason: supportReasonFrom(req),
      });
      if (!access.allow) return reply.status(403).send({ error: "Forbidden" });

      if (access.reason === "granted_support_access") {
        await emitIepAudit({
          db,
          request: req,
          eventType: "IEP_DRILLDOWN_READ",
          tenantId: claims.tenantId ?? null,
          learnerId: plan.learnerId,
          resourceId: plan.id,
          details: { route: "getIepPlan", supportReason: supportReasonFrom(req) },
        });
      }
      return reply.send(plan);
    },
  );

  app.post(
    "/api/iep/plans/:planId/transition",
    { schema: transitionIepPlanSchema, preHandler: authenticate },
    async (req, reply) => {
      const claims = req.auth!;
      const { planId } = req.params as { planId: string };
      const body = req.body as TransitionBody;

      const [plan] = await db
        .select()
        .from(spedIepPlans)
        .where(and(eq(spedIepPlans.id, planId), eq(spedIepPlans.tenantId, claims.tenantId ?? "")));
      if (!plan) return reply.status(404).send({ error: "Not found" });

      const access = await authorizeIepAction(req, reply, db, "plan.transition", { learnerId: plan.learnerId, planId: planId });
      if (!access) return;

      if (body.expectedFromState && body.expectedFromState !== plan.lifecycleState) {
        return reply.status(409).send({
          error: `Plan is in "${plan.lifecycleState}", not the expected "${body.expectedFromState}".`,
          code: "conflict",
        });
      }
      const validation = validateTransition(plan.lifecycleState, body.toState);
      if (!validation.ok) {
        return reply.status(400).send({
          error: `Illegal lifecycle move: ${plan.lifecycleState} -> ${body.toState}`,
          code: validation.reason,
        });
      }

      // A state-only move never PRODUCES an active plan. `approved -> active`
      // is activation: it belongs to the activation gate
      // (`POST /plans/:planId/activate`), the one operation that binds the
      // exact version, its signatures, consent, meeting and duties. The
      // moves back to `active` from an amendment state are allowed only as
      // what they are — withdrawing/closing an amendment on a plan whose
      // active legal version is intact — and never change the version.
      if (body.toState === "active") {
        if (plan.lifecycleState === "approved") {
          return reply.status(409).send({
            error: "A plan becomes active only through the activation gate (POST /api/iep/plans/:planId/activate).",
            code: "activation_required",
          });
        }
        const [activeVersion] = plan.activeVersionId
          ? await db
              .select({ id: spedIepVersions.id, state: spedIepVersions.state })
              .from(spedIepVersions)
              .where(and(eq(spedIepVersions.id, plan.activeVersionId), eq(spedIepVersions.planId, planId)))
          : [];
        if (!activeVersion || activeVersion.state !== "active") {
          return reply.status(409).send({
            error: "The plan has no active legal version to return to — activate a version through the activation gate.",
            code: "activation_required",
          });
        }
      }

      // Optimistic concurrency: the UPDATE only wins if lifecycle_state is
      // still the `from` we validated against. The state change, the
      // append-only `sped_lifecycle_transitions` row, and the outbox row
      // commit atomically. Transitions ALSO keep journaling to the
      // hash-chained audit log (below) and the outbox — this table adds a
      // directly-queryable transition history without replaying either.
      const nextPlan = await db.transaction(async (tx) => {
        const updated = await tx
          .update(spedIepPlans)
          .set({ lifecycleState: body.toState, updatedBy: claims.sub, updatedAt: new Date() })
          .where(and(eq(spedIepPlans.id, planId), eq(spedIepPlans.lifecycleState, plan.lifecycleState)))
          .returning();
        if (updated.length === 0) return null;
        await tx.insert(spedLifecycleTransitions).values({
          tenantId: plan.tenantId,
          districtId: plan.districtId,
          schoolId: plan.schoolId,
          learnerId: plan.learnerId,
          planId,
          fromState: plan.lifecycleState,
          toState: body.toState,
          actorPersonId: claims.sub && claims.sub !== "service" ? claims.sub : undefined,
          actorKind: claims.sub && claims.sub !== "service" ? "human" : "system",
          reason: body.reason,
          correlationId: req.id,
        });
        await enqueueOutboxEvent(tx, {
          eventType: EVENTS.IEP_LIFECYCLE_TRANSITIONED,
          tenantId: plan.tenantId,
          learnerId: plan.learnerId,
          correlationId: req.id,
          payload: {
            planId,
            learnerId: plan.learnerId,
            from: plan.lifecycleState,
            to: body.toState,
            reason: body.reason,
            versionId: body.versionId,
            actorId: claims.sub,
          },
        });
        return updated[0]!;
      });
      if (!nextPlan) {
        return reply.status(409).send({
          error: "Concurrent transition beat this request.",
          code: "conflict",
        });
      }
      await emitIepAudit({
        db,
        request: req,
        eventType: "IEP_LIFECYCLE_TRANSITIONED",
        tenantId: plan.tenantId,
        learnerId: plan.learnerId,
        resourceId: planId,
        resourceType: "sped_iep_plan",
        details: { from: plan.lifecycleState, to: body.toState, reason: body.reason },
      });

      return reply.send(nextPlan);
    },
  );

  /**
   * Record IDEA rights transfer at the age of majority (34 C.F.R.
   * §300.520). `noticeId` MUST point at an already-ISSUED `sped_notices`
   * row of `notice_type` "age_of_majority" for this learner — the required
   * prior notice is a precondition, never backfilled by this call. Once
   * recorded, `lib/authz.ts` `requireConsentDecisionAuthority` moves
   * consent-decision authority to the eligible student; irreversible
   * through this route (no un-transfer path — a correction is a legal/
   * clinical matter, not a route-layer toggle).
   */
  app.post(
    "/api/iep/plans/:planId/rights-transfer",
    { schema: recordIepRightsTransferSchema, preHandler: authenticate },
    async (req, reply) => {
      const claims = req.auth!;
      const { planId } = req.params as { planId: string };
      const body = req.body as { noticeId: string };

      const [plan] = await db
        .select()
        .from(spedIepPlans)
        .where(and(eq(spedIepPlans.id, planId), eq(spedIepPlans.tenantId, claims.tenantId ?? "")));
      if (!plan) return reply.status(404).send({ error: "Not found" });

      const access = await authorizeIepAction(req, reply, db, "notice.issue", { learnerId: plan.learnerId, planId: planId });
      if (!access) return;
      // Notice authority (`notice.issue`: case manager or a named approver)
      // is the bar for this legal event — enforced by the policy above.
      if (plan.rightsTransferredAt) {
        return reply.status(409).send({ error: "Rights transfer already recorded for this plan.", code: "already_transferred" });
      }

      const [notice] = await db
        .select()
        .from(spedNotices)
        .where(and(eq(spedNotices.id, body.noticeId), eq(spedNotices.learnerId, plan.learnerId)));
      if (!notice) {
        return reply.status(400).send({ error: "noticeId does not reference a notice for this learner.", code: "notice_not_found" });
      }
      if (notice.noticeType !== "age_of_majority") {
        return reply.status(400).send({ error: "Rights transfer requires an age_of_majority notice.", code: "wrong_notice_type" });
      }
      if (notice.deliveryState === "draft") {
        return reply.status(409).send({ error: "The age-of-majority notice has not been issued yet.", code: "notice_not_issued" });
      }

      const [updated] = await db
        .update(spedIepPlans)
        .set({ rightsTransferredAt: new Date(), rightsTransferNoticeId: body.noticeId, updatedBy: claims.sub, updatedAt: new Date() })
        .where(and(eq(spedIepPlans.id, planId), isNull(spedIepPlans.rightsTransferredAt)))
        .returning();
      if (!updated) {
        return reply.status(409).send({ error: "Rights transfer already recorded for this plan.", code: "already_transferred" });
      }

      await emitIepAudit({
        db,
        request: req,
        eventType: "IEP_RIGHTS_TRANSFER_RECORDED",
        tenantId: plan.tenantId,
        learnerId: plan.learnerId,
        resourceId: planId,
        resourceType: "sped_iep_plan",
        details: { noticeId: body.noticeId },
      });
      return reply.send(updated);
    },
  );
}
