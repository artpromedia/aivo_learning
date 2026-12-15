/**
 * DV2-2 Option C: Confirmed IEP / 504 / parent accommodations reach lessons
 * directly from `sped_accommodation_confirmations` without writing a new
 * `learner_adaptive_profiles` row.
 *
 * Covers the seven conditions recorded in lead-status.md:
 *   1. One source (live confirmed rows on an in-force plan whose active version
 *      holds the wording, or a parent's own item; SUPPORT_TOKENS only).
 *   2. No profile (`none_on_file` still receives confirmed supports without
 *      writing a profile row; `authority_withdrawn` remains unservable).
 *   3. Tenant / RLS (non-superuser `app_runtime` role with FORCE RLS; helper
 *      sets `app.tenant_id` itself; no-tenant / wrong-tenant reads return 0 rows).
 *   4. Failed confirmation read returns `temporarily_unavailable`, never empty.
 *   5. Lessons built ahead (`reserveProfileRevision` includes confirmed supports
 *      so pre-confirmation and post-plan-end ready reserve rows are not served).
 *   6. Cost / index usage (`sped_accommodation_confirmations_learner_idx`).
 */
import test, { after } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { and, eq, sql } from "drizzle-orm";
import {
  consents,
  createDb,
  learnerAdaptiveProfiles,
  learners,
  lessonReserveItems,
  loadEffectiveIepVersion,
  lookupGoverningProfile,
  readConfirmedAccommodationSupports,
  spedAccommodationConfirmations,
  spedAccommodations,
  spedIepPlans,
  spedIepVersions,
  tenants,
  users,
} from "@aivo/db";
import { dbSuiteSkip } from "../src/routes/__tests__/helpers/db-gate.js";
import { buildGenerationLearnerContext } from "../src/services/generation-learner-context.js";
import { projectSubjectOversight } from "../src/services/adult-oversight.js";
import { governedPlanningInputs } from "../src/services/governed-planning-inputs.js";
import { claimReserveItem, currentReserveProfileRevision, reserveProfileRevision } from "../src/services/lesson-reserve.js";
import { resolveSessionSupports } from "../src/services/support-delivery.js";

const SKIP = dbSuiteSkip();
const DATABASE_URL = process.env.DATABASE_URL ?? "";
const db = !SKIP && DATABASE_URL ? createDb(DATABASE_URL) : null;
const cleanupTenantIds: string[] = [];

after(async () => {
  if (!db) return;
  for (const tid of cleanupTenantIds) {
    try {
      await db.execute(sql`DELETE FROM lesson_reserve_items WHERE tenant_id = ${tid}::uuid`);
      await db.execute(sql`DELETE FROM sped_accommodation_confirmations WHERE tenant_id = ${tid}::uuid`);
      await db.execute(sql`DELETE FROM sped_accommodations WHERE tenant_id = ${tid}::uuid`);
      await db.execute(sql`UPDATE sped_iep_plans SET active_version_id = NULL WHERE tenant_id = ${tid}::uuid`);
      await db.execute(sql`DELETE FROM sped_iep_versions WHERE tenant_id = ${tid}::uuid`);
      await db.execute(sql`DELETE FROM sped_iep_plans WHERE tenant_id = ${tid}::uuid`);
      await db.execute(sql`DELETE FROM learner_adaptive_profiles WHERE tenant_id = ${tid}::uuid`);
      await db.execute(sql`DELETE FROM consents WHERE subject_id IN (SELECT id FROM learners WHERE tenant_id = ${tid}::uuid)`);
      await db.execute(sql`DELETE FROM learners WHERE tenant_id = ${tid}::uuid`);
      await db.execute(sql`DELETE FROM users WHERE tenant_id = ${tid}::uuid`);
      await db.execute(sql`DELETE FROM tenants WHERE id = ${tid}::uuid`);
    } catch {
      // best-effort cleanup
    }
  }
});

