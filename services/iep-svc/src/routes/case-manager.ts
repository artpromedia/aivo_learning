/**
 * Case-manager assignment — `team.bootstrap_case_manager` (design handoff
 * 2026-09, slice S5; red-team P0-01 / P1-12).
 *
 * The ONE path that names a learner's case manager. A SPED lead or school
 * admin holding a DURABLE `school_admin_assignments` row on the learner's
 * exact school (that is what the `sped_lead` / `school_admin` relationship
 * from the base resolver proves) assigns a staff identity — a TEACHER,
 * THERAPIST or SPED_LEAD user in the same tenant — as the plan-specific
 * `case_manager` roster row. There is no `SPED_TEACHER` global role: a case
 * manager IS a staff identity plus this active, plan-specific relationship.
 *
 *   - First assignment also creates the learner's plan HEAD
 *     (`sped_iep_plans`, `evidence_collecting`) when none is open — the
 *     roster row is keyed on a plan, and nobody can hold `case_manager`
 *     before the head exists. Creating the legal document (the first
 *     VERSION) remains the case manager's own `version.create`.
 *   - Reassignment supersedes the prior holder in the same transaction
 *     (state `revoked`, `superseded_by_id` → the new row); history is kept,
 *     nothing is erased. Effective-dated via `effective_at`.
 *   - Idempotent: naming the CURRENT holder again returns the existing row
 *     (200), never a duplicate.
 *   - Self-assignment is refused (409): the oversight role that names a
 *     case manager cannot name itself through the oversight path.
 *   - Audited (`IEP_CASE_MANAGER_ASSIGNED` / `_REASSIGNED`) with the action,
 *     policy version and authority basis; outbox `iep.case_manager.assigned`
 *     / `.reassigned` carries ids/timestamps only.
 */
import { and, desc, eq, inArray } from "drizzle-orm";
import type { FastifyInstance } from "fastify";
import { spedIepPlans, spedTeamMemberships, users, type Database } from "@aivo/db";
import { authenticate, supportReasonFrom } from "../lib/auth.js";
import { actionAuditStamp, authorizeIepAction, IEP_DENIED_MESSAGE } from "../lib/iep-actions.js";
import { createEvidenceCollectingPlanHead } from "../lib/plan-head-bootstrap.js";
import { emitIepAudit } from "../lib/audit.js";
import { enqueueOutboxEvent } from "../lib/outbox.js";
import { assignIepCaseManagerSchema, getIepCaseManagerCaseloadSchema, getIepCaseManagerSchema } from "./schemas.js";

/** Staff identities that may hold case management. Never a family, admin, or platform role. */
const CASE_MANAGER_IDENTITY_ROLES: ReadonlySet<string> = new Set(["TEACHER", "THERAPIST", "SPED_LEAD"]);

/** Plan heads that can still take a case manager. */
const OPEN_PLAN_STATES_EXCLUDED = ["archived", "superseded"] as const;

interface AssignBody {
  personId: string;
  effectiveAt?: string;
  reason?: string;
  planId?: string;
}

