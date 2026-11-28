import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { test } from "node:test";
import { dbSuiteSkip } from "./helpers/db-gate.js";
import { seedMatrix } from "./helpers/learner-read-matrix.js";

test(
  "collaboration views select the learner's in-force IEP and preserve each reader's disclosure scope",
  { skip: dbSuiteSkip() },
  async (t) => {
    const {
      provisionTestDatabase,
      createDb,
      closeDb,
      learnerPlanAssignments,
      brainStates,
      spedIepPlans,
      spedIepVersions,
      spedGoals,
      spedAccommodations,
      users,
      learnerAccessGrants,
      accessGrantPermissions,
    } = await import("@aivo/db");
    const { initKeys, signJWT } = await import("@aivo/security");
    const { eq } = await import("drizzle-orm");
    const Fastify = (await import("fastify")).default;
    const { registerCollaborationRoutes } = await import("../src/routes/collaboration.js");
    const { __setIepCutoverLoaderForTests: setCutover } = await import("../src/lib/iep-cutover.js");
    await initKeys();
    const { db, teardown } = await provisionTestDatabase();
    const app = Fastify({ logger: false });
    t.after(async () => {
      setCutover(null);
      await app.close();
      await teardown();
    });
    app.decorate("db", db);
    await registerCollaborationRoutes(app);
    const { learnerId, tenantA: tenantId, parentId, principals } = await seedMatrix(db);
    await db
      .update(brainStates)
      .set({
        iepProfile: { source: "legacy", goals: ["embedded legacy goal"] },
        activeAccommodations: ["legacy support"],
        masteryLevels: { math: 75 },
      })
      .where(eq(brainStates.learnerId, learnerId));
    const email = `support-${randomUUID()}@test.local`;
    const [reader] = await db
      .insert(users)
      .values({ tenantId, role: "CAREGIVER", email, name: "Support reader" })
      .returning();
    const [grant] = await db
      .insert(learnerAccessGrants)
      .values({
        tenantId,
        learnerId,
        grantedBy: parentId,
        userId: reader!.id,
        relationship: "caregiver",
        invitationSource: "parent_invited",
        status: "ACCEPTED",
      })
      .returning();
    await db.insert(accessGrantPermissions).values({
      grantId: grant!.id,
      grantedBy: parentId,
      permissionKey: "caregiver.support_plan.view",
      sensitiveCategory: "clinical",
    });
    const supportOnly = await signJWT({ sub: reader!.id, role: "CAREGIVER", tenantId, email }, "10m");

    const scope = { learnerId, tenantId, districtId: tenantId, schoolId: randomUUID() };
    const [plan] = await db
      .insert(spedIepPlans)
      .values({ ...scope, lifecycleState: "active" })
      .returning();
    const planScope = { ...scope, planId: plan!.id };
    const [active, draft] = await db
      .insert(spedIepVersions)
      .values([
        {
          ...planScope,
          versionNumber: 1,
          reason: "initial",
          state: "active",
          activatedAt: new Date(),
          contentHash: "active",
        },
        { ...planScope, versionNumber: 2, reason: "amendment", state: "draft", contentHash: "draft" },
      ])
      .returning();
    for (const [version, label] of [
      [active!, "signed"],
      [draft!, "draft"],
    ] as const) {
      const versionScope = { ...planScope, versionId: version.id };
      await db.insert(spedGoals).values({
        ...versionScope,
        statement: label + " goal",
        domain: "reading",
        baselineStatement: "two words",
        targetStatement: "five words",
      });
      await db
        .insert(spedAccommodations)
        .values({ ...versionScope, name: label, description: label + " support" });
    }

    const get = (view: string, token: string) =>
      app.inject({
        method: "GET",
        url: `/api/family/collaboration/${learnerId}/brain/${view}`,
        headers: { authorization: `Bearer ${token}` },
      });
    setCutover(async () => ({ iepCanonicalCutover: false }));
    const legacy = await get("therapist", principals.caseloadTherapist.token);
    assert.equal(legacy.statusCode, 200, legacy.body);
    assert.equal(legacy.json().iepGoals[0].goalText, "Read grade-level text");
    assert.deepEqual(legacy.json().brainState.activeAccommodations, ["legacy support"]);
    const limitedLegacy = await get("therapist", supportOnly);
    assert.equal(limitedLegacy.statusCode, 200, limitedLegacy.body);
    assert.equal(limitedLegacy.json().brainState.iepProfile.goals, undefined);
    setCutover(async (id) => {
      assert.equal(id, tenantId);
      return { iepCanonicalCutover: true };
    });

    const teacher = await get("teacher", principals.teacher.token);
    assert.equal(teacher.statusCode, 200, teacher.body);
    assert.deepEqual(teacher.json().brainState.activeAccommodations, ["signed support"]);
    assert.deepEqual(teacher.json().brainState.masteryLevels, { math: 75 });
    assert.doesNotMatch(teacher.body, /signed goal|draft|legacy/);
    const caregiver = await get("caregiver", principals.fullSupport.token);
    assert.equal(caregiver.statusCode, 200, caregiver.body);
    assert.equal(caregiver.json().summary.activeAccommodationCount, 1);
    assert.doesNotMatch(caregiver.body, /signed|draft|legacy/);
    const therapist = await get("therapist", principals.caseloadTherapist.token);
    assert.equal(therapist.statusCode, 200, therapist.body);
    assert.deepEqual(
      therapist.json().iepGoals.map((g: { goalText: string }) => g.goalText),
      ["signed goal"],
    );
    assert.equal(therapist.json().iepGoals[0].sourceId, undefined);
    assert.equal(therapist.json().iepGoals[0].currentProgress, null);
    assert.equal(therapist.json().therapyGoals[0].goalText, "Articulation /r/");
    assert.deepEqual(therapist.json().brainState.iepProfile, {
      source: "canonical",
      accommodations: ["signed support"],
      goals: ["signed goal"],
    });
    assert.doesNotMatch(therapist.body, /legacy|draft/);
    const limited = await get("therapist", supportOnly);
    assert.equal(limited.statusCode, 200, limited.body);
    assert.ok(limited.json().withheld.includes("iepGoals"));
    assert.equal(limited.json().brainState.iepProfile.goals, undefined);
    assert.doesNotMatch(limited.body, /signed goal|embedded legacy/);

    const { CONSUMER_OFFER_VERSION_ENV, FAMILY_OFFER_2026_11_VERSION } =
      await import("@aivo/billing-entitlements");
    const oldOffer = process.env[CONSUMER_OFFER_VERSION_ENV];
    process.env[CONSUMER_OFFER_VERSION_ENV] = FAMILY_OFFER_2026_11_VERSION;
    t.after(() => {
      if (oldOffer === undefined) delete process.env[CONSUMER_OFFER_VERSION_ENV];
      else process.env[CONSUMER_OFFER_VERSION_ENV] = oldOffer;
    });
    await db
      .update(learnerPlanAssignments)
      .set({ planId: "free" })
      .where(eq(learnerPlanAssignments.learnerId, learnerId));
    const unpaid = await get("therapist", principals.parent.token);
    assert.equal(unpaid.statusCode, 200, unpaid.body);
    assert.deepEqual(unpaid.json().withheld, ["iepProfile", "activeAccommodations", "iepGoals"]);
    assert.equal(unpaid.json().therapyGoals[0].goalText, "Articulation /r/");
    assert.doesNotMatch(unpaid.body, /signed|embedded legacy/);
    const institutional = await get("therapist", principals.caseloadTherapist.token);
    assert.equal(institutional.statusCode, 200, institutional.body);
    assert.equal(institutional.json().iepGoals[0].goalText, "signed goal");

    await db.update(spedIepPlans).set({ lifecycleState: "archived" }).where(eq(spedIepPlans.id, plan!.id));
    const archived = await get("therapist", principals.caseloadTherapist.token);
    assert.equal(archived.statusCode, 200, archived.body);
    assert.deepEqual(archived.json().iepGoals, []);
    assert.deepEqual(archived.json().brainState.activeAccommodations, []);
    assert.equal(archived.json().brainState.iepProfile, null);
    assert.equal(archived.json().therapyGoals[0].goalText, "Articulation /r/");

    setCutover(async () => {
      throw new Error("identity unavailable");
    });
    for (const [view, reader] of [
      ["teacher", principals.teacher],
      ["therapist", principals.caseloadTherapist],
      ["caregiver", principals.fullSupport],
    ] as const) {
      const outage = await get(view, reader.token);
      assert.equal(outage.statusCode, 503, outage.body);
      assert.equal(outage.json().retryable, true);
      assert.doesNotMatch(outage.body, /legacy|signed|draft/);
    }
    const summary = await get("caregiver", principals.academicGrant.token);
    assert.equal(summary.statusCode, 200, summary.body);
    assert.equal(summary.json().summary.activeAccommodationCount, undefined);
    assert.deepEqual(summary.json().withheld, ["activeAccommodationCount"]);
    assert.equal((await get("teacher", principals.teacherRevoked.token)).statusCode, 403);

    const closedDb = createDb(process.env.DATABASE_URL!);
    await closeDb(closedDb);
    const unavailable = Fastify();
    t.after(() => unavailable.close());
    unavailable.decorate("db", closedDb);
    await registerCollaborationRoutes(unavailable);
    const missingAuthority = await unavailable.inject({
      url: `/api/family/collaboration/${learnerId}/brain/teacher`,
      headers: { authorization: `Bearer ${principals.teacher.token}` },
    });
    assert.equal(missingAuthority.statusCode, 503, missingAuthority.body);
    assert.equal(missingAuthority.json().retryable, true);
    assert.doesNotMatch(missingAuthority.body, /legacy|signed|draft/);
  },
);