async function seedFixture(opts: { withApprovedProfile?: boolean; guardianReviewStatus?: string; effectiveEnd?: string } = {}) {
  const tenantId = randomUUID();
  const otherTenantId = randomUUID();
  const learnerId = randomUUID();
  const learnerUserId = randomUUID();
  const parentId = randomUUID();
  const caseManagerId = randomUUID();
  const planId = randomUUID();
  const versionId = randomUUID();
  cleanupTenantIds.push(tenantId, otherTenantId);

  await db!.insert(tenants).values([
    { id: tenantId, name: "DV2-2 Test Tenant", type: "B2B_DISTRICT" },
    { id: otherTenantId, name: "DV2-2 Other Tenant", type: "B2B_DISTRICT" },
  ]);

  await db!.insert(users).values([
    {
      id: learnerUserId,
      tenantId,
      email: `learner-${tenantId.slice(0, 8)}@test.aivo.local`,
      passwordHash: "not-a-login-hash",
      name: "DV2-2 Learner",
      role: "LEARNER",
    },
    {
      id: parentId,
      tenantId,
      email: `parent-${tenantId.slice(0, 8)}@test.aivo.local`,
      passwordHash: "not-a-login-hash",
      name: "DV2-2 Parent",
      role: "PARENT",
    },
    {
      id: caseManagerId,
      tenantId,
      email: `cm-${tenantId.slice(0, 8)}@test.aivo.local`,
      passwordHash: "not-a-login-hash",
      name: "DV2-2 Case Manager",
      role: "CASE_MANAGER",
    },
  ]);

  await db!.insert(learners).values({
    id: learnerId,
    tenantId,
    userId: learnerUserId,
    parentId,
    name: "DV2-2 Learner",
    gradeLevel: "4",
  });

  const yesterday = new Date(Date.now() - 86_400_000).toISOString().slice(0, 10);
  const nextYear = opts.effectiveEnd ?? new Date(Date.now() + 365 * 86_400_000).toISOString().slice(0, 10);

  const districtId = randomUUID();
  const schoolId = randomUUID();

  await db!.insert(spedIepPlans).values({
    id: planId,
    tenantId,
    districtId,
    schoolId,
    learnerId,
    planType: "iep",
    lifecycleState: "active",
    createdBy: caseManagerId,
    updatedBy: caseManagerId,
  });

  await db!.insert(spedIepVersions).values({
    id: versionId,
    tenantId,
    districtId,
    schoolId,
    learnerId,
    planId,
    versionNumber: 1,
    state: "active",
    reason: "initial",
    effectiveStart: yesterday,
    effectiveEnd: nextYear,
    activatedAt: new Date(),
    contentHash: `hash-${versionId.slice(0, 8)}`,
    createdBy: caseManagerId,
    updatedBy: caseManagerId,
  });

  await db!.update(spedIepPlans).set({ activeVersionId: versionId }).where(eq(spedIepPlans.id, planId));

  await db!.insert(spedAccommodations).values({
    tenantId,
    districtId,
    schoolId,
    learnerId,
    planId,
    versionId,
    name: "Read aloud for math and reading",
    description: "Provide text-to-speech read aloud on all passages and items",
    contexts: ["instruction", "assessment"],
    settings: ["classroom"],
    createdBy: caseManagerId,
    updatedBy: caseManagerId,
  });

  let profileRevisionId: string | null = null;
  if (opts.withApprovedProfile) {
    profileRevisionId = randomUUID();
    await db!.insert(learnerAdaptiveProfiles).values({
      id: profileRevisionId,
      tenantId,
      learnerId,
      profileVersion: 1,
      enrolledGrade: "4",
      targetCurriculumGrade: "4",
      reviewStatus: "approved",
      guardianReviewStatus: opts.guardianReviewStatus ?? "acknowledged",
      accommodations: [{ accommodation: "extended_time", required: true, source: "baseline", confidence: 0.9 }],
    });
  }

  return { tenantId, otherTenantId, learnerId, parentId, caseManagerId, planId, versionId, profileRevisionId };
}

