/**
 * D19 I3 — Tests for scripts/ops/seed-store-capture-fixtures.mts:
 *   1. Hard-refuses production environments and production DB URLs by name.
 *   2. Pure plan is 100% deterministic (fixed dates relative to captureDate,
 *      fixed fixture names, fixed scores, English + Arabic text).
 *   3. Real-Postgres idempotency: running seedStoreCaptureFixtures twice yields
 *      identical row counts and identical state for people, EN+AR learners,
 *      read-aloud + reduced-motion accessibility prefs, recent wins, 3 IEP goals
 *      with evidence, Cloud Coach lessons (EN+AR), homework question, badges,
 *      and streak.
 */
import test from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  assertNotProduction,
  buildStoreCapturePlan,
  seedStoreCaptureFixtures,
} from "../ops/seed-store-capture-fixtures.mts";

const here = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(here, "..", "..");
const requireFromDb = createRequire(path.join(repoRoot, "packages", "db", "package.json"));
const postgres = requireFromDb("postgres");

test("D19 I3: refuses production env vars and production database URLs by name", () => {
  assert.throws(
    () => assertNotProduction({ databaseUrl: "postgres://u:p@localhost:5432/aivo", env: { NODE_ENV: "production" } }),
    /REFUSING_PRODUCTION_SEED.*NODE_ENV=production/,
  );
  assert.throws(
    () => assertNotProduction({ databaseUrl: "postgres://u:p@localhost:5432/aivo", env: { AIVO_ENV: "prod" } }),
    /REFUSING_PRODUCTION_SEED.*AIVO_ENV=prod/,
  );
  assert.throws(
    () => assertNotProduction({ databaseUrl: "postgres://u:p@db.aivolearning.com:5432/aivo_prod", env: {} }),
    /REFUSING_PRODUCTION_SEED.*db\.aivolearning\.com\/aivo_prod/,
  );
  assert.doesNotThrow(() =>
    assertNotProduction({ databaseUrl: "postgres://postgres:postgres@localhost:5432/aivo_test", env: { NODE_ENV: "test" } }),
  );
  assert.doesNotThrow(() =>
    assertNotProduction({ databaseUrl: "postgres://u:p@staging-db.aivolearning.com:5432/aivo_staging", env: {} }),
  );
});

test("D19 I3: deterministic plan produces identical EN + AR fixtures for a given captureDate", () => {
  const a = buildStoreCapturePlan("2026-12-14");
  const b = buildStoreCapturePlan("2026-12-14");
  assert.deepEqual(a, b);
  assert.equal(a.learners.en.accessibilityPrefs.readAloud, true);
  assert.equal(a.learners.en.accessibilityPrefs.reducedMotion, true);
  assert.equal(a.iepGoals.length, 3);
  assert.ok(a.sessions.some((s) => s.status === "IN_PROGRESS" && s.sessionData.locale === "en"));
  assert.ok(a.sessions.some((s) => s.status === "IN_PROGRESS" && s.sessionData.locale === "ar"));
  assert.match(a.learners.ar.name, /[\u0600-\u06FF]/);
});

