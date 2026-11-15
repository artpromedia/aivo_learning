/**
 * X29 — the district-admin scope lookups under the REAL non-bypassing role.
 *
 * `users` carries row-level security (0106) that the owner role never feels.
 * The DISTRICT_ADMIN scope lookups (lib/user-scope.ts resolveUserScope and
 * auditTenantOfUser; the /api/comms/email/batch recipient check) used to run
 * on the bare connection: under `app_runtime` that reads no row at all, so a
 * same-tenant district admin was refused every same-tenant user. They now
 * run inside the admin's own tenant context (withTenantContext). This suite
 * mounts the routes on an `app_runtime` connection and proves:
 *
 *   - a same-tenant district admin reads a teacher's preferences (it was a 403);
 *   - O27 (owner accepted the recommended default on 2026-11-15): the same
 *     admin is refused a parent's preferences, the parent's role read inside
 *     the admin's tenant context (it was allowed; this case changed with the
 *     policy);
 *   - another tenant's district admin is still refused, with the same 403;
 *   - the batch relay admits a same-tenant recipient and refuses another
 *     tenant's, under the role.
 *
 * Fixtures are written through the owner connection (DATABASE_URL). Gated on
 * AIVO_C02_PG_RUNTIME_URL — a URL for the SAME database that runs as
 * `app_runtime` (as thread-access-rls-role.test.ts; locally
 * `postgres://<owner>@127.0.0.1:5432/<db>?role=app_runtime` works too, since
 * postgres.js sends `role` as a startup parameter). Skipped without it.
 */
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";

const RUNTIME_URL = process.env.AIVO_C02_PG_RUNTIME_URL;
const SKIP = !process.env.DATABASE_URL || !RUNTIME_URL;
const RUN = crypto.randomBytes(4).toString("hex");
process.env.POSTMARK_API_TOKEN ??= "test-postmark-token";

let app: any;
let owner: any;
let runtime: any;
let s: any;
let orm: any;
const ids = { tenantA: "", tenantB: "", parentA: "", parentB: "", teacherA: "", adminA: crypto.randomUUID(), adminB: crypto.randomUUID() };

async function tokenFor(role: string, tenantId: string, sub: string) {
  const { signJWT } = await import("@aivo/security");
  return signJWT({ sub, role, tenantId }, "5m");
}

before(async () => {
  if (SKIP) return;
  s = await import("@aivo/db");
  orm = await import("drizzle-orm");
  const { initKeys } = await import("@aivo/security");
  await initKeys();
  owner = s.createDb(process.env.DATABASE_URL!);
  runtime = s.createDb(RUNTIME_URL!);
  const who: any = await runtime.execute(
    orm.sql`SELECT current_user AS u, (SELECT rolbypassrls FROM pg_roles WHERE rolname = current_user) AS bypass`,
  );
  const row = (Array.isArray(who) ? who : (who.rows ?? []))[0];
  assert.equal(row.u, "app_runtime");
  assert.equal(row.bypass, false);

  const [a] = await owner.insert(s.tenants).values({ name: `x29-a-${RUN}`, type: "B2B_DISTRICT" } as any).returning();
  const [b] = await owner.insert(s.tenants).values({ name: `x29-b-${RUN}`, type: "B2B_DISTRICT" } as any).returning();
  ids.tenantA = a.id;
  ids.tenantB = b.id;
  const users = await owner
    .insert(s.users)
    .values([
      { tenantId: ids.tenantA, name: "X29 parent A", role: "PARENT", email: `x29-parent-a-${RUN}@aivo-x29.org` },
      { tenantId: ids.tenantB, name: "X29 parent B", role: "PARENT", email: `x29-parent-b-${RUN}@aivo-x29.org` },
      { tenantId: ids.tenantA, name: "X29 teacher A", role: "TEACHER", email: `x29-teacher-a-${RUN}@aivo-x29.org` },
    ] as any)
    .returning();
  [ids.parentA, ids.parentB, ids.teacherA] = users.map((u: any) => u.id);

  // Without a tenant context the runtime role sees no user at all — the
  // failure X29 fixes.
  const bare = await runtime.select({ id: s.users.id }).from(s.users).where(orm.eq(s.users.id, ids.parentA));
  assert.equal(bare.length, 0, "RLS is live on this connection");

  const { setEmailOutboxDb } = await import("../src/lib/postmark.js");
  setEmailOutboxDb(runtime);
  const Fastify = (await import("fastify")).default;
  const { registerNotificationRoutes } = await import("../src/routes/notifications.js");
  app = Fastify({ logger: false });
  registerNotificationRoutes(app, runtime);
  await app.ready();
});

after(async () => {
  if (SKIP) return;
  await app?.close();
  const { setEmailOutboxDb } = await import("../src/lib/postmark.js");
  setEmailOutboxDb(null);
  for (const email of [`x29-parent-a-${RUN}@aivo-x29.org`, `x29-parent-b-${RUN}@aivo-x29.org`]) {
    await owner.execute(orm.sql`DELETE FROM email_outbox WHERE to_email = ${email}`);
  }
  await owner.execute(orm.sql`DELETE FROM users WHERE id IN (${ids.parentA}, ${ids.parentB}, ${ids.teacherA})`);
  await owner.execute(orm.sql`DELETE FROM tenants WHERE id IN (${ids.tenantA}, ${ids.tenantB})`);
  await owner.$client?.end?.();
  await runtime.$client?.end?.();
});

test("app_runtime: a same-tenant district admin reads a teacher's preferences and is refused a parent's (O27); another tenant's is refused", { skip: SKIP }, async () => {
  const own = await tokenFor("DISTRICT_ADMIN", ids.tenantA, ids.adminA);
  const res = await app.inject({ method: "GET", url: `/api/comms/preferences/${ids.teacherA}`, headers: { authorization: `Bearer ${own}` } });
  assert.equal(res.statusCode, 200, res.body);
  assert.equal(res.json().userId, ids.teacherA);

  const parent = await app.inject({ method: "GET", url: `/api/comms/preferences/${ids.parentA}`, headers: { authorization: `Bearer ${own}` } });
  assert.equal(parent.statusCode, 403, parent.body);
  assert.deepEqual(parent.json(), { error: "Access denied" });

  const other = await tokenFor("DISTRICT_ADMIN", ids.tenantB, ids.adminB);
  const denied = await app.inject({ method: "GET", url: `/api/comms/preferences/${ids.teacherA}`, headers: { authorization: `Bearer ${other}` } });
  assert.equal(denied.statusCode, 403);
  assert.deepEqual(denied.json(), { error: "Access denied" });
});

test("app_runtime: the batch relay's district-admin recipient check resolves inside the admin's tenant", { skip: SKIP }, async () => {
  const own = await tokenFor("DISTRICT_ADMIN", ids.tenantA, ids.adminA);
  const batch = (to: string) =>
    app.inject({
      method: "POST",
      url: "/api/comms/email/batch",
      headers: { authorization: `Bearer ${own}`, "content-type": "application/json" },
      payload: { emails: [{ to, template: "welcome", data: { name: "X29" } }] },
    });
  const allowed = await batch(`x29-parent-a-${RUN}@aivo-x29.org`);
  assert.notEqual(allowed.statusCode, 403, allowed.body);
  assert.notEqual(allowed.json().error, "recipient_scope_denied", allowed.body);

  const refused = await batch(`x29-parent-b-${RUN}@aivo-x29.org`);
  assert.equal(refused.statusCode, 403, refused.body);
  assert.equal(refused.json().error, "recipient_scope_denied");
});