test("Condition 1 & 3 (RLS as app_runtime): confirmed IEP & parent supports apply in lookupGoverningProfile and resolveSessionSupports without writing a profile row; unconfirmed/declined/ended-plan rows do not", async (t) => {
  if (SKIP || !db) return t.skip(SKIP || "DATABASE_URL not configured");
  const fx = await seedFixture({ withApprovedProfile: true });

  // Before confirmation: only baseline profile accommodation (`extended_time`) applies.
  const before = await lookupGoverningProfile(db, { tenantId: fx.tenantId, learnerId: fx.learnerId });
  assert.equal(before.status, "approved");
  assert.deepEqual(before.requiredAccommodations, ["extended_time"]);

  // Insert one confirmed IEP accommodation + one declined IEP accommodation + one confirmed parent item.
  await db.transaction(async (tx) => {
    await tx.execute(sql.raw(`SET LOCAL app.tenant_id = '${fx.tenantId}'`));
    await tx.insert(spedAccommodationConfirmations).values([
      {
        tenantId: fx.tenantId,
        learnerId: fx.learnerId,
        planId: fx.planId,
        source: "iep",
        accommodationText: "Read aloud for math and reading",
        supportToken: "read_aloud",
        decision: "confirmed",
        decidedBy: fx.caseManagerId,
        decidedRole: "case_manager",
      },
      {
        tenantId: fx.tenantId,
        learnerId: fx.learnerId,
        planId: fx.planId,
        source: "iep",
        accommodationText: "Read aloud for math and reading",
        supportToken: "chunking",
        decision: "declined",
        decidedBy: fx.caseManagerId,
        decidedRole: "case_manager",
      },
      {
        tenantId: fx.tenantId,
        learnerId: fx.learnerId,
        planId: null,
        source: "parent",
        accommodationText: "High contrast theme at home",
        supportToken: "high_contrast",
        decision: "confirmed",
        decidedBy: fx.parentId,
        decidedRole: "parent",
      },
    ]);
  });

  // Condition 3: call readConfirmedAccommodationSupports under non-superuser `app_runtime` role
  // WITHOUT pre-setting app.tenant_id — helper MUST set tenant context itself!
  const underRls = await db.transaction(async (tx) => {
    await tx.execute(sql`SET LOCAL ROLE app_runtime`);
    const directConfirmed = await readConfirmedAccommodationSupports(tx, { tenantId: fx.tenantId, learnerId: fx.learnerId });
    const wrongTenant = await readConfirmedAccommodationSupports(tx, { tenantId: fx.otherTenantId, learnerId: fx.learnerId });
    const noTenant = await readConfirmedAccommodationSupports(tx, { tenantId: "", learnerId: fx.learnerId });
    // Now set tenant context (as learning-svc does for learner_adaptive_profiles) and call lookupGoverningProfile:
    await tx.execute(sql.raw(`SET LOCAL app.tenant_id = '${fx.tenantId}'`));
    const own = await lookupGoverningProfile(tx, { tenantId: fx.tenantId, learnerId: fx.learnerId });
    return { directConfirmed, own, wrongTenant, noTenant };
  });

  assert.deepEqual(
    underRls.directConfirmed.map((c) => c.accommodation),
    ["high_contrast", "read_aloud"],
    "readConfirmedAccommodationSupports must set app.tenant_id itself under app_runtime",
  );
  assert.equal(underRls.own.status, "approved");
  assert.deepEqual(underRls.own.requiredAccommodations, ["extended_time", "high_contrast", "read_aloud"]);
  assert.ok(!underRls.own.requiredAccommodations.includes("chunking"), "declined confirmation must not apply");
  assert.deepEqual(underRls.wrongTenant, [], "wrong tenant must see 0 confirmed rows under RLS");
  assert.deepEqual(underRls.noTenant, [], "no-tenant read must return 0 rows");

  // Real RLS no-tenant check (DV2-2-5): with a valid UUID and NO app.tenant_id set,
  // non-superuser app_runtime sees 0 rows, whereas setting app.tenant_id sees the 2 confirmed rows.
  const rlsNoTenantAsRuntime = await db.transaction(async (tx) => {
    await tx.execute(sql`SET LOCAL ROLE app_runtime`);
    const res = await tx.execute(sql`
      SELECT support_token FROM sped_accommodation_confirmations
      WHERE tenant_id = ${fx.tenantId}::uuid AND learner_id = ${fx.learnerId}::uuid AND superseded_at IS NULL AND decision = 'confirmed'
    `);
    return Array.isArray(res) ? res : ((res as { rows?: unknown[] }).rows ?? []);
  });
  assert.equal(rlsNoTenantAsRuntime.length, 0, "app_runtime with no app.tenant_id must read 0 rows under FORCE RLS");

  const rlsWithTenantAsRuntime = await db.transaction(async (tx) => {
    await tx.execute(sql`SET LOCAL ROLE app_runtime`);
    await tx.execute(sql.raw(`SET LOCAL app.tenant_id = '${fx.tenantId}'`));
    const res = await tx.execute(sql`
      SELECT support_token FROM sped_accommodation_confirmations
      WHERE tenant_id = ${fx.tenantId}::uuid AND learner_id = ${fx.learnerId}::uuid AND superseded_at IS NULL AND decision = 'confirmed'
    `);
    return Array.isArray(res) ? res : ((res as { rows?: unknown[] }).rows ?? []);
  });
  assert.equal(rlsWithTenantAsRuntime.length, 2, "app_runtime with app.tenant_id set sees the 2 confirmed rows");

  // Verify authority attribution in requiredAccommodationSources (Test 5): IEP -> "iep", parent -> "parent".
  const iepSource = underRls.own.requiredAccommodationSources.find((s) => s.accommodation === "read_aloud");
  const parentSource = underRls.own.requiredAccommodationSources.find((s) => s.accommodation === "high_contrast");
  assert.equal(iepSource?.authority, "iep");
  assert.equal(parentSource?.authority, "parent");

  // Superseded confirmation row (Test 5) is excluded.
  await db.transaction(async (tx) => {
    await tx.execute(sql.raw(`SET LOCAL app.tenant_id = '${fx.tenantId}'`));
    await tx.insert(spedAccommodationConfirmations).values({
      tenantId: fx.tenantId,
      learnerId: fx.learnerId,
      planId: fx.planId,
      source: "iep",
      accommodationText: "Read aloud for math and reading",
      supportToken: "simplified_language",
      decision: "confirmed",
      decidedBy: fx.caseManagerId,
      decidedRole: "case_manager",
      decidedAt: new Date(Date.now() - 1000),
      supersededAt: new Date(),
    });
  });
  const afterSuperseded = await lookupGoverningProfile(db, { tenantId: fx.tenantId, learnerId: fx.learnerId });
  assert.equal(afterSuperseded.status, "approved");
  if (afterSuperseded.status === "approved") {
    assert.ok(!afterSuperseded.requiredAccommodations.includes("simplified_language"), "superseded confirmation must be excluded");
  }

  // Verify NO new learner_adaptive_profiles row was written.
  const profileRows = await db
    .select({ id: learnerAdaptiveProfiles.id })
    .from(learnerAdaptiveProfiles)
    .where(eq(learnerAdaptiveProfiles.learnerId, fx.learnerId));
  assert.equal(profileRows.length, 1, "Option C must not write a new adaptive profile row");

  // Verify resolveSessionSupports includes the confirmed IEP + parent supports.
  const session = resolveSessionSupports({
    lookup: underRls.own,
    tutorSlug: "math",
    skillCode: null,
    activeAccommodations: [],
    accessPlan: null,
    prefs: null,
  });
  const requiredTokens = session.supports.requirements.filter((s) => s.level === "required").map((s) => s.key);
  assert.ok(requiredTokens.includes("read_aloud"), "confirmed IEP read_aloud must be required in session supports");
  assert.ok(requiredTokens.includes("high_contrast"), "confirmed parent high_contrast must be required in session supports");

  // End the plan (`effective_end < today`): IEP read_aloud stops immediately, parent high_contrast stays!
  const twoDaysAgo = new Date(Date.now() - 2 * 86_400_000).toISOString().slice(0, 10);
  await db.update(spedIepVersions).set({ effectiveEnd: twoDaysAgo }).where(eq(spedIepVersions.id, fx.versionId));

  const afterEnd = await lookupGoverningProfile(db, { tenantId: fx.tenantId, learnerId: fx.learnerId });
  assert.equal(afterEnd.status, "approved");
  assert.deepEqual(afterEnd.requiredAccommodations, ["extended_time", "high_contrast"]);
});

