import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { AuditSeedRefused, STEPS, assertAuditSeedTarget, planAuditSeed } from "../seed-candidate-audit-tenant.mjs";

const SCRIPT = fileURLToPath(new URL("../seed-candidate-audit-tenant.mjs", import.meta.url));
const OK = { DATABASE_URL: "postgresql://aivo:aivo@localhost:55433/aivo_e2e", AIVO_PERSONA_SEED_TARGET: "staging" };

test("staging and test targets are allowed", () => {
  assert.doesNotThrow(() => assertAuditSeedTarget(OK));
  assert.doesNotThrow(() => assertAuditSeedTarget({ ...OK, AIVO_PERSONA_SEED_TARGET: "test", CLERK_SECRET_KEY: "sk_test_x" }));
});

test("production is refused in every form", () => {
  const cases = [
    { ...OK, DATABASE_URL: "" },
    { ...OK, DATABASE_URL: "postgresql://u@db.prod.aivolearning.com/aivo" },
    { ...OK, DATABASE_URL: "postgresql://u@db/aivo_prod" },
    { ...OK, DATABASE_URL: "postgresql://u@production-db/aivo" },
    { ...OK, NODE_ENV: "production" },
    { ...OK, AIVO_DEPLOY_ENV: "production" },
    { ...OK, ENVIRONMENT: "prod" },
    { ...OK, AIVO_PERSONA_SEED_TARGET: "" },
    { ...OK, AIVO_PERSONA_SEED_TARGET: "production" },
    { ...OK, CLERK_SECRET_KEY: "sk_live_x" },
  ];
  for (const env of cases) assert.throws(() => assertAuditSeedTarget(env), AuditSeedRefused, JSON.stringify(env));
});

test("the plan reuses the cert seeder, the persona seeder, a facilitator and the staff seeder", () => {
  assert.deepEqual(STEPS.map((s) => s.id), ["release-certification", "platform-personas", "community-facilitator", "workforce-staff"]);
  const db = JSON.parse(readFileSync(new URL("../../../packages/db/package.json", import.meta.url), "utf8")).scripts;
  const idp = JSON.parse(readFileSync(new URL("../../../services/identity-svc/package.json", import.meta.url), "utf8")).scripts;
  assert.match(db["db:seed:cert"], /seed-release-certification\.ts/);
  assert.match(db["db:seed:completeness"], /seed-completeness-audit\.ts/);
  assert.match(db["db:seed:candidate-facilitator"], /seed-candidate-facilitator\.ts/);
  assert.match(idp["seed:staging-personas"], /seed-staging-personas\.ts/);
});

test("missing secrets are named, never valued", () => {
  assert.deepEqual(planAuditSeed(OK).missing, ["STAGING_PERSONA_PASSWORD", "AIVO_TEST_PASSWORD", "AIVO_TEST_PIN"]);
  assert.deepEqual(planAuditSeed(OK, ["release-certification"]).missing, []);
  assert.throws(() => planAuditSeed(OK, ["nope"]), /unknown step/);
});

test("the shared CI roster is never referenced by the seeder", () => {
  for (const f of ["../seed-candidate-audit-tenant.mjs", "../../../packages/db/src/seed-candidate-facilitator.ts"]) {
    const src = readFileSync(new URL(f, import.meta.url), "utf8").replace(/\/\*[\s\S]*?\*\//g, "");
    assert.doesNotMatch(src, /staging-fixture-controller/, f);
  }
});

test("CLI refuses production with exit 2 and runs nothing", () => {
  const r = spawnSync(process.execPath, [SCRIPT], { env: { PATH: process.env.PATH, ...OK, NODE_ENV: "production" }, encoding: "utf8" });
  assert.equal(r.status, 2, r.stderr);
  assert.match(r.stderr, /REFUSED/);
  assert.doesNotMatch(r.stdout, /▶/);
});

test("CLI dry run lists the steps without secrets or a database write", () => {
  const r = spawnSync(process.execPath, [SCRIPT, "--dry-run"], { env: { PATH: process.env.PATH, ...OK, STAGING_PERSONA_PASSWORD: "x".repeat(20) }, encoding: "utf8" });
  assert.equal(r.status, 0, r.stderr);
  assert.match(r.stdout, /would run: pnpm --filter @aivo\/db run db:seed:cert/);
  assert.match(r.stderr, /missing secrets .*AIVO_TEST_PASSWORD, AIVO_TEST_PIN/);
  assert.doesNotMatch(r.stdout + r.stderr, /xxxxxxxx/);
});
