#!/usr/bin/env node
/**
 * K12-7 — the v3 assessment-bank REVIEW HANDOFF: generator, drift check and
 * status report.
 *
 * The v3 authoring bank (packages/item-bank/data/assessment-bank-v3/) carries
 * an owner attestation; its review status is `reviewed`. That attestation
 * grants no import (docs/curriculum/k12-3/README.md: "Import, calibration and
 * runtime delivery require separate decisions"). The handoff is where the
 * import decision is recorded, per item and bound to exact content:
 *
 *   packages/item-bank/data/assessment-bank-v3-review/
 *     handoff.json     index: release, the bank digest it was generated
 *                      against, the bank's review record (verbatim), one
 *                      row per shard, totals, pools, retired records
 *     <subject>.json   one entry per bank item of that subject
 *
 * Every rule lives in packages/db/scripts/lib/assessment-bank-v3-handoff.mjs,
 * which the importer (packages/db/scripts/import-assessment-bank.ts
 * --v3-handoff) runs too. Contract: docs/assessment/k12-7-v3-review-handoff.md.
 *
 * What is generated and what is entered by people:
 *   DERIVED, recomputed on every run — contentSha256, skillId, graphSkill,
 *     gradeBand, difficulty, evidenceStatement, responseKind, contentReview,
 *     importBlockers, every count, every pool, every shard digest;
 *   HUMAN-ENTERED, carried forward — importDecision, reviews (and the
 *     supersedes / history chain the generator maintains), but ONLY while the
 *     item's content hash is unchanged. Changed content is a new revision: the
 *     entry returns to `candidate` with no reviews, the earlier hash and its
 *     decision move into `history`, and no approval is inherited.
 *
 * To record decisions, either pass the reviewers' decisions file to --apply
 * (each decision names the item AND the content hash that was reviewed; a
 * decision for other content is refused), or edit `importDecision` /
 * `reviews` of the entry in its subject shard and run this script. Either
 * way the derived fields are recomputed, a handoff that breaks a rule is
 * never written, and the result is committed like any other change.
 *
 * Usage (from the repository root):
 *   node scripts/curriculum/k12-7-v3-review-handoff.mjs             # regenerate
 *   node scripts/curriculum/k12-7-v3-review-handoff.mjs --check     # fail on drift or a broken rule
 *   node scripts/curriculum/k12-7-v3-review-handoff.mjs --report    # counts (add --json for the report object)
 *   node scripts/curriculum/k12-7-v3-review-handoff.mjs --apply <decisions.json>
 *                                                                   # record reviewers' decisions, then regenerate
 *   node scripts/curriculum/k12-7-v3-review-handoff.mjs --release <id> [--base-sha <sha>]
 *                                                                   # regenerate under a new release id
 * Options for fixtures: --bank <shard dir>, --out <handoff dir>.
 *
 * Seed-graph identity comes from the built @aivo/skill-graphs
 * (packages/skill-graphs/dist), like the sibling curriculum scripts.
 */
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from "node:fs";
import { dirname, join, relative, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

import {
  DEFAULT_RELEASE,
  HANDOFF_CALIBRATION_DIR,
  HANDOFF_DIR,
  HANDOFF_INDEX_FILE,
  IMPORT_DECISIONS,
  applyDecisions,
  buildHandoff,
  buildSeedGraphIndex,
  formatProblems,
  formatReport,
  parseHandoffFiles,
  validateHandoff,
} from "../../packages/db/scripts/lib/assessment-bank-v3-handoff.mjs";
import {
  formatCalibrationProblems,
  validateCalibrationArtifact,
} from "../../packages/db/scripts/lib/assessment-bank-v3-calibration.mjs";
import { BANK_V3_DIR, readBankV3, readBankV3Dir } from "./item-bank-v3.mjs";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..", "..");

/** The release gate's tracked-file ceiling (scripts/ci/check-no-large-weights.mjs MAX_BYTES). */
export const MAX_TRACKED_BYTES = 5 * 1024 * 1024;

/** The seed-graph index from the built @aivo/skill-graphs under `root`. */
export async function loadSeedGraphIndex(root = ROOT) {
  const dist = join(root, "packages/skill-graphs/dist/index.js");
  if (!existsSync(dist)) {
    throw new Error("packages/skill-graphs/dist/index.js is missing: build @aivo/skill-graphs first (pnpm --filter @aivo/skill-graphs build)");
  }
  const graphs = await import(pathToFileURL(dist).href);
  return buildSeedGraphIndex(graphs.SEED_GRAPHS, graphs.normalizeCurriculumSkillId);
}

/** Every file of a directory as `{ name: text }` ({} when the directory is absent). */
export function readHandoffDir(dir) {
  if (!existsSync(dir)) return {};
  const files = {};
  for (const name of readdirSync(dir).sort()) {
    const path = join(dir, name);
    if (!statSync(path).isFile()) throw new Error(`${path}: the handoff directory holds files only`);
    files[name] = readFileSync(path, "utf8");
  }
  return files;
}

function resolveCalibrationFiles({ root, bankDir, calibrationDir }) {
  if (calibrationDir !== undefined) {
    if (calibrationDir === null) return null;
    if (!existsSync(calibrationDir)) {
      throw new Error(`calibration directory ${displayPath(root, calibrationDir)} is missing`);
    }
    return readHandoffDir(calibrationDir);
  }
  const candidate = bankDir ? `${resolve(bankDir)}-calibration` : join(root, HANDOFF_CALIBRATION_DIR);
  if (existsSync(candidate) && statSync(candidate).isDirectory()) {
    return readHandoffDir(candidate);
  }
  return null;
}

function loadBank({ root, bankDir }) {
  const bank = bankDir ? readBankV3Dir(bankDir) : readBankV3(root);
  if (!bank) throw new Error(`the v3 item bank (${BANK_V3_DIR}/) is missing`);
  return bank;
}

const displayPath = (root, path) => (path.startsWith(root) ? relative(root, path) || "." : path);

/**
 * Regenerate the handoff. Returns `{ files, index, changed, summary }`;
 * writes only when `write` is true and the result validates.
 */
export async function generateHandoff({ root = ROOT, bankDir, outDir, calibrationDir, release, graphIndex, decisions, write = true } = {}) {
  const out = outDir ?? join(root, HANDOFF_DIR);
  const bank = loadBank({ root, bankDir });
  const index = graphIndex ?? (await loadSeedGraphIndex(root));
  const calibrationFiles = resolveCalibrationFiles({ root, bankDir, calibrationDir });
  let calibrationByItem = null;
  if (calibrationFiles) {
    const calResult = validateCalibrationArtifact({ files: calibrationFiles, bank });
    if (calResult.problems.length > 0) {
      throw new Error(
        `the calibration artifact breaks ${calResult.problems.length} rule(s); nothing was written:\n${formatCalibrationProblems(calResult.problems)}`,
      );
    }
    calibrationByItem = calResult.byItemKey;
  }

  const tracked = readHandoffDir(out);
  let previous = null;
  if (Object.keys(tracked).length > 0) {
    const parsed = parseHandoffFiles(tracked);
    if (parsed.unreadable.length > 0) {
      throw new Error(
        `cannot carry review decisions forward — ${displayPath(root, out)} is not readable as a handoff ` +
          `(fix the files, or remove the directory to start from candidates):\n${formatProblems(parsed.unreadable)}`,
      );
    }
    previous = parsed.handoff;
  }
  if (decisions !== undefined) {
    if (!previous) throw new Error(`cannot apply decisions: ${displayPath(root, out)} holds no handoff yet — generate it first`);
    const applied = applyDecisions(previous, decisions);
    if (applied.problems.length > 0) {
      throw new Error(`${applied.problems.length} decision(s) refused; nothing was written:\n${formatProblems(applied.problems)}`);
    }
    previous = applied.handoff;
  }

  const built = buildHandoff({
    bank,
    graphIndex: index,
    release: release ?? previous?.index?.release ?? DEFAULT_RELEASE,
    previous,
    calibrationByItem,
  });
  const result = validateHandoff({ files: built.files, bank, graphIndex: index, calibrationFiles });
  if (result.problems.length > 0) {
    throw new Error(
      `the regenerated handoff breaks ${result.problems.length} rule(s); nothing was written:\n${formatProblems(result.problems)}`,
    );
  }
  for (const [name, text] of Object.entries(built.files)) {
    const bytes = Buffer.byteLength(text);
    if (bytes > MAX_TRACKED_BYTES) {
      throw new Error(`${name} would be ${bytes} bytes, over the ${MAX_TRACKED_BYTES}-byte tracked-file ceiling; nothing was written`);
    }
  }

  // What this run changes, by item: new entries, and entries whose content hash moved.
  const summary = { entries: built.entries.length, added: 0, resetToCandidate: 0, retired: 0 };
  if (previous) {
    for (const entry of built.entries) {
      const before = previous.entries.get(entry.itemKey);
      if (!before) summary.added += 1;
      else if (before.contentSha256 !== entry.contentSha256) summary.resetToCandidate += 1;
    }
    summary.retired = built.index.retired.length - previous.retired.length;
  } else {
    summary.added = built.entries.length;
  }

  const stale = Object.keys(tracked).filter((name) => !Object.hasOwn(built.files, name));
  const changed = stale.length > 0 || Object.entries(built.files).some(([name, text]) => tracked[name] !== text);
  if (write && changed) {
    const unknown = stale.filter((name) => !(previous?.index?.shards ?? []).some((shard) => shard?.file === name));
    if (unknown.length > 0) {
      throw new Error(`${displayPath(root, out)}: unlisted file(s) ${unknown.join(", ")} — remove them by hand; the handoff directory is a closed layout`);
    }
    mkdirSync(out, { recursive: true });
    for (const name of stale) rmSync(join(out, name));
    for (const [name, text] of Object.entries(built.files)) {
      if (tracked[name] !== text) writeFileSync(join(out, name), text);
    }
  }
  return { files: built.files, index: built.index, report: result.report, changed, summary };
}

/** Validate the tracked handoff: every rule, plus drift against a regeneration. */
export async function checkHandoff({ root = ROOT, bankDir, outDir, calibrationDir, graphIndex } = {}) {
  const out = outDir ?? join(root, HANDOFF_DIR);
  const files = readHandoffDir(out);
  if (Object.keys(files).length === 0) {
    throw new Error(`${displayPath(root, out)} is missing: run node scripts/curriculum/k12-7-v3-review-handoff.mjs`);
  }
  const bank = loadBank({ root, bankDir });
  const calibrationFiles = resolveCalibrationFiles({ root, bankDir, calibrationDir });
  return validateHandoff({ files, bank, graphIndex: graphIndex ?? (await loadSeedGraphIndex(root)), calibrationFiles });
}

function parseArgs(argv) {
  const options = { check: false, report: false, json: false };
  const valued = {
    "--release": "releaseId",
    "--base-sha": "baseSha",
    "--bank": "bankDir",
    "--out": "outDir",
    "--calibration": "calibrationDir",
    "--apply": "applyFile",
  };
  const usage = "Usage: node scripts/curriculum/k12-7-v3-review-handoff.mjs [--check | --report [--json] | --apply <decisions.json>] [--release <id> [--base-sha <sha>]] [--bank <dir>] [--calibration <dir>] [--out <dir>]";
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === "--check") options.check = true;
    else if (arg === "--report") options.report = true;
    else if (arg === "--json") options.json = true;
    else if (Object.hasOwn(valued, arg)) {
      const value = argv[i + 1];
      if (value === undefined || value.startsWith("--")) throw new Error(`${arg} needs a value\n${usage}`);
      options[valued[arg]] = value;
      i += 1;
    } else throw new Error(`unknown argument ${arg}\n${usage}`);
  }
  if (options.check && options.report) throw new Error(`--check and --report are separate runs\n${usage}`);
  if (options.json && !options.report) throw new Error(`--json goes with --report\n${usage}`);
  if ((options.check || options.report) && (options.releaseId || options.baseSha || options.applyFile)) {
    throw new Error(`--release / --base-sha / --apply regenerate the handoff; they do not combine with --check or --report\n${usage}`);
  }
  if (options.baseSha && !options.releaseId) throw new Error(`--base-sha goes with --release\n${usage}`);
  return options;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    const options = parseArgs(process.argv.slice(2));
    const paths = {
      bankDir: options.bankDir ? resolve(options.bankDir) : undefined,
      outDir: options.outDir ? resolve(options.outDir) : undefined,
      calibrationDir: options.calibrationDir ? resolve(options.calibrationDir) : undefined,
    };
    if (options.check || options.report) {
      const result = await checkHandoff(paths);
      if (options.report) {
        if (options.json) console.log(JSON.stringify(result.report, null, 2));
        else for (const line of formatReport(result.report)) console.log(line);
      }
      if (result.problems.length > 0) {
        console.error(`K12-7 v3 review handoff: ${result.problems.length} problem(s)\n${formatProblems(result.problems)}`);
        process.exitCode = 1;
      } else if (options.check) {
        const { totals, handoff } = result.report;
        console.log(
          `✓ K12-7 v3 review handoff in sync (release ${handoff.release.id}): ${totals.items} entries — ` +
            IMPORT_DECISIONS.map((decision) => `${decision} ${totals.byDecision[decision]}`).join(", "),
        );
      }
    } else {
      const tracked = readHandoffDir(paths.outDir ?? join(ROOT, HANDOFF_DIR));
      let release;
      if (options.releaseId) {
        const current = Object.hasOwn(tracked, HANDOFF_INDEX_FILE) ? JSON.parse(tracked[HANDOFF_INDEX_FILE]).release : null;
        release = { id: options.releaseId, integrationBaseSha: options.baseSha ?? current?.integrationBaseSha ?? DEFAULT_RELEASE.integrationBaseSha };
      }
      const decisions = options.applyFile ? JSON.parse(readFileSync(resolve(options.applyFile), "utf8")) : undefined;
      const { index, changed, summary } = await generateHandoff({ ...paths, release, decisions });
      console.log(
        `K12-7 v3 review handoff ${changed ? "written" : "unchanged"} (release ${index.release.id}): ${index.totals.items} entries — ` +
          IMPORT_DECISIONS.map((decision) => `${decision} ${index.totals.byDecision[decision]}`).join(", ") +
          `; ${summary.added} new, ${summary.resetToCandidate} returned to candidate after a content change, ${summary.retired} newly retired`,
      );
    }
  } catch (error) {
    console.error(`K12-7 v3 review handoff: ${error.message}`);
    process.exitCode = 1;
  }
}