test("Condition 2: learner with no profile (none_on_file) receives confirmed supports without writing a profile row; authority_withdrawn remains unservable", async (t) => {
  if (SKIP || !db) return t.skip(SKIP || "DATABASE_URL not configured");
  const fx = await seedFixture({ withApprovedProfile: false });

  await db.transaction(async (tx) => {
    await tx.execute(sql.raw(`SET LOCAL app.tenant_id = '${fx.tenantId}'`));
    await tx.insert(spedAccommodationConfirmations).values({
      tenantId: fx.tenantId,
      learnerId: fx.learnerId,
      planId: fx.planId,
      source: "iep",
      accommodationText: "Read aloud for math and reading",
      supportToken: "read_aloud",
      decision: "confirmed",
      decidedBy: fx.caseManagerId,
      decidedRole: "case_manager",
    });
  });

  const lookup = await lookupGoverningProfile(db, { tenantId: fx.tenantId, learnerId: fx.learnerId });
  assert.equal(lookup.status, "none_on_file");
  assert.deepEqual(lookup.requiredAccommodations, ["read_aloud"]);

  const profileRows = await db
    .select({ id: learnerAdaptiveProfiles.id })
    .from(learnerAdaptiveProfiles)
    .where(eq(learnerAdaptiveProfiles.learnerId, fx.learnerId));
  assert.equal(profileRows.length, 0, "no profile row may be written for none_on_file learner");

  const planned = governedPlanningInputs({
    lookup,
    tutorSlug: "math",
    brainAccommodations: [],
    prefs: null,
  });
  assert.deepEqual(planned.requiredAccommodations, ["read_aloud"]);
  assert.ok(planned.plannerInputs.activeAccommodations.includes("read_aloud"));
  assert.ok(
    planned.earlySupports.requirements.some((s) => s.key === "read_aloud" && s.level === "required"),
    "none_on_file learner must still receive confirmed read_aloud in earlySupports",
  );

  // Consent withdrawn => authority_withdrawn (never servable even with confirmed supports).
  await db.insert(consents).values({
    tenantId: fx.tenantId,
    subjectId: fx.learnerId,
    consentType: "child_data_collection",
    granted: false,
    grantedBy: fx.parentId,
  });
  const withdrawn = await lookupGoverningProfile(db, { tenantId: fx.tenantId, learnerId: fx.learnerId });
  assert.equal(withdrawn.status, "authority_withdrawn");
});

