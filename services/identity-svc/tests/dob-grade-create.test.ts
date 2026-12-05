/**
 * POST /api/users/learners — date of birth and grade placement
 * (docs/onboarding/dob-grade-design.md §1, §5).
 *
 *   - a date of birth round-trips EXACTLY: what the parent sent is what the
 *     row holds and what the guardian reads back. Run this file under
 *     TZ=America/Los_Angeles, TZ=UTC and TZ=Asia/Kolkata (a `Date` built from
 *     "YYYY-MM-DD" is the day before in US zones);
 *   - with a date and no grade the server selects the grade
 *     (suggested_auto) from @aivo/grade-placement; the stored spelling,
 *     school year and rule version are persisted;
 *   - the under-13 consent rule uses the real date (no date: under 13);
 *   - every bad input is a typed 400 { code, error, detail?, retryable:false },
 *     never a 500, and nothing is created;
 *   - the grade contract: every value a client can send is accepted or
 *     refused with its code.
 */
import { test, after } from "node:test";
import assert from "node:assert/strict";
import {
  ACTIVATION_V2_RANGE_CODES,
  EXACT_GRADES,
  GRADES_IN_LEGACY_BAND,
  LEGACY_BAND_CODES,
  isUnder13,
  resolveGradeForCreate,
  toStoredGradeLevel,
} from "@aivo/grade-placement";
import { SKIP, buildApp, closeApp, createLearner, dobForAge, seedParent, type TestApp } from "./helpers/dob-grade.js";

let ctx: TestApp | null = null;
const setup = async () => (ctx ??= await buildApp());
after(() => closeApp(ctx));

async function storedDob(db: any, learnerId: string): Promise<{ text: string | null; type: string }> {
  const { sql } = await import("drizzle-orm");
  const rows = await db.execute(
    sql`SELECT to_char(date_of_birth, 'YYYY-MM-DD') AS text, pg_typeof(date_of_birth)::text AS type FROM learners WHERE id = ${learnerId}::uuid`,
  );
  return (Array.isArray(rows) ? rows : rows.rows)[0];
}

test(`a date of birth round-trips exactly (process TZ=${process.env.TZ ?? "unset"})`, { skip: SKIP }, async () => {
  const { app, db } = await setup();
  const { learners } = await import("@aivo/db");
  const { eq } = await import("drizzle-orm");
  const fam = await seedParent(db);
  // A June birthday and a 1 January one: both cross the date line in a
  // `new Date(...)` round trip somewhere.
  for (const dateOfBirth of [dobForAge(8).slice(0, 4) + "-06-15", dobForAge(10).slice(0, 4) + "-01-01"]) {
    const res = await createLearner(app, fam.token, { dateOfBirth });
    assert.equal(res.statusCode, 200, res.body);
    const body = res.json();
    assert.equal(body.learner.dateOfBirth, dateOfBirth, "the guardian reads back the exact day");
    const stored = await storedDob(db, body.learner.id);
    assert.equal(stored.type, "date", "learners.date_of_birth is a calendar date");
    assert.equal(stored.text, dateOfBirth, "the row holds the exact day");
    const [row] = await db.select().from(learners).where(eq(learners.id, body.learner.id));
    assert.equal(row.dateOfBirth, dateOfBirth, "Drizzle reads a YYYY-MM-DD string");

    // The listing (the guardian's own learners) carries the same day.
    const list = await app.inject({ method: "GET", url: "/api/users/learners", headers: { authorization: `Bearer ${fam.token}` } });
    const mine = list.json().find((l: any) => l.id === body.learner.id);
    assert.equal(mine.dateOfBirth, dateOfBirth);
  }
});

test("a date of birth and no grade selects the grade automatically (suggested_auto), stored with its school year and rule version", { skip: SKIP }, async () => {
  const { app, db } = await setup();
  const fam = await seedParent(db);
  const dateOfBirth = dobForAge(9, 100);
  const res = await createLearner(app, fam.token, { dateOfBirth, location: { zip: "90210" } });
  assert.equal(res.statusCode, 200, res.body);
  const { learner } = res.json();
  const expected = resolveGradeForCreate({ dateOfBirth, location: { zip: "90210" } });
  assert.ok(expected.ok);
  assert.equal(learner.gradeLevel, expected.value.gradeLevel, "the shared rule's grade, stored spelling");
  assert.match(learner.gradeLevel, /^(PreK|K|Grade \d{1,2})$/);
  assert.equal(learner.gradeSource, "suggested_auto");
  assert.equal(learner.gradeSchoolYear, expected.value.schoolYear);
  assert.equal(learner.gradeRuleVersion, expected.value.ruleVersion);
  assert.equal(learner.needsGradeConfirmation, expected.value.needsGradeConfirmation);
  assert.equal(learner.needsDateOfBirth, false);
  assert.equal(learner.ageYears, 9);
  assert.equal(learner.ageBand, "g35");
  assert.equal(learner.zipCode, "90210", "location.zip also feeds the curriculum lookup");
  assert.ok(!("gradeNeedsConfirmation" in learner), "the internal column is not sent as is");
});

