/**
 * E2E fixture routes for iep-svc (mobile `iep-lifecycle` journey).
 *
 * Registered ONLY when `IEP_TEST_MODE=1` outside production AND
 * `FIXTURE_AUTH_TOKEN` is configured; every request must present it as
 * `x-fixture-auth` (`lib/fixture-auth.ts`). Anything else is a 404, so the
 * route's existence is never disclosed.
 *
 * `POST /api/fixtures/iep-case-manager` (alias `/api/__test__/iep-case-manager`
 * for the BFF fixture pass-through) converges a school-rostered fixture
 * learner to the state the canonical draft wizard needs:
 *   - an open `evidence_collecting` plan head (created through the same
 *     `createEvidenceCollectingPlanHead` path the case-manager bootstrap
 *     uses: `source: "human_entry"`, `IEP_PLAN_CREATED` outbox,
 *     `reconcilePrePlanEvidence`);
 *   - exactly one ACTIVE `case_manager` membership held by `teacherEmail`.
 * Re-arm: a plan head that already carries a version or has left
 * `evidence_collecting` (the previous run's draft, possibly submitted to
 * team review) is archived — its draft versions superseded, its memberships
 * revoked — and a fresh head is created, so every run's wizard starts from
 * an empty draft. Calling it again with nothing changed in between is a
 * no-op that returns the same plan and membership.
 */
import crypto from "node:crypto";
import { and, desc, eq, inArray, notInArray } from "drizzle-orm";
import type { FastifyInstance } from "fastify";
import { learners, spedIepPlans, spedIepVersions, spedTeamMemberships, users, type Database } from "@aivo/db";
import { enqueueOutboxEvent } from "../lib/outbox.js";
import { createEvidenceCollectingPlanHead } from "../lib/plan-head-bootstrap.js";
import { fixtureAuthConfigured, fixtureAuthHeaderValid, FIXTURE_AUTH_HEADER, iepFixtureRoutesEnabled } from "../lib/fixture-auth.js";
import { iepRouteLog } from "../lib/route-log.js";

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const CLOSED_PLAN_STATES = ["archived", "superseded"];
const CASE_MANAGER_ROLES = new Set(["TEACHER", "THERAPIST", "SPED_LEAD"]);