test("Condition 4: failed confirmation read returns temporarily_unavailable, never empty", async () => {
  const failingDb = {
    select: () => ({
      from: (table: unknown) => {
        if (table === spedAccommodationConfirmations) {
          return {
            where: () => Promise.reject(new Error("confirmations_db_down")),
          };
        }
        const c: any = {
          where: () => c,
          orderBy: () => c,
          limit: () => Promise.resolve([]),
        };
        return c;
      },
    }),
  };

  const res = await lookupGoverningProfile(failingDb as never, { tenantId: randomUUID(), learnerId: randomUUID() }, { retries: 1 });
  assert.equal(res.status, "temporarily_unavailable");
  if (res.status === "temporarily_unavailable") {
    assert.match(res.error, /confirmations_db_down/);
  }

  // Also verify Condition 4 on the REAL transaction/execute path (DV2-2-4):
  // when sped_accommodation_confirmations execute fails inside withTenantContext,
  // lookupGoverningProfile retries once and returns temporarily_unavailable.
  if (!SKIP && db) {
    const fx = await seedFixture({ withApprovedProfile: true });
    let executeAttempts = 0;
    const realPathFailingDb = new Proxy(db, {
      get(target, prop, receiver) {
        if (prop === "transaction") {
          return (fn: (tx: any) => Promise<unknown>) =>
            target.transaction((realTx: any) => {
              const wrappedTx = new Proxy(realTx, {
                get(t2, p2, r2) {
                  if (p2 === "execute") {
                    return (query: any) => {
                      executeAttempts += 1;
                      if (executeAttempts % 2 === 0) {
                        return Promise.reject(new Error("real_tx_confirmations_outage"));
                      }
                      return t2.execute(query);
                    };
                  }
                  return Reflect.get(t2, p2, r2);
                },
              });
              return fn(wrappedTx);
            });
        }
        return Reflect.get(target, prop, receiver);
      },
    });
    const realRes = await lookupGoverningProfile(
      realPathFailingDb as never,
      { tenantId: fx.tenantId, learnerId: fx.learnerId },
      { retries: 1 },
    );
    assert.equal(realRes.status, "temporarily_unavailable");
    if (realRes.status === "temporarily_unavailable") {
      assert.match(realRes.error, /real_tx_confirmations_outage/);
    }
    assert.equal(executeAttempts, 4, "must attempt twice (SET LOCAL + failing SELECT x2)");
  }
});

