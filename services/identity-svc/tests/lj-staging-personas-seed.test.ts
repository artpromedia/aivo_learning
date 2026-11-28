/**
 * LJ wave (docs/redteam-learner-journeys-2026-11-28, README 6.6): the platform
 * seed writes Persona 2 (`p2LjMotorAccess`) as a STANDARD, verbal grade-4
 * learner with a non-parent caregiver, a parent-invited speech-language
 * pathologist and an IEP profile, and a re-seed undoes the PRE_SYMBOLIC
 * routing a partner-assisted intake writes today (B-01), so each acceptance
 * run starts clean. Persona 1 (`p1LjMathAtGrade5`) is seeded on the WS1 branch.
 * The plan checks need no database; the write checks use real Postgres on DATABASE_URL.
 */
import { test } from "node:test";
import assert from "node:assert/strict";

const SKIP = !process.env.DATABASE_URL;
const ENV = { AIVO_PERSONA_SEED_TARGET: "test", NODE_ENV: "test" };
const PASSWORD = "staging-persona-test-password";

async function load() {
  const manifestMod = await import("../../../scripts/ops/seed-staging-personas.mjs");
  const seed = await import("../scripts/staging-personas-seed");
  return { manifestMod, seed };
}

const one = async (db: any, q: any) => {
  const r = await db.execute(q);
  return (Array.isArray(r) ? r : r.rows)[0];
};

test("LJ P2: the seed plan writes Persona 2's family tenant, four sign-in accounts and the learner", async () => {
  const { manifestMod, seed } = await load();
  const manifest = manifestMod.buildStagingPersonasManifest();
  const p2 = manifest.learnerJourneyPersonas.p2LjMotorAccess;
  const plan = seed.planPersonaSeed(manifest);
  const tenant = plan.tenants.find((t) => t.id === p2.tenantId);
  assert.deepEqual(tenant && { type: tenant.type, persona: tenant.persona }, { type: "B2C_FAMILY", persona: "p2LjMotorAccess" });
  const users = plan.users.filter((u) => u.tenantId === p2.tenantId);
  assert.deepEqual(users.map((u) => [u.role, u.signsIn]).sort(), [["CAREGIVER", true], ["LEARNER", true], ["PARENT", true], ["THERAPIST", true]]);
  const learner = plan.learners.find((l) => l.spec.learnerId === p2.learner.learnerId);
  assert.equal(learner?.parentId, p2.guardian.userId);
  assert.equal(learner?.tenantId, p2.tenantId);
  assert.equal(plan.tenants.length, manifest.syntheticTenants.length, "every synthetic tenant is planned");
});

test("LJ P2: seeding writes Persona 2 as STANDARD and verbal with her care team, and a re-seed resets a PRE_SYMBOLIC routing", { skip: SKIP }, async () => {
  const { createDb, closeDb } = await import("@aivo/db");
  const { sql } = await import("drizzle-orm");
  const { manifestMod, seed } = await load();
  const db = createDb(process.env.DATABASE_URL!);
  const manifest = manifestMod.buildStagingPersonasManifest();
  const p2 = manifest.learnerJourneyPersonas.p2LjMotorAccess;
  const learnerId = p2.learner.learnerId;
  try {
    const first = await seed.seedStagingPersonasPlatform(db, manifest, { password: PASSWORD, env: ENV });
    assert.deepEqual(first.ljPersonas, ["p2LjMotorAccess"]);
    const learner = await one(db, sql`SELECT grade_level, functioning_level, communication_mode, parent_id FROM learners WHERE id = ${learnerId}::uuid`);
    assert.deepEqual(
      { grade: learner.grade_level, level: learner.functioning_level, mode: learner.communication_mode, parent: learner.parent_id },
      { grade: "4", level: "STANDARD", mode: "verbal", parent: p2.guardian.userId },
    );
    const parentLink = await one(db, sql`SELECT is_primary, status FROM learner_parents WHERE learner_id = ${learnerId}::uuid AND user_id = ${p2.guardian.userId}::uuid`);
    assert.deepEqual({ primary: parentLink.is_primary, status: parentLink.status }, { primary: true, status: "ACTIVE" });
    const caregiver = await one(db, sql`SELECT relationship, status FROM learner_caregivers WHERE learner_id = ${learnerId}::uuid AND caregiver_user_id = ${p2.caregiver.userId}::uuid`);
    assert.deepEqual({ relationship: caregiver.relationship, status: caregiver.status }, { relationship: "grandparent", status: "ACCEPTED" });
    const slp = await one(db, sql`SELECT specialty, status FROM learner_therapists WHERE learner_id = ${learnerId}::uuid AND therapist_user_id = ${p2.speechTherapist.userId}::uuid`);
    assert.deepEqual({ specialty: slp.specialty, status: slp.status }, { specialty: "speech", status: "ACCEPTED" });
    const iep = await one(db, sql`SELECT accommodations FROM iep_profiles WHERE learner_id = ${learnerId}::uuid AND lifecycle_state = 'finalised'`);
    assert.deepEqual(iep.accommodations, ["scribe", "extended_time"]);
    const plan = await one(db, sql`SELECT plan_id, status FROM learner_plan_assignments WHERE learner_id = ${learnerId}::uuid`);
    assert.deepEqual({ plan: plan.plan_id, status: plan.status }, { plan: "pro", status: "trialing" });
    const caregiverUser = await one(db, sql`SELECT role, password_hash FROM users WHERE id = ${p2.caregiver.userId}::uuid`);
    assert.equal(caregiverUser.role, "CAREGIVER");
    assert.match(caregiverUser.password_hash, /^\$argon2/);
    // No intake is seeded: the acceptance journeys enter it through the forms.
    const intake = await one(db, sql`SELECT count(*)::int AS n FROM parent_assessments WHERE learner_id = ${learnerId}::uuid`);
    assert.equal(intake.n, 0);

    // What a partner-assisted intake writes today (B-01), then a re-seed.
    await db.execute(sql`UPDATE learners SET functioning_level = 'PRE_SYMBOLIC', communication_mode = 'pre_symbolic' WHERE id = ${learnerId}::uuid`);
    await db.execute(sql`UPDATE learner_caregivers SET status = 'REVOKED', revoked_at = now() WHERE learner_id = ${learnerId}::uuid`);
    await seed.seedStagingPersonasPlatform(db, manifest, { password: PASSWORD, env: ENV });
    const reset = await one(db, sql`SELECT functioning_level, communication_mode FROM learners WHERE id = ${learnerId}::uuid`);
    assert.deepEqual({ level: reset.functioning_level, mode: reset.communication_mode }, { level: "STANDARD", mode: "verbal" });
    const relinked = await one(db, sql`SELECT status, revoked_at FROM learner_caregivers WHERE learner_id = ${learnerId}::uuid AND caregiver_user_id = ${p2.caregiver.userId}::uuid`);
    assert.deepEqual({ status: relinked.status, revoked: relinked.revoked_at }, { status: "ACCEPTED", revoked: null });
    const links = await one(db, sql`SELECT count(*)::int AS n FROM learner_therapists WHERE learner_id = ${learnerId}::uuid`);
    assert.equal(links.n, 1, "a re-seed writes no second therapist link");
  } finally {
    await closeDb(db);
  }
});
