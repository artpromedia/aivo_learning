/**
 * Family visibility: one effective version and released notices only
 * (acceptance rows IEP-01, IEP-02, IEP-09 family half).
 *
 * Before the fix the family overview chose the newest plan with an active
 * pointer while the parent-package export chose the newest plan CREATED, so
 * a second draft plan head produced a download with no goals or supports
 * beside a correct overview. Both selected notices by learner alone, so
 * draft notice metadata reached the family and ten newer drafts pushed an
 * issued notice out of the overview's limit.
 *
 * Fixture shortcut: versions are activated by stamping the same columns
 * `lib/activation.ts#commitVersionActivation` writes (version state +
 * activatedAt, plan pointer + lifecycle). The activation gate itself is
 * covered by activation-authority.test.ts; this file is about the readers.
 */
process.env.NODE_ENV = "test";

import { beforeAll, describe, expect, it } from "vitest";
import { and, eq } from "drizzle-orm";
import { spedAccommodations, spedIepPlans, spedIepVersions, spedNotices, type Database } from "@aivo/db";
import { createDraftPlanAndVersion, createDraftVersion, seedIdentity, setupTestStack, type SeededIdentity, type TestStack } from "./helpers.js";

let stack: TestStack | null = null;
let skipReason = "";

beforeAll(async () => {
  stack = await setupTestStack();
  if (!stack) skipReason = "AIVO_TEST_DATABASE_URL not set (no reachable Postgres)";
}, 120_000);

const day = (offsetDays: number) => new Date(Date.now() + offsetDays * 86_400_000).toISOString().slice(0, 10);

async function activate(db: Database, planId: string, versionId: string, opts: { effectiveStart?: string; effectiveEnd?: string; activatedAt?: Date } = {}) {
  const activatedAt = opts.activatedAt ?? new Date();
  await db
    .update(spedIepVersions)
    .set({ state: "superseded", supersededAt: activatedAt })
    .where(and(eq(spedIepVersions.planId, planId), eq(spedIepVersions.state, "active")));
  await db
    .update(spedIepVersions)
    .set({ state: "active", activatedAt, effectiveStart: opts.effectiveStart ?? day(-30), effectiveEnd: opts.effectiveEnd ?? day(300), supersededAt: null })
    .where(eq(spedIepVersions.id, versionId));
  await db.update(spedIepPlans).set({ activeVersionId: versionId, lifecycleState: "active" }).where(eq(spedIepPlans.id, planId));
}

async function addGoalAndAccommodation(s: TestStack, identity: SeededIdentity, planId: string, versionId: string, label: string) {
  const goalRes = await s.app.inject({
    method: "POST",
    url: `/api/iep/versions/${versionId}/goals`,
    headers: { authorization: `Bearer ${identity.caseManager.token}` },
    payload: { statement: `${label}: compares fractions with like denominators.`, domain: "math", baselineStatement: "2/5 correct", targetStatement: "4/5 correct" },
  });
  expect(goalRes.statusCode, goalRes.body).toBe(201);
  const [accommodation] = await s.db
    .insert(spedAccommodations)
    .values({
      tenantId: identity.tenantId,
      districtId: identity.tenantId,
      schoolId: identity.schoolId,
      learnerId: identity.learnerId,
      planId,
      versionId,
      name: `${label}: reduced motion`,
      description: "Screens without animation during instruction and assessment.",
    })
    .returning();
  return { goalId: goalRes.json().id as string, accommodationId: accommodation!.id };
}

async function insertNotice(db: Database, identity: SeededIdentity, over: Partial<typeof spedNotices.$inferInsert> = {}) {
  const [row] = await db
    .insert(spedNotices)
    .values({
      tenantId: identity.tenantId,
      districtId: identity.tenantId,
      schoolId: identity.schoolId,
      learnerId: identity.learnerId,
      noticeType: "prior_written_notice",
      deliveryState: "draft",
      ...over,
    })
    .returning();
  return row!.id;
}