test("Condition 5: lessons built ahead (reserve rows) are not served after confirmation or after plan end", async (t) => {
  if (SKIP || !db) return t.skip(SKIP || "DATABASE_URL not configured");
  const fx = await seedFixture({ withApprovedProfile: true });

  const revBefore = await currentReserveProfileRevision(db, fx.tenantId, fx.learnerId);
  assert.equal(revBefore, `rev:${fx.profileRevisionId}`);

  // Stock a ready reserve row pinned to revBefore (built BEFORE confirmation).
  const preRowId = randomUUID();
  await db.transaction(async (tx) => {
    await tx.execute(sql.raw(`SET LOCAL app.tenant_id = '${fx.tenantId}'`));
    await tx.insert(lessonReserveItems).values({
      id: preRowId,
      tenantId: fx.tenantId,
      learnerId: fx.learnerId,
      tutorSlug: "math",
      subject: "math",
      format: "lesson_shell",
      skillCode: "math.g4.fractions.1",
      objectiveId: "obj-1",
      gradeTarget: "4",
      rubricVersion: "v1",
      planDay: new Date().toISOString().slice(0, 10),
      generationId: randomUUID(),
      contentHash: `hash-${randomUUID().slice(0, 8)}`,
      script: {},
      profileRevision: revBefore,
      promptVersion: "v1",
      modelPolicyVersion: "v1",
      safetyPolicyVersion: "v1",
      groundingKey: "gk-1",
      state: "ready",
      expiresAt: new Date(Date.now() + 86_400_000),
      payload: {},
    });
  });

  // Confirm read_aloud -> reserveProfileRevision changes!
  await db.transaction(async (tx) => {
    await tx.execute(sql.raw(`SET LOCAL app.tenant_id = '${fx.tenantId}'`));
    await tx.insert(spedAccommodationConfirmations).values({
      tenantId: fx.tenantId,
      learnerId: fx.learnerId,
      planId: fx.planId,
      source: "iep",
      accommodationText: "Read aloud for math and reading",
      supportToken: "read_aloud",
      decision: "confirmed",
      decidedBy: fx.caseManagerId,
      decidedRole: "case_manager",
    });
  });

  const revAfterConfirm = await currentReserveProfileRevision(db, fx.tenantId, fx.learnerId);
  assert.notEqual(revAfterConfirm, revBefore, "reserve profileRevision must change when a support is confirmed");
  assert.ok(revAfterConfirm.startsWith(`rev:${fx.profileRevisionId}:accom:`));

  // Verify via the ACTUAL reserve-serving function (`claimReserveItem`) that
  // the pre-confirmation ready row is NOT served after confirmation!
  const matchBase = {
    tenantId: fx.tenantId,
    learnerId: fx.learnerId,
    tutorSlug: "math",
    format: "lesson_shell" as const,
    objectiveId: "obj-1",
    gradeTarget: "4",
    rubricVersion: "v1",
    promptVersion: "v1",
    modelPolicyVersion: "v1",
    safetyPolicyVersion: "v1",
    groundingKey: "gk-1",
  };
  const claimedAfterConfirm = await claimReserveItem(db, { ...matchBase, profileRevision: revAfterConfirm });
  assert.equal(claimedAfterConfirm, null, "claimReserveItem must NOT serve a pre-confirmation ready row after confirmation");

  // Stock a ready row WITH the confirmation, then end the plan -> key reverts and claimReserveItem refuses it!
  const postRowId = randomUUID();
  await db.transaction(async (tx) => {
    await tx.execute(sql.raw(`SET LOCAL app.tenant_id = '${fx.tenantId}'`));
    await tx.insert(lessonReserveItems).values({
      id: postRowId,
      tenantId: fx.tenantId,
      learnerId: fx.learnerId,
      tutorSlug: "math",
      subject: "math",
      format: "lesson_shell",
      skillCode: "math.g4.fractions.1",
      objectiveId: "obj-1",
      gradeTarget: "4",
      rubricVersion: "v1",
      planDay: new Date().toISOString().slice(0, 10),
      generationId: randomUUID(),
      contentHash: `hash-${randomUUID().slice(0, 8)}`,
      script: {},
      profileRevision: revAfterConfirm,
      promptVersion: "v1",
      modelPolicyVersion: "v1",
      safetyPolicyVersion: "v1",
      groundingKey: "gk-1",
      state: "ready",
      expiresAt: new Date(Date.now() + 86_400_000),
      payload: {},
    });
  });

  const twoDaysAgo = new Date(Date.now() - 2 * 86_400_000).toISOString().slice(0, 10);
  await db.update(spedIepVersions).set({ effectiveEnd: twoDaysAgo }).where(eq(spedIepVersions.id, fx.versionId));

  const revAfterEnd = await currentReserveProfileRevision(db, fx.tenantId, fx.learnerId);
  assert.equal(revAfterEnd, revBefore, "reserve profileRevision must revert after plan ends");
  assert.notEqual(revAfterEnd, revAfterConfirm);
  // preRowId was already auto-invalidated by the earlier claimReserveItem call; postRowId has revAfterConfirm != revAfterEnd.
  const claimedAfterEnd = await claimReserveItem(db, { ...matchBase, profileRevision: revAfterEnd });
  assert.equal(claimedAfterEnd, null, "claimReserveItem must NOT serve an in-force confirmed row after plan ends");
  assert.equal(
    reserveProfileRevision({ approvedRevisionId: fx.profileRevisionId, brain: null, confirmedSupports: ["read_aloud"] }),
    revAfterConfirm,
  );
});

test("Condition 6: confirmation read plan uses sped_accommodation_confirmations_learner_idx", async (t) => {
  if (SKIP || !db) return t.skip(SKIP || "DATABASE_URL not configured");
  const fx = await seedFixture({ withApprovedProfile: false });

  const planLines = await db.transaction(async (tx) => {
    await tx.execute(sql.raw(`SET LOCAL app.tenant_id = '${fx.tenantId}'`));
    await tx.execute(sql`SET LOCAL enable_seqscan = off`);
    const res = await tx.execute(sql`
      EXPLAIN
      SELECT c.support_token, c.source
      FROM sped_accommodation_confirmations c
      WHERE c.tenant_id = ${fx.tenantId}::uuid
        AND c.learner_id = ${fx.learnerId}::uuid
        AND c.superseded_at IS NULL
        AND c.decision = 'confirmed'
    `);
    const rows = Array.isArray(res) ? res : ((res as { rows?: Array<Record<string, string>> }).rows ?? []);
    return rows.map((r) => String(Object.values(r)[0] ?? ""));
  });

  assert.ok(
    planLines.some(
      (line) =>
        line.includes("sped_accommodation_confirmations_learner_idx") ||
        line.includes("sped_accommodation_confirmations_live_uidx"),
    ),
    `expected plan to use partial learner index on sped_accommodation_confirmations, got:\n${planLines.join("\n")}`,
  );
});

