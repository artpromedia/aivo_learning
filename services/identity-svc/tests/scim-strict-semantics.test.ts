/**
 * R3 (owner-approved remainder): the stricter IdP-facing SCIM user
 * semantics, allow / deny against the real routes and real Postgres.
 *
 *  - strict command compile: PUT accepts only the attributes this service
 *    provisions (plus the schemas / id / meta envelope); PATCH accepts only
 *    add / replace of those attributes. Anything else is a 400 with a SCIM
 *    error body (schemas, status, scimType) and changes nothing. The Okta
 *    and Entra shapes that main supports keep working.
 *  - PUT honors the enterprise department role, the name object and the
 *    emails array.
 *  - uniqueness: POST of an existing userName or externalId is a 409
 *    uniqueness; so is a PUT / PATCH that moves an account onto another
 *    account's userName or externalId in the tenant.
 *  - stale write: a command compiled against a row that another writer
 *    changed before the lock is a 409 and changes nothing.
 *
 * Skips without DATABASE_URL, like the other identity-svc DB suites.
 */
import { test, after } from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";

const SKIP = !process.env.DATABASE_URL;
const PATCH_OP = "urn:ietf:params:scim:api:messages:2.0:PatchOp";
const USER_SCHEMA = "urn:ietf:params:scim:schemas:core:2.0:User";
const ERROR_SCHEMA = "urn:ietf:params:scim:api:messages:2.0:Error";
const ENTERPRISE = "urn:ietf:params:scim:schemas:extension:enterprise:2.0:User";

let ctxPromise: Promise<Awaited<ReturnType<typeof bootstrap>>> | null = null;

async function bootstrap() {
  const Fastify = (await import("fastify")).default;
  const dbm = await import("@aivo/db");
  const orm = await import("drizzle-orm");
  const { registerScimRoutes } = await import("../src/routes/scim");
  const db = dbm.createDb(process.env.DATABASE_URL!);
  const app = Fastify();
  (app as any).db = db;
  await registerScimRoutes(app);
  await app.ready();

  const stamp = `${Date.now()}-${crypto.randomBytes(3).toString("hex")}`;
  const [tenant] = await db
    .insert(dbm.tenants)
    .values({ name: `SCIM Strict ${stamp}`, type: "B2B_DISTRICT" } as any)
    .returning();
  const plain = `scim_${crypto.randomBytes(24).toString("base64url")}`;
  await db.insert(dbm.scimTokens).values({
    tenantId: tenant.id,
    tokenHash: crypto.createHash("sha256").update(plain).digest("hex"),
    name: "strict-semantics",
    prefix: plain.slice(0, 10),
    createdBy: null,
  } as any);
  const headers = { authorization: `Bearer ${plain}`, "content-type": "application/scim+json" };

  const mkUser = async (role = "TEACHER", extra: Record<string, unknown> = {}) => {
    const [u] = await db
      .insert(dbm.users)
      .values({
        tenantId: tenant.id,
        email: `strict-${role.toLowerCase()}-${stamp}-${crypto.randomBytes(3).toString("hex")}@scim.test`,
        name: `Strict ${role}`,
        role,
        emailVerified: true,
        ...extra,
      } as any)
      .returning();
    return u;
  };
  const mkSession = (userId: string) =>
    db.insert(dbm.sessions).values({
      userId,
      refreshToken: crypto.randomBytes(24).toString("hex"),
      expiresAt: new Date(Date.now() + 3_600_000),
    } as any);
  const sessionCount = async (userId: string) =>
    (await db.select().from(dbm.sessions).where(orm.eq(dbm.sessions.userId, userId))).length;
  const readUser = async (id: string) => (await db.select().from(dbm.users).where(orm.eq(dbm.users.id, id)))[0];
  const auditCount = async (resourceId: string, action: string) =>
    (
      await db
        .select()
        .from(dbm.adminAuditLog)
        .where(orm.and(orm.eq(dbm.adminAuditLog.resourceId, resourceId), orm.eq(dbm.adminAuditLog.action, action)))
    ).length;
  const put = (id: string, body: Record<string, unknown>) =>
    app.inject({ method: "PUT", url: `/scim/v2/Users/${id}`, headers, payload: { schemas: [USER_SCHEMA], ...body } as any });
  const patch = (id: string, Operations: unknown) =>
    app.inject({ method: "PATCH", url: `/scim/v2/Users/${id}`, headers, payload: { schemas: [PATCH_OP], Operations } as any });
  const post = (body: Record<string, unknown>) =>
    app.inject({ method: "POST", url: "/scim/v2/Users", headers, payload: { schemas: [USER_SCHEMA], ...body } as any });

  return { app, db, dbm, orm, tenant, stamp, mkUser, mkSession, sessionCount, readUser, auditCount, put, patch, post };
}

