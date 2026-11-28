/**
 * D-02 (docs/qa/acceptance-ledger.md): the staging persona seed writes the
 * platform database the services read, is safe to re-run (re-running is the
 * reset), and refuses to touch anything that is not a synthetic persona.
 * Real Postgres on DATABASE_URL.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";

const SKIP = !process.env.DATABASE_URL;
const ENV = { AIVO_PERSONA_SEED_TARGET: "test", NODE_ENV: "test" };
const PASSWORD = "staging-persona-test-password";

async function load() {
  const { createDb, closeDb } = await import("@aivo/db");
  const { sql } = await import("drizzle-orm");
  const manifestMod = await import("../../../scripts/ops/seed-staging-personas.mjs");
  const seed = await import("../scripts/staging-personas-seed");
  return { createDb, closeDb, sql, manifestMod, seed };
}

const one = async (db: any, sql: any, q: any) => {
  const r = await db.execute(q);
  return (Array.isArray(r) ? r : r.rows)[0];
};

test("D-02: the seed refuses without an explicit staging target, and in production", async () => {
  const { seed } = await load();
  assert.throws(() => seed.assertPersonaSeedAllowed({}), seed.PersonaSeedRefused);
  assert.throws(() => seed.assertPersonaSeedAllowed({ AIVO_PERSONA_SEED_TARGET: "prod" }), seed.PersonaSeedRefused);
  assert.throws(() => seed.assertPersonaSeedAllowed({ AIVO_PERSONA_SEED_TARGET: "staging", NODE_ENV: "production" }), seed.PersonaSeedRefused);
  assert.throws(() => seed.assertPersonaSeedAllowed({ AIVO_PERSONA_SEED_TARGET: "staging", AIVO_DEPLOY_ENV: "production" }), seed.PersonaSeedRefused);
  assert.doesNotThrow(() => seed.assertPersonaSeedAllowed({ AIVO_PERSONA_SEED_TARGET: "staging", NODE_ENV: "staging" }));
});

test("LJ Persona 1: the plan adds a sign-in grade-7 learner to the P1 family, at the enrolled grade only", async () => {
  const { manifestMod, seed } = await load();
  const manifest = manifestMod.buildStagingPersonasManifest();
  const lj = manifest.ljPersonas!.p1LjMathAtGrade5;
  const { P1 } = manifest.personas;
  const plan = seed.planPersonaSeed(manifest);
  const learner = plan.learners.find((l: any) => l.spec.learnerId === lj.learner.learnerId);
  assert.ok(learner, "the LJ learner is planned");
  assert.deepEqual(
    { tenantId: learner!.tenantId, parentId: learner!.parentId, schoolId: learner!.schoolId, grade: learner!.spec.enrolledGrade },
    { tenantId: P1.tenantId, parentId: P1.guardian.userId, schoolId: null, grade: "grade_7" },
  );
  const user = plan.users.find((u: any) => u.id === lj.learner.userId);
  assert.deepEqual(
    { role: user?.role, signsIn: user?.signsIn, email: user?.email, tenantId: user?.tenantId },
    { role: "LEARNER", signsIn: true, email: lj.learner.email, tenantId: P1.tenantId },
  );
  // No new tenant: the LJ Persona 1 lives in the existing P1 family. (LJ Persona 2 from WS2 adds its own
  // synthetic tenant, so count against the manifest rather than a fixed number.)
  assert.equal(plan.tenants.length, manifest.syntheticTenants.length);
  assert.ok(plan.tenants.some((t: any) => t.id === P1.tenantId), "P1 tenant is planned");
  assert.equal(new Set(plan.users.map((u: any) => u.id)).size, plan.users.length, "user ids stay unique");
  assert.equal(new Set(plan.learners.map((l: any) => l.spec.learnerId)).size, plan.learners.length, "learner ids stay unique");
});

test("D-02: seeding writes the platform personas, and a re-seed resets what a run changed", { skip: SKIP }, async () => {
  const { createDb, closeDb, sql, manifestMod, seed } = await load();
  const db = createDb(process.env.DATABASE_URL!);
  const manifest = manifestMod.buildStagingPersonasManifest();
  const { P1, P2, P3, P4, P5 } = manifest.personas;
  try {
    const first = await seed.seedStagingPersonasPlatform(db, manifest, { password: PASSWORD, env: ENV });
    assert.equal(first.tenants, manifest.syntheticTenants.length, "P1–P5 tenants plus the LJ wave persona tenants");
    assert.equal(first.p2Enrolled, 30);
    assert.equal(first.p2SlpLinks, 5);
    assert.deepEqual(first.p2Seats, { assigned: 30, failed: [] });

    // S10: the teacher has the 30 learners, by classroom and by link, each with a contract seat.
    const linked = await one(db, sql, sql`SELECT count(*)::int AS n FROM learner_teachers WHERE teacher_user_id = ${P2.classRoster.teacherId}::uuid AND status = 'ACCEPTED'`);
    assert.equal(linked.n, 30);
    const seats = await one(db, sql, sql`SELECT count(*)::int AS n FROM enterprise_seat_assignments WHERE tenant_id = ${P2.tenantId}::uuid AND status = 'active'`);
    assert.equal(seats.n, 30);
    const consent = await one(db, sql, sql`SELECT basis FROM tenant_student_data_consent WHERE tenant_id = ${P2.tenantId}::uuid`);
    assert.equal(consent.basis, "ferpa_school_official");
    // S11: every P2 learner but student 01 has no parent on record (an email-less placeholder family).
    const noParent = await one(db, sql, sql`SELECT count(*)::int AS n FROM learners l JOIN users u ON u.id = l.parent_id
      WHERE l.tenant_id = ${P2.tenantId}::uuid AND u.email IS NULL`);
    assert.equal(noParent.n, 29);
    // Persona tenants are marked, so the S15 operator can recognise them.
    const marked = await one(db, sql, sql`SELECT count(*)::int AS n FROM tenants WHERE id::text IN (${sql.join(manifest.syntheticTenants.map((t: string) => sql`${t}`), sql`, `)})
      AND settings->>'syntheticPersona' = 'true'`);
    assert.equal(marked.n, manifest.syntheticTenants.length);
    // P4 has an active canonical IEP; P1 a finalised IEP profile and a soccer interest.
    const p4Iep = await one(db, sql, sql`SELECT count(*)::int AS n FROM sped_accommodations a JOIN sped_iep_versions v ON v.id = a.version_id
      JOIN sped_iep_plans p ON p.id = v.plan_id AND p.active_version_id = v.id WHERE p.learner_id = ${P4.learner.learnerId}::uuid AND v.state = 'active'`);
    assert.equal(p4Iep.n, 4);
    const p1Iep = await one(db, sql, sql`SELECT accommodations FROM iep_profiles WHERE learner_id = ${P1.learner.learnerId}::uuid AND lifecycle_state = 'finalised'`);
    assert.deepEqual(p1Iep.accommodations, ["read_aloud", "extended_time"]);
    // LJ Persona 1: a grade-7 learner in the P1 family with the same IEP, the soccer interest and a Pro trial.
    const lj = manifest.ljPersonas!.p1LjMathAtGrade5.learner;
    const ljRow = await one(db, sql, sql`SELECT grade_level, parent_id, tenant_id, curriculum_alignment FROM learners WHERE id = ${lj.learnerId}::uuid`);
    assert.deepEqual([ljRow.grade_level, ljRow.parent_id, ljRow.tenant_id], ["7", P1.guardian.userId, P1.tenantId]);
    assert.equal(ljRow.curriculum_alignment.delivery_level_source, "enrollment", "the seed writes no placement; discovery does");
    const ljIep = await one(db, sql, sql`SELECT accommodations FROM iep_profiles WHERE learner_id = ${lj.learnerId}::uuid AND lifecycle_state = 'finalised'`);
    assert.deepEqual(ljIep.accommodations, ["read_aloud", "extended_time"]);
    const ljInterest = await one(db, sql, sql`SELECT count(*)::int AS n FROM learner_interest_signals WHERE learner_id = ${lj.learnerId}::uuid AND slug = 'soccer'`);
    assert.equal(ljInterest.n, 1);
    const ljPlan = await one(db, sql, sql`SELECT plan_id, status FROM learner_plan_assignments WHERE learner_id = ${lj.learnerId}::uuid`);
    assert.deepEqual([ljPlan.plan_id, ljPlan.status], ["pro", "trialing"]);
    // Sign-in personas have an argon2 password; placeholder families have none.
    const guardian = await one(db, sql, sql`SELECT password_hash FROM users WHERE id = ${P1.guardian.userId}::uuid`);
    assert.match(guardian.password_hash, /^\$argon2/);

    // Simulate what an acceptance run leaves: P3 redeems the voucher, P5 cancels.
    await db.execute(sql`UPDATE billing_coupons SET redemptions = 1 WHERE code = ${P3.voucherCode}`);
    await db.execute(sql`INSERT INTO billing_coupon_redemptions (code, coupon_type, user_id, status) VALUES (${P3.voucherCode}, 'SPONSOR_VOUCHER', ${P3.guardian.userId}::uuid, 'succeeded')`);
    await db.execute(sql`UPDATE subscriptions SET status = 'CANCELLED', canceled_at = now() WHERE tenant_id = ${P5.tenantId}::uuid`);

    const second = await seed.seedStagingPersonasPlatform(db, manifest, { password: PASSWORD, env: ENV });
    assert.equal(second.p2Enrolled, 30);
    assert.deepEqual(second.p2TeacherLinks, { added: 0, reactivated: 0, rejected: 0 });
    const voucher = await one(db, sql, sql`SELECT redemptions, active FROM billing_coupons WHERE code = ${P3.voucherCode}`);
    assert.deepEqual({ redemptions: voucher.redemptions, active: voucher.active }, { redemptions: 0, active: true });
    const redemptions = await one(db, sql, sql`SELECT count(*)::int AS n FROM billing_coupon_redemptions WHERE code = ${P3.voucherCode}`);
    assert.equal(redemptions.n, 0);
    const p5 = await one(db, sql, sql`SELECT status FROM subscriptions WHERE tenant_id = ${P5.tenantId}::uuid`);
    assert.equal(p5.status, "ACTIVE");
    const seatsAfter = await one(db, sql, sql`SELECT count(*)::int AS n FROM enterprise_seat_assignments WHERE tenant_id = ${P2.tenantId}::uuid AND status = 'active'`);
    assert.equal(seatsAfter.n, 30, "a re-seed claims no second seat");
  } finally {
    await closeDb(db);
  }
});

test("D-02: the seed refuses to overwrite a tenant that is not a synthetic persona, and writes nothing", { skip: SKIP }, async () => {
  const { createDb, closeDb, sql, manifestMod, seed } = await load();
  const db = createDb(process.env.DATABASE_URL!);
  const realTenant = randomUUID();
  const manifest = manifestMod.buildStagingPersonasManifest();
  // Point P5 at a real tenant id.
  manifest.personas.P5.tenantId = realTenant;
  manifest.syntheticTenants = [...manifest.syntheticTenants.filter((t: string) => t !== "a1b00000-0005-4000-8000-000000000001"), realTenant];
  try {
    await db.execute(sql`INSERT INTO tenants (id, name, type) VALUES (${realTenant}::uuid, 'Real Family', 'B2C_FAMILY')`);
    await assert.rejects(seed.seedStagingPersonasPlatform(db, manifest, { password: PASSWORD, env: ENV }), seed.PersonaSeedRefused);
    const t = await one(db, sql, sql`SELECT name, settings FROM tenants WHERE id = ${realTenant}::uuid`);
    assert.equal(t.name, "Real Family");
    assert.notEqual((t.settings ?? {}).syntheticPersona, true);
  } finally {
    await closeDb(db);
  }
});

test("D-02: the seed refuses a short persona password", { skip: SKIP }, async () => {
  const { createDb, closeDb, manifestMod, seed } = await load();
  const db = createDb(process.env.DATABASE_URL!);
  try {
    await assert.rejects(
      seed.seedStagingPersonasPlatform(db, manifestMod.buildStagingPersonasManifest(), { password: "short", env: ENV }),
      seed.PersonaSeedRefused,
    );
  } finally {
    await closeDb(db);
  }
});