test("DV2-2-2: prior version supports remain in force between activation of a replacement version and its future effective_start", async (t) => {
  if (SKIP || !db) return t.skip(SKIP || "DATABASE_URL not configured");
  const fx = await seedFixture({ withApprovedProfile: true });

  await db.transaction(async (tx) => {
    await tx.execute(sql.raw(`SET LOCAL app.tenant_id = '${fx.tenantId}'`));
    await tx.insert(spedAccommodationConfirmations).values({
      tenantId: fx.tenantId,
      learnerId: fx.learnerId,
      planId: fx.planId,
      source: "iep",
      accommodationText: "Read aloud for math and reading",
      supportToken: "read_aloud",
      decision: "confirmed",
      decidedBy: fx.caseManagerId,
      decidedRole: "case_manager",
    });
  });

  const v2Id = randomUUID();
  const futureStart = new Date(Date.now() + 30 * 86_400_000).toISOString().slice(0, 10);
  const futureEnd = new Date(Date.now() + 395 * 86_400_000).toISOString().slice(0, 10);
  const [v1Row] = await db.select().from(spedIepVersions).where(eq(spedIepVersions.id, fx.versionId));
  await db.update(spedIepVersions).set({ state: "superseded", supersededAt: new Date() }).where(eq(spedIepVersions.id, fx.versionId));
  await db.insert(spedIepVersions).values({
    id: v2Id,
    tenantId: fx.tenantId,
    districtId: v1Row!.districtId,
    schoolId: v1Row!.schoolId,
    learnerId: fx.learnerId,
    planId: fx.planId,
    versionNumber: 2,
    state: "active",
    reason: "annual_review",
    effectiveStart: futureStart,
    effectiveEnd: futureEnd,
    activatedAt: new Date(Date.now() + 1000),
    contentHash: `hash-${v2Id.slice(0, 8)}`,
    createdBy: fx.caseManagerId,
    updatedBy: fx.caseManagerId,
  });
  await db.update(spedIepPlans).set({ activeVersionId: v2Id }).where(eq(spedIepPlans.id, fx.planId));

  const sel = await loadEffectiveIepVersion(db, { tenantId: fx.tenantId, learnerId: fx.learnerId });
  assert.equal(sel.status, "in_force");
  assert.equal(sel.version?.id, fx.versionId);

  const lookup = await lookupGoverningProfile(db, { tenantId: fx.tenantId, learnerId: fx.learnerId });
  assert.equal(lookup.status, "approved");
  if (lookup.status === "approved") {
    assert.ok(lookup.requiredAccommodations.includes("read_aloud"), "v1 confirmed support must stay in force until v2 effective_start");
  }
});

