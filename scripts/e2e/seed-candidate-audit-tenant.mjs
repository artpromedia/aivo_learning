#!/usr/bin/env node
/**
 * Candidate audit-tenant seeder (DV-4, E2E-03). Seeds the fictional people the
 * lead (AG-3) signs in as on an exact-build staging candidate, by running the
 * existing seeders in order:
 *
 *   1. release-certification  packages/db/src/seed-release-certification.ts
 *                             (districts, campuses, principals, SPED lead,
 *                             sponsor admin, teachers, guardians, rosters)
 *   2. platform-personas      services/identity-svc/scripts/seed-staging-personas.ts
 *                             (November 27 personas P1–P5)
 *   3. community-facilitator  packages/db/src/seed-candidate-facilitator.ts
 *                             (a COMMUNITY_FACILITATOR on P3's foundation with
 *                             an active cohort assignment over P3's learner)
 *   4. workforce-staff        packages/db/src/seed-completeness-audit.ts
 *                             (one account per staff role in
 *                             packages/security/src/staff-policy-catalog.ts)
 *
 * Every person is fictional. The shared CI roster
 * (scripts/ops/staging-fixture-controller.mts) is never touched. Production
 * is refused before any step runs. Passwords and PINs come from the
 * environment (the lead loads them from the staging secret store) and are
 * never printed.
 *
 * Usage:
 *   DATABASE_URL=… AIVO_PERSONA_SEED_TARGET=staging \
 *   STAGING_PERSONA_PASSWORD=… AIVO_TEST_PASSWORD=… AIVO_TEST_PIN=… \
 *   node scripts/e2e/seed-candidate-audit-tenant.mjs [--dry-run] [--only a,b]
 *
 * Exit 0 = every step succeeded, 1 = a step failed, 2 = refused.
 */
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

export const STEPS = Object.freeze([
  Object.freeze({ id: "release-certification", filter: "@aivo/db", script: "db:seed:cert", needs: [] }),
  Object.freeze({ id: "platform-personas", filter: "@aivo/identity-svc", script: "seed:staging-personas", needs: ["STAGING_PERSONA_PASSWORD"] }),
  Object.freeze({ id: "community-facilitator", filter: "@aivo/db", script: "db:seed:candidate-facilitator", needs: ["STAGING_PERSONA_PASSWORD"] }),
  Object.freeze({ id: "workforce-staff", filter: "@aivo/db", script: "db:seed:completeness", needs: ["AIVO_TEST_PASSWORD", "AIVO_TEST_PIN"] }),
]);

const PRODUCTION_ENV_KEYS = ["NODE_ENV", "AIVO_DEPLOY_ENV", "AIVO_ENV", "APP_ENV", "ENVIRONMENT", "DEPLOY_ENV"];

export class AuditSeedRefused extends Error {}

/** Throws AuditSeedRefused unless the target is clearly a non-production database. */
export function assertAuditSeedTarget(env) {
  const url = String(env.DATABASE_URL ?? "").trim();
  if (!url) throw new AuditSeedRefused("DATABASE_URL is required");
  const lower = url.toLowerCase();
  if (/prod/.test(lower)) throw new AuditSeedRefused("DATABASE_URL looks like production: candidate seeding is staging-only");
  for (const key of PRODUCTION_ENV_KEYS) {
    const v = String(env[key] ?? "").trim().toLowerCase();
    if (v === "production" || v === "prod") throw new AuditSeedRefused(`${key}=${v}: candidate seeding is staging-only`);
  }
  const target = String(env.AIVO_PERSONA_SEED_TARGET ?? "").trim().toLowerCase();
  if (target !== "staging" && target !== "test") {
    throw new AuditSeedRefused("AIVO_PERSONA_SEED_TARGET must be staging (or test)");
  }
  const clerk = String(env.CLERK_TEST_SECRET_KEY ?? env.CLERK_SECRET_KEY ?? "");
  if (clerk && !clerk.startsWith("sk_test_")) throw new AuditSeedRefused("Clerk key is not a test-instance key");
}

/** The steps to run, and which required secrets are missing (names only). */
export function planAuditSeed(env, only = null) {
  const wanted = only ? new Set(only) : null;
  if (wanted) {
    for (const id of wanted) if (!STEPS.some((s) => s.id === id)) throw new Error(`unknown step ${id}`);
  }
  const steps = STEPS.filter((s) => !wanted || wanted.has(s.id));
  const missing = [...new Set(steps.flatMap((s) => s.needs.filter((k) => !String(env[k] ?? "").trim())))];
  return { steps, missing };
}

function parseArgs(argv) {
  const out = { dryRun: argv.includes("--dry-run"), only: null };
  const i = argv.indexOf("--only");
  if (i !== -1) out.only = String(argv[i + 1] ?? "").split(",").filter(Boolean);
  return out;
}

function main() {
  const args = parseArgs(process.argv.slice(2));
  const env = process.env;
  let plan;
  try {
    assertAuditSeedTarget(env);
    plan = planAuditSeed(env, args.only);
  } catch (err) {
    console.error(`[seed:candidate] ${err instanceof AuditSeedRefused ? "REFUSED" : "ERROR"}: ${err.message}`);
    process.exit(err instanceof AuditSeedRefused ? 2 : 1);
  }
  console.log(`[seed:candidate] steps: ${plan.steps.map((s) => s.id).join(", ")}`);
  if (plan.missing.length > 0) {
    console.error(`[seed:candidate] missing secrets (load from the staging secret store): ${plan.missing.join(", ")}`);
    if (!args.dryRun) process.exit(1);
  }
  if (args.dryRun) {
    for (const s of plan.steps) console.log(`  would run: pnpm --filter ${s.filter} run ${s.script}`);
    return;
  }
  const cwd = fileURLToPath(new URL("../..", import.meta.url));
  for (const s of plan.steps) {
    console.log(`\n[seed:candidate] ▶ ${s.id}: pnpm --filter ${s.filter} run ${s.script}`);
    const r = spawnSync("pnpm", ["--filter", s.filter, "run", s.script], { cwd, env, stdio: "inherit" });
    if (r.status !== 0) {
      console.error(`[seed:candidate] ✗ ${s.id} failed (exit ${r.status ?? r.signal})`);
      process.exit(1);
    }
    console.log(`[seed:candidate] ✓ ${s.id}`);
  }
  console.log("\n[seed:candidate] ✓ candidate audit tenant seeded");
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) main();
