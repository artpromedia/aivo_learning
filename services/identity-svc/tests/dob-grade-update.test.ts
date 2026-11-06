/**
 * PUT /api/users/learners/:learnerId — dateOfBirth and gradeLevel take the
 * same validation as the create, and each change records its grade source
 * (docs/onboarding/dob-grade-design.md §1):
 *   - a grade change is labelled against the suggestion from the date of
 *     birth (suggested_confirmed / parent_selected / parent_override);
 *   - adding a date of birth to a legacy learner clears needsDateOfBirth and
 *     keeps the grade, recomputing needsGradeConfirmation;
 *   - a refused value changes nothing (no half-applied PIN or name);
 *   - the old edit forms resend the band code of the current grade: that is
 *     no change.
 */
import { test, after } from "node:test";
import assert from "node:assert/strict";
import { resolveGradeForCreate, gradeFromIndex, gradeIndex, toStoredGradeLevel } from "@aivo/grade-placement";
import { SKIP, buildApp, closeApp, dobForAge, insertLearner, seedParent, type TestApp } from "./helpers/dob-grade.js";

let ctx: TestApp | null = null;
const setup = async () => (ctx ??= await buildApp());
after(() => closeApp(ctx));

async function put(app: any, token: string, learnerId: string, payload: Record<string, unknown>) {
  return app.inject({
    method: "PUT",
    url: `/api/users/learners/${learnerId}`,
    headers: { authorization: `Bearer ${token}` },
    payload,
  });
}

async function row(db: any, learnerId: string) {
  const { learners } = await import("@aivo/db");
  const { eq } = await import("drizzle-orm");
  const [r] = await db.select().from(learners).where(eq(learners.id, learnerId));
  return r;
}

test("adding a date of birth to a legacy learner keeps the grade, clears needsDateOfBirth and recomputes needsGradeConfirmation", { skip: SKIP }, async () => {
  const { app, db } = await setup();
  const fam = await seedParent(db);
  const dateOfBirth = dobForAge(8, 150);
  const auto = resolveGradeForCreate({ dateOfBirth });
  assert.ok(auto.ok);
  // A legacy band learner whose band grade is NOT the age-expected one.
  const other = toStoredGradeLevel(gradeFromIndex(gradeIndex(auto.value.grade) + 2));
  const { learner } = await insertLearner(db, fam.tenant.id, fam.parent.id, { gradeLevel: other, gradeSource: "legacy_band" });

  const before = await app.inject({ method: "GET", url: "/api/users/learners", headers: { authorization: `Bearer ${fam.token}` } });
  const was = before.json().find((l: any) => l.id === learner.id);
  assert.equal(was.needsDateOfBirth, true);
  assert.equal(was.needsGradeConfirmation, true, "legacy_band asks once");

  const res = await put(app, fam.token, learner.id, { dateOfBirth });
  assert.equal(res.statusCode, 200, res.body);
  const after_ = res.json().learner;
  assert.equal(after_.dateOfBirth, dateOfBirth);
  assert.equal(after_.gradeLevel, other, "the grade is kept");
  assert.equal(after_.gradeSource, "legacy_band", "the source of the kept grade is unchanged");
  assert.equal(after_.needsDateOfBirth, false);
  assert.equal(after_.needsGradeConfirmation, true, "the kept grade is not the age-expected one: still asked");
  assert.equal((await row(db, learner.id)).dateOfBirth, dateOfBirth);

  // The parent then confirms the suggested grade: suggested_confirmed, nothing left to ask.
  const confirm = await put(app, fam.token, learner.id, { gradeLevel: auto.value.grade });
  assert.equal(confirm.statusCode, 200, confirm.body);
  assert.equal(confirm.json().learner.gradeSource, "suggested_confirmed");
  assert.equal(confirm.json().learner.gradeLevel, auto.value.gradeLevel);
  assert.equal(confirm.json().learner.needsGradeConfirmation, false);
});

test("a date that agrees with a legacy learner's grade clears the confirmation; a parent-chosen grade never asks again", { skip: SKIP }, async () => {
  const { app, db } = await setup();
  const fam = await seedParent(db);
  // Away from any cutoff (default rule needs confirmation, so use a cited
  // state ZIP stored on the learner: 90210, California).
  let dateOfBirth = dobForAge(9, 150);
  let auto = resolveGradeForCreate({ dateOfBirth, location: { zip: "90210" } });
  for (let shift = 160; auto.ok && auto.value.needsGradeConfirmation && shift < 400; shift += 15) {
    dateOfBirth = dobForAge(9, shift);
    auto = resolveGradeForCreate({ dateOfBirth, location: { zip: "90210" } });
  }
  assert.ok(auto.ok && !auto.value.needsGradeConfirmation, "found a cutoff_rule birthday");
  const legacy = await insertLearner(db, fam.tenant.id, fam.parent.id, { gradeLevel: auto.value.gradeLevel, zipCode: "90210" });
  const res = await put(app, fam.token, legacy.learner.id, { dateOfBirth });
  assert.equal(res.json().learner.needsGradeConfirmation, false, "the kept grade IS the cutoff-rule grade");

  const chosen = await insertLearner(db, fam.tenant.id, fam.parent.id, { gradeLevel: "Grade 12", gradeSource: "parent_override" });
  const res2 = await put(app, fam.token, chosen.learner.id, { dateOfBirth });
  assert.equal(res2.json().learner.gradeLevel, "Grade 12");
  assert.equal(res2.json().learner.needsGradeConfirmation, false, "the parent chose this grade");
});

