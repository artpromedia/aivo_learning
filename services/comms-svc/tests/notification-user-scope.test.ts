/**
 * Tenant scope on the comms routes that act on ANOTHER user's notification
 * data (ported from PR #430, source 5c91caa4e):
 *
 *   GET  /api/comms/preferences/:userId
 *   PUT  /api/comms/preferences/:userId
 *   GET  /api/comms/notifications/:userId      (mobile inbox alias)
 *   POST /api/comms/push                       (shared fence; X28: unknown user is 403)
 *
 * Before the fix any DISTRICT_ADMIN could read and write any user's
 * preferences and read any user's inbox, in any tenant. Real Postgres
 * (skipped without DATABASE_URL), isolated synthetic rows: two tenants, one
 * parent with one inbox row and one child, a caregiver holding an ACCEPTED
 * grant on that child, and a tenantless user.
 *
 * Matrix: self (allow) · own-tenant admin on a non-parent user (allow) ·
 * own-tenant admin on a parent (deny, O27) · cross-tenant, tenantless,
 * unknown and malformed target (deny, one uniform 403) · PLATFORM_ADMIN
 * reads only with an audited x-support-reason (X27), fail closed on the
 * audit write · SUPPORT (deny) · same-tenant non-admins and a delegated
 * caregiver (deny) · audit rows · push answers.
 *
 * O27 and X27: the owner accepted the recommended defaults on 2026-11-15.
 * The old allow cases ("PLATFORM_ADMIN reads with or without a support
 * reason", "an own-tenant DISTRICT_ADMIN is admitted" to a parent) encoded
 * the previous policy and changed with it.
 */
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";

const SKIP = !process.env.DATABASE_URL;
const RUN = crypto.randomBytes(4).toString("hex");

let app: any;
let db: any;
let s: any;
let orm: any;
let tenantA = "";
let tenantB = "";
let parentId = "";
let tenantlessUserId = "";
let teacherId = "";
let learnerUserId = "";
let learnerId = "";
let caregiverId = "";
let grantId = "";
let inboxRowId = "";

async function tokenFor(role: string, tenant: string | null, sub: string = crypto.randomUUID()) {
  const { signJWT } = await import("@aivo/security");
  return signJWT({ sub, role, ...(tenant ? { tenantId: tenant } : {}) }, "5m");
}

interface UserRequest {
  method: "GET" | "PUT";
  url: string;
  payload?: Record<string, unknown>;
}

/** The three :userId requests, in a fixed order. */
function userRequests(userId: string): UserRequest[] {
  return [
    { method: "GET", url: `/api/comms/preferences/${userId}` },
    { method: "PUT", url: `/api/comms/preferences/${userId}`, payload: { email: { enabled: false } } },
    { method: "GET", url: `/api/comms/notifications/${userId}` },
  ];
}

async function call(req: UserRequest, token: string, extra: Record<string, string> = {}) {
  return app.inject({
    ...req,
    headers: { authorization: `Bearer ${token}`, "content-type": "application/json", ...extra },
  });
}

async function prefsRows(userId = parentId) {
  return db
    .select()
    .from(s.parentNotificationPreferences)
    .where(orm.eq(s.parentNotificationPreferences.parentId, userId));
}

async function prefAuditRows() {
  return db
    .select()
    .from(s.auditEvents)
    .where(
      orm.and(
        orm.eq(s.auditEvents.userId, parentId),
        orm.eq(s.auditEvents.eventType, "NOTIFICATION_PREFERENCE_UPDATED"),
      ),
    );
}

async function expectAllDenied(token: string, userId: string, label: string, extra: Record<string, string> = {}) {
  const expectedErrors = ["Access denied", "Access denied", "Forbidden"];
  for (const [i, req] of userRequests(userId).entries()) {
    const res = await call(req, token, extra);
    assert.equal(res.statusCode, 403, `${label}: ${req.method} ${req.url}`);
    assert.deepEqual(res.json(), { error: expectedErrors[i] }, `${label}: ${req.method} ${req.url}`);
  }
}