test("D19 I3 (real Postgres): running seed twice is idempotent and produces identical rows", async () => {
  const databaseUrl = process.env.DATABASE_URL ?? "postgres://aivo:aivo_dev_password@localhost:5432/aivo_learning";
  const sql = postgres(databaseUrl, { max: 2 });
  const env = { NODE_ENV: "test" };
  try {
    const plan1 = await seedStoreCaptureFixtures({
      sql,
      password: "StoreCaptureFixture!2026",
      pin: "7391",
      captureDate: "2026-12-14",
      databaseUrl,
      env,
    });

    const snapshot = async () => {
      const [users, learners, prefs, sessions, goals, obs, hw, badges, streaks] = await Promise.all([
        sql`SELECT id, email, name, role FROM users WHERE tenant_id = ${plan1.tenantId}::uuid ORDER BY id`,
        sql`SELECT id, name, grade_level FROM learners WHERE tenant_id = ${plan1.tenantId}::uuid ORDER BY id`,
        sql`SELECT learner_id, prefs FROM learner_accessibility_prefs WHERE learner_id IN (${plan1.learners.en.id}::uuid, ${plan1.learners.ar.id}::uuid) ORDER BY learner_id`,
        sql`SELECT id, learner_id, subject, status, xp_earned, session_data FROM lesson_sessions WHERE tenant_id = ${plan1.tenantId}::uuid ORDER BY id`,
        sql`SELECT id, domain, statement FROM sped_goals WHERE tenant_id = ${plan1.tenantId}::uuid ORDER BY id`,
        sql`SELECT id, goal_id, value_raw, normalized_value, observed_at FROM sped_goal_observations WHERE tenant_id = ${plan1.tenantId}::uuid ORDER BY id`,
        sql`SELECT id, subject, status, extracted_text FROM homework_assignments WHERE learner_id = ${plan1.learners.en.id}::uuid ORDER BY id`,
        sql`SELECT badge_type, name FROM badges WHERE tenant_id = ${plan1.tenantId}::uuid ORDER BY badge_type`,
        sql`SELECT current_streak, longest_streak, streak_tier FROM streaks WHERE learner_id = ${plan1.learners.en.id}::uuid`,
      ]);
      return { users, learners, prefs, sessions, goals, obs, hw, badges, streaks };
    };

    const snap1 = await snapshot();
    await seedStoreCaptureFixtures({
      sql,
      password: "StoreCaptureFixture!2026",
      pin: "7391",
      captureDate: "2026-12-14",
      databaseUrl,
      env,
    });
    const snap2 = await snapshot();

    assert.deepEqual(snap2, snap1, "running store capture seed twice must produce identical database state");
    assert.equal(snap1.users.length, 6); // 4 adults + 2 learner user rows
    assert.equal(snap1.learners.length, 2);
    assert.equal(snap1.sessions.length, 4);
    assert.equal(snap1.goals.length, 3);
    assert.equal(snap1.obs.length, 3);
    assert.equal(snap1.hw.length, 1);
    assert.equal(snap1.badges.length, 2);
    assert.equal(snap1.streaks[0].current_streak, 5);
  } finally {
    // Clean up test tenant rows so local dev DB stays tidy
    const plan = buildStoreCapturePlan("2026-12-14");
    await sql`DELETE FROM sped_goal_observations WHERE tenant_id = ${plan.tenantId}::uuid`.catch(() => {});
    await sql`DELETE FROM sped_goals WHERE tenant_id = ${plan.tenantId}::uuid`.catch(() => {});
    await sql`UPDATE sped_iep_plans SET active_version_id = NULL WHERE tenant_id = ${plan.tenantId}::uuid`.catch(() => {});
    await sql`DELETE FROM sped_iep_versions WHERE tenant_id = ${plan.tenantId}::uuid`.catch(() => {});
    await sql`DELETE FROM sped_iep_plans WHERE tenant_id = ${plan.tenantId}::uuid`.catch(() => {});
    await sql`DELETE FROM lesson_sessions WHERE tenant_id = ${plan.tenantId}::uuid`.catch(() => {});
    await sql`DELETE FROM badges WHERE tenant_id = ${plan.tenantId}::uuid`.catch(() => {});
    await sql`DELETE FROM learner_plan_assignments WHERE tenant_id = ${plan.tenantId}::uuid`.catch(() => {});
    await sql`DELETE FROM subscriptions WHERE tenant_id = ${plan.tenantId}::uuid`.catch(() => {});
    await sql`DELETE FROM learner_access_grants WHERE tenant_id = ${plan.tenantId}::uuid`.catch(() => {});
    await sql`DELETE FROM learners WHERE tenant_id = ${plan.tenantId}::uuid`.catch(() => {});
    await sql`DELETE FROM users WHERE tenant_id = ${plan.tenantId}::uuid`.catch(() => {});
    await sql`DELETE FROM tenants WHERE id = ${plan.tenantId}::uuid`.catch(() => {});
    await sql.end();
  }
});
