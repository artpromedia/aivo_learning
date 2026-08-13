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
import { spedIepPlans, spedLifecycleTransitions, spedNotices, type Database } from "@aivo/db";
import { EVENTS } from "@aivo/events";
import { authenticate, supportReasonFrom } from "../lib/auth.js";
import { requireStaffOnLearner } from "../lib/authz.js";
import { emitIepAudit } from "../lib/audit.js";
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

      const access = await requireStaffOnLearner(db, claims, body.learnerId, "iep_plan_create", {
        supportReason: supportReasonFrom(req),
      });
      if (!access.allow || !access.learner) {
        await emitIepAudit({
          db,
          request: req,
          eventType: "IEP_ACCESS_DENIED",
          tenantId: claims.tenantId ?? null,
          learnerId: body.learnerId,
          details: { route: "createIepPlan", reason: access.reason },
        });
        return reply.status(403).send({ error: "Forbidden" });
      }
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
        await enqueueOutboxEvent(tx, {
          eventType: EVENTS.IEP_PLAN_CREATED,
          tenantId: learner.tenantId,
          learnerId: learner.id,
          correlationId: req.id,
          payload: { planId: row!.id, learnerId: learner.id, lifecycleState: row!.lifecycleState },
        });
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

      const access = await requireStaffOnLearner(db, claims, plan.learnerId, "iep_plan_transition", {
        supportReason: supportReasonFrom(req),
      });
      if (!access.allow) return reply.status(403).send({ error: "Forbidden" });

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

      const access = await requireStaffOnLearner(db, claims, plan.learnerId, "iep_rights_transfer_record", {
        supportReason: supportReasonFrom(req),
      });
      if (!access.allow) return reply.status(403).send({ error: "Forbidden" });
      // Only case-manager/lead/admin authority may record this legal event
      // — the same bar `routes/notices.ts` sets for notice issuance.
      if (!access.relationships.some((r) => ["case_manager", "sped_lead", "school_admin", "district_admin"].includes(r))) {
        return reply.status(403).send({ error: "Recording rights transfer requires notice authority.", code: "notice_authority_required" });
      }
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