before(async () => {
  if (SKIP) return;
  s = await import("@aivo/db");
  orm = await import("drizzle-orm");
  db = s.createDb(process.env.DATABASE_URL!);

  const [a] = await db.insert(s.tenants).values({ name: `user-scope-a-${RUN}`, type: "B2B_DISTRICT" } as any).returning();
  const [b] = await db.insert(s.tenants).values({ name: `user-scope-b-${RUN}`, type: "B2B_DISTRICT" } as any).returning();
  tenantA = a.id;
  tenantB = b.id;

  const inserted = await db
    .insert(s.users)
    .values([
      { tenantId: tenantA, name: "Scope parent", role: "PARENT", email: `scope-parent-${RUN}@example.test` },
      { tenantId: null, name: "Scope tenantless", role: "PARENT", email: `scope-tenantless-${RUN}@example.test` },
      { tenantId: tenantA, name: "Scope learner", role: "LEARNER" },
      { tenantId: tenantA, name: "Scope caregiver", role: "CAREGIVER", email: `scope-caregiver-${RUN}@example.test` },
      { tenantId: tenantA, name: "Scope teacher", role: "TEACHER", email: `scope-teacher-${RUN}@example.test` },
    ] as any)
    .returning();
  [parentId, tenantlessUserId, learnerUserId, caregiverId, teacherId] = inserted.map((u: any) => u.id);

  const [learner] = await db
    .insert(s.learners)
    .values({ tenantId: tenantA, userId: learnerUserId, name: "Scope learner", parentId } as any)
    .returning();
  learnerId = learner.id;
  // The delegated access the platform does model: an ACCEPTED caregiver
  // grant on the parent's child. It is authority over that child's granted
  // surfaces, never over the parent's own preferences or inbox.
  const [grant] = await db
    .insert(s.learnerAccessGrants)
    .values({
      tenantId: tenantA,
      learnerId,
      grantedBy: parentId,
      userId: caregiverId,
      relationship: "caregiver",
      invitationSource: "parent_invited",
      status: "ACCEPTED",
      acceptedAt: new Date(),
    } as any)
    .returning();
  grantId = grant.id;
  await db.insert(s.accessGrantPermissions).values(
    ["caregiver.dashboard.view", "caregiver.assignments.view"].map((permissionKey) => ({
      grantId,
      permissionKey,
      grantedBy: parentId,
    })) as any,
  );

  const [row] = await db
    .insert(s.parentInAppNotifications)
    .values({
      parentId,
      learnerId,
      category: "reports",
      template: "synthetic_scope_test",
      title: `Synthetic inbox row ${RUN}`,
    } as any)
    .returning();
  inboxRowId = row.id;

  const Fastify = (await import("fastify")).default;
  const { registerNotificationRoutes } = await import("../src/routes/notifications.js");
  app = Fastify({ logger: false });
  registerNotificationRoutes(app, db);
  await app.ready();
});

after(async () => {
  if (SKIP) return;
  await app?.close();
  try {
    const { eq, inArray } = orm;
    await db.delete(s.accessGrantPermissions).where(eq(s.accessGrantPermissions.grantId, grantId));
    await db.delete(s.learnerAccessGrants).where(eq(s.learnerAccessGrants.id, grantId));
    await db.delete(s.parentInAppNotifications).where(eq(s.parentInAppNotifications.parentId, parentId));
    await db.delete(s.parentNotificationPreferences).where(inArray(s.parentNotificationPreferences.parentId, [parentId, teacherId]));
    await db.delete(s.learners).where(eq(s.learners.id, learnerId));
    await db.delete(s.users).where(inArray(s.users.id, [parentId, tenantlessUserId, learnerUserId, caregiverId, teacherId]));
    await db.delete(s.tenants).where(inArray(s.tenants.id, [tenantA, tenantB]));
  } finally {
    await s.closeDb(db);
  }
});

// ── deny (run first: nothing may have been written yet) ─────────────────────

test("a DISTRICT_ADMIN of another tenant is refused on all three routes and writes nothing", { skip: SKIP }, async () => {
  const token = await tokenFor("DISTRICT_ADMIN", tenantB);
  await expectAllDenied(token, parentId, "foreign district admin");
  // A support reason is not authority over another tenant's user.
  await expectAllDenied(token, parentId, "foreign district admin + reason", { "x-support-reason": "ticket 4821" });
  assert.equal((await prefsRows()).length, 0, "the refused PUT must not write a preferences row");
  assert.equal((await prefAuditRows()).length, 0, "a refused PUT is not audited as an update");
});

test("a DISTRICT_ADMIN whose token carries no tenant is refused, even for a tenantless user", { skip: SKIP }, async () => {
  const token = await tokenFor("DISTRICT_ADMIN", null);
  await expectAllDenied(token, parentId, "tenantless district admin");
  await expectAllDenied(token, tenantlessUserId, "tenantless district admin → tenantless user");
  assert.equal((await prefsRows(tenantlessUserId)).length, 0);
  // A scoped admin does not reach the tenantless user either.
  await expectAllDenied(await tokenFor("DISTRICT_ADMIN", tenantA), tenantlessUserId, "scoped admin → tenantless user");
});

