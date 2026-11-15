/**
 * X24 — /internal/roster/* writes and their audit rows commit together.
 *
 * The roster routes used to apply the account change (its own transaction)
 * and append the audit_events row AFTER that transaction committed: a failed
 * append left a created, updated or deactivated account (and revoked
 * sessions) with no audit row. The audit row is now written in the same
 * transaction; a failed append rolls the change back and the request is a
 * 500 that carries no query text.
 *
 * audit_events.ip_address is varchar(45): an over-long forwarded address
 * makes the append fail, with no mocking. DB-backed; skips without
 * DATABASE_URL.
 */
import { test } from "node:test";
import assert from "node:assert";
import crypto from "node:crypto";

const SKIP = !process.env.DATABASE_URL;
const SERVICE_TOKEN = "roster-audit-atomicity-token";
const UNAUDITABLE = { "x-forwarded-for": "f".repeat(80) };

async function setup() {
  process.env.INTERNAL_SERVICE_TOKEN = SERVICE_TOKEN;
  const Fastify = (await import("fastify")).default;
  const dbm = await import("@aivo/db");
  const { and, eq } = await import("drizzle-orm");
  const { registerInternalRosterRoutes } = await import("../src/routes/internal-roster");
  const db = dbm.createDb(process.env.DATABASE_URL!);
  const app = Fastify();
  registerInternalRosterRoutes(app, db);
  await app.ready();
  const [tenant] = await db
    .insert(dbm.tenants)
    .values({ name: `Roster Audit ${Date.now()}-${crypto.randomBytes(3).toString("hex")}`, type: "B2B_DISTRICT" } as any)
    .returning();
  const post = (url: string, payload: unknown, extra: Record<string, string> = {}) =>
    app.inject({ method: "POST", url, headers: { authorization: `Bearer ${SERVICE_TOKEN}`, ...extra }, payload: payload as any });
  const byExternal = async (externalId: string) =>
    db.select().from(dbm.users).where(and(eq(dbm.users.tenantId, tenant.id), eq(dbm.users.externalId, externalId)));
  const audits = async (userId: string, eventType: string) =>
    (
      await db
        .select()
        .from(dbm.auditEvents)
        .where(and(eq(dbm.auditEvents.resourceId, userId), eq(dbm.auditEvents.eventType, eventType)))
    ).length;
  const sessionsOf = async (userId: string) =>
    (await db.select().from(dbm.sessions).where(eq(dbm.sessions.userId, userId))).length;
  const mkSession = (userId: string) =>
    db.insert(dbm.sessions).values({
      userId,
      refreshToken: crypto.randomBytes(24).toString("hex"),
      expiresAt: new Date(Date.now() + 3_600_000),
    } as any);
  const close = async () => {
    await app.close();
    await dbm.closeDb(db);
  };
  return { app, db, dbm, tenant, post, byExternal, audits, sessionsOf, mkSession, close };
}

/**
 * identity_roster_write_failed_total{operation,sqlstate} from the registry
 * export. Fastify runs with `logger: false` in this service and the route
 * answers the 500 itself, so this counter (and its log line) is the only
 * place operators see a rolled-back roster write.
 */
async function rosterWriteFailures(operation: string): Promise<number> {
  const { exportMetrics } = await import("@aivo/observability");
  return exportMetrics()
    .split("\n")
    .filter((l) => l.startsWith("identity_roster_write_failed_total{") && l.includes(`operation="${operation}"`))
    .reduce((sum, l) => sum + Number(l.slice(l.lastIndexOf(" ") + 1)), 0);
}

const assertGeneric500 = (res: any) => {
  assert.equal(res.statusCode, 500, res.body);
  assert.equal(/insert into|Failed query|audit_events/i.test(res.body), false, "no query text reaches the caller");
};