test("a grade change is labelled against the date of birth on file", { skip: SKIP }, async () => {
  const { app, db } = await setup();
  const fam = await seedParent(db);
  const dateOfBirth = dobForAge(10, 150);
  const auto = resolveGradeForCreate({ dateOfBirth });
  assert.ok(auto.ok);
  const { learner } = await insertLearner(db, fam.tenant.id, fam.parent.id, {
    dateOfBirth,
    gradeLevel: auto.value.gradeLevel,
    gradeSource: "suggested_auto",
    gradeNeedsConfirmation: true,
  });
  const far = await put(app, fam.token, learner.id, { gradeLevel: gradeFromIndex(gradeIndex(auto.value.grade) + 3) });
  assert.equal(far.statusCode, 200, far.body);
  assert.equal(far.json().learner.gradeSource, "parent_override");
  assert.equal(far.json().learner.needsGradeConfirmation, false);
  const near = await put(app, fam.token, learner.id, { gradeLevel: toStoredGradeLevel(gradeFromIndex(gradeIndex(auto.value.grade) + 1)) });
  assert.equal(near.json().learner.gradeSource, "parent_selected");
  const r = await row(db, learner.id);
  assert.equal(r.gradeLevel, toStoredGradeLevel(gradeFromIndex(gradeIndex(auto.value.grade) + 1)), "stored spelling");
  assert.equal(r.dateOfBirth, dateOfBirth, "the date on file is untouched");
});

test("a learner with no grade gets the suggested grade when the date of birth arrives", { skip: SKIP }, async () => {
  const { app, db } = await setup();
  const fam = await seedParent(db);
  const { learner } = await insertLearner(db, fam.tenant.id, fam.parent.id, {});
  const dateOfBirth = dobForAge(7, 200);
  const auto = resolveGradeForCreate({ dateOfBirth });
  assert.ok(auto.ok);
  const res = await put(app, fam.token, learner.id, { dateOfBirth });
  assert.equal(res.statusCode, 200, res.body);
  assert.equal(res.json().learner.gradeLevel, auto.value.gradeLevel);
  assert.equal(res.json().learner.gradeSource, "suggested_auto");
  assert.equal(res.json().learner.gradeSchoolYear, auto.value.schoolYear);
});

test("refused values are typed 400s and change nothing (no half-applied name or PIN)", { skip: SKIP }, async () => {
  const { app, db } = await setup();
  const fam = await seedParent(db);
  const { learner } = await insertLearner(db, fam.tenant.id, fam.parent.id, { gradeLevel: "Grade 4", gradeSource: "parent_selected" });
  const cases: Array<[Record<string, unknown>, string]> = [
    [{ name: "Should Not Stick", dateOfBirth: "2019-02-29" }, "INVALID_DATE_OF_BIRTH"],
    [{ name: "Should Not Stick", dateOfBirth: "15/06/2018" }, "INVALID_DATE_OF_BIRTH"],
    [{ name: "Should Not Stick", gradeLevel: "sophomore" }, "INVALID_GRADE"],
    [{ name: "Should Not Stick", gradeLevel: "g9_12" }, "GRADE_RANGE_NOT_ACCEPTED"],
    [{ name: "Should Not Stick", gradeLevel: "5", location: { zip: "ABCDE" } }, "INVALID_LOCATION"],
    [{ pin: "1234", gradeLevel: "Grade 99" }, "INVALID_GRADE"],
  ];
  for (const [payload, code] of cases) {
    const res = await put(app, fam.token, learner.id, payload);
    assert.equal(res.statusCode, 400, `${JSON.stringify(payload)}: ${res.body}`);
    assert.equal(res.json().code, code);
    assert.equal(res.json().retryable, false);
  }
  const r = await row(db, learner.id);
  assert.equal(r.name, "Dob Child");
  assert.equal(r.gradeLevel, "Grade 4");
  assert.equal(r.dateOfBirth, null);
  const { sql } = await import("drizzle-orm");
  const pins = await db.execute(sql`SELECT pin_hash FROM learner_pin_credentials WHERE learner_user_id = ${learner.userId}::uuid`);
  assert.equal((Array.isArray(pins) ? pins : pins.rows).length, 0, "no PIN was set by a refused request");
});

test("the band code of the learner's current grade (old edit forms) is no change", { skip: SKIP }, async () => {
  const { app, db } = await setup();
  const fam = await seedParent(db);
  const { learner } = await insertLearner(db, fam.tenant.id, fam.parent.id, { gradeLevel: "Grade 4", gradeSource: "parent_selected" });
  const res = await put(app, fam.token, learner.id, { name: "Same Grade", gradeLevel: "g35" });
  assert.equal(res.statusCode, 200, res.body);
  const r = await row(db, learner.id);
  assert.equal(r.gradeLevel, "Grade 4", "not moved to the band's lowest grade");
  assert.equal(r.gradeSource, "parent_selected");
  assert.equal(r.name, "Same Grade");
  // A band that does not hold the current grade is applied as a legacy band.
  const moved = await put(app, fam.token, learner.id, { gradeLevel: "g68" });
  assert.equal(moved.json().learner.gradeLevel, "Grade 6");
  assert.equal(moved.json().learner.gradeSource, "legacy_band");
  assert.equal(moved.json().learner.needsGradeConfirmation, true);
});