test("an unknown or malformed user id is answered exactly like a cross-tenant one", { skip: SKIP }, async () => {
  const token = await tokenFor("DISTRICT_ADMIN", tenantA);
  await expectAllDenied(token, crypto.randomUUID(), "own-tenant admin → unknown user");
  await expectAllDenied(token, "not-a-uuid", "own-tenant admin → malformed id");
});

test("same-tenant non-admins and a caregiver with a grant on the parent's child are refused", { skip: SKIP }, async () => {
  for (const role of ["PARENT", "TEACHER", "SCHOOL_ADMIN", "THERAPIST"]) {
    await expectAllDenied(await tokenFor(role, tenantA), parentId, `same-tenant ${role}`);
  }
  await expectAllDenied(await tokenFor("CAREGIVER", tenantA, caregiverId), parentId, "granted caregiver");
  // The learner the notifications are about has no claim on the parent's inbox.
  await expectAllDenied(await tokenFor("LEARNER", tenantA, learnerUserId), parentId, "the parent's own learner");
  assert.equal((await prefsRows()).length, 0);
  assert.equal((await prefAuditRows()).length, 0);
});

// ── allow ───────────────────────────────────────────────────────────────────

async function supportReadRows(userId = parentId) {
  return db
    .select()
    .from(s.auditEvents)
    .where(orm.and(orm.eq(s.auditEvents.userId, userId), orm.eq(s.auditEvents.eventType, "COMMS_SUPPORT_ACCESS_READ")));
}

test("X27: a PLATFORM_ADMIN without a support reason is refused both reads, is served nothing and leaves no read row", { skip: SKIP }, async () => {
  const before = (await supportReadRows()).length;
  for (const tenant of [tenantB, null]) {
    const token = await tokenFor("PLATFORM_ADMIN", tenant);
    const [getPrefs, , getInbox] = userRequests(parentId);
    for (const extra of [{}, { "x-support-reason": "   " }] as Record<string, string>[]) {
      const prefs = await call(getPrefs, token, extra);
      assert.equal(prefs.statusCode, 403, prefs.body);
      assert.deepEqual(prefs.json(), { error: "Access denied", code: "admin_requires_reason" });
      const inbox = await call(getInbox, token, extra);
      assert.equal(inbox.statusCode, 403, inbox.body);
      assert.deepEqual(inbox.json(), { error: "Forbidden", code: "admin_requires_reason" });
    }
  }
  assert.equal((await supportReadRows()).length, before, "a refused read is not recorded as a support read");
});

test("X27: a PLATFORM_ADMIN with a support reason reads across tenants, and each read appends an audit row first", { skip: SKIP }, async () => {
  const adminId = crypto.randomUUID();
  const token = await tokenFor("PLATFORM_ADMIN", tenantB, adminId);
  const [getPrefs, , getInbox] = userRequests(parentId);
  // The console sends the reason percent-encoded UTF-8; comms-svc decodes it.
  const reason = "Ticket 4821 — parent reports missing emails";
  const extra = { "x-support-reason": encodeURIComponent(reason) };
  const prefs = await call(getPrefs, token, extra);
  assert.equal(prefs.statusCode, 200, prefs.body);
  assert.equal(prefs.json().userId, parentId);
  const inbox = await call(getInbox, token, extra);
  assert.equal(inbox.statusCode, 200, inbox.body);
  assert.deepEqual(inbox.json().map((r: any) => r.id), [inboxRowId]);

  const rows = (await supportReadRows()).filter((r: any) => r.details?.actorId === adminId);
  assert.deepEqual(rows.map((r: any) => r.details.resource).sort(), ["in_app_inbox", "notification_preferences"]);
  for (const row of rows) {
    assert.equal(row.userId, parentId, "userId is the user whose data was read");
    assert.equal(row.tenantId, tenantA, "filed under the affected user's tenant (X28)");
    assert.equal(row.details.supportReason, reason);
    assert.equal(row.details.actorRole, "PLATFORM_ADMIN");
  }
});

test("X27: a support read whose audit row cannot be written is refused and serves nothing", { skip: SKIP }, async () => {
  // The same database, except that every transaction (appendAudit's) fails.
  const failingAudit = new Proxy(db, {
    get(target, prop, receiver) {
      if (prop === "transaction") return async () => { throw new Error("synthetic audit write failure"); };
      return Reflect.get(target, prop, receiver);
    },
  });
  const Fastify = (await import("fastify")).default;
  const { registerNotificationRoutes } = await import("../src/routes/notifications.js");
  const failing = Fastify({ logger: false });
  registerNotificationRoutes(failing, failingAudit);
  await failing.ready();
  try {
    const token = await tokenFor("PLATFORM_ADMIN", tenantB);
    for (const req of userRequests(parentId)) {
      if (req.method !== "GET") continue;
      const res = await failing.inject({ ...req, headers: { authorization: `Bearer ${token}`, "x-support-reason": "ticket 4821" } });
      assert.equal(res.statusCode, 503, `${req.url}: ${res.body}`);
      assert.deepEqual(res.json(), { error: "support_access_audit_failed", code: "support_access_audit_failed" });
      assert.ok(!res.body.includes(inboxRowId), "nothing of the inbox is served");
    }
  } finally {
    await failing.close();
  }
});

