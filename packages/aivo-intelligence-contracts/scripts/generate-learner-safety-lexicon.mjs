#!/usr/bin/env node
/**
 * Write fixtures/learner-safety-lexicon.json (the learner safety lexicon,
 * normalisation vectors, replies and routing fixtures) for the Python copy
 * of the screen.
 *
 * Usage:
 *   node scripts/generate-learner-safety-lexicon.mjs          # write the file
 *   node scripts/generate-learner-safety-lexicon.mjs --check  # fail if it is stale
 *
 * Requires a prior `pnpm build` (imports the compiled dist output).
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const pkgRoot = join(dirname(fileURLToPath(import.meta.url)), "..");
const dist = join(pkgRoot, "dist", "learner-safety-lexicon-file.js");
const outFile = join(pkgRoot, "fixtures", "learner-safety-lexicon.json");

if (!existsSync(dist)) {
  console.error("dist/learner-safety-lexicon-file.js not found. Run `pnpm build` first.");
  process.exit(1);
}

const { buildLearnerSafetyLexiconFile } = await import(dist);
const body = `${JSON.stringify(buildLearnerSafetyLexiconFile(), null, 2)}\n`;

if (process.argv.includes("--check")) {
  const current = existsSync(outFile) ? readFileSync(outFile, "utf8") : "";
  if (current !== body) {
    console.error(
      "STALE: fixtures/learner-safety-lexicon.json does not match src/learner-safety.ts and src/learner-safety-fixtures.ts. Run `pnpm fixtures:generate`.",
    );
    process.exit(1);
  }
  console.log("fixtures/learner-safety-lexicon.json is in sync with src/learner-safety.ts.");
} else {
  mkdirSync(dirname(outFile), { recursive: true });
  writeFileSync(outFile, body);
  console.log("wrote fixtures/learner-safety-lexicon.json");
}
