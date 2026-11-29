/**
 * E2E-11 / LJ-D1 — the placement-consent reminder on
 * POST /api/comms/internal/recommendation-pending.
 *
 * recommendation-svc sends `reminder: { stage, servedLevel }` at 24 h and at
 * 72 h for a placement card the parent has not answered. Through the real
 * route:
 *   - the reminder is its own in-app notification, and says which level
 *     lessons use meanwhile and that nothing changes without approval;
 *   - a level that is not a grade band is never echoed to the parent;
 *   - an unknown stage is refused;
 *   - (Postgres) the first announcement's 24 h digest does not swallow the
 *     reminder, the same stage sent twice lands once, and both stages land.
 *
 * The Postgres cases skip without DATABASE_URL.
 */
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";
import Fastify from "fastify";
import { renderTemplate } from "../src/lib/templates.js";
import { PLACEMENT_REMINDER_DIGEST_MS, placementInUseSentence, registerNotificationRoutes } from "../src/routes/notifications.js";

const INTERNAL_KEY = process.env.INTERNAL_SERVICE_KEY || "aivo-internal-dev-key";
const ROUTE = "/api/comms/internal/recommendation-pending";
const HOUR_MS = 60 * 60 * 1000;

function fakeDb(existingRows: Array<{ id: string }>) {
  const inserted: Record<string, unknown>[] = [];
  const db = {
    select: () => ({ from: () => ({ where: () => ({ limit: async () => existingRows }) }) }),
    insert: () => ({
      values: (v: Record<string, unknown>) => {
        inserted.push(v);
        return { returning: async () => [{ id: "n-1", ...v }] };
      },
    }),
  };
  return { db, inserted };
}

async function buildApp(db: unknown) {
  const app = Fastify({ logger: false });
  registerNotificationRoutes(app, db);
  await app.ready();
  return app;
}

const PAYLOAD = {
  parentId: "11111111-1111-4111-8111-111111111111",
  parentEmail: null,
  learnerId: "22222222-2222-4222-8222-222222222222",
  learnerName: "Sky",
  count: 1,
  topTitle: "Update math placement to grade 5 (parent consent required)",
};

test("the reminder says which level lessons use and that nothing changes without approval", async () => {
  const { db, inserted } = fakeDb([]);
  const app = await buildApp(db);
  const res = await app.inject({
    method: "POST",
    url: ROUTE,
    headers: { "x-internal-key": INTERNAL_KEY },
    payload: { ...PAYLOAD, reminder: { stage: "24h", servedLevel: "7" } },
  });
  assert.equal(res.statusCode, 200, res.body);
  assert.equal(res.json().status, "created");
  assert.equal(inserted.length, 1);
  assert.equal(inserted[0]!.template, "placement_consent_reminder");
  assert.equal(inserted[0]!.category, "recommendations");
  assert.equal(inserted[0]!.title, "Reminder: a placement decision still needs your answer");
  assert.equal(
    inserted[0]!.body,
    "Starting with: Update math placement to grade 5 (parent consent required). " +
      "Lessons keep using grade 7 until you decide. Nothing changes until you approve it.",
  );
  assert.equal(inserted[0]!.link, `/parent/learners/${PAYLOAD.learnerId}#recommendations`);
  await app.close();
});

test("several unanswered placements fold into one reminder with a count", async () => {
  const { db, inserted } = fakeDb([]);
  const app = await buildApp(db);
  await app.inject({
    method: "POST",
    url: ROUTE,
    headers: { "x-internal-key": INTERNAL_KEY },
    payload: { ...PAYLOAD, count: 2, reminder: { stage: "72h", servedLevel: null } },
  });
  assert.equal(inserted[0]!.title, "Reminder: 2 placement decisions still need your answer");
  assert.match(String(inserted[0]!.body), /Lessons keep using the current level until you decide\./);
  await app.close();
});

test("a served level that is not a grade band is never echoed to the parent", async () => {
  for (const servedLevel of ["<b>9</b>", "13", "grade 7", 7, { band: "7" }]) {
    const { db, inserted } = fakeDb([]);
    const app = await buildApp(db);
    const res = await app.inject({
      method: "POST",
      url: ROUTE,
      headers: { "x-internal-key": INTERNAL_KEY },
      payload: { ...PAYLOAD, reminder: { stage: "24h", servedLevel } },
    });
    assert.equal(res.statusCode, 200);
    assert.match(String(inserted[0]!.body), /Lessons keep using the current level until you decide\./);
    await app.close();
  }
  assert.equal(placementInUseSentence("K"), "Lessons keep using kindergarten level until you decide.");
  assert.equal(placementInUseSentence("12"), "Lessons keep using grade 12 until you decide.");
});

test("an unknown reminder stage is refused, and a suppressed reminder says why", async () => {
  const bad = fakeDb([]);
  const badApp = await buildApp(bad.db);
  for (const reminder of [{ stage: "48h" }, { servedLevel: "7" }, "24h", true]) {
    const res = await badApp.inject({ method: "POST", url: ROUTE, headers: { "x-internal-key": INTERNAL_KEY }, payload: { ...PAYLOAD, reminder } });
    assert.equal(res.statusCode, 400, JSON.stringify(reminder));
  }
  assert.equal(bad.inserted.length, 0);
  await badApp.close();

  const dup = fakeDb([{ id: "existing-reminder" }]);
  const dupApp = await buildApp(dup.db);
  const res = await dupApp.inject({
    method: "POST",
    url: ROUTE,
    headers: { "x-internal-key": INTERNAL_KEY },
    payload: { ...PAYLOAD, reminder: { stage: "24h", servedLevel: "7" } },
  });
  assert.deepEqual(res.json(), { status: "suppressed", reason: "reminder_digest" });
  assert.equal(dup.inserted.length, 0);
  await dupApp.close();
});

