/**
 * F-20 — team-invite email must FAIL LOUD, never silently drop.
 *
 * The old sendTeamInviteEmail returned early when COMMS_SVC_URL was unset, so a
 * missing messaging service silently swallowed every invitation email. This
 * suite boots family-svc against a real Postgres and proves the new behavior:
 *
 *   - COMMS_SVC_URL unset (dev)    → a durable `email_outbox` row is enqueued
 *                                     (status "pending") and the invite response
 *                                     carries emailDelivery.status = "pending".
 *   - COMMS_SVC_URL set but failing → the outbox row is marked "failed" and the
 *                                     invite response carries
 *                                     emailDelivery.status = "failed" (loud).
 *   - COMMS_SVC_URL set + OK        → the outbox row is marked "sent" and the
 *                                     invite response carries
 *                                     emailDelivery.status = "sent".
 *
 * Skips without DATABASE_URL (same opt-in pattern as the other DB-gated suites).
 */
import { test, after, beforeEach, afterEach } from "node:test";
import assert from "node:assert/strict";
import { dbSuiteSkip } from "./helpers/db-gate.js";

const SKIP = dbSuiteSkip();

let _shared: { app: any; db: any } | null = null;
let _teardown: (() => Promise<void>) | null = null;
const realFetch = globalThis.fetch;

async function bootstrap() {
  if (_shared) return _shared;
  const Fastify = (await import("fastify")).default;
  const { provisionTestDatabase } = await import("@aivo/db");
  const { initKeys } = await import("@aivo/security");
  const { registerLearnerTeamRoutes } = await import("../src/routes/learner-team.js");
  await initKeys();
  const { db, teardown } = await provisionTestDatabase();
  const app = Fastify({ logger: false });
  (app as any).db = db;
  await registerLearnerTeamRoutes(app);
  await app.ready();
  _teardown = async () => {
    await app.close();
    await teardown();
  };
  _shared = { app, db };
  return _shared;
}

after(async () => {
  if (_teardown) await _teardown();
  _shared = null;
  _teardown = null;
});

const savedCommsUrl = process.env.COMMS_SVC_URL;
const savedNodeEnv = process.env.NODE_ENV;
beforeEach(() => {
  delete process.env.COMMS_SVC_URL;
});
afterEach(() => {
  globalThis.fetch = realFetch;
  if (savedCommsUrl === undefined) delete process.env.COMMS_SVC_URL;
  else process.env.COMMS_SVC_URL = savedCommsUrl;
  if (savedNodeEnv === undefined) delete process.env.NODE_ENV;
  else process.env.NODE_ENV = savedNodeEnv;
});

let counter = 0;
function uniq(p: string) {
  counter += 1;
  return `${p}-${Date.now()}-${counter}`;
}

async function tokenFor(claims: Record<string, unknown>) {
  const { signJWT } = await import("@aivo/security");
  return signJWT(claims, "10m");
}

/** Pro plan so caregiver invites are allowed by the seat matrix. */
async function setupLearner(db: any) {
  const { tenants, users, learners, learnerPlanAssignments } = await import("@aivo/db");
  const { PLAN_CATALOG_VERSION } = await import("@aivo/billing-entitlements");
  const [t] = await db.insert(tenants).values({ name: uniq("fam"), type: "B2C_FAMILY" } as any).returning();
  const [parent] = await db
    .insert(users)
    .values({ tenantId: t.id, name: "Parent", role: "PARENT", email: `${uniq("parent")}@test.local`, emailVerified: true } as any)
    .returning();
  const [learnerUser] = await db
    .insert(users)
    .values({ tenantId: t.id, name: "Kid", role: "LEARNER", email: `${uniq("kid")}@test.local` } as any)
    .returning();
  const [learner] = await db
    .insert(learners)
    .values({ tenantId: t.id, userId: learnerUser.id, parentId: parent.id, name: "Kid" } as any)
    .returning();
  await db
    .insert(learnerPlanAssignments)
    .values({
      learnerId: learner.id,
      tenantId: t.id,
      accountOwnerId: parent.id,
      planId: "pro",
      planVersion: PLAN_CATALOG_VERSION,
      status: "active",
      sponsorshipType: "consumer",
    } as any)
    .returning();
  const token = await tokenFor({ sub: parent.id, tenantId: t.id, role: "PARENT", email: parent.email });
  return { tenantId: t.id, learnerId: learner.id, token };
}

function inviteCaregiver(app: any, token: string, learnerId: string, email: string) {
  return app.inject({
    method: "POST",
    url: `/api/learners/${learnerId}/team/caregivers/invite`,
    headers: { authorization: `Bearer ${token}` },
    payload: { email },
  });
}

async function outboxFor(db: any, email: string) {
  const { emailOutbox } = await import("@aivo/db");
  const { eq } = await import("drizzle-orm");
  return db.select().from(emailOutbox).where(eq(emailOutbox.toEmail, email));
}

