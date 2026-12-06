#!/usr/bin/env node
/**
 * Special-needs fix CC6 (audit CT1, CT3): the level-claim register.
 *
 * For every seed pack in `@aivo/content-pack` (SEEDED_PACKS), counts the
 * NON_VERBAL and PRE_SYMBOLIC claims (activities that declare the level)
 * and the claims that count under the CC6 floor checks
 * (`measureLevelClaims`, measure mode), with findings by code. Read-only
 * over the built package: run `pnpm --filter @aivo/content-pack build`
 * first.
 *
 *   node scripts/special-needs/level-claim-register.mjs           print totals
 *   node scripts/special-needs/level-claim-register.mjs --write   write the register
 *   node scripts/special-needs/level-claim-register.mjs --check   fail if `current` is stale
 *
 * The register keeps `before` (the first measured run, CC6) and `current`
 * (rewritten by each `--write`). `--write` never changes `before`. The
 * register has no allowlist and no exemptions: a claim counts or it does
 * not.
 */
import fs from "node:fs";
import path from "node:path";
import process from "node:process";
import { fileURLToPath, pathToFileURL } from "node:url";

const __filename = fileURLToPath(import.meta.url);
const ROOT = path.resolve(path.dirname(__filename), "../..");
const REGISTER = path.join(ROOT, "docs/release/special-needs-fix/level-claim-register.json");
const DIST = path.join(ROOT, "packages/content-pack/dist/index.js");

const args = new Set(process.argv.slice(2));

if (!fs.existsSync(DIST)) {
  console.error(`level-claim-register: ${path.relative(ROOT, DIST)} is missing; run pnpm --filter @aivo/content-pack build first.`);
  process.exit(2);
}

const cp = await import(pathToFileURL(DIST).href);
if (typeof cp.measureLevelClaims !== "function") {
  console.error("level-claim-register: the built @aivo/content-pack has no measureLevelClaims; rebuild it.");
  process.exit(2);
}

function measureAll() {
  const levels = cp.LEVEL_CLAIM_LEVELS;
  const packs = {};
  const totals = { packs: 0, activities: 0 };
  for (const level of levels) totals[level] = { claimed: 0, counted: 0, findings: {} };

  for (const id of Object.keys(cp.SEEDED_PACKS).sort()) {
    const pack = cp.SEEDED_PACKS[id];
    const m = cp.measureLevelClaims(pack);
    const entry = { activities: pack.activities.length };
    for (const level of levels) {
      const findings = {};
      for (const f of m.findings) if (f.level === level) findings[f.code] = (findings[f.code] ?? 0) + 1;
      entry[level] = { ...m.levels[level], findings: sortKeys(findings) };
      totals[level].claimed += m.levels[level].claimed;
      totals[level].counted += m.levels[level].counted;
      for (const [code, n] of Object.entries(findings)) totals[level].findings[code] = (totals[level].findings[code] ?? 0) + n;
    }
    packs[id] = entry;
    totals.packs += 1;
    totals.activities += pack.activities.length;
  }
  for (const level of levels) totals[level].findings = sortKeys(totals[level].findings);
  return { mode: cp.LEVEL_CLAIM_CHECK_MODE, limits: cp.LEVEL_CLAIM_LIMITS, totals, packs };
}

function sortKeys(o) {
  return Object.fromEntries(Object.entries(o).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)));
}

function summary(run) {
  const lines = [`packs ${run.totals.packs}, activities ${run.totals.activities}, mode ${run.mode}`];
  for (const level of cp.LEVEL_CLAIM_LEVELS) {
    const t = run.totals[level];
    lines.push(`${level}: claimed ${t.claimed}, counted ${t.counted}`);
    for (const [code, n] of Object.entries(t.findings)) lines.push(`  ${code}: ${n}`);
  }
  return lines.join("\n");
}

const run = measureAll();

if (args.has("--write")) {
  const prior = fs.existsSync(REGISTER) ? JSON.parse(fs.readFileSync(REGISTER, "utf8")) : null;
  const register = {
    kind: "aivo.special-needs.level-claim-register/1",
    source: "SEEDED_PACKS in @aivo/content-pack, measured by measureLevelClaims (packages/content-pack/src/validate-floor.ts)",
    regenerate: "node scripts/special-needs/level-claim-register.mjs --write",
    note: "A claim is an activity that declares the level. It counts only with no finding. before is the CC6 measure run and never changes; current is rewritten each wave.",
    before: prior?.before ?? run,
    current: run,
  };
  fs.writeFileSync(REGISTER, `${JSON.stringify(register, null, 2)}\n`);
  console.log(`wrote ${path.relative(ROOT, REGISTER)}\n${summary(run)}`);
} else if (args.has("--check")) {
  if (!fs.existsSync(REGISTER)) {
    console.error(`level-claim-register: ${path.relative(ROOT, REGISTER)} is missing; run with --write.`);
    process.exit(1);
  }
  const register = JSON.parse(fs.readFileSync(REGISTER, "utf8"));
  if (JSON.stringify(register.current) !== JSON.stringify(run)) {
    console.error("level-claim-register: current is stale; run node scripts/special-needs/level-claim-register.mjs --write and commit it.");
    process.exit(1);
  }
  console.log(`level-claim-register: current matches the seed packs.\n${summary(run)}`);
} else {
  console.log(summary(run));
}
