/**
 * D11: GET /api/family/learners/:learnerId/detail carries the stored grade
 * (`gradeLevel`) and how it was chosen (`gradeSource`), additively, next to
 * the `gradeBand` it already sent. The web adapter
 * (apps/web/src/lib/api/wire/family.ts placementFields) reads both.
 *
 * Pinned against real Postgres, synthetic rows in a throwaway tenant:
 *   1. a placed learner: gradeLevel as stored, gradeSource as stored;
 *   2. no stored grade: gradeLevel ABSENT, gradeSource null (unknown, never
 *      a guess); a grade stored without a source keeps gradeSource null
 *      (a spelling outside the known set is pinned in grade-display.test.ts);
 *   3. the existing fields are unchanged (gradeBand, guardianIds).
 *
 * Skips when DATABASE_URL is not set (repo convention; fails under
 * AIVO_REQUIRE_DB_CERTIFICATION=1).
 */
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { dbSuiteSkip } from "./helpers/db-gate.js";

const SKIP = dbSuiteSkip();

let ctx: { app: any; db: any; parentToken: string; placed: string; unplaced: string; oddSource: string; parentId: string };

async function detail(learnerId: string) {
  const res = await ctx.app.inject({
    method: "GET",
    url: `/api/family/learners/${learnerId}/detail`,
    headers: { authorization: `Bearer ${ctx.parentToken}` },
  });
  return { status: res.statusCode as number, body: res.json() as any };
}

before(async () => {
  if (SKIP) return;
  const Fastify = (await import("fastify")).default;
  const dbm: any = await import("@aivo/db");
  const sec: any = await import("@aivo/security");
  const { registerReportsRecsRoutes } = await import("../src/routes/reports-recs.js");
  await sec.initKeys();
  const db = dbm.createDb(process.env.DATABASE_URL!);
  const app = Fastify({ logger: false });
  (app as any).db = db;
  await registerReportsRecsRoutes(app);
  await app.ready();

  const tenantId = randomUUID();
  const parentId = randomUUID();
  const users = [randomUUID(), randomUUID(), randomUUID()];
  const [placed, unplaced, oddSource] = [randomUUID(), randomUUID(), randomUUID()];
  await db.insert(dbm.tenants).values({ id: tenantId, name: "detail grade", slug: `dgp-${tenantId}` });
  await db.insert(dbm.users).values([
    { id: parentId, tenantId, name: "Parent", email: `${parentId}@detail.test`, role: "PARENT" },
    ...users.map((id, i) => ({ id, tenantId, name: `Kid ${i}`, role: "LEARNER" })),
  ]);
  await db.insert(dbm.learners).values([
    { id: placed, tenantId, userId: users[0], name: "Placed Kid", parentId, gradeLevel: "Grade 4", gradeSource: "parent_selected" },
    { id: unplaced, tenantId, userId: users[1], name: "Unplaced Kid", parentId },
    // A grade stored before 0382: no recorded source.
    { id: oddSource, tenantId, userId: users[2], name: "Legacy Kid", parentId, gradeLevel: "K" },
  ]);
  const parentToken = await sec.signJWT({ sub: parentId, role: "PARENT", tenantId, email: `${parentId}@detail.test` }, "10m");
  ctx = { app, db, parentToken, placed, unplaced, oddSource, parentId };
});

after(async () => {
  if (SKIP) return;
  await ctx?.app?.close();
});

test("detail carries the stored grade and its source next to the band", { skip: SKIP }, async () => {
  const { status, body } = await detail(ctx.placed);
  assert.equal(status, 200);
  assert.equal(body.gradeLevel, "Grade 4");
  assert.equal(body.gradeSource, "parent_selected");
  assert.equal(body.gradeBand, "Grade 4");
  assert.deepEqual(body.guardianIds, [ctx.parentId]);
});

test("an unknown grade is absent and an unknown source is null, never a guess", { skip: SKIP }, async () => {
  const none = await detail(ctx.unplaced);
  assert.equal(none.status, 200);
  assert.ok(!("gradeLevel" in none.body), "no stored grade: gradeLevel is absent");
  assert.equal(none.body.gradeSource, null);
  assert.equal(none.body.gradeBand, "");
  const odd = await detail(ctx.oddSource);
  assert.equal(odd.status, 200);
  assert.equal(odd.body.gradeLevel, "K");
  assert.equal(odd.body.gradeSource, null, "a grade with no recorded source: the source is unknown");
});
