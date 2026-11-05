/**
 * A learner's date of birth is returned ONLY to the learner's guardians
 * (the parent of record, an ACCEPTED/ACTIVE co-parent seat, an ACCEPTED
 * guardian grant). Every other viewer — teacher, district admin, platform
 * admin, the learner, a support session acting as the parent — gets
 * ageYears / ageBand and the placement fields, and no date.
 */
import { test, after } from "node:test";
import assert from "node:assert/strict";
import {
  SKIP,
  buildApp,
  closeApp,
  dobForAge,
  insertLearner,
  seedTenant,
  seedUser,
  tokenFor,
  type TestApp,
} from "./helpers/dob-grade.js";

let ctx: TestApp | null = null;
const setup = async () => (ctx ??= await buildApp());
after(() => closeApp(ctx));

const PLACEMENT_FIELDS = [
  "gradeSource",
  "gradeSchoolYear",
  "gradeRuleVersion",
  "ageYears",
  "ageBand",
  "needsGradeConfirmation",
  "needsDateOfBirth",
];

async function family(db: any) {
  const tenant = await seedTenant(db);
  const parent = await seedUser(db, tenant.id, "PARENT");
  const dateOfBirth = dobForAge(11, 60);
  const { learner, learnerUser } = await insertLearner(db, tenant.id, parent.user.id, {
    dateOfBirth,
    gradeLevel: "Grade 6",
    gradeSource: "parent_selected",
  });
  return { tenant, parent, learner, learnerUser, dateOfBirth };
}

async function listAs(app: any, token: string) {
  const res = await app.inject({ method: "GET", url: "/api/users/learners", headers: { authorization: `Bearer ${token}` } });
  assert.equal(res.statusCode, 200, res.body);
  return res.json() as any[];
}

function assertNoDate(row: any, who: string, dateOfBirth: string) {
  assert.ok(row, `${who} sees the learner`);
  assert.ok(!("dateOfBirth" in row), `${who} gets no dateOfBirth key`);
  assert.ok(!JSON.stringify(row).includes(dateOfBirth), `${who}: the date appears nowhere in the row`);
  for (const f of PLACEMENT_FIELDS) assert.ok(f in row, `${who} gets ${f}`);
  assert.equal(row.ageYears, 11, `${who} gets the age`);
  assert.equal(row.ageBand, "g68", `${who} gets the age band`);
}

test("the parent of record reads the date of birth with the placement fields", { skip: SKIP }, async () => {
  const { app, db } = await setup();
  const f = await family(db);
  const row = (await listAs(app, f.parent.token)).find((l) => l.id === f.learner.id);
  assert.equal(row.dateOfBirth, f.dateOfBirth);
  for (const fld of PLACEMENT_FIELDS) assert.ok(fld in row, fld);
  assert.equal(row.needsDateOfBirth, false);
  assert.equal(row.gradeSource, "parent_selected");
});

test("teacher, district admin, platform admin and the learner get the age band, never the date", { skip: SKIP }, async () => {
  const { app, db } = await setup();
  const { learnerTeachers } = await import("@aivo/db");
  const f = await family(db);
  const teacher = await seedUser(db, f.tenant.id, "TEACHER");
  await db.insert(learnerTeachers).values({
    tenantId: f.tenant.id,
    learnerId: f.learner.id,
    teacherEmail: teacher.user.email,
    teacherUserId: teacher.user.id,
    invitedBy: f.parent.user.id,
    status: "ACCEPTED",
    role: "teacher",
  } as any);
  const district = await seedUser(db, f.tenant.id, "DISTRICT_ADMIN");
  const platform = await seedUser(db, f.tenant.id, "PLATFORM_ADMIN");
  const learnerToken = await tokenFor({ sub: f.learnerUser.id, role: "LEARNER", tenantId: f.tenant.id });

  assertNoDate((await listAs(app, teacher.token)).find((l) => l.id === f.learner.id), "teacher", f.dateOfBirth);
  assertNoDate((await listAs(app, district.token)).find((l) => l.id === f.learner.id), "district admin", f.dateOfBirth);
  assertNoDate((await listAs(app, platform.token)).find((l) => l.id === f.learner.id), "platform admin", f.dateOfBirth);
  assertNoDate((await listAs(app, learnerToken)).find((l) => l.id === f.learner.id), "the learner", f.dateOfBirth);
});

