/**
 * DV2-2 Condition 7 (D8 parent notice):
 *   - Confirming an IEP/504 accommodation on an in-force plan notifies the
 *     parent once (`parent_notifications.type = 'iep_accommodation_applied'`),
 *     never on repeat confirmation.
 *   - Never notifies for a parent's own item (`source = 'parent'`).
 *   - Confirming on a draft plan does not notify until activation, when
 *     activation notifies once for newly applied confirmed supports.
 */
import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { eq } from "drizzle-orm";
import {
  learners,
  parentNotifications,
  spedAccommodations,
  spedIepPlans,
  spedIepVersions,
  spedImplementationResponsibilities,
  spedTeamMemberships,
  users,
} from "@aivo/db";
import { commitVersionActivation } from "../../lib/activation.js";
import { notifyParentAccommodationsAppliedOnActivation } from "../../lib/accommodation-notifications.js";
import { seedIdentity, setupTestStack, type TestStack } from "./helpers.js";

describe("DV2-2 Condition 7: D8 parent notifications on confirmed IEP/504 accommodations", () => {
  let stack: TestStack | null = null;

  beforeAll(async () => {
    stack = await setupTestStack();
  });

  afterAll(async () => {
    await stack?.app.close();
    stack = null;
  });

  async function seedPlan(s: TestStack, opts: { active: boolean }) {
    const { db } = s;
    const identity = await seedIdentity(db);
    const districtId = identity.districtId ?? identity.tenantId;
    const schoolId = identity.schoolId ?? randomUUID();
    const learnerUserId = randomUUID();
    const learnerId = randomUUID();
    const planId = randomUUID();
    const versionId = randomUUID();

    await db.insert(users).values({
      id: learnerUserId,
      tenantId: identity.tenantId,
      email: `dv22-learner-${learnerId.slice(0, 8)}@test.aivo.local`,
      passwordHash: "not-a-login-hash",
      name: "DV2-2 Child",
      role: "LEARNER",
    });

    await db.insert(learners).values({
      id: learnerId,
      tenantId: identity.tenantId,
      userId: learnerUserId,
      parentId: identity.guardian.id,
      name: "DV2-2 Child",
      gradeLevel: "4",
    });

    const yesterday = new Date(Date.now() - 86_400_000).toISOString().slice(0, 10);
    const nextYear = new Date(Date.now() + 365 * 86_400_000).toISOString().slice(0, 10);

    await db.insert(spedIepPlans).values({
      id: planId,
      tenantId: identity.tenantId,
      districtId,
      schoolId,
      learnerId,
      planType: "iep",
      lifecycleState: opts.active ? "active" : "draft",
      createdBy: identity.caseManager.id,
      updatedBy: identity.caseManager.id,
    });

    await db.insert(spedIepVersions).values({
      id: versionId,
      tenantId: identity.tenantId,
      districtId,
      schoolId,
      learnerId,
      planId,
      versionNumber: 1,
      state: opts.active ? "active" : "draft",
      reason: "initial",
      effectiveStart: yesterday,
      effectiveEnd: nextYear,
      activatedAt: opts.active ? new Date() : null,
      contentHash: `hash-${versionId.slice(0, 8)}`,
      createdBy: identity.caseManager.id,
      updatedBy: identity.caseManager.id,
    });

    if (opts.active) {
      await db.update(spedIepPlans).set({ activeVersionId: versionId }).where(eq(spedIepPlans.id, planId));
    }

    const [accomRow] = await db
      .insert(spedAccommodations)
      .values({
        tenantId: identity.tenantId,
        districtId,
        schoolId,
        learnerId,
        planId,
        versionId,
        name: "Read aloud for math and reading",
        description: "Provide text-to-speech read aloud on all passages and items",
        contexts: ["instruction", "assessment"],
        settings: ["classroom"],
        createdBy: identity.caseManager.id,
        updatedBy: identity.caseManager.id,
      })
      .returning({ id: spedAccommodations.id });

    await db.insert(spedImplementationResponsibilities).values({
      tenantId: identity.tenantId,
      districtId,
      schoolId,
      learnerId,
      planId,
      versionId,
      personId: identity.caseManager.id,
      staffRole: "case_manager",
      subjectKind: "accommodation",
      subjectId: accomRow!.id,
      subjectSummary: "Read aloud for math and reading",
      createdBy: identity.caseManager.id,
      updatedBy: identity.caseManager.id,
    });

    await db.insert(spedTeamMemberships).values({
      tenantId: identity.tenantId,
      districtId,
      schoolId,
      learnerId,
      planId,
      personId: identity.caseManager.id,
      role: "case_manager",
      relationshipBasis: "assigned_case_manager",
      state: "active",
      createdBy: identity.caseManager.id,
      updatedBy: identity.caseManager.id,
    });

    return {
      identity,
      learnerId,
      planId,
      versionId,
      yesterday,
      nextYear,
      cmHeaders: { authorization: `Bearer ${identity.caseManager.token}` },
      parentHeaders: { authorization: `Bearer ${identity.guardian.token}` },
    };
  }

  it("notifies parent once when confirming on an in-force plan, not on repeat, and never for a parent's own item", async (ctx) => {
    if (!stack) return ctx.skip("No test Postgres configured");
    const { app, db } = stack;
    const fx = await seedPlan(stack, { active: true });

    // 1. First confirmation on an in-force plan => 1 parent notification.
    const first = await app.inject({
      method: "PUT",
      url: `/api/iep/learners/${fx.learnerId}/accommodation-confirmations`,
      headers: fx.cmHeaders,
      payload: {
        source: "iep",
        planId: fx.planId,
        accommodationText: "Read aloud for math and reading",
        supportToken: "read_aloud",
        decision: "confirmed",
      },
    });
    expect(first.statusCode, first.body).toBe(200);

    const afterFirst = await db
      .select()
      .from(parentNotifications)
      .where(eq(parentNotifications.learnerId, fx.learnerId));
    expect(afterFirst).toHaveLength(1);
    expect(afterFirst[0]!.parentId).toBe(fx.identity.guardian.id);
    expect(afterFirst[0]!.type).toBe("iep_accommodation_applied");

    // 2. Repeat confirmation of the same already-confirmed item => still 1 notification.
    const repeat = await app.inject({
      method: "PUT",
      url: `/api/iep/learners/${fx.learnerId}/accommodation-confirmations`,
      headers: fx.cmHeaders,
      payload: {
        source: "iep",
        planId: fx.planId,
        accommodationText: "Read aloud for math and reading",
        supportToken: "read_aloud",
        decision: "confirmed",
      },
    });
    expect(repeat.statusCode, repeat.body).toBe(200);

    const afterRepeat = await db
      .select()
      .from(parentNotifications)
      .where(eq(parentNotifications.learnerId, fx.learnerId));
    expect(afterRepeat).toHaveLength(1);

    // 3. Parent confirming their own item => never creates a notification.
    const parentOwn = await app.inject({
      method: "PUT",
      url: `/api/iep/learners/${fx.learnerId}/accommodation-confirmations`,
      headers: fx.parentHeaders,
      payload: {
        source: "parent",
        accommodationText: "High contrast display at home",
        supportToken: "high_contrast",
        decision: "confirmed",
      },
    });
    expect(parentOwn.statusCode, parentOwn.body).toBe(200);

    const afterParentOwn = await db
      .select()
      .from(parentNotifications)
      .where(eq(parentNotifications.learnerId, fx.learnerId));
    expect(afterParentOwn).toHaveLength(1);
  });

  it("does not notify when confirming on a draft plan, and notifies once when commitVersionActivation activates it", async (ctx) => {
    if (!stack) return ctx.skip("No test Postgres configured");
    const { app, db } = stack;
    const fx = await seedPlan(stack, { active: false });

    // Confirm on draft plan => 0 notifications.
    const onDraft = await app.inject({
      method: "PUT",
      url: `/api/iep/learners/${fx.learnerId}/accommodation-confirmations`,
      headers: fx.cmHeaders,
      payload: {
        source: "iep",
        planId: fx.planId,
        accommodationText: "Read aloud for math and reading",
        supportToken: "read_aloud",
        decision: "confirmed",
      },
    });
    expect(onDraft.statusCode, onDraft.body).toBe(200);

    const beforeActivation = await db
      .select()
      .from(parentNotifications)
      .where(eq(parentNotifications.learnerId, fx.learnerId));
    expect(beforeActivation).toHaveLength(0);

    // Activate via the REAL commitVersionActivation path in lib/activation.ts!
    const [planRow] = await db.select().from(spedIepPlans).where(eq(spedIepPlans.id, fx.planId));
    const [versionRow] = await db.select().from(spedIepVersions).where(eq(spedIepVersions.id, fx.versionId));
    const activationRes = await commitVersionActivation(db, {
      plan: planRow!,
      versionId: fx.versionId,
      expectedContentHash: versionRow!.contentHash,
      allowedPlanStates: ["draft", "active"],
      expectedActiveVersionId: null,
      signatures: "not_required",
      actorId: fx.identity.caseManager.id,
      reason: "dv2-2 real activation test",
    });
    expect(activationRes.ok).toBe(true);

    const afterActivation = await db
      .select()
      .from(parentNotifications)
      .where(eq(parentNotifications.learnerId, fx.learnerId));
    expect(afterActivation).toHaveLength(1);
    expect(afterActivation[0]!.type).toBe("iep_accommodation_applied");

    // Repeat with priorActiveVersionId carrying the same confirmed support => no duplicate notice.
    await db.transaction(async (tx) => {
      const notifiedAgain = await notifyParentAccommodationsAppliedOnActivation(tx, {
        tenantId: fx.identity.tenantId,
        learnerId: fx.learnerId,
        planId: fx.planId,
        planType: "iep",
        versionId: fx.versionId,
        priorActiveVersionId: fx.versionId,
        effectiveStart: fx.yesterday,
        effectiveEnd: fx.nextYear,
        now: new Date(),
      });
      expect(notifiedAgain).toBe(false);
    });
  });

  it("notifies parent with the scheduled start date when activating a version with a future effective_start (DV2-2-6)", async (ctx) => {
    if (!stack) return ctx.skip("No test Postgres configured");
    const { app, db } = stack;
    const fx = await seedPlan(stack, { active: false });

    const futureStart = new Date(Date.now() + 21 * 86_400_000).toISOString().slice(0, 10);
    await db.update(spedIepVersions).set({ effectiveStart: futureStart }).where(eq(spedIepVersions.id, fx.versionId));

    const onDraft = await app.inject({
      method: "PUT",
      url: `/api/iep/learners/${fx.learnerId}/accommodation-confirmations`,
      headers: fx.cmHeaders,
      payload: {
        source: "iep",
        planId: fx.planId,
        accommodationText: "Read aloud for math and reading",
        supportToken: "read_aloud",
        decision: "confirmed",
      },
    });
    expect(onDraft.statusCode, onDraft.body).toBe(200);

    const [planRow] = await db.select().from(spedIepPlans).where(eq(spedIepPlans.id, fx.planId));
    const [versionRow] = await db.select().from(spedIepVersions).where(eq(spedIepVersions.id, fx.versionId));
    const activationRes = await commitVersionActivation(db, {
      plan: planRow!,
      versionId: fx.versionId,
      expectedContentHash: versionRow!.contentHash,
      allowedPlanStates: ["draft", "active"],
      expectedActiveVersionId: null,
      signatures: "not_required",
      actorId: fx.identity.caseManager.id,
      reason: "dv2-2 future-dated activation test",
    });
    expect(activationRes.ok).toBe(true);

    const notices = await db
      .select()
      .from(parentNotifications)
      .where(eq(parentNotifications.learnerId, fx.learnerId));
    expect(notices).toHaveLength(1);
    expect(notices[0]!.type).toBe("iep_accommodation_applied");
    expect(notices[0]!.title).toContain(`starting ${futureStart}`);
    expect(notices[0]!.body).toContain(`starting ${futureStart}`);
  });
});