test("DV2-2-5 (Tests 2 & 6): guardian hold blocks even with live confirmed row; removed wording & draft plan are excluded", async (t) => {
  if (SKIP || !db) return t.skip(SKIP || "DATABASE_URL not configured");
  const fx = await seedFixture({ withApprovedProfile: true });

  await db.transaction(async (tx) => {
    await tx.execute(sql.raw(`SET LOCAL app.tenant_id = '${fx.tenantId}'`));
    await tx.insert(spedAccommodationConfirmations).values({
      tenantId: fx.tenantId,
      learnerId: fx.learnerId,
      planId: fx.planId,
      source: "iep",
      accommodationText: "Read aloud for math and reading",
      supportToken: "read_aloud",
      decision: "confirmed",
      decidedBy: fx.caseManagerId,
      decidedRole: "case_manager",
    });
  });

  // Test 6a: new active version removes the wording -> support no longer applies.
  const v2Id = randomUUID();
  const [v1Row] = await db.select().from(spedIepVersions).where(eq(spedIepVersions.id, fx.versionId));
  const yesterday = new Date(Date.now() - 86_400_000).toISOString().slice(0, 10);
  const nextYear = new Date(Date.now() + 365 * 86_400_000).toISOString().slice(0, 10);
  await db.update(spedIepVersions).set({ state: "superseded", supersededAt: new Date() }).where(eq(spedIepVersions.id, fx.versionId));
  await db.insert(spedIepVersions).values({
    id: v2Id,
    tenantId: fx.tenantId,
    districtId: v1Row!.districtId,
    schoolId: v1Row!.schoolId,
    learnerId: fx.learnerId,
    planId: fx.planId,
    versionNumber: 2,
    state: "active",
    reason: "amendment",
    effectiveStart: yesterday,
    effectiveEnd: nextYear,
    activatedAt: new Date(Date.now() + 1000),
    contentHash: `hash-${v2Id.slice(0, 8)}`,
    createdBy: fx.caseManagerId,
    updatedBy: fx.caseManagerId,
  });
  await db.update(spedIepPlans).set({ activeVersionId: v2Id }).where(eq(spedIepPlans.id, fx.planId));

  const afterWordingRemoved = await lookupGoverningProfile(db, { tenantId: fx.tenantId, learnerId: fx.learnerId });
  assert.equal(afterWordingRemoved.status, "approved");
  if (afterWordingRemoved.status === "approved") {
    assert.ok(!afterWordingRemoved.requiredAccommodations.includes("read_aloud"), "wording removed by new active version must not apply");
  }

  // Test 6b: draft plan's confirmation never applies.
  const draftFx = await seedFixture({ withApprovedProfile: false });
  await db.update(spedIepPlans).set({ lifecycleState: "draft", activeVersionId: null }).where(eq(spedIepPlans.id, draftFx.planId));
  await db.update(spedIepVersions).set({ state: "draft", activatedAt: null }).where(eq(spedIepVersions.id, draftFx.versionId));
  await db.transaction(async (tx) => {
    await tx.execute(sql.raw(`SET LOCAL app.tenant_id = '${draftFx.tenantId}'`));
    await tx.insert(spedAccommodationConfirmations).values({
      tenantId: draftFx.tenantId,
      learnerId: draftFx.learnerId,
      planId: draftFx.planId,
      source: "iep",
      accommodationText: "Read aloud for math and reading",
      supportToken: "read_aloud",
      decision: "confirmed",
      decidedBy: draftFx.caseManagerId,
      decidedRole: "case_manager",
    });
  });
  const onDraft = await lookupGoverningProfile(db, { tenantId: draftFx.tenantId, learnerId: draftFx.learnerId });
  assert.equal(onDraft.status, "none_on_file");
  if (onDraft.status === "none_on_file") {
    assert.deepEqual(onDraft.requiredAccommodations ?? [], [], "draft plan confirmations must not apply");
  }

  // Test 2: guardian hold (changes_requested) with a live confirmed row -> authority_withdrawn.
  await db
    .update(learnerAdaptiveProfiles)
    .set({ guardianReviewStatus: "changes_requested" })
    .where(eq(learnerAdaptiveProfiles.id, fx.profileRevisionId!));
  const onHold = await lookupGoverningProfile(db, { tenantId: fx.tenantId, learnerId: fx.learnerId });
  assert.equal(onHold.status, "authority_withdrawn");
  if (onHold.status === "authority_withdrawn") {
    assert.equal(onHold.reason, "guardian_changes_requested");
  }
});

test("DV2-2-3 (learning-svc readers): buildGenerationLearnerContext & projectSubjectOversight include confirmed supports for none_on_file", () => {
  const noneOnFileLookup = {
    status: "none_on_file" as const,
    requiredAccommodations: ["read_aloud"],
    requiredAccommodationSources: [{ accommodation: "read_aloud", authority: "iep" as const }],
    confirmedSupports: ["read_aloud"],
  };

  // Reader 1: generation-learner-context.ts
  const ctx = buildGenerationLearnerContext({
    lookup: noneOnFileLookup,
    accessPlan: {
      presentationMode: "standard",
      choiceCount: 4,
      audioSupport: true,
      visualScaffolding: false,
      responseModes: ["tap"],
      pacing: "standard",
      readingLoad: "standard",
      breakFrequency: "standard",
    } as any,
    activeAccommodations: ["read_aloud"],
    interestTheme: null,
    iep: { state: "none" } as any,
    lesson: { subject: "math", skillCode: "4.NF.A.1", standardCodes: [] },
  });
  assert.deepEqual(ctx.accommodations.required, ["read_aloud"]);
  assert.deepEqual(ctx.accommodations.requiredByIep, ["read_aloud"]);

  // Reader 2: adult-oversight.ts
  const oversight = projectSubjectOversight({
    learnerId: randomUUID(),
    tutorSlug: "nova",
    subject: "math",
    audience: "family",
    caller: { relationship: "guardian", role: "PARENT" },
    now: new Date(),
    profile: noneOnFileLookup,
    latestSession: null,
    latestPlan: null,
    decision: null,
    barriers: [],
    domain: {
      target: null,
      ledger: [],
      independent: [],
      supported: [],
      bridges: [],
      sessions: [],
      explanations: [],
      nextChecks: [],
      estimate: { confidenceTier: "none" },
      summary: { lastEvidenceAt: null, evidenceClass: "none" },
    },
    recap: [],
    pin: null,
  } as any);
  assert.ok(
    oversight.supports.data?.items.some((item) => item.key === "read_aloud"),
    "adult-oversight must surface confirmed IEP supports for none_on_file learners",
  );
});
