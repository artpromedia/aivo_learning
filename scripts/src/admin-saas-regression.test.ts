import test from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";
import Fastify from "../../services/admin-svc/node_modules/fastify/fastify.js";
import { eq } from "../../imported-packages/db/node_modules/drizzle-orm/index.js";
import { createDb, users, sessions, supportTickets, installPlatformAuthority } from "../../imported-packages/db/src/index.ts";
import { signJWT, verifyJWT } from "../../imported-packages/security/src/index.ts";
import { invoiceOutcome, actualPaidAt } from "../../services/billing-svc/src/domain/invoice-outcome.ts";
import { supportResolution } from "../../services/admin-svc/src/lib/support-resolution.ts";
import { registerSupportRoutes } from "../../services/admin-svc/src/routes/support.ts";
import { adaptBillingAccount, adaptJobDto } from "../../artifacts/platform-admin/src/lib/platform-api/row-adapters.ts";
import { platformRuntime, serviceDatabaseUrl } from "../platform-runtime.mjs";

Object.assign(process.env, platformRuntime());

test("invoice finalization and unpaid events never count as settlement", () => {
  assert.equal(invoiceOutcome("invoice.finalized", { status: "open", paid: false }), "finalized");
  assert.equal(invoiceOutcome("invoice.paid", { status: "open", paid: false }), "finalized");
  assert.equal(invoiceOutcome("invoice.payment_succeeded", { status: "paid", paid: true }), "paid");
  assert.equal(invoiceOutcome("invoice.payment_failed", { status: "paid", paid: true }), "finalized");
  assert.equal(actualPaidAt({}), null);
  assert.equal(actualPaidAt({ status_transitions: { paid_at: 1000 } })?.toISOString(), "1970-01-01T00:16:40.000Z");
});
test("support patches validate resulting state and clear reopened resolutions", () => {
  assert.throws(() => supportResolution({ status: "resolved", resolution: "Fixed" }, { resolution: " " }));
  assert.throws(() => supportResolution({ status: "closed", resolution: null }, {}));
  assert.equal(supportResolution({ status: "resolved", resolution: "Fixed" }, { status: "open" }), null);
  assert.equal(supportResolution({ status: "open", resolution: null }, { status: "closed", resolution: " Fixed " }), "Fixed");
});
test("real billing/jobs DTOs preserve missingness and scheduler identity", () => {
  const account = adaptBillingAccount({ tenantId: crypto.randomUUID(), name: "Test", plan: "pro", status: "active" });
  assert.equal(account.mrr, null);
  assert.equal(account.seats, null);
  const job = adaptJobDto({ jobName: "privacy-due", periodMs: 60000, freshness: { status: "never_run" } });
  assert.equal(job.id, "privacy-due");
  assert.equal(job.status, "never_run");
});
test("canonical DB revocations and support PATCH are enforced; fixtures roll back", async () => {
  const db = createDb(serviceDatabaseUrl(process.env.DATABASE_URL));
  const rollback = new Error("ROLLBACK_TEST_FIXTURES");
  try {
    await db.transaction(async tx => {
      installPlatformAuthority(tx as any);
      const [user] = await tx.insert(users).values({ name: "Regression operator", role: "PLATFORM_ADMIN" }).returning();
      const [session] = await tx.insert(sessions).values({
        userId: user.id, refreshToken: crypto.randomUUID(), expiresAt: new Date(Date.now() + 60000),
      }).returning();
      const token = await signJWT({ sub: user.id, role: user.role, tenantId: null, sid: session.id });
      assert.equal((await verifyJWT<any>(token)).sub, user.id);
      const app = Fastify();
      registerSupportRoutes(app as any, tx);
      const [ticket] = await tx.insert(supportTickets).values({
        subject: "Regression case", status: "resolved", resolution: "Fixed",
      }).returning();
      let response = await app.inject({
        method: "PATCH", url: `/api/admin-svc/support/tickets/${ticket.id}`,
        headers: { authorization: `Bearer ${token}` }, payload: { resolution: " " },
      });
      assert.equal(response.statusCode, 400);
      response = await app.inject({
        method: "PATCH", url: `/api/admin-svc/support/tickets/${ticket.id}`,
        headers: { authorization: `Bearer ${token}` }, payload: { status: "open" },
      });
      assert.equal(response.statusCode, 200, response.body);
      assert.equal(response.json().ticket.resolution, null);
      await app.close();
      await tx.update(users).set({ role: "SUPPORT" }).where(eq(users.id, user.id));
      await assert.rejects(() => verifyJWT(token), /revoked/);
      await tx.update(users).set({ role: "PLATFORM_ADMIN", deactivatedAt: new Date() }).where(eq(users.id, user.id));
      await assert.rejects(() => verifyJWT(token), /revoked/);
      await tx.update(users).set({ deactivatedAt: null }).where(eq(users.id, user.id));
      await tx.delete(sessions).where(eq(sessions.id, session.id));
      await assert.rejects(() => verifyJWT(token), /revoked/);
      throw rollback;
    });
  } catch (error) {
    if (error !== rollback) throw error;
  } finally {
    await (db as any).$client.end({ timeout: 2 });
  }
});