test("missing country is not defaulted; location confirmation and supplied region round-trip", { skip: SKIP }, async () => {
  const { app, db } = await setup();
  const { learners } = await import("@aivo/db");
  const { eq } = await import("drizzle-orm");
  const fam = await seedParent(db);
  const created = await createLearner(app, fam.token, {
    dateOfBirth: dobForAge(9),
    zipCode: "55104",
    region: "MN",
  });
  assert.equal(created.statusCode, 200, created.body);
  const learner = created.json().learner;
  assert.equal(learner.country, null);
  assert.equal(learner.locationNeedsConfirmation, true);
  assert.equal(learner.region, "MN");
  assert.equal(learner.zipCode, "55104");
  const [stored] = await db.select().from(learners).where(eq(learners.id, learner.id));
  assert.equal(stored.country, null, "the service overrides the legacy DB default with NULL");

  const list = await app.inject({ method: "GET", url: "/api/users/learners", headers: { authorization: `Bearer ${fam.token}` } });
  assert.equal(list.json().find((row: any) => row.id === learner.id).locationNeedsConfirmation, true);
  const confirmed = await createLearner(app, fam.token, {
    gradeLevel: "3",
    country: "US",
    region: "MN",
  });
  assert.equal(confirmed.statusCode, 200, confirmed.body);
  assert.equal(confirmed.json().learner.locationNeedsConfirmation, false);
  const invalidRegion = await createLearner(app, fam.token, {
    gradeLevel: "3",
    country: "US",
    region: "x".repeat(101),
  });
  assert.equal(invalidRegion.statusCode, 400);
});

test("an exact grade with a date is labelled against the suggestion; a grade alone is parent_selected and asks for the date", { skip: SKIP }, async () => {
  const { app, db } = await setup();
  const fam = await seedParent(db);
  const dateOfBirth = dobForAge(10, 120);
  const s = resolveGradeForCreate({ dateOfBirth });
  assert.ok(s.ok);
  const suggested = s.value.grade;

  const same = (await createLearner(app, fam.token, { dateOfBirth, gradeLevel: suggested })).json().learner;
  assert.equal(same.gradeSource, "suggested_confirmed");
  assert.equal(same.gradeLevel, toStoredGradeLevel(suggested));
  assert.equal(same.needsGradeConfirmation, false);

  const far = (await createLearner(app, fam.token, { dateOfBirth, gradeLevel: "12" })).json().learner;
  assert.equal(far.gradeSource, "parent_override", "accepted, never blocked");
  assert.equal(far.gradeLevel, "Grade 12");

  const gradeOnly = (await createLearner(app, fam.token, { gradeLevel: "Grade 6" })).json().learner;
  assert.equal(gradeOnly.gradeSource, "parent_selected");
  assert.equal(gradeOnly.gradeLevel, "Grade 6");
  assert.equal(gradeOnly.needsDateOfBirth, true);
  assert.equal(gradeOnly.ageYears, null);
  assert.equal(gradeOnly.ageBand, null);
});

test("schoolingMode is stored (unknown as NULL); hasIep is ignored and reportedIepStatus stays the IEP field", { skip: SKIP }, async () => {
  const { app, db } = await setup();
  const { learners } = await import("@aivo/db");
  const { eq } = await import("drizzle-orm");
  const fam = await seedParent(db);
  for (const [mode, stored] of [["in_school", "in_school"], ["homeschool", "homeschool"], ["hybrid", "hybrid"], ["not_in_school", "not_in_school"], ["unknown", null]] as const) {
    const res = await createLearner(app, fam.token, { gradeLevel: "3", schoolingMode: mode, hasIep: "yes", reportedIepStatus: "no" });
    assert.equal(res.statusCode, 200, res.body);
    const [row] = await db.select().from(learners).where(eq(learners.id, res.json().learner.id));
    assert.equal(row.schoolingMode, stored, mode);
    assert.equal(row.reportedIepStatus, "no", "hasIep never overrides reportedIepStatus");
  }
  const bad = await createLearner(app, fam.token, { gradeLevel: "3", schoolingMode: "boarding" });
  assert.equal(bad.statusCode, 400);
  assert.equal(bad.json().code, "INVALID_SCHOOLING_MODE");
  assert.equal(bad.json().retryable, false);
});

