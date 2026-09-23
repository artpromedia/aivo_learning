/**
 * Parent "Request custom report" — POST /api/family/learners/:learnerId/reports/request.
 *
 * The button previously posted to reports-svc, whose scope resolver gives
 * non-admin roles NO reporting scope (403) and whose catalog has no "custom"
 * definition (404) — every parent click ended in "Something went wrong".
 * This route is the fix: a parent-owned request that opens a support ticket
 * in the platform-admin case console (the queue the team actually works).
 *
 *   1. Owner parent → 201 {requested, ticketId} and a real support_tickets row.
 *   2. Repeat click within a day → same ticket back (deduped), no second row.
 *   3. A different parent (not on the learner) → 403, no ticket.
 *
 * Skips when DATABASE_URL is not set — matches the sibling suites.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { dbSuiteSkip } from "./helpers/db-gate.js";

const SKIP = dbSuiteSkip();

async function bootstrap() {
  const Fastify = (await import("fastify")).default;
  const { createDb } = await import("@aivo/db");
  const { initKeys } = await import("@aivo/security");
  const { registerReportsRecsRoutes } = await import("../src/routes/reports-recs.js");
  await initKeys();
  const db = createDb(process.env.DATABASE_URL!);
  const app = Fastify({ logger: false });
  (app as any).db = db;
  await registerReportsRecsRoutes(app);
  await app.ready();
  return { app, db };
}

async function tokenFor(claims: Record<string, unknown>) {
  const { signJWT } = await import("@aivo/security");
  return signJWT(claims, "5m");
}

test("parent → request custom report: opens one support ticket, dedupes repeats, blocks non-owners", { skip: SKIP }, async () => {
  const { app, db } = await bootstrap();
  const { eq } = await import("drizzle-orm");
  const { tenants, users, learners, supportTickets } = await import("@aivo/db");
  const stamp = Date.now();

  const [t] = await db
    .insert(tenants)
    .values({ name: `report-req-${stamp}`, type: "B2C_FAMILY" } as any)
    .returning();
  const [parent] = await db
    .insert(users)
    .values({ tenantId: t.id, name: "Ofem Parent", role: "PARENT", email: `report-req-parent-${stamp}@test.local` } as any)
    .returning();
  const [otherParent] = await db
    .insert(users)
    .values({ tenantId: t.id, name: "Other Parent", role: "PARENT", email: `report-req-other-${stamp}@test.local` } as any)
    .returning();
  const [learnerUser] = await db
    .insert(users)
    .values({ tenantId: t.id, name: "Johnson", role: "LEARNER", email: `report-req-learner-${stamp}@test.local` } as any)
    .returning();
  const [learner] = await db
    .insert(learners)
    .values({ tenantId: t.id, userId: learnerUser.id, parentId: parent.id, name: "Johnson" } as any)
    .returning();

  try {
    const parentToken = await tokenFor({ sub: parent.id, role: "PARENT", tenantId: t.id, email: parent.email });
    const otherToken = await tokenFor({ sub: otherParent.id, role: "PARENT", tenantId: t.id, email: otherParent.email });

    // 1. The owner's request creates a real ticket.
    const res = await app.inject({
      method: "POST",
      url: `/api/family/learners/${learner.id}/reports/request`,
      headers: { authorization: `Bearer ${parentToken}` },
      payload: { type: "custom", note: "For the IEP review on Friday" },
    });
    assert.equal(res.statusCode, 201, res.body);
    const body = res.json() as any;
    assert.equal(body.requested, true);
    assert.ok(body.ticketId, "returns the ticket id");

    const rows = await db.select().from(supportTickets).where(eq(supportTickets.userId, parent.id));
    assert.equal(rows.length, 1, "exactly one ticket row");
    assert.equal(rows[0].id, body.ticketId);
    assert.equal(rows[0].status, "open");
    assert.match(rows[0].subject, /Johnson/);
    assert.match(rows[0].body, new RegExp(learner.id));
    assert.match(rows[0].body, /type:custom/);
    assert.match(rows[0].body, /IEP review on Friday/);

    // 2. A repeat click reuses the open ticket instead of stacking a duplicate.
    const again = await app.inject({
      method: "POST",
      url: `/api/family/learners/${learner.id}/reports/request`,
      headers: { authorization: `Bearer ${parentToken}` },
      payload: { type: "custom" },
    });
    assert.equal(again.statusCode, 201, again.body);
    const againBody = again.json() as any;
    assert.equal(againBody.ticketId, body.ticketId, "same ticket returned");
    assert.equal(againBody.deduped, true);
    const rowsAfter = await db.select({ id: supportTickets.id }).from(supportTickets).where(eq(supportTickets.userId, parent.id));
    assert.equal(rowsAfter.length, 1, "still exactly one ticket row");

    // 3. A parent who does not own the learner is refused, with no ticket.
    const denied = await app.inject({
      method: "POST",
      url: `/api/family/learners/${learner.id}/reports/request`,
      headers: { authorization: `Bearer ${otherToken}` },
      payload: { type: "custom" },
    });
    assert.equal(denied.statusCode, 403, denied.body);
    const otherRows = await db.select({ id: supportTickets.id }).from(supportTickets).where(eq(supportTickets.userId, otherParent.id));
    assert.equal(otherRows.length, 0, "no ticket for the refused caller");
  } finally {
    await db.delete(supportTickets).where(eq(supportTickets.tenantId, t.id));
    await db.delete(learners).where(eq(learners.tenantId, t.id));
    await db.delete(users).where(eq(users.tenantId, t.id));
    await db.delete(tenants).where(eq(tenants.id, t.id));
    await app.close();
    try {
      await (db as any).$client?.end?.({ timeout: 2 });
    } catch {
      /* ignore */
    }
  }
});
