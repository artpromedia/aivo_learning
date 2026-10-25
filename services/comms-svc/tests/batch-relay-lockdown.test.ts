/**
 * B05 item 7 — /api/comms/email/batch gets the B04 relay rule, and
 * /api/comms/push no longer treats a tenantless district admin as in scope.
 *
 *   - anyone but the internal key, PLATFORM_ADMIN or DISTRICT_ADMIN → 403;
 *   - admins: templates only (no htmlBody/textBody/subject), known templates
 *     only, no secret-bearing templates;
 *   - DISTRICT_ADMIN: every recipient must be a user of the caller's own
 *     tenant, resolved server-side;
 *   - per-caller rate limit (429);
 *   - the internal key may still send raw bodies.
 * Real Postgres (users, outbox, rate_limits); skipped without DATABASE_URL.
 */
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";

process.env.POSTMARK_API_TOKEN ??= "test-postmark-token";
process.env.INTERNAL_SERVICE_TOKEN = "b05-batch-lockdown-internal-token";

const url = process.env.DATABASE_URL;
const SKIP = !url;
const RUN = crypto.randomBytes(4).toString("hex");
const INTERNAL = { "x-internal-key": "b05-batch-lockdown-internal-token" };

let db: any;
let app: any;
let tenantId = "";
let otherTenantId = "";
let inTenantEmail = "";
let otherTenantEmail = "";
let tenantlessUserId = "";
const userIds: string[] = [];

function addr(label: string) {
  return `batch-${label}-${RUN}@example.test`;
}

async function tokenFor(role: string, tenant: string | null = tenantId, sub = crypto.randomUUID()) {
  const { signJWT } = await import("@aivo/security");
  return signJWT({ sub, role, ...(tenant ? { tenantId: tenant } : {}) }, "5m");
}

function batch(headers: Record<string, string>, emails: unknown[]) {
  return app.inject({ method: "POST", url: "/api/comms/email/batch", headers, payload: { emails } });
}

async function outboxCount(like: string) {
  const { sql } = await import("drizzle-orm");
  const r = await db.execute(sql`SELECT count(*)::int AS n FROM email_outbox WHERE to_email LIKE ${like}`);
  return (r.rows ?? r)[0].n as number;
}

before(async () => {
  if (SKIP) return;
  const { createDb, tenants, users } = await import("@aivo/db");
  db = createDb(url!);
  const [t1] = await db.insert(tenants).values({ name: `B05 batch ${RUN}`, type: "B2C_FAMILY" } as any).returning();
  const [t2] = await db.insert(tenants).values({ name: `B05 batch other ${RUN}`, type: "B2C_FAMILY" } as any).returning();
  tenantId = t1.id;
  otherTenantId = t2.id;
  inTenantEmail = addr("member");
  otherTenantEmail = addr("outsider");
  const inserted = await db
    .insert(users)
    .values([
      { tenantId, name: "Member", role: "PARENT", email: inTenantEmail.toUpperCase() },
      { tenantId: otherTenantId, name: "Outsider", role: "PARENT", email: otherTenantEmail },
      { tenantId: null, name: "Tenantless", role: "PARENT", email: addr("tenantless") },
    ] as any)
    .returning();
  userIds.push(...inserted.map((u: any) => u.id));
  tenantlessUserId = inserted[2].id;
  const { setEmailOutboxDb } = await import("../src/lib/postmark.js");
  setEmailOutboxDb(db);
  const Fastify = (await import("fastify")).default;
  const { registerNotificationRoutes } = await import("../src/routes/notifications.js");
  app = Fastify({ logger: false });
  registerNotificationRoutes(app, db);
  await app.ready();
});

after(async () => {
  if (SKIP) return;
  await app.close();
  const { setEmailOutboxDb } = await import("../src/lib/postmark.js");
  setEmailOutboxDb(null);
  const { sql } = await import("drizzle-orm");
  await db.execute(sql`DELETE FROM email_outbox WHERE lower(to_email) LIKE ${`batch-%-${RUN}@example.test`}`);
  await db.execute(sql`DELETE FROM users WHERE id = ANY(${`{${userIds.join(",")}}`}::uuid[])`);
  await db.execute(sql`DELETE FROM tenants WHERE id = ANY(${`{${tenantId},${otherTenantId}}`}::uuid[])`);
  await (db as any).$client?.end?.();
});

async function park() {
  const { sql } = await import("drizzle-orm");
  await db.execute(sql`UPDATE email_outbox SET next_retry_at = '2999-01-01T00:00:00Z' WHERE lower(to_email) LIKE ${`batch-%-${RUN}@example.test`} AND status = 'pending'`);
}

test("no credentials, invalid token and non-admin roles get 403", { skip: SKIP }, async () => {
  const emails = [{ to: addr("x"), template: "welcome", data: {} }];
  assert.equal((await batch({}, emails)).statusCode, 403);
  assert.equal((await batch({ authorization: "Bearer not-a-jwt" }, emails)).statusCode, 403);
  for (const role of ["PARENT", "TEACHER", "SCHOOL_ADMIN", "LEARNER"]) {
    const res = await batch({ authorization: `Bearer ${await tokenFor(role)}` }, emails);
    assert.equal(res.statusCode, 403, role);
    assert.deepEqual(res.json(), { error: "forbidden" });
  }
  assert.equal(await outboxCount(`batch-x-${RUN}%`), 0);
});

