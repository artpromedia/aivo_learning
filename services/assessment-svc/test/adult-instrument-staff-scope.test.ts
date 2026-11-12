/**
 * District and SPED staff may enter a teacher's or a therapist's input only
 * for a learner enrolled at a campus in their scope. Real routes, real
 * PostgreSQL, real school-scope resolution.
 *
 * Before this, `POST /api/assessments/teacher` accepted any DISTRICT_ADMIN or
 * SPED_LEAD whose token named the learner's tenant, and
 * `POST /api/assessments/therapist` any SPED_LEAD of the tenant. Tenant
 * membership is not a relationship to a learner: a SPED lead of one campus
 * could satisfy a required teacher input for a learner of another campus, and
 * staff of a tenant could do the same for a learner with no campus at all.
 * Readiness, requirements and run writes already follow enrollment; the
 * instruments now use the same rule (`hasReadinessSchoolScope`).
 *
 * Pinned guarantees:
 *   - a learner with no campus: no staff member of the tenant may submit;
 *   - a learner enrolled at a campus: the district's own admin submits, and so
 *     does a SPED lead assigned to that campus;
 *   - a SPED lead assigned to another campus, or to none, is refused;
 *   - staff of another tenant are refused;
 *   - a refusal writes nothing.
 *
 * How a campus assignment is resolved (durable assignment rows, the legacy
 * single-campus alias) is the school-scope resolver's own contract
 * (packages/db/src/school-scope.ts) and is not re-tested here.
 *
 * Skips without a database URL (fails instead under
 * AIVO_REQUIRE_DB_CERTIFICATION=1), like the other DB-gated suites.
 */
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { sql } from "drizzle-orm";
import { dbSuiteDatabaseUrl } from "./helpers/db-gate.js";
import { createBaselineRunFixture, type BaselineRunFixture } from "./helpers/baseline-run.js";

const URL = dbSuiteDatabaseUrl();
const SKIP = !URL;

let fx: BaselineRunFixture;
const learnerIds: string[] = [];

before(async () => {
  if (SKIP) return;
  fx = await createBaselineRunFixture(URL!, "Instrument Staff Scope Tenant");
});

after(async () => {
  if (SKIP || !fx) return;
  // The submit path journals each accepted submission; the fixture cleanup
  // does not know these two tables.
  for (const id of learnerIds) {
    await fx.db.execute(sql`DELETE FROM contribution_submission_versions WHERE learner_id = ${id}`);
    await fx.db.execute(sql`DELETE FROM therapist_assessments WHERE learner_id = ${id}`);
  }
  await fx.cleanup();
});

const submitTeacher = (learnerId: string, token: string) =>
  fx.app.inject({
    method: "POST",
    url: "/api/assessments/teacher",
    headers: { authorization: `Bearer ${token}` },
    payload: { learnerId },
  });
const submitTherapist = (learnerId: string, token: string) =>
  fx.app.inject({
    method: "POST",
    url: "/api/assessments/therapist",
    headers: { authorization: `Bearer ${token}` },
    payload: { learnerId, therapyDiscipline: "speech", areasOfFocus: ["articulation"] },
  });
const count = async (table: "teacher_assessments" | "therapist_assessments", learnerId: string) => {
  const [row] = await fx.rows<{ n: number }>(
    table === "teacher_assessments"
      ? sql`SELECT count(*)::int AS n FROM teacher_assessments WHERE learner_id = ${learnerId}`
      : sql`SELECT count(*)::int AS n FROM therapist_assessments WHERE learner_id = ${learnerId}`,
  );
  return row.n;
};
/** A token for a real staff account (an accepted submission records its author). */
const staffToken = async (role: "DISTRICT_ADMIN" | "SPED_LEAD") => {
  const user = await fx.addUser(role);
  return fx.token({ sub: user.id, role });
};
/** A durable campus assignment, as the district's staff directory records it. */
const assign = (userId: string, schoolId: string) =>
  fx.db.execute(
    sql`INSERT INTO school_admin_assignments (tenant_id, user_id, school_id, role)
        VALUES (${fx.tenantId}, ${userId}, ${schoolId}, 'SPED_LEAD')`,
  );
