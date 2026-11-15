/**
 * Learner and guardian names against the 255-character columns they are
 * stored in (`learners.name`, `users.name`).
 *
 * POST /api/users/learners with a 256-character name used to reach the
 * insert, fail there, and answer 500 "Failed to create learner". The parent
 * BFF reads any 5xx as "outcome unknown, retry with the same operation
 * reference", so the client retried a save that could never succeed. The
 * update route had the same gap for a rename, and the create for an org
 * admin's `guardianName`.
 *
 * Pinned here:
 *   - a name over the limit is a typed 400 { code: INVALID_NAME, detail:
 *     too_long, retryable: false }, the same answer on a retry with the same
 *     operation key, and nothing is created or changed;
 *   - a name exactly at the limit saves and reads back unchanged.
 *
 * DB-backed; skips when DATABASE_URL is unset, like the other identity-svc
 * suites.
 */
import { test, after } from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";
import { LEARNER_NAME_MAX_LENGTH } from "../src/lib/learner-name.js";
import { SKIP, buildApp, closeApp, dobForAge, insertLearner, seedParent, seedTenant, seedUser, stamp, type TestApp } from "./helpers/dob-grade.js";

let ctx: TestApp | null = null;
const setup = async () => (ctx ??= await buildApp());
after(() => closeApp(ctx));

const AT_LIMIT = "N".repeat(LEARNER_NAME_MAX_LENGTH);
const OVER_LIMIT = "N".repeat(LEARNER_NAME_MAX_LENGTH + 1);

function post(app: any, token: string, key: string, payload: Record<string, unknown>) {
  return app.inject({
    method: "POST",
    url: "/api/users/learners",
    headers: { authorization: `Bearer ${token}`, "idempotency-key": key },
    payload,
  });
}

async function rowsOfTenant(db: any, tenantId: string) {
  const { learners, users } = await import("@aivo/db");
  const { eq } = await import("drizzle-orm");
  return {
    learners: await db.select().from(learners).where(eq(learners.tenantId, tenantId)),
    users: await db.select().from(users).where(eq(users.tenantId, tenantId)),
  };
}

function assertTooLong(res: any, what: string) {
  assert.equal(res.statusCode, 400, `${what} → ${res.statusCode} ${res.body}`);
  assert.deepEqual(
    { code: res.json().code, detail: res.json().detail, retryable: res.json().retryable },
    { code: "INVALID_NAME", detail: "too_long", retryable: false },
    what,
  );
  assert.equal(typeof res.json().error, "string");
}

test("the limit is the width of the name columns", () => {
  assert.equal(LEARNER_NAME_MAX_LENGTH, 255);
});

test("a learner name over the limit is a typed 400 on every attempt and creates nothing", { skip: SKIP }, async () => {
  const { app, db } = await setup();
  const fam = await seedParent(db);
  const key = `name-${crypto.randomUUID()}`;
  const payload = { name: OVER_LIMIT, dateOfBirth: dobForAge(8), location: { zip: "90210" } };

  assertTooLong(await post(app, fam.token, key, payload), "first attempt");
  // The client's retry carries the same operation key and the same body.
  assertTooLong(await post(app, fam.token, key, payload), "same-key retry");

  const rows = await rowsOfTenant(db, fam.tenant.id);
  assert.equal(rows.learners.length, 0, "no learner row");
  assert.deepEqual(rows.users.map((u: any) => u.role), ["PARENT"], "no learner user row");
});

test("a learner name exactly at the limit saves and reads back unchanged", { skip: SKIP }, async () => {
  const { app, db } = await setup();
  const fam = await seedParent(db);
  const res = await post(app, fam.token, `name-${crypto.randomUUID()}`, { name: AT_LIMIT, dateOfBirth: dobForAge(8) });
  assert.equal(res.statusCode, 200, res.body);
  assert.equal(res.json().learner.name, AT_LIMIT);
  const rows = await rowsOfTenant(db, fam.tenant.id);
  assert.equal(rows.learners.length, 1);
  assert.equal(rows.learners[0].name, AT_LIMIT);
});

test("a rename over the limit is a typed 400 and leaves the learner as it was", { skip: SKIP }, async () => {
  const { app, db } = await setup();
  const fam = await seedParent(db);
  const { learner } = await insertLearner(db, fam.tenant.id, fam.parent.id, { gradeLevel: "Grade 3", gradeSource: "parent_selected" });
  const put = (payload: Record<string, unknown>) =>
    app.inject({
      method: "PUT",
      url: `/api/users/learners/${learner.id}`,
      headers: { authorization: `Bearer ${fam.token}` },
      payload,
    });

  // The grade in the same request must not be applied either.
  assertTooLong(await put({ name: OVER_LIMIT, gradeLevel: "Grade 5" }), "rename");
  const rows = await rowsOfTenant(db, fam.tenant.id);
  assert.equal(rows.learners[0].name, learner.name);
  assert.equal(rows.learners[0].gradeLevel, "Grade 3");

  const ok = await put({ name: AT_LIMIT });
  assert.equal(ok.statusCode, 200, ok.body);
  assert.equal((await rowsOfTenant(db, fam.tenant.id)).learners[0].name, AT_LIMIT);
});

test("an org admin's guardian name over the limit is a typed 400 and creates nothing", { skip: SKIP }, async () => {
  const { app, db } = await setup();
  const tenant = await seedTenant(db, "B2B_DISTRICT");
  const admin = await seedUser(db, tenant.id, "DISTRICT_ADMIN");
  const guardianEmail = `name-guardian-${stamp()}@example.test`;
  const payload = { name: "Provisioned Child", gradeLevel: "3", country: "US", guardianEmail };

  assertTooLong(await post(app, admin.token, `name-${crypto.randomUUID()}`, { ...payload, guardianName: OVER_LIMIT }), "guardianName");
  const rows = await rowsOfTenant(db, tenant.id);
  assert.equal(rows.learners.length, 0, "no learner row");
  assert.deepEqual(rows.users.map((u: any) => u.role), ["DISTRICT_ADMIN"], "no pending guardian row");

  const ok = await post(app, admin.token, `name-${crypto.randomUUID()}`, { ...payload, guardianName: AT_LIMIT });
  assert.equal(ok.statusCode, 200, ok.body);
});