function ctx() {
  ctxPromise ??= bootstrap();
  return ctxPromise;
}

after(async () => {
  if (!ctxPromise) return;
  const c = await ctxPromise;
  await c.app.close();
  await c.dbm.closeDb(c.db);
});

/** A SCIM-conformant error body (RFC 7644 §3.12). */
function assertScimError(res: { statusCode: number; json: () => any; headers: any }, status: number, scimType?: string) {
  assert.equal(res.statusCode, status, JSON.stringify(res.json()));
  assert.match(String(res.headers["content-type"]), /application\/scim\+json/);
  const body = res.json();
  assert.deepEqual(body.schemas, [ERROR_SCHEMA]);
  assert.equal(body.status, String(status));
  assert.equal(typeof body.detail, "string");
  if (scimType === undefined) assert.equal("scimType" in body, false);
  else assert.equal(body.scimType, scimType);
}

test("PUT: an attribute this service does not provision is a 400 invalidPath and nothing changes", { skip: SKIP }, async () => {
  const c = await ctx();
  const u = await c.mkUser();
  await c.mkSession(u.id);
  const before = await c.readUser(u.id);
  for (const extra of [
    { locale: "en-US" },
    { title: "Teacher" },
    { phoneNumbers: [{ value: "+15550100", type: "work" }] },
    { groups: [{ value: "x" }] },
    { password: "Hunter2!Hunter2!" },
    { name: { givenName: "A", familyName: "B", nickName: "C" } },
    { [ENTERPRISE]: { department: "TEACHER", employeeNumber: "42" } },
  ]) {
    const res = await c.put(u.id, { userName: `moved-${u.email}`, displayName: "Must Not Apply", ...extra });
    assertScimError(res, 400, "invalidPath");
  }
  const after = await c.readUser(u.id);
  assert.equal(after.email, before.email);
  assert.equal(after.name, before.name);
  assert.equal(after.updatedAt.getTime(), before.updatedAt.getTime());
  assert.equal(await c.sessionCount(u.id), 1);
  assert.equal(await c.auditCount(u.id, "SCIM_USER_REPLACED"), 0);
});

test("PUT: bad values and structure are refused with the matching scimType", { skip: SKIP }, async () => {
  const c = await ctx();
  const u = await c.mkUser();
  assertScimError(await c.put(u.id, { active: "maybe" }), 400, "invalidValue");
  assertScimError(await c.put(u.id, { userName: "not-an-email" }), 400, "invalidValue");
  assertScimError(await c.put(u.id, { emails: [] }), 400, "invalidValue");
  assertScimError(await c.put(u.id, { aivoRole: "LEARNER" }), 400, "invalidValue");
  assertScimError(await c.put(u.id, { [ENTERPRISE]: { department: "SUPPORT" } }), 403, "noTarget");
  assertScimError(await c.put(u.id, { userName: `a-${u.email}`, emails: [{ value: `b-${u.email}`, primary: true }] }), 400, "invalidValue");
  assertScimError(await c.put(u.id, {}), 400, "invalidSyntax");
  assert.equal((await c.readUser(u.id)).email, u.email);
});