test("X27: SUPPORT stays refused, with or without a reason", { skip: SKIP }, async () => {
  for (const tenant of [tenantA, null]) {
    const token = await tokenFor("SUPPORT", tenant);
    await expectAllDenied(token, parentId, "support");
    await expectAllDenied(token, parentId, "support + reason", { "x-support-reason": "ticket 4821" });
  }
});

test("the user reads and writes their own preferences and inbox; the audit row names no other actor", { skip: SKIP }, async () => {
  const token = await tokenFor("PARENT", tenantA, parentId);
  const [getPrefs, putPrefs, getInbox] = userRequests(parentId);
  assert.equal((await call(getPrefs, token)).statusCode, 200);
  const put = await call(putPrefs, token);
  assert.equal(put.statusCode, 200, put.body);
  const inbox = await call(getInbox, token);
  assert.equal(inbox.statusCode, 200);
  assert.deepEqual(inbox.json().map((r: any) => r.id), [inboxRowId]);

  assert.equal((await prefsRows()).length, 1);
  const audits = await prefAuditRows();
  assert.equal(audits.length, 1);
  assert.deepEqual(audits[0].details.keys, ["email"]);
  assert.ok(!("actorId" in audits[0].details), "a self-service change carries no separate actor");
});

test("O27: an own-tenant DISTRICT_ADMIN is refused a parent's preferences and inbox, with or without a reason, and writes nothing", { skip: SKIP }, async () => {
  const adminId = crypto.randomUUID();
  const token = await tokenFor("DISTRICT_ADMIN", tenantA, adminId);
  const before = (await prefsRows())[0]?.prefs;
  const audits = (await prefAuditRows()).length;
  await expectAllDenied(token, parentId, "own-tenant district admin → parent");
  await expectAllDenied(token, parentId, "own-tenant district admin → parent + reason", { "x-support-reason": "ticket 4821" });
  assert.deepEqual((await prefsRows())[0]?.prefs, before, "the parent's preferences are unchanged");
  assert.equal((await prefAuditRows()).length, audits, "a refused PUT is not audited as an update");
  assert.equal(
    (await supportReadRows()).filter((r: any) => r.details?.actorId === adminId).length,
    0,
    "a refused district admin leaves no support-read row",
  );
});

test("an own-tenant DISTRICT_ADMIN keeps access to a non-parent user of their tenant, and their write is audited with the admin named", { skip: SKIP }, async () => {
  const adminId = crypto.randomUUID();
  const token = await tokenFor("DISTRICT_ADMIN", tenantA, adminId);
  const [getPrefs, putPrefs, getInbox] = userRequests(teacherId);

  const prefs = await call(getPrefs, token);
  assert.equal(prefs.statusCode, 200, prefs.body);
  assert.equal(prefs.json().userId, teacherId);
  const inbox = await call(getInbox, token);
  assert.equal(inbox.statusCode, 200, inbox.body);
  assert.deepEqual(inbox.json(), []);

  const put = await call({ ...putPrefs, payload: { push: { enabled: false } } }, token);
  assert.equal(put.statusCode, 200, put.body);
  const rows = await prefsRows(teacherId);
  assert.equal(rows.length, 1);
  assert.deepEqual(rows[0].prefs, { push: { enabled: false } });

  const audits = await db
    .select()
    .from(s.auditEvents)
    .where(orm.and(orm.eq(s.auditEvents.userId, teacherId), orm.eq(s.auditEvents.eventType, "NOTIFICATION_PREFERENCE_UPDATED")));
  const row = audits.find((r: any) => r.details?.actorId === adminId);
  assert.ok(row, "the admin's write is attributable to the admin");
  assert.equal(row.tenantId, tenantA);
  assert.equal(row.details.actorRole, "DISTRICT_ADMIN");
  assert.deepEqual(row.details.keys, ["push"]);
});

