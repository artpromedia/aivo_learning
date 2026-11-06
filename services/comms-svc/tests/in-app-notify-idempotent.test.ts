/**
 * Round 2 / R — identity-svc's learner-release guardian notice reaches the
 * parent through POST /api/comms/internal/in-app-notify from an
 * at-least-once outbox. With an `eventKey` the write is idempotent: one
 * parent_in_app_notifications row however often the event is redelivered.
 * Without one the route keeps its original insert-per-call behaviour.
 * Skipped without DATABASE_URL.
 */
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";

process.env.INTERNAL_SERVICE_TOKEN = "r-release-in-app-internal-token";

const url = process.env.DATABASE_URL;
const SKIP = !url;

let db: any;
let app: any;
let parentId = "";
let tenantId = "";

before(async () => {
  if (SKIP) return;
  const { createDb, tenants, users } = await import("@aivo/db");
  db = createDb(url!);
  const stamp = crypto.randomBytes(4).toString("hex");
  const [t] = await db.insert(tenants).values({ name: `R comms ${stamp}`, type: "B2B_DISTRICT" } as any).returning();
  tenantId = t.id;
  const [p] = await db
    .insert(users)
    .values({ tenantId, email: `r-parent-${stamp}@aivo.test`, name: "Pat Parent", role: "PARENT" } as any)
    .returning();
  parentId = p.id;
  const Fastify = (await import("fastify")).default;
  const { registerNotificationRoutes } = await import("../src/routes/notifications.js");
  app = Fastify({ logger: false });
  registerNotificationRoutes(app, db);
  await app.ready();
});

after(async () => {
  if (SKIP) return;
  await app.close();
  const { sql } = await import("drizzle-orm");
  await db.execute(sql`DELETE FROM parent_in_app_notifications WHERE parent_id = ${parentId}::uuid`);
  await (db as any).$client?.end?.();
});

const headers = { "content-type": "application/json", "x-internal-key": "r-release-in-app-internal-token" };

async function rows(template: string) {
  const { sql } = await import("drizzle-orm");
  const r = await db.execute(
    sql`SELECT id, title, link FROM parent_in_app_notifications WHERE parent_id = ${parentId}::uuid AND template = ${template}`,
  );
  return (Array.isArray(r) ? r : r.rows) as Array<{ id: string; title: string; link: string | null }>;
}

test("in-app-notify with eventKey writes one row however often it is redelivered", { skip: SKIP }, async () => {
  const payload = {
    parentId,
    learnerId: null,
    category: "account",
    template: "learner_released",
    title: "Maya's school access has ended",
    body: "Maya has graduated, so the school's access has ended.",
    link: "https://app.example.test/parent/billing/upgrade?learnerId=x",
    eventKey: `learner_released:${crypto.randomUUID()}:${parentId}`,
  };
  const first = await app.inject({ method: "POST", url: "/api/comms/internal/in-app-notify", headers, payload });
  assert.equal(first.statusCode, 200, first.body);
  assert.equal(first.json().status, "created");
  const again = await app.inject({ method: "POST", url: "/api/comms/internal/in-app-notify", headers, payload });
  assert.equal(again.statusCode, 200, again.body);
  assert.equal(again.json().status, "duplicate");
  const stored = await rows("learner_released");
  assert.equal(stored.length, 1);
  assert.match(stored[0].link ?? "", /evt=learner_released-/);
});

test("in-app-notify stores localizable params and the read returns them (grade_rollover)", { skip: SKIP }, async () => {
  const { sql } = await import("drizzle-orm");
  const payload = {
    parentId,
    learnerId: null,
    category: "account",
    template: "grade_rollover",
    title: "Mia is now in Grade 4 for 2027-28",
    body: "For the new school year we moved Mia up from Grade 3 to Grade 4.",
    link: "https://app.example.test/parent/learners/l1/edit",
    eventKey: `grade_rollover:${crypto.randomUUID()}:2027-28`,
    params: { learnerName: "Mia", fromGrade: "Grade 3", toGrade: "Grade 4", schoolYear: "2027-28" },
  };
  const res = await app.inject({ method: "POST", url: "/api/comms/internal/in-app-notify", headers, payload });
  assert.equal(res.statusCode, 200, res.body);
  assert.equal(res.json().status, "created");
  const r = await db.execute(
    sql`SELECT params FROM parent_in_app_notifications WHERE parent_id = ${parentId}::uuid AND template = 'grade_rollover'`,
  );
  const stored = (Array.isArray(r) ? r : r.rows) as Array<{ params: Record<string, string> | null }>;
  assert.equal(stored.length, 1);
  assert.deepEqual(stored[0].params, payload.params);
});

test("in-app-notify drops malformed params without refusing the notice", { skip: SKIP }, async () => {
  const { sql } = await import("drizzle-orm");
  const payload = {
    parentId,
    learnerId: null,
    category: "account",
    template: "grade_rollover",
    title: "Row with bad params",
    eventKey: `grade_rollover:${crypto.randomUUID()}:bad-params`,
    params: ["not", "a", "map"],
  };
  const res = await app.inject({ method: "POST", url: "/api/comms/internal/in-app-notify", headers, payload });
  assert.equal(res.statusCode, 200, res.body);
  const r = await db.execute(
    sql`SELECT params FROM parent_in_app_notifications WHERE parent_id = ${parentId}::uuid AND title = 'Row with bad params'`,
  );
  const stored = (Array.isArray(r) ? r : r.rows) as Array<{ params: unknown }>;
  assert.equal(stored.length, 1);
  assert.equal(stored[0].params, null);
});

test("in-app-notify without eventKey keeps insert-per-call", { skip: SKIP }, async () => {
  const payload = { parentId, category: "account", template: "r_plain", title: "Plain notice" };
  await app.inject({ method: "POST", url: "/api/comms/internal/in-app-notify", headers, payload });
  await app.inject({ method: "POST", url: "/api/comms/internal/in-app-notify", headers, payload });
  assert.equal((await rows("r_plain")).length, 2);
});

test("in-app-notify still refuses a caller without the internal key", { skip: SKIP }, async () => {
  const res = await app.inject({
    method: "POST",
    url: "/api/comms/internal/in-app-notify",
    headers: { "content-type": "application/json" },
    payload: { parentId, category: "account", template: "x", title: "x", eventKey: "k" },
  });
  assert.equal(res.statusCode, 401);
});
