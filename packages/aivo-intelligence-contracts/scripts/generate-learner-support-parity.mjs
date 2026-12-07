#!/usr/bin/env node
/**
 * Write fixtures/learner-support-parity.json from the TypeScript rules, for
 * the Python services that mirror them.
 *
 * Usage:
 *   node scripts/generate-learner-support-parity.mjs          # write the file
 *   node scripts/generate-learner-support-parity.mjs --check  # fail if it is stale
 *
 * Requires a prior `pnpm build` (imports the compiled dist output).
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const pkgRoot = join(dirname(fileURLToPath(import.meta.url)), "..");
const dist = join(pkgRoot, "dist", "learner-support-parity.js");
const outFile = join(pkgRoot, "fixtures", "learner-support-parity.json");

if (!existsSync(dist)) {
  console.error("dist/learner-support-parity.js not found. Run `pnpm build` first.");
  process.exit(1);
}

const { buildLearnerSupportParity } = await import(dist);
const body = `${JSON.stringify(buildLearnerSupportParity(), null, 2)}\n`;

if (process.argv.includes("--check")) {
  const current = existsSync(outFile) ? readFileSync(outFile, "utf8") : "";
  if (current !== body) {
    console.error("STALE: fixtures/learner-support-parity.json does not match src/learner-support.ts. Run `pnpm fixtures:generate`.");
    process.exit(1);
  }
  console.log("fixtures/learner-support-parity.json is in sync with src/learner-support.ts.");
} else {
  mkdirSync(dirname(outFile), { recursive: true });
  writeFileSync(outFile, body);
  console.log("wrote fixtures/learner-support-parity.json");
}
