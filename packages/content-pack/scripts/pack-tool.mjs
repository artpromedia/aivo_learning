#!/usr/bin/env node
/**
 * pack-tool — import / validate / seal / migrate external content packs.
 *
 * Commands:
 *   validate <pack.json>            Run structural + production-floor checks.
 *   seal <pack.json> [--reviewer-id <id>] [--reviewer-name <name>]
 *                    [--standards <csv>] [--notes <text>] [--out <file>]
 *                                   Compute inline-asset checksums + review
 *                                   digest and emit the sealed pack JSON.
 *                                   Refuses to emit a pack below the floor.
 *   migrate <pack.json> [--out <file>]
 *                                   Upgrade a legacy (pre-sequence) pack to
 *                                   the current schema shape: stamps
 *                                   schemaVersion, scaffolds levelAdaptations
 *                                   / phase fields as EXPLICIT `null`
 *                                   placeholders and prints the authoring
 *                                   work remaining. Migrated output does NOT
 *                                   pass the floor until a human authors the
 *                                   scaffolded fields — migration is a
 *                                   starting point, not a bypass.
 *
 * Requires `pnpm --filter @aivo/content-pack build` to have produced dist/.
 */
import { readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const dist = path.join(here, "..", "dist");
const { validateContentPack } = await import(path.join(dist, "validate.js"));
const { validateAuthoredPackFloor, FUNCTIONING_LEVELS, INSTRUCTIONAL_PHASES } = await import(
  path.join(dist, "validate-floor.js")
);
const { sealAuthoredPack } = await import(path.join(dist, "digest.js"));

function fail(msg) {
  console.error(msg);
  process.exit(1);
}

function readPack(file) {
  try {
    return JSON.parse(readFileSync(file, "utf8"));
  } catch (err) {
    fail(`cannot read pack JSON ${file}: ${err?.message ?? err}`);
  }
}

function printIssues(issues) {
  for (const issue of issues) {
    console.error(`  [${issue.code}]${issue.refId ? ` (${issue.refId})` : ""} ${issue.detail}`);
  }
}

function argValue(args, flag) {
  const i = args.indexOf(flag);
  return i === -1 ? undefined : args[i + 1];
}

const [cmd, file, ...rest] = process.argv.slice(2);
if (!cmd || !file) {
  fail("usage: pack-tool.mjs <validate|seal|migrate> <pack.json> [options]");
}

if (cmd === "validate") {
  const pack = readPack(file);
  const structural = validateContentPack(pack);
  const floor = validateAuthoredPackFloor(pack);
  if (structural.length > 0) {
    console.error(`structural issues (${structural.length}):`);
    printIssues(structural);
  }
  const floorOnly = floor.filter(
    (f) => !structural.some((s) => s.code === f.code && s.detail === f.detail),
  );
  if (floorOnly.length > 0) {
    console.error(`production-floor issues (${floorOnly.length}):`);
    printIssues(floorOnly);
  }
  if (structural.length === 0 && floor.length === 0) {
    console.log(`✓ ${pack.id} clears the production-authoring floor`);
    process.exit(0);
  }
  process.exit(1);
} else if (cmd === "seal") {
  const pack = readPack(file);
  const { review: _oldReview, ...draft } = pack;
  const sealed = sealAuthoredPack(draft, {
    reviewerId: argValue(rest, "--reviewer-id") ?? _oldReview?.reviewerId,
    reviewerName: argValue(rest, "--reviewer-name") ?? _oldReview?.reviewerName,
    reviewedAt: new Date().toISOString(),
    standards: argValue(rest, "--standards")?.split(",") ?? _oldReview?.standards ?? [],
    releaseNotes: argValue(rest, "--notes") ?? _oldReview?.releaseNotes ?? "",
  });
  const issues = validateAuthoredPackFloor(sealed);
  if (issues.length > 0) {
    console.error(`✗ refusing to seal ${sealed.id} — ${issues.length} floor issue(s):`);
    printIssues(issues);
    process.exit(1);
  }
  const out = argValue(rest, "--out") ?? file.replace(/\.json$/, ".sealed.json");
  writeFileSync(out, JSON.stringify(sealed, null, 2));
  console.log(`✓ sealed ${sealed.id} → ${out} (digest ${sealed.review.contentDigest})`);
} else if (cmd === "migrate") {
  const pack = readPack(file);
  const todos = [];
  const migrated = { ...pack, schemaVersion: 1 };

  if (!migrated.levelAdaptations) {
    migrated.levelAdaptations = {};
    todos.push(
      `author levelAdaptations for all five levels (${FUNCTIONING_LEVELS.join(", ")})`,
    );
  }
  migrated.activities = (migrated.activities ?? []).map((a) => {
    const next = { ...a };
    if (!next.phase) {
      todos.push(`activity ${a.id}: assign an instructional phase (${INSTRUCTIONAL_PHASES.join("|")})`);
    }
    if (!next.adaptations?.functioningLevels?.length) {
      todos.push(`activity ${a.id}: declare adaptations.functioningLevels explicitly`);
    }
    return next;
  });

  const out = argValue(rest, "--out") ?? file.replace(/\.json$/, ".migrated.json");
  writeFileSync(out, JSON.stringify(migrated, null, 2));
  console.log(`migrated ${pack.id} → ${out}`);
  if (todos.length > 0) {
    console.log(`\nAuthoring work remaining before this pack can publish (${todos.length}):`);
    for (const t of todos) console.log(`  - ${t}`);
    console.log(
      "\nRun `pack-tool.mjs validate` after authoring; migration never bypasses the floor.",
    );
  }
} else {
  fail(`unknown command "${cmd}"`);
}