test("COMMS_SVC_URL unset (dev): invite enqueues a pending outbox row, response reports pending", { skip: SKIP }, async () => {
  const { app, db } = await bootstrap();
  const { learnerId, token } = await setupLearner(db);
  const email = `${uniq("cg")}@x.local`;

  const res = await inviteCaregiver(app, token, learnerId, email);
  assert.equal(res.statusCode, 201, "invite is still created (seat reserved)");
  const body = res.json();
  assert.ok(body.emailDelivery, "response carries an emailDelivery outcome (not silent)");
  assert.equal(body.emailDelivery.status, "pending");

  const rows = await outboxFor(db, email);
  assert.equal(rows.length, 1, "a durable outbox row was recorded");
  assert.equal(rows[0].status, "pending");
  assert.equal(rows[0].templateAlias, "collaboration_invite");
});

test("COMMS_SVC_URL unset in PRODUCTION: fail loud — invite reports failed, outbox pending, no silent drop", { skip: SKIP }, async () => {
  const { app, db } = await bootstrap();
  const { learnerId, token } = await setupLearner(db);
  const email = `${uniq("cg")}@x.local`;

  process.env.NODE_ENV = "production";
  delete process.env.COMMS_SVC_URL;
  // Prove no network call is attempted for the genuinely-unconfigured prod path.
  let fetched = false;
  globalThis.fetch = (async () => {
    fetched = true;
    return { ok: true, status: 200, json: async () => ({}), text: async () => "" } as any;
  }) as typeof fetch;

  const res = await inviteCaregiver(app, token, learnerId, email);
  assert.equal(res.statusCode, 201, "invite still created");
  assert.equal(res.json().emailDelivery.status, "failed", "delivery failure is surfaced (not silent)");
  assert.match(String(res.json().emailDelivery.reason), /not configured/i);
  assert.equal(fetched, false, "no send attempted when comms-svc is unconfigured");

  const rows = await outboxFor(db, email);
  assert.equal(rows.length, 1, "the attempt is durably recorded even when unconfigured");
  assert.equal(rows[0].status, "pending");
});

test("comms-svc reachable + OK: invite marks the outbox row sent and reports sent", { skip: SKIP }, async () => {
  const { app, db } = await bootstrap();
  const { learnerId, token } = await setupLearner(db);
  const email = `${uniq("cg")}@x.local`;

  process.env.COMMS_SVC_URL = "http://comms.test";
  const calls: string[] = [];
  globalThis.fetch = (async (url: any) => {
    calls.push(String(url));
    return { ok: true, status: 200, json: async () => ({ status: "sent", messageId: "m-1" }), text: async () => "" } as any;
  }) as typeof fetch;

  const res = await inviteCaregiver(app, token, learnerId, email);
  assert.equal(res.statusCode, 201);
  assert.equal(res.json().emailDelivery.status, "sent");
  assert.ok(calls.some((u) => u.includes("/api/comms/internal/team-invite")), "posted to comms-svc");

  const rows = await outboxFor(db, email);
  assert.equal(rows.length, 1);
  assert.equal(rows[0].status, "sent");
  assert.equal(rows[0].providerMessageId, "m-1");
});

test("comms-svc reachable but rejects: invite marks the outbox row failed and reports failed (loud)", { skip: SKIP }, async () => {
  const { app, db } = await bootstrap();
  const { learnerId, token } = await setupLearner(db);
  const email = `${uniq("cg")}@x.local`;

  process.env.COMMS_SVC_URL = "http://comms.test";
  globalThis.fetch = (async () =>
    ({ ok: false, status: 500, json: async () => ({ error: "boom" }), text: async () => "boom" }) as any) as typeof fetch;

  const res = await inviteCaregiver(app, token, learnerId, email);
  // Invite still created (seat reserved), but the delivery failure is SURFACED.
  assert.equal(res.statusCode, 201);
  assert.equal(res.json().emailDelivery.status, "failed");
  assert.match(String(res.json().emailDelivery.reason), /rejected by the messaging service/i);

  const rows = await outboxFor(db, email);
  assert.equal(rows.length, 1);
  assert.equal(rows[0].status, "failed");
  assert.match(String(rows[0].lastError), /HTTP 500/);
});

test("comms-svc unreachable (network error): invite reports failed and records the outbox row", { skip: SKIP }, async () => {
  const { app, db } = await bootstrap();
  const { learnerId, token } = await setupLearner(db);
  const email = `${uniq("cg")}@x.local`;

  process.env.COMMS_SVC_URL = "http://comms.test";
  globalThis.fetch = (async () => {
    throw new Error("ECONNREFUSED");
  }) as typeof fetch;

  const res = await inviteCaregiver(app, token, learnerId, email);
  assert.equal(res.statusCode, 201);
  assert.equal(res.json().emailDelivery.status, "failed");

  const rows = await outboxFor(db, email);
  assert.equal(rows.length, 1);
  assert.equal(rows[0].status, "failed");
  assert.match(String(rows[0].lastError), /ECONNREFUSED/);
});
