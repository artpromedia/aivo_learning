/**
 * D2 (owner accepted the recommended default on 2026-11-15) — the learner's
 * session-summaries list GET /api/learning/lesson-shell/summaries/:learnerId
 * takes an optional `month=YYYY-MM` (UTC, by the summary's createdAt).
 *
 *   • with it: `{ month, summaries, truncated }` holding only that UTC
 *     month, bounded at 500 with `truncated: true` when the month held more;
 *   • a malformed month is a 400 `invalid_month`;
 *   • without it (every existing caller): the bare array of the newest 20.
 *
 * DB-gated: skipped without DATABASE_URL; FAILS without one under
 * AIVO_REQUIRE_DB_CERTIFICATION=1.
 */
process.env.NODE_ENV = "test";

import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { dbSuiteSkip } from "../src/routes/__tests__/helpers/db-gate.js";

const SKIP = dbSuiteSkip();
const RUN = randomUUID().slice(0, 8);

let app: any;
let db: any;
let closeDb: any;
const ids: Record<string, string> = {};

before(async () => {
  if (SKIP) return;
  const { initKeys, signJWT } = await import("@aivo/security");
  await initKeys();
  const dbmod = await import("@aivo/db");
  closeDb = dbmod.closeDb;
  db = dbmod.createDb(process.env.DATABASE_URL!);
  const Fastify = (await import("fastify")).default;
  const { registerLessonShellRoutes } = await import("../src/routes/lesson-shell.js");
  const { extractAuth } = await import("../src/lib/tenant.js");
  app = Fastify({ logger: false });
  app.addHook("onRequest", async (req: any) => {
    const auth = await extractAuth(req);
    if (auth?.sub) req.auth = auth;
  });
  registerLessonShellRoutes(app, db);
  await app.ready();

  const { tenants, users, learners, lessonSessionSummaries } = dbmod;
  const [t] = await db.insert(tenants).values({ name: `d2-sum-${RUN}`, type: "B2C_FAMILY" } as any).returning();
  const [parent] = await db
    .insert(users)
    .values({ tenantId: t.id, name: "D2 Parent", email: `d2s-p-${RUN}@test.local`, role: "PARENT" } as any)
    .returning();
  const mkLearner = async (tag: string) => {
    const [u] = await db
      .insert(users)
      .values({ tenantId: t.id, name: `D2 ${tag}`, email: `d2s-${tag}-${RUN}@test.local`, role: "LEARNER" } as any)
      .returning();
    const [l] = await db
      .insert(learners)
      .values({ tenantId: t.id, userId: u.id, parentId: parent.id, name: `D2 ${tag}`, gradeLevel: "3" } as any)
      .returning();
    return l.id as string;
  };
  ids.busy = await mkLearner("busy");
  ids.edge = await mkLearner("edge");
  ids.token = await signJWT({ sub: parent.id, tenantId: t.id, role: "PARENT" });

  const row = (learnerId: string, createdAt: Date, subject = "math") => ({
    lessonSessionId: randomUUID(),
    tenantId: t.id,
    learnerId,
    tutorSlug: "nova",
    subject,
    skillCode: "3.NF.d",
    completed: true,
    summary: { lesson: subject },
    createdAt,
  });
  const rows: any[] = [];
  const march = Date.UTC(2026, 2, 1);
  for (let i = 0; i < 502; i += 1) rows.push(row(ids.busy, new Date(march + i * 60 * 60_000)));
  const april = Date.UTC(2026, 3, 1);
  for (let i = 0; i < 30; i += 1) rows.push(row(ids.busy, new Date(april + i * 60 * 60_000)));
  rows.push(row(ids.edge, new Date(Date.UTC(2026, 4, 1) - 1), "before"));
  rows.push(row(ids.edge, new Date(Date.UTC(2026, 4, 1)), "first"));
  rows.push(row(ids.edge, new Date(Date.UTC(2026, 5, 1) - 1), "last"));
  rows.push(row(ids.edge, new Date(Date.UTC(2026, 5, 1)), "after"));
  for (let i = 0; i < rows.length; i += 200) {
    await db.insert(lessonSessionSummaries).values(rows.slice(i, i + 200));
  }
});

after(async () => {
  if (app) await app.close();
  if (closeDb) await closeDb();
});

function list(learnerId: string, query = "") {
  return app.inject({
    method: "GET",
    url: `/api/learning/lesson-shell/summaries/${learnerId}${query}`,
    headers: { authorization: `Bearer ${ids.token}` },
  });
}

test("D2: a month holding more than 500 summaries answers 500 with truncated: true", { skip: SKIP }, async () => {
  const res = await list(ids.busy, "?month=2026-03");
  assert.equal(res.statusCode, 200, res.body);
  const body = res.json();
  assert.equal(body.month, "2026-03");
  assert.equal(body.truncated, true);
  assert.equal(body.summaries.length, 500);
  assert.ok(body.summaries.every((s: any) => String(s.createdAt).startsWith("2026-03")));

  const april = (await list(ids.busy, "?month=2026-04")).json();
  assert.equal(april.truncated, false);
  assert.equal(april.summaries.length, 30, "every summary of a month under the bound, not 20");
});

test("D2: the month window is UTC — first instant in, the next month's first instant out", { skip: SKIP }, async () => {
  const may = (await list(ids.edge, "?month=2026-05")).json();
  assert.deepEqual(may.summaries.map((s: any) => s.subject).sort(), ["first", "last"]);
  const april = (await list(ids.edge, "?month=2026-04")).json();
  assert.deepEqual(april.summaries.map((s: any) => s.subject), ["before"]);
  const june = (await list(ids.edge, "?month=2026-06")).json();
  assert.deepEqual(june.summaries.map((s: any) => s.subject), ["after"]);
});

test("D2: a malformed month is a 400 invalid_month", { skip: SKIP }, async () => {
  for (const bad of ["2026-13", "2026-00", "2026-3", "2026-03-01", "current", ""]) {
    const res = await list(ids.edge, `?month=${encodeURIComponent(bad)}`);
    assert.equal(res.statusCode, 400, `${bad}: ${res.body}`);
    assert.equal(res.json().code, "invalid_month", bad);
  }
});

test("D2: an existing caller (no month) still gets the bare array of the newest 20", { skip: SKIP }, async () => {
  const res = await list(ids.busy);
  assert.equal(res.statusCode, 200);
  const body = res.json();
  assert.ok(Array.isArray(body));
  assert.equal(body.length, 20);
  assert.ok(body.every((s: any) => String(s.createdAt).startsWith("2026-04")), "the newest 20");
});