test("PUT: an Okta-shaped replacement applies name parts, emails, active and the enterprise department role", { skip: SKIP }, async () => {
  const c = await ctx();
  const u = await c.mkUser("TEACHER");
  await c.mkSession(u.id);
  const email = `okta-${c.stamp}-${crypto.randomBytes(2).toString("hex")}@scim.test`;
  const res = await c.put(u.id, {
    id: u.id,
    meta: { resourceType: "User" },
    userName: email,
    name: { givenName: "Avery", familyName: "Okta" },
    emails: [{ value: email.toUpperCase(), primary: true, type: "work" }],
    active: true,
    externalId: `okta-${c.stamp}`,
    [ENTERPRISE]: { department: "DISTRICT_ADMIN" },
  });
  assert.equal(res.statusCode, 200, res.body);
  const after = await c.readUser(u.id);
  assert.equal(after.email, email);
  assert.equal(after.name, "Avery Okta");
  assert.equal(after.role, "DISTRICT_ADMIN", "PUT honors the enterprise department role");
  assert.equal(after.externalId, `okta-${c.stamp}`);
  assert.equal(after.emailVerified, false);
  assert.equal(await c.sessionCount(u.id), 0, "role and address change revoke sessions");

  // displayName outranks the composed name parts: not a conflict.
  const named = await c.put(u.id, { displayName: "Avery O.", name: { givenName: "Avery", familyName: "Okta" } });
  assert.equal(named.statusCode, 200, named.body);
  assert.equal((await c.readUser(u.id)).name, "Avery O.");
});

test("PATCH: unknown paths, verbs and values are refused and nothing changes; supported Okta and Entra shapes apply", { skip: SKIP }, async () => {
  const c = await ctx();
  const u = await c.mkUser();
  await c.mkSession(u.id);
  const before = await c.readUser(u.id);

  assertScimError(await c.patch(u.id, [{ op: "replace", path: "title", value: "Lead" }]), 400, "invalidPath");
  assertScimError(await c.patch(u.id, [{ op: "replace", path: "name.givenName", value: "A" }]), 400, "invalidPath");
  assertScimError(await c.patch(u.id, [{ op: "replace", value: { active: false, preferredLanguage: "en" } }]), 400, "invalidPath");
  assertScimError(await c.patch(u.id, [{ op: "remove", path: "displayName" }]), 400, "mutability");
  assertScimError(await c.patch(u.id, [{ op: "explode", path: "active", value: false }]), 400, "invalidSyntax");
  assertScimError(await c.patch(u.id, []), 400, "invalidSyntax");
  assertScimError(await c.patch(u.id, undefined), 400, "invalidSyntax");
  assertScimError(await c.patch(u.id, ["replace"]), 400, "invalidSyntax");
  assertScimError(await c.patch(u.id, [{ op: "replace", path: "active", value: "sometimes" }]), 400, "invalidValue");
  assertScimError(await c.patch(u.id, [{ op: "replace", path: "displayName", value: "  " }]), 400, "invalidValue");
  // One valid op and one unknown op: the whole command is refused (compiled first).
  assertScimError(
    await c.patch(u.id, [{ op: "replace", path: "active", value: false }, { op: "replace", path: "nickName", value: "x" }]),
    400,
    "invalidPath",
  );
  const unchanged = await c.readUser(u.id);
  assert.equal(unchanged.deactivatedAt, null);
  assert.equal(unchanged.name, before.name);
  assert.equal(await c.sessionCount(u.id), 1);
  assert.equal(await c.auditCount(u.id, "SCIM_USER_PATCHED"), 0);

  // Entra: string booleans with a path; the work-email filter path.
  const entraEmail = `entra-${c.stamp}-${crypto.randomBytes(2).toString("hex")}@scim.test`;
  const entra = await c.patch(u.id, [
    { op: "Replace", path: "displayName", value: "Entra Name" },
    { op: "Add", path: 'emails[type eq "work"].value', value: entraEmail },
  ]);
  assert.equal(entra.statusCode, 200, entra.body);
  assert.equal((await c.readUser(u.id)).email, entraEmail);
  // Okta: pathless replace with a nested value.
  const okta = await c.patch(u.id, [{ op: "replace", value: { active: false } }]);
  assert.equal(okta.statusCode, 200, okta.body);
  assert.ok((await c.readUser(u.id)).deactivatedAt);
  const back = await c.patch(u.id, [{ op: "Replace", path: "active", value: "True" }]);
  assert.equal(back.statusCode, 200, back.body);
  assert.equal((await c.readUser(u.id)).deactivatedAt, null);
});