test("a support session acting as the parent gets no date", { skip: SKIP }, async () => {
  const { app, db } = await setup();
  const f = await family(db);
  const support = await tokenFor({
    sub: f.parent.user.id,
    role: "PARENT",
    tenantId: f.tenant.id,
    act: { sub: "00000000-0000-4000-8000-000000000001" },
    imp_sid: "00000000-0000-4000-8000-000000000002",
  });
  assertNoDate((await listAs(app, support)).find((l) => l.id === f.learner.id), "support session", f.dateOfBirth);
});

test("a platform admin's learner update answers without the date; the parent's with it", { skip: SKIP }, async () => {
  const { app, db } = await setup();
  const f = await family(db);
  const platform = await seedUser(db, f.tenant.id, "PLATFORM_ADMIN");
  const asAdmin = await app.inject({
    method: "PUT",
    url: `/api/users/learners/${f.learner.id}`,
    headers: { authorization: `Bearer ${platform.token}` },
    payload: { name: "Renamed" },
  });
  assert.equal(asAdmin.statusCode, 200, asAdmin.body);
  assertNoDate(asAdmin.json().learner, "platform admin (PUT)", f.dateOfBirth);
  const asParent = await app.inject({
    method: "PUT",
    url: `/api/users/learners/${f.learner.id}`,
    headers: { authorization: `Bearer ${f.parent.token}` },
    payload: { name: "Renamed Again" },
  });
  assert.equal(asParent.json().learner.dateOfBirth, f.dateOfBirth);
});

test("guardianLearnerIds: parent of record, co-parent seat and guardian grant are guardians; a caregiver grant is not", { skip: SKIP }, async () => {
  const { db } = await setup();
  const { learnerParents, learnerAccessGrants } = await import("@aivo/db");
  const { guardianLearnerIds } = await import("../src/lib/learner-grade.js");
  const f = await family(db);
  const coParent = await seedUser(db, f.tenant.id, "PARENT");
  const pendingCoParent = await seedUser(db, f.tenant.id, "PARENT");
  const granted = await seedUser(db, f.tenant.id, "PARENT");
  const caregiver = await seedUser(db, f.tenant.id, "CAREGIVER");
  await db.insert(learnerParents).values([
    { tenantId: f.tenant.id, learnerId: f.learner.id, userId: coParent.user.id, isPrimary: false, status: "ACCEPTED", acceptedAt: new Date() },
    { tenantId: f.tenant.id, learnerId: f.learner.id, userId: pendingCoParent.user.id, isPrimary: false, status: "PENDING" },
  ] as any);
  await db.insert(learnerAccessGrants).values([
    { tenantId: f.tenant.id, learnerId: f.learner.id, userId: granted.user.id, relationship: "guardian", invitationSource: "parent_invited", status: "ACCEPTED", grantedBy: f.parent.user.id },
    { tenantId: f.tenant.id, learnerId: f.learner.id, userId: caregiver.user.id, relationship: "caregiver", invitationSource: "parent_invited", status: "ACCEPTED", grantedBy: f.parent.user.id },
  ] as any);
  const is = async (u: any) => (await guardianLearnerIds(db, { sub: u.id }, [f.learner.id])).has(f.learner.id);
  assert.equal(await is(f.parent.user), true, "parent of record");
  assert.equal(await is(coParent.user), true, "ACCEPTED co-parent seat");
  assert.equal(await is(pendingCoParent.user), false, "PENDING seat");
  assert.equal(await is(granted.user), true, "ACCEPTED guardian grant");
  assert.equal(await is(caregiver.user), false, "caregiver grant");
});
