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
import { governedPlanningInputs } from "../src/services/governed-planning-inputs.js";
import { currentReserveProfileRevision, reserveProfileRevision } from "../src/services/lesson-reserve.js";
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

  // Condition 3: call lookupGoverningProfile under non-superuser `app_runtime` role
  // WITHOUT pre-setting app.tenant_id — helper MUST set tenant context itself!
  const underRls = await db.transaction(async (tx) => {
    await tx.execute(sql`SET LOCAL ROLE app_runtime`);
    const own = await lookupGoverningProfile(tx, { tenantId: fx.tenantId, learnerId: fx.learnerId });
    const wrongTenant = await readConfirmedAccommodationSupports(tx, { tenantId: fx.otherTenantId, learnerId: fx.learnerId });
    const noTenant = await readConfirmedAccommodationSupports(tx, { tenantId: "", learnerId: fx.learnerId });
    return { own, wrongTenant, noTenant };
  });

  assert.equal(underRls.own.status, "approved");
  assert.deepEqual(underRls.own.requiredAccommodations, ["extended_time", "high_contrast", "read_aloud"]);
  assert.ok(!underRls.own.requiredAccommodations.includes("chunking"), "declined confirmation must not apply");
  assert.deepEqual(underRls.wrongTenant, [], "wrong tenant must see 0 confirmed rows under RLS");
  assert.deepEqual(underRls.noTenant, [], "no-tenant read must return 0 rows");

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

  // Verify pre-confirmation ready row does NOT match current reserve key.
  const matchingPre = await db.transaction(async (tx) => {
    await tx.execute(sql.raw(`SET LOCAL app.tenant_id = '${fx.tenantId}'`));
    return tx
      .select({ id: lessonReserveItems.id })
      .from(lessonReserveItems)
      .where(
        and(
          eq(lessonReserveItems.tenantId, fx.tenantId),
          eq(lessonReserveItems.learnerId, fx.learnerId),
          eq(lessonReserveItems.state, "ready"),
          eq(lessonReserveItems.profileRevision, revAfterConfirm),
        ),
      );
  });
  assert.equal(matchingPre.length, 0, "ready row built before confirmation must not match after confirmation");

  // Stock a ready row WITH the confirmation, then end the plan -> key reverts and row no longer matches!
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
