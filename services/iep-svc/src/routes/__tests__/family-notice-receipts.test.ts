import { beforeAll, describe, expect, it } from "vitest";
import { eq } from "drizzle-orm";
import { learnerParents, spedConsents, spedNotices, spedSignatures, users } from "@aivo/db";
import { signJWT } from "@aivo/security";
import { seedIdentity, setupTestStack, type TestStack } from "./helpers.js";

let stack: TestStack | null;
beforeAll(async () => { stack = await setupTestStack(); }, 120_000);

describe("family notice receipts", () => {
  it("records each guardian's own receipt for each released notice, including before a plan is created", async (ctx) => {
    if (!stack) return ctx.skip("AIVO_TEST_DATABASE_URL is required");
    const { app, db } = stack;
    const family = await seedIdentity(db, { bootstrap: false });
    const other = await seedIdentity(db, { bootstrap: false });
    const { learnerId, tenantId, schoolId } = family;
    const [coParent] = await db.insert(users).values({
      tenantId, role: "PARENT", email: `guardian-${crypto.randomUUID()}@example.test`, name: "Co-parent",
    }).returning();
    const coToken = await signJWT({ sub: coParent!.id, role: "PARENT", tenantId }, "30m");
    const scope = { tenantId, districtId: tenantId, schoolId, learnerId };
    const kinds = ["procedural_safeguards", "prior_written_notice", "meeting_notice", "procedural_safeguards"] as const;
    const [rights, pwn, meeting, draft] = await db.insert(spedNotices).values(kinds.map((noticeType, i) => ({
      ...scope, noticeType, deliveryState: i === 3 ? "draft" : "issued", issuedAt: i === 3 ? null : new Date(),
    }))).returning();
    const [foreign] = await db.insert(spedNotices).values({
      ...scope, learnerId: other.learnerId, tenantId: other.tenantId, schoolId: other.schoolId, districtId: other.tenantId,
      noticeType: "procedural_safeguards", deliveryState: "issued", issuedAt: new Date(),
    }).returning();
    const headers = (token: string) => ({ authorization: `Bearer ${token}` });
    const record = (id: string, noticeType: string, token = family.guardian.token) =>
      app.inject({ method: "POST", url: `/api/iep/family/${learnerId}/notices/${id}/acknowledge`, headers: headers(token), payload: { noticeType } });
    const overview = (token: string) => app.inject({ method: "GET", url: `/api/iep/family/${learnerId}/overview`, headers: headers(token) });

    for (const token of [family.teacher.token, other.guardian.token, coToken]) {
      expect((await record(rights!.id, rights!.noticeType, token)).statusCode).toBe(403);
    }
    expect((await record(foreign!.id, foreign!.noticeType)).statusCode).toBe(404);
    expect((await record(draft!.id, draft!.noticeType)).statusCode).toBe(404);
    expect((await record(pwn!.id, rights!.noticeType)).statusCode).toBe(404);
    expect((await record(meeting!.id, meeting!.noticeType)).statusCode).toBe(400);
    const forbiddenDelivery = await app.inject({ method: "POST", url: `/api/iep/notices/${rights!.id}/deliver`,
      headers: headers(family.guardian.token), payload: { state: "acknowledged", method: "portal" } });
    expect(forbiddenDelivery.statusCode, forbiddenDelivery.body).toBe(403);

    const first = await record(rights!.id, rights!.noticeType);
    expect(first.statusCode, first.body).toBe(200);
    expect(first.json()).toEqual({ noticeId: rights!.id, noticeType: rights!.noticeType, acknowledgedAt: expect.any(String) });
    expect((await record(rights!.id, rights!.noticeType)).json()).toEqual(first.json());

    const familyOverview = await overview(family.guardian.token);
    expect(familyOverview.statusCode, familyOverview.body).toBe(200);
    expect(familyOverview.json()).toMatchObject({
      hasSchoolPlan: false, version: null, notices: expect.arrayContaining([
        expect.objectContaining({ id: rights!.id, acknowledgedByMeAt: first.json().acknowledgedAt, canAcknowledgeReceipt: true }),
        expect.objectContaining({ id: pwn!.id, acknowledgedByMeAt: null, canAcknowledgeReceipt: true }),
        expect.objectContaining({ id: meeting!.id, acknowledgedByMeAt: null, canAcknowledgeReceipt: false }),
      ]),
    });
    expect(familyOverview.json().notices).toHaveLength(3);
    await db.insert(learnerParents).values({ tenantId, learnerId, userId: coParent!.id, status: "ACCEPTED" });
    const coOverview = await overview(coToken);
    expect(coOverview.statusCode, coOverview.body).toBe(200);
    expect(coOverview.json().notices).toContainEqual(expect.objectContaining({ id: rights!.id, acknowledgedByMeAt: null, canAcknowledgeReceipt: true }));
    expect((await record(rights!.id, rights!.noticeType, coToken)).statusCode).toBe(200);
    expect((await record(pwn!.id, pwn!.noticeType)).statusCode).toBe(200);
    await db.update(learnerParents).set({ status: "REVOKED" }).where(eq(learnerParents.userId, coParent!.id));
    expect((await record(rights!.id, rights!.noticeType, coToken)).statusCode).toBe(403);
    const [after] = await db.select().from(spedNotices).where(eq(spedNotices.id, rights!.id));
    expect(after).toEqual(rights);
    expect(await db.select().from(spedConsents).where(eq(spedConsents.learnerId, learnerId))).toHaveLength(0);
    expect(await db.select().from(spedSignatures).where(eq(spedSignatures.learnerId, learnerId))).toHaveLength(0);
  }, 60_000);
});
