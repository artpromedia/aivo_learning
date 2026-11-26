import { test } from "node:test";
import assert from "node:assert/strict";
import Fastify from "fastify";
import { dbSuiteSkip } from "./helpers/db-gate.js";

const SKIP = dbSuiteSkip();

test("CMP8: /__governance/export and /__governance/erase reject missing or wrong internal key", async () => {
  const { registerFamilyGovernanceRoutes } = await import("../src/routes/governance.js");
  const app = Fastify();
  (app as any).db = {};
  await registerFamilyGovernanceRoutes(app);

  for (const url of ["/__governance/export", "/__governance/erase"]) {
    const res = await app.inject({
      method: "POST",
      url,
      headers: { "x-internal-key": "wrong-key-definitely-invalid" },
      payload: { subjectId: "00000000-0000-0000-0000-000000000001" },
    });
    assert.equal(res.statusCode, 401, `${url} must reject invalid internal key`);
  }

  await app.close();
});

test(
  "CMP8: /__governance/export redacts credentials/emails and /__governance/erase purges/anonymizes all 8 adult-journey tables",
  { skip: SKIP },
  async () => {
    const {
      createDb,
      tenants,
      users,
      learners,
      schools,
      classrooms,
      classroomEnrollments,
      verifiedParentMemberships,
      districtGuardianRosterContacts,
      adultGuardianContactRequests,
      adultJourneyMemberships,
      adultJourneyInvitations,
      familyOnboardingRequests,
      householdOwnershipCases,
      adultJourneyAudit,
    } = await import("@aivo/db");
    const { eq, inArray } = await import("drizzle-orm");
    const { internalSenderSecret } = await import("@aivo/security/internal-service-token");
    const { registerFamilyGovernanceRoutes } = await import("../src/routes/governance.js");

    const db = createDb(process.env.DATABASE_URL!);
    const app = Fastify();
    (app as any).db = db;
    await registerFamilyGovernanceRoutes(app);

    const internalKey = internalSenderSecret("INTERNAL_SERVICE_KEY");
    const stamp = `${Date.now()}-${Math.floor(Math.random() * 1_000_000)}`;
    const now = new Date();
    const tomorrow = new Date(now.getTime() + 86_400_000);

    let tenantId: string | null = null;
    try {
      const [tenant] = await db
        .insert(tenants)
        .values({ name: `cmp8-gov-${stamp}`, type: "B2C_FAMILY" } as any)
        .returning();
      tenantId = tenant.id;

      const [parent] = await db
        .insert(users)
        .values({
          tenantId: tenant.id,
          name: `Parent ${stamp}`,
          email: `cmp8-parent-${stamp}@test.local`,
          role: "PARENT",
        } as any)
        .returning();

      const [secondAdult] = await db
        .insert(users)
        .values({
          tenantId: tenant.id,
          name: `Second ${stamp}`,
          email: `cmp8-second-${stamp}@test.local`,
          role: "PARENT",
        } as any)
        .returning();

      const [learnerUser] = await db
        .insert(users)
        .values({
          tenantId: tenant.id,
          name: `Learner ${stamp}`,
          email: `cmp8-learner-${stamp}@test.local`,
          role: "LEARNER",
        } as any)
        .returning();

      const [siblingUser] = await db
        .insert(users)
        .values({
          tenantId: tenant.id,
          name: `Sibling ${stamp}`,
          email: `cmp8-sibling-${stamp}@test.local`,
          role: "LEARNER",
        } as any)
        .returning();

      const [learner] = await db
        .insert(learners)
        .values({
          tenantId: tenant.id,
          userId: learnerUser.id,
          parentId: parent.id,
          name: `Learner ${stamp}`,
          gradeLevel: "4",
        } as any)
        .returning();

      const [sibling] = await db
        .insert(learners)
        .values({
          tenantId: tenant.id,
          userId: siblingUser.id,
          parentId: parent.id,
          name: `Sibling ${stamp}`,
          gradeLevel: "6",
        } as any)
        .returning();

      const [school] = await db
        .insert(schools)
        .values({ tenantId: tenant.id, name: `CMP8 School ${stamp}` } as any)
        .returning();

      const [classroom] = await db
        .insert(classrooms)
        .values({ tenantId: tenant.id, schoolId: school.id, name: `Room ${stamp}` } as any)
        .returning();

      const [enrollment] = await db
        .insert(classroomEnrollments)
        .values({ classroomId: classroom.id, learnerId: learner.id } as any)
        .returning();

      const [verifiedParent] = await db
        .insert(verifiedParentMemberships)
        .values({
          tenantId: tenant.id,
          learnerId: learner.id,
          userId: parent.id,
          source: "family",
          authorityBasis: "family_onboarding",
        } as any)
        .returning();

      await db.insert(districtGuardianRosterContacts).values({
        tenantId: tenant.id,
        schoolId: school.id,
        learnerId: learner.id,
        guardianEmail: `secret-guardian-${stamp}@example.com`,
        rosterRevision: "rev-1",
        issuedAt: now,
        validUntil: tomorrow,
      } as any);

      await db.insert(adultGuardianContactRequests).values({
        tenantId: tenant.id,
        schoolId: school.id,
        learnerId: learner.id,
        enrollmentId: enrollment.id,
        requestedBy: parent.id,
        recipientEmail: `secret-contact-${stamp}@example.com`,
        recipientLabel: "Guardian Contact",
        tokenHash: `tok_contact_${stamp}`,
        operationId: `op-contact-${stamp}`,
        membershipId: verifiedParent.id,
        expiresAt: tomorrow,
      } as any);

      const [membership] = await db
        .insert(adultJourneyMemberships)
        .values({
          tenantId: tenant.id,
          learnerId: learner.id,
          source: "family",
          userId: secondAdult.id,
          role: "caregiver",
          originLabel: "Family invite",
          grantedBy: parent.id,
        } as any)
        .returning();

      await db.insert(adultJourneyInvitations).values({
        tenantId: tenant.id,
        learnerId: learner.id,
        source: "family",
        flow: "parent-caregiver",
        issuerUserId: parent.id,
        recipientEmail: `secret-invite-${stamp}@example.com`,
        recipientLabel: "Caregiver Invite",
        tokenHash: `tok_invite_${stamp}`,
        operationId: `op-invite-${stamp}`,
        membershipId: membership.id,
        expiresAt: tomorrow,
      } as any);

      await db.insert(familyOnboardingRequests).values({
        tenantId: tenant.id,
        userId: parent.id,
        learnerName: `Learner ${stamp}`,
        learnerId: learner.id,
        declaredAuthorized: true,
        status: "ready",
      } as any);

      const [singleCase] = await db
        .insert(householdOwnershipCases)
        .values({
          tenantId: tenant.id,
          householdOwnerId: parent.id,
          kind: "closure",
          affectedLearnerIds: [learner.id],
          status: "pending",
        } as any)
        .returning();

      const [multiCase] = await db
        .insert(householdOwnershipCases)
        .values({
          tenantId: tenant.id,
          householdOwnerId: parent.id,
          kind: "transfer",
          proposedSuccessorId: secondAdult.id,
          affectedLearnerIds: [learner.id, sibling.id],
          status: "approved",
        } as any)
        .returning();

      const [auditRow] = await db
        .insert(adultJourneyAudit)
        .values({
          tenantId: tenant.id,
          learnerId: learner.id,
          actorId: parent.id,
          targetType: "membership",
          targetId: membership.id,
          operation: "membership.created",
          metadata: { sensitiveEmail: `secret-audit-${stamp}@example.com` },
        } as any)
        .returning();

      const dsarId = "00000000-0000-4000-8000-000000000088";

      // 1. Export: counts across all 8 tables, zero credential/email leakage
      const exportRes = await app.inject({
        method: "POST",
        url: "/__governance/export",
        headers: { "x-internal-key": internalKey },
        payload: {
          subjectId: learner.id,
          subjectType: "learner",
          tenantId: tenant.id,
          dsarId,
        },
      });
      assert.equal(exportRes.statusCode, 200);
      const exportRaw = exportRes.body;
      assert.ok(!exportRaw.includes(`tok_contact_${stamp}`), "export must redact contact tokenHash");
      assert.ok(!exportRaw.includes(`tok_invite_${stamp}`), "export must redact invite tokenHash");
      assert.ok(!exportRaw.includes(`secret-contact-${stamp}@example.com`), "export must redact recipientEmail");
      assert.ok(!exportRaw.includes(`secret-invite-${stamp}@example.com`), "export must redact invite email");
      assert.ok(!exportRaw.includes(`secret-guardian-${stamp}@example.com`), "export must redact guardianEmail");
      assert.ok(!exportRaw.includes(`secret-audit-${stamp}@example.com`), "export must redact audit metadata");

      const exportJson = exportRes.json();
      assert.equal(exportJson.receiptVersion, 1);
      assert.equal(exportJson.ok, true);
      assert.equal(exportJson.service, "family-svc");
      assert.equal(exportJson.operation, "export");
      assert.equal(exportJson.subjectId, learner.id);
      assert.equal(exportJson.tenantId, tenant.id);
      assert.equal(exportJson.dsarId, dsarId);
      assert.deepEqual(exportJson.counts, {
        adult_guardian_contact_requests: 1,
        adult_journey_invitations: 1,
        adult_journey_memberships: 1,
        verified_parent_memberships: 1,
        district_guardian_roster_contacts: 1,
        family_onboarding_requests: 1,
        household_ownership_cases: 2,
        adult_journey_audit: 1,
        sponsor_cohort_learners: 0,
        facilitator_session_checkins: 0,
      });

      // 2. Erase: hard-delete learner-scoped rows, trim multi-learner ownership case, anonymize audit
      const eraseRes = await app.inject({
        method: "POST",
        url: "/__governance/erase",
        headers: { "x-internal-key": internalKey },
        payload: {
          subjectId: learner.id,
          subjectType: "learner",
          tenantId: tenant.id,
          dsarId,
        },
      });
      assert.equal(eraseRes.statusCode, 200);
      const eraseJson = eraseRes.json();
      assert.equal(eraseJson.receiptVersion, 1);
      assert.equal(eraseJson.ok, true);
      assert.equal(eraseJson.service, "family-svc");
      assert.equal(eraseJson.operation, "erase");
      assert.deepEqual(eraseJson.counts, {
        adult_guardian_contact_requests: 1,
        adult_journey_invitations: 1,
        adult_journey_memberships: 1,
        verified_parent_memberships: 1,
        district_guardian_roster_contacts: 1,
        family_onboarding_requests: 1,
        household_ownership_cases: 1,
        sponsor_cohort_learners: 0,
        facilitator_session_checkins: 0,
      });
      assert.deepEqual(eraseJson.anonymizedCounts, {
        household_ownership_cases: 1,
        adult_journey_audit: 1,
      });

      // Verify post-erase DB state
      const remainingCases = await db
        .select()
        .from(householdOwnershipCases)
        .where(inArray(householdOwnershipCases.id, [singleCase.id, multiCase.id]));
      assert.equal(remainingCases.length, 1);
      assert.equal(remainingCases[0].id, multiCase.id);
      assert.deepEqual(remainingCases[0].affectedLearnerIds, [sibling.id]);

      const [anonymizedAudit] = await db
        .select()
        .from(adultJourneyAudit)
        .where(eq(adultJourneyAudit.id, auditRow.id));
      assert.ok(anonymizedAudit, "audit row must be retained after anonymization");
      assert.equal(anonymizedAudit.learnerId, null);
      assert.deepEqual(anonymizedAudit.metadata, {});
    } finally {
      if (tenantId) {
        await db.delete(adultJourneyAudit).where(eq(adultJourneyAudit.tenantId, tenantId));
        await db.delete(householdOwnershipCases).where(eq(householdOwnershipCases.tenantId, tenantId));
        await db.delete(familyOnboardingRequests).where(eq(familyOnboardingRequests.tenantId, tenantId));
        await db.delete(adultGuardianContactRequests).where(eq(adultGuardianContactRequests.tenantId, tenantId));
        await db.delete(adultJourneyInvitations).where(eq(adultJourneyInvitations.tenantId, tenantId));
        await db.delete(adultJourneyMemberships).where(eq(adultJourneyMemberships.tenantId, tenantId));
        await db.delete(verifiedParentMemberships).where(eq(verifiedParentMemberships.tenantId, tenantId));
        await db.delete(districtGuardianRosterContacts).where(eq(districtGuardianRosterContacts.tenantId, tenantId));
        const tenantClassrooms = await db
          .select({ id: classrooms.id })
          .from(classrooms)
          .where(eq(classrooms.tenantId, tenantId));
        if (tenantClassrooms.length > 0) {
          await db
            .delete(classroomEnrollments)
            .where(inArray(classroomEnrollments.classroomId, tenantClassrooms.map((c) => c.id)));
        }
        await db.delete(classrooms).where(eq(classrooms.tenantId, tenantId));
        await db.delete(schools).where(eq(schools.tenantId, tenantId));
        await db.delete(learners).where(eq(learners.tenantId, tenantId));
        await db.delete(users).where(eq(users.tenantId, tenantId));
        await db.delete(tenants).where(eq(tenants.id, tenantId));
      }
      await app.close();
    }
  },
);
