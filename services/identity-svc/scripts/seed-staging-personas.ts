/**
 * D-02 CLI: seed the P1–P5 staging personas into the platform database.
 *
 *   DATABASE_URL=... AIVO_PERSONA_SEED_TARGET=staging STAGING_PERSONA_PASSWORD=... \
 *   pnpm --filter @aivo/identity-svc run seed:staging-personas [-- --dry-run]
 *
 * --dry-run validates the manifest and prints what would be written; it needs no
 * database or password. Re-running the seed is the reset. Then seed the web app
 * and build E2E_PERSONA_FIXTURES_JSON with scripts/ops/seed-staging-personas.mjs.
 */
import { createDb, closeDb } from "@aivo/db";
import { buildStagingPersonasManifest, validatePersonasManifest } from "../../../scripts/ops/seed-staging-personas.mjs";
import { assertPersonaSeedAllowed, planPersonaSeed, seedStagingPersonasPlatform } from "./staging-personas-seed.js";

async function main() {
  const manifest = buildStagingPersonasManifest();
  const errors = validatePersonasManifest(manifest);
  if (errors.length > 0) {
    console.error("Persona manifest validation FAILED:", errors);
    process.exit(1);
  }
  if (process.argv.includes("--dry-run")) {
    const plan = planPersonaSeed(manifest);
    console.log(
      JSON.stringify(
        {
          mode: "dry-run",
          tenants: plan.tenants.map((t) => ({ id: t.id, type: t.type, persona: t.persona })),
          users: plan.users.length,
          signInUsers: plan.users.filter((u) => u.signsIn).length,
          learners: plan.learners.length,
          p2Class: { classId: manifest.personas.P2.classRoster.classId, learners: manifest.personas.P2.classRoster.learners.length },
          syntheticTenants: manifest.syntheticTenants.join(","),
        },
        null,
        2,
      ),
    );
    return;
  }
  assertPersonaSeedAllowed(process.env);
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error("DATABASE_URL is required");
  const db = createDb(url);
  try {
    const summary = await seedStagingPersonasPlatform(db, manifest, {
      password: process.env.STAGING_PERSONA_PASSWORD ?? "",
      env: process.env,
    });
    console.log(JSON.stringify({ mode: "seed", ...summary }, null, 2));
    if (summary.p2Seats.failed.length > 0) process.exitCode = 1;
  } finally {
    await closeDb(db);
  }
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : err);
  process.exit(1);
});