export function registerIepFixtureRoutes(app: FastifyInstance, db: Database): void {
  if (!iepFixtureRoutesEnabled()) return;
  if (!fixtureAuthConfigured()) {
    iepRouteLog.logger.warn("IEP_TEST_MODE=1 but FIXTURE_AUTH_TOKEN is unset — iep fixture routes not registered");
    return;
  }

  const iepCaseManagerFixture = async (req: any, reply: any) => {
    if (!fixtureAuthHeaderValid(req.headers[FIXTURE_AUTH_HEADER])) {
      return reply.status(404).send({ error: "Not found" });
    }
    const body = (req.body ?? {}) as { learnerId?: unknown; teacherEmail?: unknown };
    const learnerId = typeof body.learnerId === "string" ? body.learnerId.trim() : "";
    const teacherEmail = typeof body.teacherEmail === "string" ? body.teacherEmail.trim().toLowerCase() : "";
    if (!UUID_RE.test(learnerId)) return reply.status(422).send({ error: "unprocessable_fixture", detail: "learner_id_must_be_uuid" });
    if (!teacherEmail) return reply.status(422).send({ error: "unprocessable_fixture", detail: "teacher_email_required" });

    const [learner] = await db.select().from(learners).where(eq(learners.id, learnerId)).limit(1);
    if (!learner) return reply.status(422).send({ error: "unprocessable_fixture", detail: "learner_not_found" });
    if (!learner.schoolId) return reply.status(422).send({ error: "unprocessable_fixture", detail: "learner_has_no_school" });
    const [teacher] = await db
      .select({ id: users.id, role: users.role, tenantId: users.tenantId })
      .from(users)
      .where(eq(users.email, teacherEmail))
      .limit(1);
    if (!teacher) return reply.status(422).send({ error: "unprocessable_fixture", detail: "teacher_not_found" });
    if (String(teacher.tenantId) !== String(learner.tenantId)) {
      return reply.status(422).send({ error: "unprocessable_fixture", detail: "teacher_not_in_learner_tenant" });
    }
    if (!CASE_MANAGER_ROLES.has(String(teacher.role).toUpperCase())) {
      return reply.status(422).send({ error: "unprocessable_fixture", detail: "teacher_role_cannot_case_manage" });
    }

    const result = await db.transaction(async (tx) => {
      const now = new Date();
      const openPlans = await tx
        .select()
        .from(spedIepPlans)
        .where(
          and(
            eq(spedIepPlans.tenantId, learner.tenantId),
            eq(spedIepPlans.learnerId, learnerId),
            notInArray(spedIepPlans.lifecycleState, CLOSED_PLAN_STATES),
          ),
        )
        .orderBy(desc(spedIepPlans.createdAt));
      const openPlanIds = openPlans.map((p) => p.id);
      const versions = openPlanIds.length
        ? await tx.select({ id: spedIepVersions.id, planId: spedIepVersions.planId, state: spedIepVersions.state }).from(spedIepVersions).where(inArray(spedIepVersions.planId, openPlanIds))
        : [];
      const pristine = openPlans.find((p) => p.lifecycleState === "evidence_collecting" && !versions.some((v) => v.planId === p.id));
      // Keep at most one pristine head; everything else open is the previous
      // run's state and is archived.
      const toArchive = openPlans.filter((p) => p.id !== pristine?.id);
      const archivedPlanIds = toArchive.map((p) => p.id);
      const supersededVersionIds = versions.filter((v) => archivedPlanIds.includes(v.planId) && v.state === "draft").map((v) => v.id);
      if (archivedPlanIds.length > 0) {
        if (supersededVersionIds.length > 0) {
          await tx.update(spedIepVersions).set({ state: "superseded", supersededAt: now, updatedAt: now }).where(inArray(spedIepVersions.id, supersededVersionIds));
        }
        await tx
          .update(spedTeamMemberships)
          .set({ state: "revoked", updatedBy: teacher.id, updatedAt: now })
          .where(and(inArray(spedTeamMemberships.planId, archivedPlanIds), eq(spedTeamMemberships.state, "active")));
        await tx.update(spedIepPlans).set({ lifecycleState: "archived", updatedBy: teacher.id, updatedAt: now }).where(inArray(spedIepPlans.id, archivedPlanIds));
      }

      let plan = pristine ?? null;
      let createdPlan = false;
      if (!plan) {
        plan = await createEvidenceCollectingPlanHead(tx, {
          tenantId: learner.tenantId,
          schoolId: learner.schoolId!,
          learnerId,
          createdBy: teacher.id,
          correlationId: req.id,
          createdVia: "e2e_fixture",
        });
        createdPlan = true;
      }

      const active = await tx
        .select()
        .from(spedTeamMemberships)
        .where(and(eq(spedTeamMemberships.planId, plan.id), eq(spedTeamMemberships.role, "case_manager"), eq(spedTeamMemberships.state, "active")));
      const held = active.find((m) => m.personId === teacher.id);
      if (held && active.length === 1) {
        return { plan, membership: held, createdPlan, createdMembership: false, archivedPlanIds, supersededVersionIds };
      }
      const others = active.filter((m) => m.personId !== teacher.id).map((m) => m.id);
      let membership = held;
      if (!membership) {
        const newId = crypto.randomUUID();
        if (others.length > 0) {
          await tx.update(spedTeamMemberships).set({ state: "revoked", supersededById: newId, updatedBy: teacher.id, updatedAt: now }).where(inArray(spedTeamMemberships.id, others));
        }
        [membership] = await tx
          .insert(spedTeamMemberships)
          .values({
            id: newId,
            tenantId: learner.tenantId,
            districtId: plan.districtId,
            schoolId: plan.schoolId,
            learnerId,
            planId: plan.id,
            personId: teacher.id,
            role: "case_manager",
            relationshipBasis: "assigned_by:e2e_fixture",
            canReview: true,
            canApprove: true,
            canConsent: false,
            signatureRequired: true,
            advisory: false,
            effectiveAt: now,
            state: "active",
            createdBy: teacher.id,
            source: "human_entry",
          })
          .returning();
        await enqueueOutboxEvent(tx, {
          eventType: others.length > 0 ? "iep.case_manager.reassigned" : "iep.case_manager.assigned",
          tenantId: learner.tenantId,
          learnerId,
          correlationId: req.id,
          payload: {
            teamMembershipId: newId,
            planId: plan.id,
            learnerRef: learnerId,
            assigneeId: teacher.id,
            assignedBy: "e2e_fixture",
            authorityBasis: null,
            effectiveAt: now.toISOString(),
            supersededMembershipIds: others,
          },
        });
      } else {
        await tx.update(spedTeamMemberships).set({ state: "revoked", updatedBy: teacher.id, updatedAt: now }).where(inArray(spedTeamMemberships.id, others));
      }
      return { plan, membership: membership!, createdPlan, createdMembership: !held, archivedPlanIds, supersededVersionIds };
    });

    const changed = result.createdPlan || result.createdMembership || result.archivedPlanIds.length > 0;
    return reply.status(changed ? 201 : 200).send({
      planId: result.plan.id,
      lifecycleState: result.plan.lifecycleState,
      membershipId: result.membership.id,
      caseManagerId: teacher.id,
      createdPlan: result.createdPlan,
      createdMembership: result.createdMembership,
      archivedPlanIds: result.archivedPlanIds,
      supersededVersionIds: result.supersededVersionIds,
      idempotent: !changed,
    });
  };

  app.post("/api/fixtures/iep-case-manager", iepCaseManagerFixture);
  app.post("/api/__test__/iep-case-manager", iepCaseManagerFixture);
}