async function familyReads(s: TestStack, identity: SeededIdentity) {
  const headers = { authorization: `Bearer ${identity.guardian.token}` };
  const overview = await s.app.inject({ method: "GET", url: `/api/iep/family/${identity.learnerId}/overview`, headers });
  const pkg = await s.app.inject({ method: "GET", url: `/api/iep/learners/${identity.learnerId}/export/parent-package`, headers });
  expect(overview.statusCode, overview.body).toBe(200);
  expect(pkg.statusCode, pkg.body).toBe(200);
  return { overview: overview.json(), pkg: pkg.json() };
}

describe("family effective version (IEP-01, IEP-09)", () => {
  it("overview and parent package select the same V1 when a newer draft plan head exists", async (ctx) => {
    if (!stack) return ctx.skip(skipReason);
    const s = stack;
    const identity = await seedIdentity(s.db);
    const { planId, versionId: v1 } = await createDraftPlanAndVersion(s.app, identity.caseManager.token, identity.learnerId);
    const { goalId, accommodationId } = await addGoalAndAccommodation(s, identity, planId, v1, "V1");
    await activate(s.db, planId, v1);

    // A second plan head, created later, still in draft.
    const draftHead = await createDraftPlanAndVersion(s.app, identity.caseManager.token, identity.learnerId);
    await addGoalAndAccommodation(s, identity, draftHead.planId, draftHead.versionId, "DRAFT");

    const { overview, pkg } = await familyReads(s, identity);
    expect(overview.version?.id).toBe(v1);
    expect(pkg.activeVersion?.id).toBe(v1);
    expect(overview.planStatus).toBe("in_force");
    expect(pkg.planStatus).toBe("in_force");
    expect(pkg.plan.id).toBe(planId);
    expect(overview.goals.map((g: { id: string }) => g.id)).toEqual([goalId]);
    expect(pkg.goals.map((g: { id: string }) => g.id)).toEqual([goalId]);
    expect(pkg.accommodations.map((a: { id: string }) => a.id)).toEqual([accommodationId]);
    // Same progress fields in both projections.
    expect(Object.keys(pkg.goals[0]).sort()).toEqual(Object.keys(overview.goals[0]).sort());
  });

  it("an activated V2 with a later start keeps V1 in force for the family and lists V2 as scheduled", async (ctx) => {
    if (!stack) return ctx.skip(skipReason);
    const s = stack;
    const identity = await seedIdentity(s.db);
    const { planId, versionId: v1 } = await createDraftPlanAndVersion(s.app, identity.caseManager.token, identity.learnerId);
    const v1Content = await addGoalAndAccommodation(s, identity, planId, v1, "V1");
    await activate(s.db, planId, v1, { activatedAt: new Date(Date.now() - 86_400_000) });

    const v2 = await createDraftVersion(s.app, identity.caseManager.token, planId);
    await addGoalAndAccommodation(s, identity, planId, v2, "V2");
    await activate(s.db, planId, v2, { effectiveStart: day(10), effectiveEnd: day(375) });

    const { overview, pkg } = await familyReads(s, identity);
    expect(overview.version?.id).toBe(v1);
    expect(pkg.activeVersion?.id).toBe(v1);
    expect(overview.scheduledVersion?.id).toBe(v2);
    expect(pkg.scheduledVersion?.id).toBe(v2);
    expect(pkg.accommodations.map((a: { id: string }) => a.id)).toEqual([v1Content.accommodationId]);
  });

  it("an empty history is a 404, not a fabricated plan", async (ctx) => {
    if (!stack) return ctx.skip(skipReason);
    const identity = await seedIdentity(stack.db, { bootstrap: false });
    const res = await stack.app.inject({ method: "GET", url: `/api/iep/family/${identity.learnerId}/overview`, headers: { authorization: `Bearer ${identity.guardian.token}` } });
    expect(res.statusCode).toBe(404);
  });
});