test("staff upsert: a failed audit append leaves no account; a retry creates it once with its audit row", { skip: SKIP }, async () => {
  const t = await setup();
  try {
    const sourcedId = `t-${crypto.randomBytes(4).toString("hex")}`;
    const record = { sourcedId, givenName: "Ada", familyName: "Teach", email: `${sourcedId}@sis.test`, primaryRole: "teacher" };
    const payload = { tenantId: t.tenant.id, provider: "oneroster", record };

    const failuresBefore = await rosterWriteFailures("staff_upsert");
    assertGeneric500(await t.post("/internal/roster/users/upsert", payload, UNAUDITABLE));
    assert.deepEqual(await t.byExternal(sourcedId), [], "no unaudited account");
    assert.equal(await rosterWriteFailures("staff_upsert"), failuresBefore + 1, "the rolled-back write is reported");

    const ok = await t.post("/internal/roster/users/upsert", payload);
    assert.equal(ok.statusCode, 200, ok.body);
    const [row] = await t.byExternal(sourcedId);
    assert.equal(await t.audits(row.id, "ROSTER_USER_CREATED"), 1);
    assert.equal(await rosterWriteFailures("staff_upsert"), failuresBefore + 1, "a clean write is not counted");

    // An update whose audit append fails leaves the account as it was.
    const renamed = { ...payload, record: { ...record, givenName: "Renamed" } };
    assertGeneric500(await t.post("/internal/roster/users/upsert", renamed, UNAUDITABLE));
    assert.equal((await t.byExternal(sourcedId))[0].name, row.name);
    assert.equal(await t.audits(row.id, "ROSTER_USER_UPDATED"), 0);
  } finally {
    await t.close();
  }
});

test("deactivate (both routes): a failed audit append keeps the account active and its sessions", { skip: SKIP }, async () => {
  const t = await setup();
  try {
    const sourcedId = `d-${crypto.randomBytes(4).toString("hex")}`;
    const record = { sourcedId, givenName: "Bo", familyName: "Staff", email: `${sourcedId}@sis.test`, primaryRole: "teacher" };
    const created = await t.post("/internal/roster/users/upsert", { tenantId: t.tenant.id, provider: "oneroster", record });
    assert.equal(created.statusCode, 200, created.body);
    const [row] = await t.byExternal(sourcedId);
    await t.mkSession(row.id);

    assertGeneric500(
      await t.post("/internal/roster/users/deactivate", { tenantId: t.tenant.id, sourcedId }, UNAUDITABLE),
    );
    assertGeneric500(
      await t.post(
        "/internal/roster/users/upsert",
        { tenantId: t.tenant.id, provider: "oneroster", record: { ...record, enabled: false } },
        UNAUDITABLE,
      ),
    );
    assert.equal((await t.byExternal(sourcedId))[0].deactivatedAt, null, "deactivation rolled back");
    assert.equal(await t.sessionsOf(row.id), 1, "session revocation rolled back");
    assert.equal(await t.audits(row.id, "ROSTER_USER_DEACTIVATED"), 0);

    const ok = await t.post("/internal/roster/users/deactivate", { tenantId: t.tenant.id, sourcedId });
    assert.equal(ok.statusCode, 200, ok.body);
    assert.ok((await t.byExternal(sourcedId))[0].deactivatedAt);
    assert.equal(await t.audits(row.id, "ROSTER_USER_DEACTIVATED"), 1);
  } finally {
    await t.close();
  }
});

test("student upsert and deactivate: a failed audit append leaves no learner and no deactivation", { skip: SKIP }, async () => {
  const t = await setup();
  try {
    await t.db
      .insert(t.dbm.tenantStudentDataConsent)
      .values({ tenantId: t.tenant.id, basis: "district_collected_parental_consent" } as any);
    const sourcedId = `s-${crypto.randomBytes(4).toString("hex")}`;
    const record = { sourcedId, givenName: "Kim", familyName: "Learner", primaryRole: "student", grades: ["03"] };
    const payload = { tenantId: t.tenant.id, provider: "oneroster", record };

    assertGeneric500(await t.post("/internal/roster/users/upsert", payload, UNAUDITABLE));
    assert.deepEqual(await t.byExternal(sourcedId), [], "no unaudited learner account");

    const ok = await t.post("/internal/roster/users/upsert", payload);
    assert.equal(ok.statusCode, 200, ok.body);
    const [learner] = await t.byExternal(sourcedId);
    assert.equal(learner.role, "LEARNER");
    assert.equal(await t.audits(learner.id, "ROSTER_USER_CREATED"), 1);

    const off = { ...payload, record: { ...record, enabled: false } };
    assertGeneric500(await t.post("/internal/roster/users/upsert", off, UNAUDITABLE));
    assert.equal((await t.byExternal(sourcedId))[0].deactivatedAt, null);
    assert.equal(await t.audits(learner.id, "ROSTER_USER_DEACTIVATED"), 0);
  } finally {
    await t.close();
  }
});