test("admins are templates-only, known templates only, no secret-bearing templates", { skip: SKIP }, async () => {
  for (const role of ["PLATFORM_ADMIN", "DISTRICT_ADMIN"]) {
    // A fresh caller per request, so the per-caller rate limit is not what answers.
    const auth = async () => ({ authorization: `Bearer ${await tokenFor(role)}` });
    const raw = await batch(await auth(), [{ to: inTenantEmail, subject: "Hi", htmlBody: "<a href='https://evil.test'>x</a>" }]);
    assert.equal(raw.statusCode, 400, role);
    assert.equal(raw.json().error, "templates_only");
    const unknown = await batch(await auth(), [{ to: inTenantEmail, template: "made_up_template" }]);
    assert.equal(unknown.json().error, "unknown_template");
    for (const secret of ["password_reset", "mfa_code", "staff_credentials", "parent_invite"]) {
      const res = await batch(await auth(), [{ to: inTenantEmail, template: secret, data: {} }]);
      assert.equal(res.statusCode, 400, `${role} ${secret}`);
      assert.equal(res.json().error, "template_not_allowed");
    }
    const list = await batch(await auth(), [{ to: `${inTenantEmail}, other@example.test`, template: "welcome" }]);
    assert.equal(list.statusCode, 400, "comma list refused");
  }
});

test("DISTRICT_ADMIN may only mail users of their own tenant (resolved server-side)", { skip: SKIP }, async () => {
  const auth = { authorization: `Bearer ${await tokenFor("DISTRICT_ADMIN")}` };
  const outsider = await batch(auth, [
    { to: inTenantEmail, template: "welcome", data: { name: "M" } },
    { to: otherTenantEmail, template: "welcome", data: { name: "O" } },
  ]);
  assert.equal(outsider.statusCode, 403);
  assert.deepEqual(outsider.json(), { error: "recipient_scope_denied" });
  const stranger = await batch(auth, [{ to: addr("stranger"), template: "welcome" }]);
  assert.equal(stranger.statusCode, 403, "a non-user address is out of scope too");
  assert.equal(await outboxCount(`batch-%-${RUN}@example.test`), 0, "nothing queued for a refused batch");

  const noTenant = await batch({ authorization: `Bearer ${await tokenFor("DISTRICT_ADMIN", null)}` }, [
    { to: addr("tenantless"), template: "welcome" },
  ]);
  assert.equal(noTenant.statusCode, 403, "a tenantless district admin matches nobody");

  const ok = await batch(auth, [{ to: inTenantEmail, template: "welcome", data: { name: "M" } }]);
  assert.equal(ok.statusCode, 200, ok.body);
  assert.equal(ok.json().queued, 1);
  await park();
});

test("PLATFORM_ADMIN may send a non-secret template; the internal key may still send raw", { skip: SKIP }, async () => {
  const pa = await batch({ authorization: `Bearer ${await tokenFor("PLATFORM_ADMIN")}` }, [
    { to: addr("pa"), template: "welcome", data: { name: "P" } },
  ]);
  assert.equal(pa.statusCode, 200, pa.body);
  const internal = await batch(INTERNAL, [{ to: addr("internal"), subject: "Ops", textBody: "plain" }]);
  assert.equal(internal.statusCode, 200, internal.body);
  await park();
  assert.equal(await outboxCount(`batch-pa-${RUN}%`), 1);
  assert.equal(await outboxCount(`batch-internal-${RUN}%`), 1);
});

test("per-caller rate limit: the 6th district-admin batch in an hour is 429", { skip: SKIP }, async () => {
  const token = await tokenFor("DISTRICT_ADMIN", tenantId, crypto.randomUUID());
  const auth = { authorization: `Bearer ${token}` };
  for (let i = 0; i < 5; i++) {
    const res = await batch(auth, [{ to: inTenantEmail, template: "made_up_template" }]);
    assert.equal(res.statusCode, 400, `request ${i + 1}`);
  }
  const limited = await batch(auth, [{ to: inTenantEmail, template: "welcome" }]);
  assert.equal(limited.statusCode, 429);
  assert.ok(limited.headers["retry-after"]);
});

test("/api/comms/push: a tenantless DISTRICT_ADMIN cannot reach a tenantless user", { skip: SKIP }, async () => {
  const res = await app.inject({
    method: "POST",
    url: "/api/comms/push",
    headers: { authorization: `Bearer ${await tokenFor("DISTRICT_ADMIN", null)}` },
    payload: { userId: tenantlessUserId, title: "hi" },
  });
  assert.equal(res.statusCode, 403);
  const cross = await app.inject({
    method: "POST",
    url: "/api/comms/push",
    headers: { authorization: `Bearer ${await tokenFor("DISTRICT_ADMIN", otherTenantId)}` },
    payload: { userId: userIds[0], title: "hi" },
  });
  assert.equal(cross.statusCode, 403);
});