test("the reminder email names the level in use and keeps the approval promise", () => {
  const email = renderTemplate("recommendation_pending", {
    learnerName: "Sky",
    count: 1,
    topTitle: "Update math placement to grade 5",
    reviewUrl: "https://app.example/parent/learners/l1#recommendations",
    reminder: true,
    inUse: placementInUseSentence("7"),
  });
  assert.equal(email.subject, "Reminder: a placement decision still needs your answer for Sky");
  assert.match(email.html, /Lessons keep using grade 7 until you decide\./);
  assert.match(email.html, /Nothing changes until you approve it\./);
  assert.match(email.text, /Lessons keep using grade 7 until you decide\. Nothing changes until you approve it\./);
  // Without the reminder flag the first announcement is unchanged.
  const first = renderTemplate("recommendation_pending", { learnerName: "Sky", count: 1, topTitle: "x", reviewUrl: "https://app.example/x" });
  assert.match(first.subject, /A learning recommendation awaits your approval for Sky/);
});

test("the reminder digest is shorter than the gap between the two stages", () => {
  assert.ok(PLACEMENT_REMINDER_DIGEST_MS < 48 * HOUR_MS, "the 72 h reminder must not be swallowed by the 24 h one");
  assert.ok(PLACEMENT_REMINDER_DIGEST_MS > 12 * HOUR_MS, "a retried stage must still be suppressed");
});

/* ------------------------------ real Postgres ------------------------------ */

const url = process.env.DATABASE_URL;
const SKIP = !url;
let db: any;
let app: any;
let tenantId = "";
let parentId = "";
let learnerId = "";

before(async () => {
  if (SKIP) return;
  const { createDb, tenants, users, learners } = await import("@aivo/db");
  db = createDb(url!);
  const stamp = crypto.randomBytes(4).toString("hex");
  const [t] = await db.insert(tenants).values({ name: `e2e11 comms ${stamp}`, type: "B2C_FAMILY" } as any).returning();
  tenantId = t.id;
  const [p] = await db.insert(users).values({ tenantId, email: `e2e11-comms-${stamp}@test.local`, name: "Synthetic Guardian", role: "PARENT" } as any).returning();
  parentId = p.id;
  const [l] = await db.insert(learners).values({ tenantId, userId: parentId, parentId, name: "Synthetic Learner", gradeLevel: "7" } as any).returning();
  learnerId = l.id;
  app = await buildApp(db);
});

after(async () => {
  if (SKIP) return;
  await app.close();
  const { sql } = await import("drizzle-orm");
  await db.execute(sql`DELETE FROM parent_in_app_notifications WHERE parent_id = ${parentId}::uuid`);
  await db.execute(sql`DELETE FROM learners WHERE id = ${learnerId}::uuid`);
  await db.execute(sql`DELETE FROM users WHERE id = ${parentId}::uuid`);
  await db.execute(sql`DELETE FROM tenants WHERE id = ${tenantId}::uuid`);
  await (db as any).$client?.end?.();
});

async function post(body: Record<string, unknown>) {
  const res = await app.inject({
    method: "POST",
    url: ROUTE,
    headers: { "x-internal-key": INTERNAL_KEY },
    payload: { parentId, parentEmail: null, learnerId, learnerName: "Sky", count: 1, topTitle: "Update math placement to grade 5", ...body },
  });
  assert.equal(res.statusCode, 200, res.body);
  return res.json() as { status: string; reason?: string };
}

async function stored() {
  const { sql } = await import("drizzle-orm");
  const r = await db.execute(
    sql`SELECT template, title FROM parent_in_app_notifications WHERE parent_id = ${parentId}::uuid ORDER BY created_at`,
  );
  return (Array.isArray(r) ? r : r.rows) as Array<{ template: string; title: string }>;
}

test("Postgres: the announcement's digest does not swallow the reminder; each stage lands once", { skip: SKIP }, async () => {
  const { sql } = await import("drizzle-orm");
  // The first announcement, then the 24 h reminder inside the announcement's 24 h digest.
  assert.equal((await post({})).status, "created");
  assert.deepEqual(await post({}), { status: "suppressed", reason: "digest_24h" });
  assert.equal((await post({ reminder: { stage: "24h", servedLevel: "7" } })).status, "created");
  // The same stage again (a retried pass): suppressed, no second row.
  assert.deepEqual(await post({ reminder: { stage: "24h", servedLevel: "7" } }), { status: "suppressed", reason: "reminder_digest" });
  assert.deepEqual((await stored()).map((row) => row.template), ["recommendation_pending", "placement_consent_reminder"]);

  // 48 hours later the 72 h reminder is due: the first reminder is outside the reminder digest.
  await db.execute(
    sql`UPDATE parent_in_app_notifications SET created_at = created_at - interval '48 hours' WHERE parent_id = ${parentId}::uuid`,
  );
  assert.equal((await post({ reminder: { stage: "72h", servedLevel: "7" } })).status, "created");
  assert.deepEqual((await stored()).map((row) => row.template), [
    "recommendation_pending",
    "placement_consent_reminder",
    "placement_consent_reminder",
  ]);
});