test("uniqueness: POST and PUT / PATCH onto another account's userName or externalId are 409 uniqueness", { skip: SKIP }, async () => {
  const c = await ctx();
  const holder = await c.mkUser("TEACHER", { externalId: `held-${c.stamp}` });
  const mover = await c.mkUser("TEACHER");

  // POST: an existing userName, an existing externalId (under a new email).
  assertScimError(await c.post({ userName: holder.email, aivoRole: "TEACHER" }), 409, "uniqueness");
  assertScimError(
    await c.post({ userName: `fresh-${c.stamp}@scim.test`, externalId: `held-${c.stamp}`, aivoRole: "TEACHER" }),
    409,
    "uniqueness",
  );
  // A genuinely new identity is still created.
  const created = await c.post({ userName: `fresh-ok-${c.stamp}@scim.test`, externalId: `fresh-${c.stamp}`, aivoRole: "TEACHER" });
  assert.equal(created.statusCode, 201, created.body);

  // PUT / PATCH onto the holder's address (any case) or externalId.
  assertScimError(await c.put(mover.id, { userName: holder.email.toUpperCase() }), 409, "uniqueness");
  assertScimError(await c.patch(mover.id, [{ op: "replace", path: "externalId", value: `held-${c.stamp}` }]), 409, "uniqueness");
  const after = await c.readUser(mover.id);
  assert.equal(after.email, mover.email);
  assert.equal(after.externalId ?? null, null);

  // Re-asserting the account's own values is not a conflict.
  const own = await c.put(holder.id, { userName: holder.email, externalId: `held-${c.stamp}` });
  assert.equal(own.statusCode, 200, own.body);
});

/**
 * Park the SCIM request on the user row lock, change the row (bumping its
 * version) from the lock holder, then let the request run.
 */
async function raceWithVersionBump(c: Awaited<ReturnType<typeof bootstrap>>, userId: string, change: Record<string, unknown>, request: () => Promise<any>) {
  const { pending } = await c.db.transaction(async (tx: any) => {
    const pidRows: any = await tx.execute(c.orm.sql`select pg_backend_pid() as pid`);
    const holder = Number((Array.isArray(pidRows) ? pidRows[0] : pidRows.rows[0]).pid);
    await tx.select({ id: c.dbm.users.id }).from(c.dbm.users).where(c.orm.eq(c.dbm.users.id, userId)).for("update");
    const parked = request();
    for (let attempt = 0; ; attempt += 1) {
      const rows: any = await c.db.execute(
        c.orm.sql`select count(*)::int as n from pg_stat_activity where ${holder} = any(pg_blocking_pids(pid))`,
      );
      if (Number((Array.isArray(rows) ? rows[0] : rows.rows[0]).n) > 0) break;
      if (attempt > 200) throw new Error("the request never reached the user row lock");
      await new Promise((resolve) => setTimeout(resolve, 25));
    }
    await tx.update(c.dbm.users).set({ ...change, updatedAt: new Date(Date.now() + 1000) }).where(c.orm.eq(c.dbm.users.id, userId));
    return { pending: parked };
  });
  return pending;
}

test("stale write: a command compiled against a row changed before the lock is a 409 and changes nothing", { skip: SKIP }, async () => {
  const c = await ctx();
  const u = await c.mkUser();
  await c.mkSession(u.id);
  const stale = await raceWithVersionBump(c, u.id, { name: "Renamed By AIVO Meanwhile" }, () =>
    c.patch(u.id, [{ op: "replace", value: { active: false } }]),
  );
  assertScimError(stale, 409);
  const after = await c.readUser(u.id);
  assert.equal(after.name, "Renamed By AIVO Meanwhile", "the concurrent write stands");
  assert.equal(after.deactivatedAt, null, "the stale IdP command is not applied");
  assert.equal(await c.sessionCount(u.id), 1);
  assert.equal(await c.auditCount(u.id, "SCIM_USER_PATCHED"), 0);

  const stalePut = await raceWithVersionBump(c, u.id, { name: "Renamed Again" }, () =>
    c.put(u.id, { displayName: "IdP Name" }),
  );
  assertScimError(stalePut, 409);
  assert.equal((await c.readUser(u.id)).name, "Renamed Again");

  // A retry against the current row succeeds.
  const retry = await c.patch(u.id, [{ op: "replace", value: { active: false } }]);
  assert.equal(retry.statusCode, 200, retry.body);
  assert.ok((await c.readUser(u.id)).deactivatedAt);
  assert.equal(await c.sessionCount(u.id), 0);
});