export function registerCaseManagerRoutes(app: FastifyInstance, db: Database): void {
  app.post(
    "/api/iep/learners/:learnerId/case-manager",
    { schema: assignIepCaseManagerSchema, preHandler: authenticate },
    async (req, reply) => {
      const claims = req.auth!;
      const { learnerId } = req.params as { learnerId: string };
      const body = req.body as AssignBody;

      const access = await authorizeIepAction(req, reply, db, "team.bootstrap_case_manager", { learnerId, planId: body.planId });
      if (!access) return;
      if (!access.learner) return reply.status(403).send({ error: IEP_DENIED_MESSAGE, code: "IEP_CAPABILITY_REQUIRED" });
      const { learner } = access;
      if (!learner.schoolId) {
        return reply.status(400).send({ error: "Learner has no school assignment; a case manager requires one.", code: "no_school_assignment" });
      }
      if (body.personId === claims.sub) {
        return reply.status(409).send({ error: "You can't assign yourself as case manager through the oversight path.", code: "self_assignment_not_allowed" });
      }

      const [person] = await db
        .select({ id: users.id, role: users.role, tenantId: users.tenantId })
        .from(users)
        .where(and(eq(users.id, body.personId), eq(users.tenantId, learner.tenantId)))
        .limit(1);
      if (!person || !CASE_MANAGER_IDENTITY_ROLES.has(String(person.role).toUpperCase())) {
        return reply.status(400).send({
          error: "personId must be a teacher, therapist, or SPED lead in this district.",
          code: "invalid_case_manager_identity",
        });
      }

      const effectiveAt = body.effectiveAt ? new Date(body.effectiveAt) : new Date();
      if (Number.isNaN(effectiveAt.getTime())) {
        return reply.status(400).send({ error: "effectiveAt must be an ISO date-time.", code: "invalid_effective_at" });
      }

      // Resolve (or create) the plan head this assignment binds to.
      let plan =
        (body.planId
          ? (await db.select().from(spedIepPlans).where(and(eq(spedIepPlans.id, body.planId), eq(spedIepPlans.tenantId, learner.tenantId), eq(spedIepPlans.learnerId, learnerId))).limit(1))[0]
          : (
              await db
                .select()
                .from(spedIepPlans)
                .where(and(eq(spedIepPlans.tenantId, learner.tenantId), eq(spedIepPlans.learnerId, learnerId)))
                .orderBy(desc(spedIepPlans.createdAt))
            ).find((p) => !(OPEN_PLAN_STATES_EXCLUDED as readonly string[]).includes(p.lifecycleState))) ?? null;
      if (body.planId && !plan) return reply.status(404).send({ error: "Not found" });

      const result = await db.transaction(async (tx) => {
        let createdPlan = false;
        if (!plan) {
          // This is a first-plan path too: bring the learner's pre-plan
          // canonical evidence onto the new plan head exactly as plan
          // creation does (`lib/pre-plan-evidence.ts`).
          plan = await createEvidenceCollectingPlanHead(tx, {
            tenantId: learner.tenantId,
            schoolId: learner.schoolId!,
            learnerId,
            createdBy: claims.sub,
            correlationId: req.id,
            createdVia: "case_manager_bootstrap",
          });
          createdPlan = true;
        }

        const current = await tx
          .select()
          .from(spedTeamMemberships)
          .where(and(eq(spedTeamMemberships.planId, plan.id), eq(spedTeamMemberships.role, "case_manager"), eq(spedTeamMemberships.state, "active")));
        const already = current.find((m) => m.personId === body.personId);
        if (already) {
          return { membership: already, plan, createdPlan, idempotent: true, superseded: [] as string[] };
        }

        const newId = crypto.randomUUID();
        const supersededIds = current.map((m) => m.id);
        if (supersededIds.length > 0) {
          await tx
            .update(spedTeamMemberships)
            .set({ state: "revoked", supersededById: newId, updatedBy: claims.sub, updatedAt: new Date() })
            .where(inArray(spedTeamMemberships.id, supersededIds));
        }
        const [membership] = await tx
          .insert(spedTeamMemberships)
          .values({
            id: newId,
            tenantId: learner.tenantId,
            districtId: plan.districtId,
            schoolId: plan.schoolId,
            learnerId,
            planId: plan.id,
            personId: body.personId,
            role: "case_manager",
            relationshipBasis: `assigned_by:${access.authorityBasis ?? access.relationship}`,
            canReview: true,
            canApprove: true,
            canConsent: false,
            signatureRequired: true,
            advisory: false,
            effectiveAt,
            state: "active",
            createdBy: claims.sub,
            source: "human_entry",
          })
          .returning();
        await enqueueOutboxEvent(tx, {
          eventType: supersededIds.length > 0 ? "iep.case_manager.reassigned" : "iep.case_manager.assigned",
          tenantId: learner.tenantId,
          learnerId,
          correlationId: req.id,
          payload: {
            teamMembershipId: newId,
            planId: plan.id,
            learnerRef: learnerId,
            assigneeId: body.personId,
            assignedBy: claims.sub,
            authorityBasis: access.authorityBasis ?? null,
            effectiveAt: effectiveAt.toISOString(),
            supersededMembershipIds: supersededIds,
          },
        });
        return { membership: membership!, plan, createdPlan, idempotent: false, superseded: supersededIds };
      });

      const reassigned = result.superseded.length > 0;
      if (!result.idempotent) {
        await emitIepAudit({
          db,
          request: req,
          eventType: reassigned ? "IEP_CASE_MANAGER_REASSIGNED" : "IEP_CASE_MANAGER_ASSIGNED",
          tenantId: learner.tenantId,
          learnerId,
          resourceId: result.membership.id,
          resourceType: "sped_team_membership",
          details: {
            ...actionAuditStamp(access, { learnerId, planId: result.plan.id }),
            assigneeId: body.personId,
            effectiveAt: effectiveAt.toISOString(),
            supersededMembershipIds: result.superseded,
            createdPlan: result.createdPlan,
            reasonProvided: !!body.reason,
          },
        });
      }

      return reply.status(result.idempotent ? 200 : 201).send({
        membership: result.membership,
        plan: result.plan,
        createdPlan: result.createdPlan,
        supersededMembershipIds: result.superseded,
        receipt: {
          id: result.membership.id,
          actorId: claims.sub,
          authorityBasis: access.authorityBasis ?? null,
          policyVersion: access.policyVersion,
          at: result.membership.createdAt,
        },
      });
    },
  );

  /**
   * The caller's OWN canonical caseload: learner ids whose open plan names
   * the caller as the ACTIVE case manager — exactly the learners
   * `version.create` admits them for. The web/mobile IEP wizard narrows its
   * learner chooser to this set on cut-over tenants.
   */
  app.get(
    "/api/iep/case-manager/caseload",
    { schema: getIepCaseManagerCaseloadSchema, preHandler: authenticate },
    async (req, reply) => {
      const claims = req.auth!;
      const rows = await db
        .select({ learnerId: spedTeamMemberships.learnerId, lifecycleState: spedIepPlans.lifecycleState })
        .from(spedTeamMemberships)
        .innerJoin(spedIepPlans, eq(spedIepPlans.id, spedTeamMemberships.planId))
        .where(
          and(
            eq(spedTeamMemberships.tenantId, claims.tenantId ?? ""),
            eq(spedTeamMemberships.personId, claims.sub),
            eq(spedTeamMemberships.role, "case_manager"),
            eq(spedTeamMemberships.state, "active"),
          ),
        );
      const learnerIds = [
        ...new Set(rows.filter((r) => !(OPEN_PLAN_STATES_EXCLUDED as readonly string[]).includes(r.lifecycleState)).map((r) => r.learnerId)),
      ];
      return reply.send({ learnerIds });
    },
  );

  /**
   * Current + historical case-manager assignments for the learner's open
   * plan — a staff read (`child.support_read`); admins need a support reason.
   */
  app.get(
    "/api/iep/learners/:learnerId/case-manager",
    { schema: getIepCaseManagerSchema, preHandler: authenticate },
    async (req, reply) => {
      const claims = req.auth!;
      const { learnerId } = req.params as { learnerId: string };
      const access = await authorizeIepAction(req, reply, db, "child.support_read", { learnerId, supportReason: supportReasonFrom(req) });
      if (!access) return;

      const plans = await db
        .select({ id: spedIepPlans.id, lifecycleState: spedIepPlans.lifecycleState, createdAt: spedIepPlans.createdAt })
        .from(spedIepPlans)
        .where(and(eq(spedIepPlans.tenantId, claims.tenantId ?? ""), eq(spedIepPlans.learnerId, learnerId)))
        .orderBy(desc(spedIepPlans.createdAt));
      const plan = plans.find((p) => !(OPEN_PLAN_STATES_EXCLUDED as readonly string[]).includes(p.lifecycleState)) ?? null;
      if (!plan) return reply.send({ planId: null, current: null, history: [] });

      const rows = await db
        .select()
        .from(spedTeamMemberships)
        .where(and(eq(spedTeamMemberships.planId, plan.id), eq(spedTeamMemberships.role, "case_manager")))
        .orderBy(desc(spedTeamMemberships.createdAt));
      const current = rows.find((r) => r.state === "active") ?? null;

      await emitIepAudit({
        db,
        request: req,
        eventType: access.reason === "granted_support_access" ? "IEP_DRILLDOWN_READ" : "IEP_CASE_MANAGER_READ",
        tenantId: claims.tenantId ?? null,
        learnerId,
        resourceId: plan.id,
        details: actionAuditStamp(access, { learnerId, planId: plan.id, supportReason: supportReasonFrom(req) }),
      });
      return reply.send({ planId: plan.id, current, history: rows });
    },
  );
}
