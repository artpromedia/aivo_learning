import { test } from "node:test";
import assert from "node:assert/strict";
import Fastify from "fastify";
import { dbSuiteSkip } from "./helpers/db-gate.js";

const SKIP = dbSuiteSkip();

test(
  "CMP10: Sponsor Admin assigns/revokes Community Facilitator, least-privilege workspace & check-ins enforce cohort scope, and DSAR erases learner rows",
  { skip: SKIP },
  async () => {
    const {
      createDb,
      tenants,
      users,
      learners,
      sponsorCohorts,
      sponsorCohortAssignments,
      sponsorCohortLearners,
      facilitatorSessionCheckins,
      emailOutbox,
    } = await import("@aivo/db");
    const { eq, sql } = await import("drizzle-orm");
    const { signJWT } = await import("@aivo/security");
    const { internalSenderSecret } = await import("@aivo/security/internal-service-token");
    const { registerCommunityFacilitatorRoutes } = await import("../src/routes/community-facilitator.js");
    const { registerFamilyGovernanceRoutes } = await import("../src/routes/governance.js");

    const db = createDb(process.env.DATABASE_URL!);
    const app = Fastify();
    (app as any).db = db;
    await registerCommunityFacilitatorRoutes(app);
    await registerFamilyGovernanceRoutes(app);

    const stamp = `${Date.now()}-${Math.floor(Math.random() * 1_000_000)}`;
    let tenantId: string | null = null;
    try {
      const [tenant] = await db
        .insert(tenants)
        .values({ name: `CMP10 Horizon Foundation ${stamp}`, type: "B2B_NONPROFIT" } as any)
        .returning();
      tenantId = tenant.id;

      const [sponsorAdmin] = await db
        .insert(users)
        .values({
          tenantId: tenant.id,
          name: "Priya Nair",
          email: `cmp10-admin-${stamp}@test.local`,
          role: "NONPROFIT_ADMIN",
        } as any)
        .returning();

      const [parent] = await db
        .insert(users)
        .values({
          tenantId: tenant.id,
          name: "Maya Rivera",
          email: `cmp10-parent-${stamp}@test.local`,
          role: "PARENT",
        } as any)
        .returning();

      const [learnerUser] = await db
        .insert(users)
        .values({
          tenantId: tenant.id,
          name: "Leo Rivera",
          email: `cmp10-leo-${stamp}@test.local`,
          role: "LEARNER",
        } as any)
        .returning();

      const [outsideLearnerUser] = await db
        .insert(users)
        .values({
          tenantId: tenant.id,
          name: "Outside Child",
          email: `cmp10-out-${stamp}@test.local`,
          role: "LEARNER",
        } as any)
        .returning();

      const [learner] = await db
        .insert(learners)
        .values({
          tenantId: tenant.id,
          userId: learnerUser.id,
          parentId: parent.id,
          name: "Leo Rivera",
          gradeLevel: "2",
        } as any)
        .returning();

      const [outsideLearner] = await db
        .insert(learners)
        .values({
          tenantId: tenant.id,
          userId: outsideLearnerUser.id,
          parentId: parent.id,
          name: "Outside Child",
          gradeLevel: "7",
        } as any)
        .returning();

      const [cohort] = await db
        .insert(sponsorCohorts)
        .values({
          tenantId: tenant.id,
          name: "After-School Discovery Fall 2026",
          siteLabel: "Eastside Community Lab",
          createdBy: sponsorAdmin.id,
        } as any)
        .returning();

      await db.insert(sponsorCohortLearners).values({
        tenantId: tenant.id,
        cohortId: cohort.id,
        learnerId: learner.id,
        approvedSupportCue: "Read-aloud + visual timer",
        addedBy: sponsorAdmin.id,
      } as any);

      const adminToken = await signJWT({
        sub: sponsorAdmin.id,
        tenantId: tenant.id,
        role: "NONPROFIT_ADMIN",
        email: sponsorAdmin.email!,
      });
      const parentToken = await signJWT({
        sub: parent.id,
        tenantId: tenant.id,
        role: "PARENT",
        email: parent.email!,
      });

      // 1. Parent cannot access facilitator workspace or sponsor admin console (403)
      const parentWs = await app.inject({
        method: "GET",
        url: "/api/family/facilitator/workspace",
        headers: { authorization: `Bearer ${parentToken}` },
      });
      assert.equal(parentWs.statusCode, 403);

      const parentAdmin = await app.inject({
        method: "GET",
        url: "/api/family/sponsor/facilitators",
        headers: { authorization: `Bearer ${parentToken}` },
      });
      assert.equal(parentAdmin.statusCode, 403);

      // 2. Sponsor Admin invites a COMMUNITY_FACILITATOR scoped to cohort
      const facEmail = `cmp10-samira-${stamp}@test.local`;
      const inviteRes = await app.inject({
        method: "POST",
        url: "/api/family/sponsor/facilitators",
        headers: { authorization: `Bearer ${adminToken}` },
        payload: {
          email: facEmail,
          name: "Samira Patel",
          cohortId: cohort.id,
        },
      });
      assert.equal(inviteRes.statusCode, 201, inviteRes.body);
      const { assignment } = inviteRes.json();
      assert.equal(assignment.status, "active");
      assert.equal(assignment.cohortId, cohort.id);

      const facToken = await signJWT({
        sub: assignment.facilitatorUserId,
        tenantId: tenant.id,
        role: "COMMUNITY_FACILITATOR",
        email: facEmail,
      });

      // 3. Facilitator is DENIED sponsor admin management routes (403)
      const facAdminRes = await app.inject({
        method: "GET",
        url: "/api/family/sponsor/facilitators",
        headers: { authorization: `Bearer ${facToken}` },
      });
      assert.equal(facAdminRes.statusCode, 403);

      // 4. Facilitator reads scoped workspace (sees Leo R. only, never outsideLearner or full last name)
      const wsRes = await app.inject({
        method: "GET",
        url: "/api/family/facilitator/workspace",
        headers: { authorization: `Bearer ${facToken}` },
      });
      assert.equal(wsRes.statusCode, 200);
      const ws = wsRes.json();
      assert.equal(ws.summary.assignedLearners, 1);
      assert.equal(ws.roster[0].displayName, "Leo R.");
      assert.equal(ws.roster[0].gradeBand, "K–5");
      assert.equal(ws.roster[0].approvedSupportCue, "Read-aloud + visual timer");
      assert.ok(!wsRes.body.includes("Outside Child"));
      assert.ok(!wsRes.body.includes("Leo Rivera"));

      // 5. Facilitator logs audited check-in for enrolled learner
      const checkinRes = await app.inject({
        method: "POST",
        url: "/api/family/facilitator/checkins",
        headers: { authorization: `Bearer ${facToken}` },
        payload: {
          cohortId: cohort.id,
          learnerId: learner.id,
          mode: "in_person_lab",
          note: "Completed 20 min reading practice with visual timer.",
          needsCalmSupport: true,
        },
      });
      assert.equal(checkinRes.statusCode, 201);

      // 6. Facilitator cannot log check-in for learner outside cohort (403)
      const forbiddenCheckin = await app.inject({
        method: "POST",
        url: "/api/family/facilitator/checkins",
        headers: { authorization: `Bearer ${facToken}` },
        payload: {
          cohortId: cohort.id,
          learnerId: outsideLearner.id,
          mode: "in_person_lab",
          note: "Unauthorized probe",
        },
      });
      assert.equal(forbiddenCheckin.statusCode, 403);

      // 7. Sponsor Admin revokes facilitator scope -> facilitator immediately sees empty roster and cannot check in
      const revokeRes = await app.inject({
        method: "POST",
        url: `/api/family/sponsor/facilitators/${assignment.assignmentId}/revoke`,
        headers: { authorization: `Bearer ${adminToken}` },
      });
      assert.equal(revokeRes.statusCode, 200);

      const postRevokeWs = await app.inject({
        method: "GET",
        url: "/api/family/facilitator/workspace",
        headers: { authorization: `Bearer ${facToken}` },
      });
      assert.equal(postRevokeWs.statusCode, 200);
      assert.equal(postRevokeWs.json().summary.assignedLearners, 0);

      const postRevokeCheckin = await app.inject({
        method: "POST",
        url: "/api/family/facilitator/checkins",
        headers: { authorization: `Bearer ${facToken}` },
        payload: {
          cohortId: cohort.id,
          learnerId: learner.id,
          mode: "in_person_lab",
          note: "Should fail after revoke",
        },
      });
      assert.equal(postRevokeCheckin.statusCode, 403);

      // 8. DSAR export & erase covers sponsor_cohort_learners and facilitator_session_checkins
      const internalKey = internalSenderSecret("INTERNAL_SERVICE_KEY");
      const exportRes = await app.inject({
        method: "POST",
        url: "/__governance/export",
        headers: { "x-internal-key": internalKey },
        payload: { subjectId: learner.id, subjectType: "learner", tenantId: tenant.id },
      });
      assert.equal(exportRes.statusCode, 200);
      assert.equal(exportRes.json().counts.sponsor_cohort_learners, 1);
      assert.equal(exportRes.json().counts.facilitator_session_checkins, 1);

      const eraseRes = await app.inject({
        method: "POST",
        url: "/__governance/erase",
        headers: { "x-internal-key": internalKey },
        payload: { subjectId: learner.id, subjectType: "learner", tenantId: tenant.id },
      });
      assert.equal(eraseRes.statusCode, 200);
      assert.equal(eraseRes.json().counts.sponsor_cohort_learners, 1);
      assert.equal(eraseRes.json().counts.facilitator_session_checkins, 1);
    } finally {
      if (tenantId) {
        await db.delete(emailOutbox).where(eq(emailOutbox.tenantId, tenantId));
        await db.delete(facilitatorSessionCheckins).where(eq(facilitatorSessionCheckins.tenantId, tenantId));
        await db.delete(sponsorCohortLearners).where(eq(sponsorCohortLearners.tenantId, tenantId));
        await db.delete(sponsorCohortAssignments).where(eq(sponsorCohortAssignments.tenantId, tenantId));
        await db.delete(sponsorCohorts).where(eq(sponsorCohorts.tenantId, tenantId));
        await db.delete(learners).where(eq(learners.tenantId, tenantId));
        await db.execute(sql`DELETE FROM district_admin_invites WHERE tenant_id = ${tenantId}`);
        await db.delete(users).where(eq(users.tenantId, tenantId));
        await db.delete(tenants).where(eq(tenants.id, tenantId));
      }
      await app.close();
    }
  },
);
