#!/usr/bin/env node
/**
 * Per-pack floor validation CLI for authors.
 *
 * The seed registry (`seeds/index.js`) throws at import time when ANY pack
 * is below the production-authoring floor, which is correct for consumers
 * but useless while authoring pack N of 36. This tool imports individual
 * seed modules directly (bypassing the registry) and reports the floor
 * issues for each.
 *
 * Usage:
 *   pnpm --filter @aivo/content-pack build
 *   node scripts/validate-pack.mjs math-k-fall-2026 ela-k-fall-2026
 *   node scripts/validate-pack.mjs --all
 *   node scripts/validate-pack.mjs --file /abs/path/to/built-pack.js
 */
import { readdirSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const distSeeds = path.join(here, "..", "dist", "seeds");

const { validateAuthoredPackFloor } = await import(
  path.join(here, "..", "dist", "validate-floor.js")
);

function looksLikePack(value) {
  return (
    value &&
    typeof value === "object" &&
    typeof value.id === "string" &&
    Array.isArray(value.activities)
  );
}

async function packsFromModule(file) {
  const mod = await import(file);
  return Object.values(mod).filter(looksLikePack);
}

const args = process.argv.slice(2);
if (args.length === 0) {
  console.error("usage: validate-pack.mjs <seed-module-name>... | --all | --file <path>");
  process.exit(2);
}

let targets = [];
if (args[0] === "--all") {
  targets = readdirSync(distSeeds)
    .filter((f) => f.endsWith(".js") && f !== "index.js")
    .map((f) => path.join(distSeeds, f));
} else if (args[0] === "--file") {
  targets = args.slice(1).map((f) => path.resolve(f));
} else {
  targets = args.map((name) => path.join(distSeeds, `${name.replace(/\.(ts|js)$/, "")}.js`));
}

let failures = 0;
let checked = 0;
for (const file of targets) {
  let packs;
  try {
    packs = await packsFromModule(file);
  } catch (err) {
    console.error(`✗ ${path.basename(file)}: failed to import — ${err?.message ?? err}`);
    failures += 1;
    continue;
  }
  if (packs.length === 0) {
    console.error(`✗ ${path.basename(file)}: no ContentPack export found`);
    failures += 1;
    continue;
  }
  for (const pack of packs) {
    checked += 1;
    const issues = validateAuthoredPackFloor(pack);
    if (issues.length === 0) {
      console.log(
        `✓ ${pack.id} (${pack.activities.length} activities, ${pack.assets?.length ?? 0} assets) clears the production-authoring floor`,
      );
    } else {
      failures += 1;
      console.error(`✗ ${pack.id} — ${issues.length} issue(s):`);
      for (const issue of issues) {
        console.error(`    [${issue.code}]${issue.refId ? ` (${issue.refId})` : ""} ${issue.detail}`);
      }
    }
  }
}

console.log(`\n${checked} pack(s) checked, ${failures} failing.`);
process.exit(failures === 0 ? 0 : 1);