test("the under-13 consent rule uses the real date; no date keeps the safe default (under 13)", { skip: SKIP }, async () => {
  const { app, db } = await setup();
  const fam = await seedParent(db);
  // 13 years and one day vs 13 years less one day: the old ms / 365.25
  // arithmetic could not tell these apart reliably.
  const thirteenToday = dobForAge(13, 0);
  const twelve = dobForAge(13, -1);
  const teen = await createLearner(app, fam.token, { dateOfBirth: thirteenToday });
  assert.equal(teen.statusCode, 200, teen.body);
  assert.equal(teen.json().requiresParentConsent, isUnder13(thirteenToday));
  assert.equal(teen.json().requiresParentConsent, false, "13 today: not under 13");
  const child = await createLearner(app, fam.token, { dateOfBirth: twelve });
  assert.equal(child.json().requiresParentConsent, true, "turns 13 tomorrow: still under 13");
  const unknown = await createLearner(app, fam.token, { gradeLevel: "9" });
  assert.equal(unknown.json().requiresParentConsent, true, "no date: treated as under 13");
});

test("bad input is a typed 400 (never a 500) and creates nothing", { skip: SKIP }, async () => {
  const { app, db } = await setup();
  const { learners } = await import("@aivo/db");
  const { eq } = await import("drizzle-orm");
  const fam = await seedParent(db);
  const future = new Date(Date.now() + 5 * 86_400_000).toISOString().slice(0, 10);
  const cases: Array<[Record<string, unknown>, string, string | undefined]> = [
    [{ dateOfBirth: "06/15/2018" }, "INVALID_DATE_OF_BIRTH", "format"],
    [{ dateOfBirth: "2018-6-15" }, "INVALID_DATE_OF_BIRTH", "format"],
    [{ dateOfBirth: "not a date" }, "INVALID_DATE_OF_BIRTH", "format"],
    [{ dateOfBirth: "2018-02-30" }, "INVALID_DATE_OF_BIRTH", "not_a_date"],
    [{ dateOfBirth: "2019-13-01" }, "INVALID_DATE_OF_BIRTH", "not_a_date"],
    [{ dateOfBirth: future }, "INVALID_DATE_OF_BIRTH", "in_future"],
    [{ dateOfBirth: dobForAge(1) }, "INVALID_DATE_OF_BIRTH", "too_young"],
    [{ dateOfBirth: dobForAge(30) }, "INVALID_DATE_OF_BIRTH", "too_old"],
    [{}, "GRADE_OR_DOB_REQUIRED", undefined],
    [{ gradeLevel: "" }, "GRADE_OR_DOB_REQUIRED", undefined],
    [{ gradeLevel: "Grade 13" }, "INVALID_GRADE", undefined],
    [{ gradeLevel: "g35", dateOfBirth: "2018-02-30" }, "INVALID_DATE_OF_BIRTH", "not_a_date"],
    [{ gradeLevel: "g3_5" }, "GRADE_RANGE_NOT_ACCEPTED", "g3_5"],
    [{ gradeLevel: "4", location: { zip: "9021" } }, "INVALID_LOCATION", "zip_format"],
    [{ gradeLevel: "4", location: { country: "USA" } }, "INVALID_LOCATION", "country_format"],
    [{ gradeLevel: "4", location: "90210" }, "INVALID_LOCATION", "location_shape"],
    [{ gradeLevel: "4", location: { zip: 90210 } }, "INVALID_LOCATION", "location_shape"],
  ];
  for (const [payload, code, detail] of cases) {
    const res = await createLearner(app, fam.token, payload);
    assert.equal(res.statusCode, 400, `${JSON.stringify(payload)} → ${res.statusCode} ${res.body}`);
    const body = res.json();
    assert.equal(body.code, code, JSON.stringify(payload));
    assert.equal(body.detail, detail, JSON.stringify(payload));
    assert.equal(body.retryable, false);
    assert.equal(typeof body.error, "string");
    assert.ok(body.error.length > 10, "a plain message");
  }
  const range = (await createLearner(app, fam.token, { gradeLevel: "g6_8" })).json();
  assert.match(range.error, /dateOfBirth/, "tells the client to send dateOfBirth…");
  assert.match(range.error, /exact grade/, "…or an exact grade");
  const rows = await db.select({ id: learners.id }).from(learners).where(eq(learners.parentId, fam.parent.id));
  assert.equal(rows.length, 0, "no refused request created a learner");
});

