/**
 * A date of birth never reaches a log line or an audit event's `details`
 * (docs/onboarding/dob-grade-design.md §6). scripts/ci/check-log-pii.mjs is
 * not on this branch, so this suite is the check for identity-svc's create
 * and update handlers: it captures every line the app logs (trace level)
 * and every audit row written for the learner, and requires the date to
 * appear in neither; audit details carry the age band instead.
 */
import { test, after } from "node:test";
import assert from "node:assert/strict";
import { SKIP, buildApp, closeApp, createLearner, dobForAge, seedParent, type TestApp } from "./helpers/dob-grade.js";

let ctx: TestApp | null = null;
const setup = async () => (ctx ??= await buildApp());
after(() => closeApp(ctx));

function forms(dateOfBirth: string): string[] {
  const [y, m, d] = dateOfBirth.split("-");
  // The ISO day, the UTC-midnight timestamp it used to become, and the US spelling.
  return [dateOfBirth, `${dateOfBirth}T00:00:00`, `${m}/${d}/${y}`];
}

async function auditFor(db: any, learnerId: string) {
  const { sql } = await import("drizzle-orm");
  const rows = await db.execute(
    sql`SELECT event_type, details FROM audit_events WHERE resource_id = ${learnerId} ORDER BY seq`,
  );
  return Array.isArray(rows) ? rows : rows.rows;
}

test("create and update: no log line and no audit detail carries the date of birth", { skip: SKIP }, async () => {
  const t = await setup();
  const fam = await seedParent(t.db);
  const dateOfBirth = dobForAge(9, 77);
  const newDob = dobForAge(9, 140);
  t.logLines.length = 0;

  const created = await createLearner(t.app, fam.token, { dateOfBirth, location: { zip: "10001" } });
  assert.equal(created.statusCode, 200, created.body);
  const learnerId = created.json().learner.id;
  // A refused create and a refused update are logged paths too.
  await createLearner(t.app, fam.token, { dateOfBirth: "2018-02-30" });
  const updated = await t.app.inject({
    method: "PUT",
    url: `/api/users/learners/${learnerId}`,
    headers: { authorization: `Bearer ${fam.token}` },
    payload: { dateOfBirth: newDob, gradeLevel: "4" },
  });
  assert.equal(updated.statusCode, 200, updated.body);
  await t.app.inject({
    method: "PUT",
    url: `/api/users/learners/${learnerId}`,
    headers: { authorization: `Bearer ${fam.token}` },
    payload: { dateOfBirth: "2019-02-29" },
  });
  await t.app.inject({ method: "GET", url: "/api/users/learners", headers: { authorization: `Bearer ${fam.token}` } });

  assert.ok(t.logLines.length > 0, "the app logged (trace level): the check is not vacuous");
  for (const line of t.logLines) {
    for (const f of [...forms(dateOfBirth), ...forms(newDob), "2018-02-30", "2019-02-29"]) {
      assert.ok(!line.includes(f), `log line carries a date of birth (${f}): ${line.slice(0, 200)}`);
    }
    assert.ok(!/"dateOfBirth"\s*:/.test(line), `log line has a dateOfBirth field: ${line.slice(0, 200)}`);
  }

  const audits = await auditFor(t.db, learnerId);
  const types = audits.map((a: any) => a.event_type);
  assert.ok(types.includes("LEARNER_CREATED"), types.join(","));
  assert.ok(types.includes("LEARNER_UPDATED"), types.join(","));
  for (const a of audits) {
    const details = JSON.stringify(a.details);
    for (const f of [...forms(dateOfBirth), ...forms(newDob)]) {
      assert.ok(!details.includes(f), `${a.event_type} details carry the date of birth: ${details}`);
    }
    assert.ok(!("dateOfBirth" in (a.details ?? {})), `${a.event_type} has a dateOfBirth key`);
    assert.ok(!("age" in (a.details ?? {})), `${a.event_type} records an exact age`);
  }
  const createdAudit = audits.find((a: any) => a.event_type === "LEARNER_CREATED");
  assert.equal(createdAudit.details.ageBand, "g35", "the age band is recorded instead");
  assert.equal(createdAudit.details.gradeSource, "suggested_auto");
  const updatedAudit = audits.find((a: any) => a.event_type === "LEARNER_UPDATED");
  assert.equal(updatedAudit.details.ageBand, "g35");
  assert.ok(updatedAudit.details.changed.includes("dateOfBirth"), "the change is named, its value is not");
});

test("safeErrorForLog drops a failed query's parameters (where a date of birth would travel)", async () => {
  const { safeErrorForLog } = await import("../src/lib/learner-grade.js");
  const dob = "2017-04-12";
  const err = Object.assign(
    new Error(`Failed query: insert into "learners" ("date_of_birth") values ($1)\nparams: ${dob}`),
    { name: "DrizzleQueryError", cause: Object.assign(new Error(`invalid input syntax for type date: "${dob}"`), { code: "22007" }) },
  );
  const safe = safeErrorForLog(err);
  assert.ok(!JSON.stringify(safe).includes(dob), JSON.stringify(safe));
  assert.equal(safe.code, "22007", "the error code survives for diagnosis");
});