const seed = async (schoolId: string | null) => {
  const learner = await fx.seedLearner({ schoolId });
  learnerIds.push(learner.learnerId);
  return learner.learnerId;
};

test("a learner with no campus: no district or SPED staff member of the tenant may submit an instrument", { skip: SKIP }, async () => {
  const learnerId = await seed(null);
  const district = await fx.token({ role: "DISTRICT_ADMIN" });
  const sped = await fx.token({ role: "SPED_LEAD" });

  for (const [label, res] of [
    ["district admin, teacher instrument", await submitTeacher(learnerId, district)],
    ["SPED lead, teacher instrument", await submitTeacher(learnerId, sped)],
    ["SPED lead, therapist instrument", await submitTherapist(learnerId, sped)],
  ] as const) {
    // Sharing the tenant used to be enough: each of these answered 200.
    assert.equal(res.statusCode, 403, `${label}: ${res.body}`);
  }
  assert.equal(await count("teacher_assessments", learnerId), 0, "a refusal writes nothing");
  assert.equal(await count("therapist_assessments", learnerId), 0, "a refusal writes nothing");
});

test("a learner enrolled at a campus: the district's admin and a SPED lead assigned to that campus submit; staff of another tenant do not", { skip: SKIP }, async () => {
  const campus = await fx.addSchool("Campus A");
  const learnerId = await seed(campus);
  const assigned = await fx.addUser("SPED_LEAD");
  await assign(assigned.id, campus);
  const sped = await fx.token({ sub: assigned.id, role: "SPED_LEAD" });

  const district = await submitTeacher(learnerId, await staffToken("DISTRICT_ADMIN"));
  assert.equal(district.statusCode, 200, district.body);
  const spedTeacher = await submitTeacher(learnerId, sped);
  assert.equal(spedTeacher.statusCode, 200, spedTeacher.body);
  const spedTherapist = await submitTherapist(learnerId, sped);
  assert.equal(spedTherapist.statusCode, 200, spedTherapist.body);
  assert.equal(await count("teacher_assessments", learnerId), 2);
  assert.equal(await count("therapist_assessments", learnerId), 1);

  const otherTenant = randomUUID();
  for (const res of [
    await submitTeacher(learnerId, await fx.token({ role: "DISTRICT_ADMIN", tenantId: otherTenant })),
    await submitTeacher(learnerId, await fx.token({ role: "SPED_LEAD", tenantId: otherTenant })),
    await submitTherapist(learnerId, await fx.token({ role: "SPED_LEAD", tenantId: otherTenant })),
  ]) {
    assert.equal(res.statusCode, 403, res.body);
  }
  assert.equal(await count("teacher_assessments", learnerId), 2, "a refusal writes nothing");
  assert.equal(await count("therapist_assessments", learnerId), 1, "a refusal writes nothing");
});

test("a SPED lead assigned to another campus of the tenant, or to none, cannot submit for the learner", { skip: SKIP }, async () => {
  const campusA = await fx.addSchool("Campus A2");
  const campusB = await fx.addSchool("Campus B2");
  const learnerId = await seed(campusA);
  const elsewhere = await fx.addUser("SPED_LEAD");
  await assign(elsewhere.id, campusB);

  // Each of these answered 200 while tenant membership was the rule.
  for (const [label, token] of [
    ["SPED lead assigned to another campus", await fx.token({ sub: elsewhere.id, role: "SPED_LEAD" })],
    ["SPED lead with no assignment", await staffToken("SPED_LEAD")],
  ] as const) {
    const teacher = await submitTeacher(learnerId, token);
    assert.equal(teacher.statusCode, 403, `${label}, teacher instrument: ${teacher.body}`);
    const therapist = await submitTherapist(learnerId, token);
    assert.equal(therapist.statusCode, 403, `${label}, therapist instrument: ${therapist.body}`);
  }
  assert.equal(await count("teacher_assessments", learnerId), 0, "a refusal writes nothing");
  assert.equal(await count("therapist_assessments", learnerId), 0, "a refusal writes nothing");
});