test("grade contract: every value a client can send is accepted with its stored grade or refused with a typed code", { skip: SKIP }, async () => {
  const { app, db } = await setup();
  const fam = await seedParent(db);
  // Exact grades (web picker), the stored spelling (BFF forwards it), the
  // legacy band codes (old mobile builds): accepted.
  const accepted: Array<[string, string, string]> = [
    ...EXACT_GRADES.map((g) => [g, toStoredGradeLevel(g), "parent_selected"] as [string, string, string]),
    ...EXACT_GRADES.map((g) => [toStoredGradeLevel(g), toStoredGradeLevel(g), "parent_selected"] as [string, string, string]),
    ...LEGACY_BAND_CODES.map((b) => [b, toStoredGradeLevel(GRADES_IN_LEGACY_BAND[b][0]), "legacy_band"] as [string, string, string]),
  ];
  for (const [gradeLevel, stored, source] of accepted) {
    const res = await createLearner(app, fam.token, { gradeLevel });
    assert.equal(res.statusCode, 200, `${gradeLevel}: ${res.body}`);
    const { learner } = res.json();
    assert.equal(learner.gradeLevel, stored, gradeLevel);
    assert.equal(learner.gradeSource, source, gradeLevel);
    if (source === "legacy_band") {
      assert.equal(learner.needsGradeConfirmation, true, `${gradeLevel}: the parent is asked once`);
      assert.equal(learner.needsDateOfBirth, true);
    }
  }
  // A legacy band WITH a date of birth: the date selects the grade.
  const banded = (await createLearner(app, fam.token, { gradeLevel: "k2", dateOfBirth: dobForAge(11, 90) })).json().learner;
  assert.equal(banded.gradeSource, "suggested_auto");
  // Activation v2 ranges: refused with the typed code.
  for (const code of ACTIVATION_V2_RANGE_CODES) {
    const res = await createLearner(app, fam.token, { gradeLevel: code });
    assert.equal(res.statusCode, 400, code);
    assert.equal(res.json().code, "GRADE_RANGE_NOT_ACCEPTED", code);
    assert.equal(res.json().detail, code);
  }
  // Anything else: INVALID_GRADE.
  for (const gradeLevel of ["13", "0", "k", "prek", "Grade 0", "sophomore", "3rd", "grade 3", "K-2", " "]) {
    const res = await createLearner(app, fam.token, { gradeLevel });
    assert.equal(res.statusCode, 400, `${JSON.stringify(gradeLevel)}: ${res.body}`);
    assert.ok(["INVALID_GRADE", "GRADE_OR_DOB_REQUIRED"].includes(res.json().code), gradeLevel);
    if (gradeLevel.trim()) assert.equal(res.json().code, "INVALID_GRADE", gradeLevel);
  }
});

test("org provisioning may send neither a grade nor a date: no grade stored, the learner asks for both", { skip: SKIP }, async () => {
  const { app, db } = await setup();
  const { seedTenant, seedUser } = await import("./helpers/dob-grade.js");
  const tenant = await seedTenant(db, "B2B_DISTRICT");
  const admin = await seedUser(db, tenant.id, "DISTRICT_ADMIN");
  const res = await createLearner(app, admin.token, { guardianEmail: `g-${Date.now()}@example.test` });
  assert.equal(res.statusCode, 200, res.body);
  const { learner } = res.json();
  assert.equal(learner.gradeLevel, null);
  assert.equal(learner.gradeSource, null);
  assert.equal(learner.needsGradeConfirmation, true);
  assert.equal(learner.needsDateOfBirth, true);
  // A bad date from an admin is still refused.
  const bad = await createLearner(app, admin.token, { guardianEmail: `g2-${Date.now()}@example.test`, dateOfBirth: "2018-02-30" });
  assert.equal(bad.statusCode, 400);
  assert.equal(bad.json().code, "INVALID_DATE_OF_BIRTH");
  // The admin is not the guardian: no date in the answer.
  const dated = await createLearner(app, admin.token, { guardianEmail: `g3-${Date.now()}@example.test`, dateOfBirth: dobForAge(7) });
  assert.equal(dated.statusCode, 200, dated.body);
  assert.ok(!("dateOfBirth" in dated.json().learner));
  assert.equal(dated.json().learner.ageYears, 7);
});
