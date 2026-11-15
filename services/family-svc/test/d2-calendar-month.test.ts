/**
 * D2 (owner accepted the recommended default on 2026-11-15) — the family
 * calendar route GET /api/family/learners/:learnerId/calendar takes an
 * optional `month=YYYY-MM` (UTC).
 *
 *   • with it: `{ month, events, truncated }` holding only that UTC month's
 *     sessions (the first instant of the month in, the first instant of the
 *     next out), bounded at 500 with `truncated: true` when the month held
 *     more, plus the caller's own created events of that month;
 *   • a malformed month is a 400 `invalid_month`;
 *   • without it (an old client): the bare array of the newest 20 sessions,
 *     exactly as before.
 *
 * DB-gated: skipped without DATABASE_URL.
 */
import { test, after } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { dbSuiteSkip } from "./helpers/db-gate.js";

const SKIP = dbSuiteSkip();
const RUN = randomUUID().slice(0, 8);

let _shared: { app: any; db: any; ids: Record<string, string> } | null = null;
let _teardown: (() => Promise<void>) | null = null;

async function bootstrap() {
  if (_shared) return _shared;
  const Fastify = (await import("fastify")).default;
  const { provisionTestDatabase } = await import("@aivo/db");
  const { initKeys, signJWT } = await import("@aivo/security");
  const { registerReportsRecsRoutes } = await import("../src/routes/reports-recs.js");
  const schema = await import("@aivo/db");
  await initKeys();
  const { db, teardown } = await provisionTestDatabase();
  const app = Fastify({ logger: false });
  (app as any).db = db;
  await registerReportsRecsRoutes(app);
  await app.ready();

  const [tenant] = await db.insert(schema.tenants).values({ name: `D2Cal ${RUN}`, type: "B2C_FAMILY" }).returning();
  const mk = async (role: string, tag: string) =>
    (await db.insert(schema.users).values({ tenantId: tenant.id, name: `D2 ${tag}`, role, email: `d2cal-${tag}-${RUN}@test.local` }).returning())[0];
  const parent = await mk("PARENT", "p");
  const busyUser = await mk("LEARNER", "b");
  const edgeUser = await mk("LEARNER", "e");
  const [busy] = await db.insert(schema.learners).values({ tenantId: tenant.id, userId: busyUser.id, parentId: parent.id, name: "Busy" }).returning();
  const [edge] = await db.insert(schema.learners).values({ tenantId: tenant.id, userId: edgeUser.id, parentId: parent.id, name: "Edge" }).returning();

  // Busy: 502 sessions in March 2026 (UTC), 30 in April 2026.
  const rows: any[] = [];
  const march = Date.UTC(2026, 2, 1);
  for (let i = 0; i < 502; i += 1) {
    rows.push({ tenantId: tenant.id, learnerId: busy.id, tutorSku: "sage", subject: "math", startedAt: new Date(march + i * 60 * 60_000) });
  }
  const april = Date.UTC(2026, 3, 1);
  for (let i = 0; i < 30; i += 1) {
    rows.push({ tenantId: tenant.id, learnerId: busy.id, tutorSku: "sage", subject: "math", startedAt: new Date(april + i * 60 * 60_000) });
  }
  // Edge: one session on each side of every UTC month boundary of May 2026.
  const edges = [
    ["before", Date.UTC(2026, 4, 1) - 1], // 2026-04-30T23:59:59.999Z
    ["first", Date.UTC(2026, 4, 1)], // 2026-05-01T00:00:00.000Z
    ["last", Date.UTC(2026, 5, 1) - 1], // 2026-05-31T23:59:59.999Z
    ["after", Date.UTC(2026, 5, 1)], // 2026-06-01T00:00:00.000Z
  ] as const;
  const edgeIds: Record<string, string> = {};
  for (const [tag, at] of edges) {
    const [row] = await db
      .insert(schema.lessonSessions)
      .values({ tenantId: tenant.id, learnerId: edge.id, tutorSku: "sage", subject: tag, startedAt: new Date(at) } as any)
      .returning();
    edgeIds[tag] = row.id;
  }
  for (let i = 0; i < rows.length; i += 200) {
    await db.insert(schema.lessonSessions).values(rows.slice(i, i + 200) as any);
  }
  // Parent-created events in May and June.
  await db.insert(schema.webCalendarEvents).values([
    { id: `evt-may-${RUN}`, tenantId: tenant.id, teacherUserId: parent.id, data: { title: "May visit", date: "2026-05-10", kind: "meeting" } },
    { id: `evt-jun-${RUN}`, tenantId: tenant.id, teacherUserId: parent.id, data: { title: "June visit", date: "2026-06-10", kind: "meeting" } },
  ] as any);

  const ids: Record<string, string> = {
    busy: busy.id,
    edge: edge.id,
    ...Object.fromEntries(Object.entries(edgeIds).map(([k, v]) => [`edge_${k}`, v])),
    token: await signJWT({ sub: parent.id, role: "PARENT", tenantId: tenant.id }, "10m"),
  };
  _teardown = async () => {
    await app.close();
    await teardown();
  };
  _shared = { app, db, ids };
  return _shared;
}

