/**
 * Standing team-roster routes for `sped_team_memberships` — the table
 * `routes/signatures.ts` (signer authority), `routes/recommendations.ts`
 * (decision/approval authority), and `lib/authz.ts`
 * (`resolveIepLearnerAccess`'s case_manager/team_member relationships) all
 * READ but that had no write path anywhere in the wave-1 route surface.
 *
 * Authz note (creation): the obvious bar — case manager / SPED lead / school
 * admin — is unusable for the FIRST membership on a plan: nobody holds a
 * `case_manager` relationship until a `sped_team_memberships` row grants it,
 * so requiring that relationship to create the row would deadlock every
 * plan's very first roster entry. Creation therefore authorizes the same way
 * every other creation route in this service does — any staff relationship
 * on the learner (`requireStaffOnLearner`) — while revocation, a strictly
 * more sensitive action that never needs to bootstrap anything, keeps the
 * narrower bar (`routes/plans.ts`'s rights-transfer route sets the same
 * precedent: case_manager | sped_lead | school_admin | district_admin).
 */
import { and, eq } from "drizzle-orm";
import type { FastifyInstance } from "fastify";
import { spedIepPlans, spedTeamMemberships, type Database } from "@aivo/db";
import { authenticate, supportReasonFrom } from "../lib/auth.js";
import { requireStaffOnLearner } from "../lib/authz.js";
import { emitIepAudit } from "../lib/audit.js";
import { enqueueOutboxEvent } from "../lib/outbox.js";
import { createIepTeamMembershipSchema, listIepPlanTeamMembershipsSchema, updateIepTeamMembershipStateSchema } from "./schemas.js";

const REVOKE_AUTHORITY = new Set(["case_manager", "sped_lead", "school_admin", "district_admin"]);

interface CreateTeamMembershipBody {
  personId: string;
  role: string;
  relationshipBasis: string;
  canReview?: boolean;
  canApprove?: boolean;
  canConsent?: boolean;
  signatureRequired?: boolean;
  advisory?: boolean;
  expiresAt?: string;
}

async function loadPlan(db: Database, tenantId: string, planId: string) {
  const [plan] = await db.select().from(spedIepPlans).where(and(eq(spedIepPlans.id, planId), eq(spedIepPlans.tenantId, tenantId)));
  return plan ?? null;
}

export function registerTeamRoutes(app: FastifyInstance, db: Database): void {
  app.post(
    "/api/iep/plans/:planId/team",
    { schema: createIepTeamMembershipSchema, preHandler: authenticate },
    async (req, reply) => {
      const claims = req.auth!;
      const { planId } = req.params as { planId: string };
      const body = req.body as CreateTeamMembershipBody;

      const plan = await loadPlan(db, claims.tenantId ?? "", planId);
      if (!plan) return reply.status(404).send({ error: "Not found" });

      const access = await requireStaffOnLearner(db, claims, plan.learnerId, "iep_team_membership_create", {
        supportReason: supportReasonFrom(req),
      });
      if (!access.allow) return reply.status(403).send({ error: "Forbidden" });

      const membership = await db.transaction(async (tx) => {
        const [row] = await tx
          .insert(spedTeamMemberships)
          .values({
            tenantId: plan.tenantId,
            districtId: plan.districtId,
            schoolId: plan.schoolId,
            learnerId: plan.learnerId,
            planId,
            personId: body.personId,
            role: body.role,
            relationshipBasis: body.relationshipBasis,
            canReview: body.canReview ?? false,
            canApprove: body.canApprove ?? false,
            canConsent: body.canConsent ?? false,
            signatureRequired: body.signatureRequired ?? false,
            advisory: body.advisory ?? false,
            expiresAt: body.expiresAt ? new Date(body.expiresAt) : undefined,
            state: "active",
            createdBy: claims.sub,
            source: "human_entry",
          })
          .returning();
        await enqueueOutboxEvent(tx, {
          eventType: "iep.team_membership.created",
          tenantId: plan.tenantId,
          learnerId: plan.learnerId,
          correlationId: req.id,
          payload: { teamMembershipId: row!.id, planId, personId: body.personId, role: body.role },
        });
        return row!;
      });

      await emitIepAudit({
        db,
        request: req,
        eventType: "IEP_TEAM_MEMBERSHIP_CREATED",
        tenantId: plan.tenantId,
        learnerId: plan.learnerId,
        resourceId: membership.id,
        resourceType: "sped_team_membership",
        details: { role: body.role, personId: body.personId },
      });
      return reply.status(201).send(membership);
    },
  );

  app.get(
    "/api/iep/plans/:planId/team",
    { schema: listIepPlanTeamMembershipsSchema, preHandler: authenticate },
    async (req, reply) => {
      const claims = req.auth!;
      const { planId } = req.params as { planId: string };
      const plan = await loadPlan(db, claims.tenantId ?? "", planId);
      if (!plan) return reply.status(404).send({ error: "Not found" });

      const access = await requireStaffOnLearner(db, claims, plan.learnerId, "iep_team_membership_list", {
        supportReason: supportReasonFrom(req),
      });
      if (!access.allow) return reply.status(403).send({ error: "Forbidden" });

      const rows = await db.select().from(spedTeamMemberships).where(eq(spedTeamMemberships.planId, planId));
      return reply.send(rows);
    },
  );

  app.patch(
    "/api/iep/team/:id",
    { schema: updateIepTeamMembershipStateSchema, preHandler: authenticate },
    async (req, reply) => {
      const claims = req.auth!;
      const { id } = req.params as { id: string };
      const { state } = req.body as { state: "active" | "revoked" | "expired" };

      const [membership] = await db.select().from(spedTeamMemberships).where(and(eq(spedTeamMemberships.id, id), eq(spedTeamMemberships.tenantId, claims.tenantId ?? "")));
      if (!membership) return reply.status(404).send({ error: "Not found" });

      const access = await requireStaffOnLearner(db, claims, membership.learnerId, "iep_team_membership_update", {
        supportReason: supportReasonFrom(req),
      });
      if (!access.allow) return reply.status(403).send({ error: "Forbidden" });
      if (!access.relationships.some((r) => REVOKE_AUTHORITY.has(r))) {
        return reply.status(403).send({ error: "Changing team-membership state requires case-manager/SPED-lead/school-admin authority.", code: "no_roster_authority" });
      }
      if (membership.state !== "active") {
        return reply.status(409).send({ error: `Membership is already "${membership.state}".`, code: "not_active" });
      }

      const updated = await db.transaction(async (tx) => {
        const [row] = await tx
          .update(spedTeamMemberships)
          .set({ state, updatedBy: claims.sub, updatedAt: new Date() })
          .where(and(eq(spedTeamMemberships.id, id), eq(spedTeamMemberships.state, "active")))
          .returning();
        if (row && state === "revoked") {
          await enqueueOutboxEvent(tx, {
            eventType: "iep.team_membership.revoked",
            tenantId: membership.tenantId,
            learnerId: membership.learnerId,
            correlationId: req.id,
            payload: { teamMembershipId: id, planId: membership.planId, personId: membership.personId, role: membership.role },
          });
        }
        return row;
      });
      if (!updated) return reply.status(409).send({ error: "Membership state changed concurrently.", code: "conflict" });

      await emitIepAudit({
        db,
        request: req,
        eventType: "IEP_TEAM_MEMBERSHIP_REVOKED",
        tenantId: membership.tenantId,
        learnerId: membership.learnerId,
        resourceId: id,
        resourceType: "sped_team_membership",
        details: { state, role: membership.role },
      });
      return reply.send(updated);
    },
  );
}