describe("family notice release (IEP-02)", () => {
  it("returns only issued notices, even behind more than ten newer drafts, in overview and parent package", async (ctx) => {
    if (!stack) return ctx.skip(skipReason);
    const s = stack;
    const identity = await seedIdentity(s.db);
    const { planId, versionId } = await createDraftPlanAndVersion(s.app, identity.caseManager.token, identity.learnerId);
    await activate(s.db, planId, versionId);

    const issuedAt = new Date(Date.now() - 3_600_000);
    const issuedId = await insertNotice(s.db, identity, { planId, deliveryState: "issued", issuedAt, createdAt: new Date(Date.now() - 7_200_000) });
    const failedId = await insertNotice(s.db, identity, { planId, noticeType: "meeting_notice", deliveryState: "delivery_failed", issuedAt, createdAt: new Date(Date.now() - 7_100_000) });
    const draftIds: string[] = [];
    for (let i = 0; i < 12; i++) draftIds.push(await insertNotice(s.db, identity, { planId }));
    // A malformed row (non-draft state, never stamped issued) stays hidden too.
    const unstampedId = await insertNotice(s.db, identity, { planId, deliveryState: "delivered", issuedAt: null });

    const { overview, pkg } = await familyReads(s, identity);
    for (const list of [overview.notices, pkg.notices] as { id: string; deliveryState: string }[][]) {
      const ids = list.map((n) => n.id);
      expect(ids).toContain(issuedId);
      expect(ids).toContain(failedId);
      for (const d of draftIds) expect(ids).not.toContain(d);
      expect(ids).not.toContain(unstampedId);
      expect(list.every((n) => n.deliveryState !== "draft")).toBe(true);
    }

    // Staff still see every notice, drafts included.
    const staff = await s.app.inject({ method: "GET", url: `/api/iep/learners/${identity.learnerId}/notices`, headers: { authorization: `Bearer ${identity.caseManager.token}` } });
    expect(staff.statusCode, staff.body).toBe(200);
    expect(staff.json().map((n: { id: string }) => n.id)).toEqual(expect.arrayContaining([issuedId, ...draftIds]));
  });
});

describe("cross-family, cross-tenant isolation (IEP-07, IEP-08)", () => {
  it("two families in two districts each see only their own child's plan and notices", async (ctx) => {
    if (!stack) return ctx.skip(skipReason);
    const s = stack;
    const a = await seedIdentity(s.db);
    const b = await seedIdentity(s.db);
    const planA = await createDraftPlanAndVersion(s.app, a.caseManager.token, a.learnerId);
    const planB = await createDraftPlanAndVersion(s.app, b.caseManager.token, b.learnerId);
    await activate(s.db, planA.planId, planA.versionId);
    await activate(s.db, planB.planId, planB.versionId);
    const noticeA = await insertNotice(s.db, a, { planId: planA.planId, deliveryState: "issued", issuedAt: new Date() });
    const noticeB = await insertNotice(s.db, b, { planId: planB.planId, deliveryState: "issued", issuedAt: new Date() });

    const readsA = await familyReads(s, a);
    const readsB = await familyReads(s, b);
    expect(readsA.overview.version.id).toBe(planA.versionId);
    expect(readsB.overview.version.id).toBe(planB.versionId);
    expect(readsA.pkg.notices.map((n: { id: string }) => n.id)).toEqual([noticeA]);
    expect(readsB.pkg.notices.map((n: { id: string }) => n.id)).toEqual([noticeB]);

    // Family B's token on family A's child: denied on both family routes.
    for (const url of [`/api/iep/family/${a.learnerId}/overview`, `/api/iep/learners/${a.learnerId}/export/parent-package`]) {
      const res = await s.app.inject({ method: "GET", url, headers: { authorization: `Bearer ${b.guardian.token}` } });
      expect(res.statusCode).toBe(403);
    }
  });
});