after(async () => {
  if (_teardown) await _teardown();
  _shared = null;
  _teardown = null;
});

async function calendar(learnerId: string, query = "") {
  const { app, ids } = await bootstrap();
  return app.inject({
    method: "GET",
    url: `/api/family/learners/${learnerId}/calendar${query}`,
    headers: { authorization: `Bearer ${ids.token}` },
  });
}

test("D2: a month holding more than 500 sessions answers 500 of them with truncated: true", { skip: SKIP }, async () => {
  const { ids } = await bootstrap();
  const res = await calendar(ids.busy, "?month=2026-03");
  assert.equal(res.statusCode, 200, res.body);
  const body = res.json();
  assert.equal(body.month, "2026-03");
  assert.equal(body.truncated, true);
  assert.equal(body.events.length, 500);
  assert.ok(body.events.every((e: any) => e.startsAt.startsWith("2026-03")));

  const april = (await calendar(ids.busy, "?month=2026-04")).json();
  assert.equal(april.truncated, false);
  assert.equal(april.events.length, 30, "every session of a month under the bound, not 20");
});

test("D2: the month window is UTC — first instant in, the next month's first instant out", { skip: SKIP }, async () => {
  const { ids } = await bootstrap();
  const body = (await calendar(ids.edge, "?month=2026-05")).json();
  const sessionIds = body.events.filter((e: any) => e.kind === "ai_lesson").map((e: any) => e.id).sort();
  assert.deepEqual(sessionIds, [ids.edge_first, ids.edge_last].sort());
  assert.equal(body.truncated, false);
  // The caller's own created event of May is merged; June's is not.
  const created = body.events.filter((e: any) => e.kind === "meeting").map((e: any) => e.title);
  assert.deepEqual(created, ["May visit"]);

  const april = (await calendar(ids.edge, "?month=2026-04")).json();
  assert.deepEqual(april.events.filter((e: any) => e.kind === "ai_lesson").map((e: any) => e.id), [ids.edge_before]);
});

test("D2: a malformed month is a 400 invalid_month", { skip: SKIP }, async () => {
  const { ids } = await bootstrap();
  for (const bad of ["2026-13", "2026-00", "2026-3", "26-03", "2026-03-01", "current", ""]) {
    const res = await calendar(ids.edge, `?month=${encodeURIComponent(bad)}`);
    assert.equal(res.statusCode, 400, `${bad}: ${res.body}`);
    assert.equal(res.json().code, "invalid_month", bad);
  }
});

test("D2: an old client (no month) still gets the bare array of the newest 20 sessions", { skip: SKIP }, async () => {
  const { ids } = await bootstrap();
  const res = await calendar(ids.busy);
  assert.equal(res.statusCode, 200);
  const body = res.json();
  assert.ok(Array.isArray(body));
  const sessions = body.filter((e: any) => e.kind === "ai_lesson");
  assert.equal(sessions.length, 20);
  assert.ok(sessions.every((e: any) => e.startsAt.startsWith("2026-04")), "the newest 20");
  // Created events are merged unfiltered, as before.
  assert.equal(body.filter((e: any) => e.kind === "meeting").length, 2);
});
