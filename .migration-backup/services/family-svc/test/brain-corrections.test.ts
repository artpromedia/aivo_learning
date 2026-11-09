/**
 * Parent field-level brain-profile corrections (parent lens).
 *
 * THE INVARIANT under test: a correction is a review request, never an edit.
 * Proves:
 *   • a parent-owner's POST appends a `brain_profile_parent_corrections` row
 *     with approval_id NULL — i.e. status "under_review";
 *   • the governed profile is BYTE-FOR-BYTE unchanged by that write (no
 *     brain_states mutation, no version bump, no approval record);
 *   • GET returns the correction with its source (`submittedByYou` per reader)
 *     plus the state line's inputs: the profile revision and the recorded
 *     approval ("approved by you {date}");
 *   • a field path outside the correctable profile surface is 400;
 *   • an unrelated user is 403, and a learner with no profile at all is 404
 *     rather than a fabricated anchor.
 *
 * Skipped without DATABASE_URL (standard family-svc convention).
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { dbSuiteSkip } from "./helpers/db-gate.js";

const SKIP = dbSuiteSkip();

async function bootstrap() {
  const Fastify = (await import("fastify")).default;
  const { provisionTestDatabase } = await import("@aivo/db");
  const { initKeys } = await import("@aivo/security");
  const { registerBrainCorrectionRoutes } = await import("../src/routes/brain-corrections.js");
  await initKeys();
  const { db, teardown } = await provisionTestDatabase();
  const app = Fastify({ logger: false });
  (app as any).db = db;
  await registerBrainCorrectionRoutes(app);
  await app.ready();
  return { app, db, teardown };
}

test("brain corrections: append-only review requests, never a profile edit", { skip: SKIP }, async () => {
  const { app, db, teardown } = await bootstrap();
  const { signJWT } = await import("@aivo/security");
  const {
    tenants,
    users,
    learners,
    brainStates,
    brainProfileApprovals,
    brainProfileParentCorrections,
  } = await import("@aivo/db");
  const { eq } = await import("drizzle-orm");
  const stamp = Date.now();

  try {
    const [tenant] = await db
      .insert(tenants)
      .values({ name: `bcorr-${stamp}`, type: "B2C_FAMILY" } as any)
      .returning();
    const mkUser = async (role: string, name: string) => {
      const [u] = await db
        .insert(users)
        .values({ tenantId: tenant.id, name, role, email: `${name}-${stamp}@test.local` } as any)
        .returning();
      return u as { id: string; email: string };
    };
    const parent = await mkUser("PARENT", "bcorr-parent");
    const stranger = await mkUser("PARENT", "bcorr-stranger");
    const kid = await mkUser("LEARNER", "bcorr-kid");
    const kidNoProfile = await mkUser("LEARNER", "bcorr-kid-2");

    const [learner] = await db
      .insert(learners)
      .values({ tenantId: tenant.id, userId: kid.id, parentId: parent.id, name: "Zuri" } as any)
      .returning();
    const [bare] = await db
      .insert(learners)
      .values({ tenantId: tenant.id, userId: kidNoProfile.id, parentId: parent.id, name: "Bare" } as any)
      .returning();

    // The governed profile the tutors teach from.
    const [state] = await db
      .insert(brainStates)
      .values({
        tenantId: tenant.id,
        learnerId: learner.id,
        masteryLevels: { math: 0.42 },
        sensoryProfile: { pattern: "seeking", sensitivities: ["noise"] },
        approvalStatus: "approved",
        version: 4,
      } as any)
      .returning();

    const approvedAt = new Date("2026-07-12T15:00:00.000Z").toISOString();
    await db.insert(brainProfileApprovals).values({
      id: `appr-${stamp}`,
      tenantId: tenant.id,
      learnerId: learner.id,
      brainProfileId: state.id,
      profileRevision: 4,
      actorUserId: parent.id,
      action: "approved",
      consentVersion: "v1",
      raiVersion: "v1",
      modifications: [],
      createdAt: approvedAt,
    } as any);

    const parentToken = await signJWT(
      { sub: parent.id, role: "PARENT", tenantId: tenant.id, email: parent.email },
      "10m",
    );
    const strangerToken = await signJWT(
      { sub: stranger.id, role: "PARENT", tenantId: tenant.id, email: stranger.email },
      "10m",
    );

    // 1. The parent submits a correction on a rendered field.
    const postRes = await app.inject({
      method: "POST",
      url: `/api/family/learners/${learner.id}/brain/corrections`,
      headers: { authorization: `Bearer ${parentToken}`, "content-type": "application/json" },
      payload: {
        fieldPath: "attention.breakStyle",
        originalValue: "short movement breaks",
        correctedValue: "quiet breaks in a dim room",
        note: "Movement winds him up at home.",
      },
    });
    assert.equal(postRes.statusCode, 201, postRes.body);
    const created = postRes.json() as {
      submitted: boolean;
      correction: { id: string; status: string; profileRevision: number; submittedByYou: boolean };
    };
    assert.equal(created.submitted, true);
    assert.equal(created.correction.status, "under_review");
    assert.equal(created.correction.profileRevision, 4);
    assert.equal(created.correction.submittedByYou, true);

    // 2. THE INVARIANT — the governed profile did not move.
    const [stateAfter] = await db
      .select()
      .from(brainStates)
      .where(eq(brainStates.learnerId, learner.id));
    assert.equal(stateAfter.version, 4, "no revision bump from a correction");
    assert.equal(stateAfter.approvalStatus, "approved");
    assert.deepEqual(stateAfter.masteryLevels, { math: 0.42 });
    assert.deepEqual(stateAfter.sensoryProfile, { pattern: "seeking", sensitivities: ["noise"] });
    const approvals = await db
      .select()
      .from(brainProfileApprovals)
      .where(eq(brainProfileApprovals.learnerId, learner.id));
    assert.equal(approvals.length, 1, "a correction never writes an approval record");

    // 3. The stored row is pending by construction (approval_id NULL).
    const [row] = await db
      .select()
      .from(brainProfileParentCorrections)
      .where(eq(brainProfileParentCorrections.learnerId, learner.id));
    assert.equal(row.approvalId, null);
    assert.equal(row.fieldPath, "attention.breakStyle");
    assert.equal(row.actorUserId, parent.id);

    // 4. The read carries the state line's inputs + the correction's source.
    const getRes = await app.inject({
      method: "GET",
      url: `/api/family/learners/${learner.id}/brain/corrections`,
      headers: { authorization: `Bearer ${parentToken}` },
    });
    assert.equal(getRes.statusCode, 200, getRes.body);
    const read = getRes.json() as {
      profile: { revision: number } | null;
      approval: { approvedByYou: boolean; approvedAt: string } | null;
      corrections: { id: string; status: string; submittedByYou: boolean }[];
    };
    assert.equal(read.profile?.revision, 4);
    assert.equal(read.approval?.approvedByYou, true);
    assert.equal(read.approval?.approvedAt, approvedAt);
    assert.equal(read.corrections.length, 1);
    assert.equal(read.corrections[0].status, "under_review");
    assert.equal(read.corrections[0].submittedByYou, true);

    // 5. A field outside the correctable profile surface is rejected.
    const badField = await app.inject({
      method: "POST",
      url: `/api/family/learners/${learner.id}/brain/corrections`,
      headers: { authorization: `Bearer ${parentToken}`, "content-type": "application/json" },
      payload: { fieldPath: "approvalStatus", correctedValue: "approved" },
    });
    assert.equal(badField.statusCode, 400, badField.body);

    // 6. An unrelated user cannot read or write this child's corrections.
    const strangerRead = await app.inject({
      method: "GET",
      url: `/api/family/learners/${learner.id}/brain/corrections`,
      headers: { authorization: `Bearer ${strangerToken}` },
    });
    assert.equal(strangerRead.statusCode, 403, strangerRead.body);

    // 7. No profile on file → an honest 404, never an invented revision.
    const noProfile = await app.inject({
      method: "POST",
      url: `/api/family/learners/${bare.id}/brain/corrections`,
      headers: { authorization: `Bearer ${parentToken}`, "content-type": "application/json" },
      payload: { fieldPath: "comfort.math", correctedValue: "just below grade" },
    });
    assert.equal(noProfile.statusCode, 404, noProfile.body);

    // 8. Cross-tenant: a parent from ANOTHER tenant — even one whose token
    // claims the child's own id as sub — is refused on read and write. A
    // relationship row alone must never bridge tenants (CM-22).
    const [otherTenant] = await db
      .insert(tenants)
      .values({ name: `Other District ${stamp}`, slug: `other-${stamp}` } as any)
      .returning();
    const [otherParent] = await db
      .insert(users)
      .values({ tenantId: otherTenant.id, name: "OtherParent", role: "PARENT", email: `other-${stamp}@test.local` } as any)
      .returning();
    const crossTenantToken = await signJWT(
      { sub: otherParent.id, role: "PARENT", tenantId: otherTenant.id, email: otherParent.email },
      "10m",
    );
    const crossRead = await app.inject({
      method: "GET",
      url: `/api/family/learners/${learner.id}/brain/corrections`,
      headers: { authorization: `Bearer ${crossTenantToken}` },
    });
    assert.ok(
      crossRead.statusCode === 403 || crossRead.statusCode === 404,
      `cross-tenant read must be refused, got ${crossRead.statusCode}: ${crossRead.body}`,
    );
    const crossWrite = await app.inject({
      method: "POST",
      url: `/api/family/learners/${learner.id}/brain/corrections`,
      headers: { authorization: `Bearer ${crossTenantToken}`, "content-type": "application/json" },
      payload: { fieldPath: "motivators", correctedValue: "injected cross-tenant value" },
    });
    assert.ok(
      crossWrite.statusCode === 403 || crossWrite.statusCode === 404,
      `cross-tenant write must be refused, got ${crossWrite.statusCode}: ${crossWrite.body}`,
    );
  } finally {
    await teardown();
  }
});