test("a PLATFORM_ADMIN's write for a user in another tenant is audited with the admin named", { skip: SKIP }, async () => {
  const adminId = crypto.randomUUID();
  const token = await tokenFor("PLATFORM_ADMIN", tenantB, adminId);
  const [, putPrefs] = userRequests(parentId);
  const before = (await prefAuditRows()).length;

  // A change is not a read: X27's reason is required of reads only, and the
  // write keeps its own audit row naming the admin.
  const put = await call({ ...putPrefs, payload: { email: { enabled: true } } }, token);
  assert.equal(put.statusCode, 200, put.body);
  const rows = await prefsRows();
  assert.equal(rows.length, 1, "updates the parent's single row, never a second one");
  assert.deepEqual(rows[0].prefs, { email: { enabled: true } });

  const audits = await prefAuditRows();
  assert.equal(audits.length, before + 1);
  const row = audits.find((r: any) => r.details?.actorId === adminId);
  assert.ok(row, "the platform admin's write is attributable to the admin");
  assert.equal(row.userId, parentId, "userId stays the user whose preferences changed");
  assert.equal(row.details.actorRole, "PLATFORM_ADMIN");
  assert.deepEqual(row.details.keys, ["email"]);
  // X28: the row is filed under the affected user's tenant (read from
  // users), the rule of the other services' admin audits — no longer under
  // the tenant in the admin's token. SECURITY_MODEL.md says the same.
  assert.equal(row.tenantId, tenantA);
});

// ── /api/comms/push keeps its answers ───────────────────────────────────────

test("/api/comms/push: same fence and the same answers through the shared helper", { skip: SKIP }, async () => {
  const push = async (token: string, userId: string) =>
    app.inject({
      method: "POST",
      url: "/api/comms/push",
      headers: { authorization: `Bearer ${token}`, "content-type": "application/json" },
      payload: { userId, title: "synthetic" },
    });

  const foreign = await push(await tokenFor("DISTRICT_ADMIN", tenantB), parentId);
  assert.equal(foreign.statusCode, 403);
  assert.deepEqual(foreign.json(), { error: "Cross-tenant push not allowed" });

  // X28: an unknown user is answered exactly like a user in another tenant
  // (it used to be a 404 decided first — an existence oracle).
  const unknown = await push(await tokenFor("DISTRICT_ADMIN", tenantA), crypto.randomUUID());
  assert.equal(unknown.statusCode, 403);
  assert.deepEqual(unknown.json(), { error: "Cross-tenant push not allowed" });

  // A malformed id is "no such user", not a database error.
  const malformed = await push(await tokenFor("DISTRICT_ADMIN", tenantA), "not-a-uuid");
  assert.equal(malformed.statusCode, 403);

  // Tenantless admin: one 403 for an unknown user and a real one alike.
  const tenantless = await tokenFor("DISTRICT_ADMIN", null);
  const tenantlessUnknown = await push(tenantless, crypto.randomUUID());
  const tenantlessReal = await push(tenantless, parentId);
  assert.equal(tenantlessUnknown.statusCode, 403);
  assert.equal(tenantlessReal.statusCode, 403);
  assert.deepEqual(tenantlessUnknown.json(), tenantlessReal.json());
  assert.deepEqual(tenantlessReal.json(), { error: "Cross-tenant push not allowed" });

  // No self exemption on push: an admin naming their own (non-existent) id is still looked up.
  const selfId = crypto.randomUUID();
  assert.equal((await push(await tokenFor("DISTRICT_ADMIN", tenantA, selfId), selfId)).statusCode, 403);

  const ownAdmin = crypto.randomUUID();
  const own = await push(await tokenFor("DISTRICT_ADMIN", tenantA, ownAdmin), parentId);
  assert.equal(own.statusCode, 200, own.body);
  assert.equal(own.json().reason, "no_devices");

  const platformAdmin = crypto.randomUUID();
  const platform = await push(await tokenFor("PLATFORM_ADMIN", tenantB, platformAdmin), parentId);
  assert.equal(platform.statusCode, 200, platform.body);

  // X28: each push row names the admin and is filed under the user's tenant.
  const pushRows = await db
    .select()
    .from(s.auditEvents)
    .where(orm.and(orm.eq(s.auditEvents.userId, parentId), orm.eq(s.auditEvents.resourceType, "notification")));
  for (const adminId of [ownAdmin, platformAdmin]) {
    const row = pushRows.find((r: any) => r.details?.channel === "push" && r.details?.actorId === adminId);
    assert.ok(row, `the push by ${adminId} names its admin`);
    assert.equal(row.tenantId, tenantA);
  }

  // requireAdmin still stops everyone else before the fence.
  assert.equal((await push(await tokenFor("PARENT", tenantA, parentId), parentId)).statusCode, 403);
});
