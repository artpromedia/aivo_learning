#!/usr/bin/env node
/**
 * K12-7 — the v3 assessment-bank PROVISIONAL & FIELD CALIBRATION ARTIFACT:
 * generator, hash-drift validator (--check) and report (--report).
 *
 * Reads `packages/item-bank/data/assessment-bank-v3/` via `item-bank-v3.mjs`
 * (never edits the bank files) and writes/validates
 * `packages/item-bank/data/assessment-bank-v3-calibration/`:
 *   calibration.json   index + V2_PROVISIONAL_SPEC + totals + shard digests
 *   <subject>.json     one compact entry per bank item, bound to contentSha256
 *
 * Rules live in packages/db/scripts/lib/assessment-bank-v3-calibration.mjs.
 *
 * Usage:
 *   node scripts/curriculum/k12-7-v3-calibration.mjs           # regenerate
 *   node scripts/curriculum/k12-7-v3-calibration.mjs --check   # fail on drift / hash mismatch / tampered IRT
 *   node scripts/curriculum/k12-7-v3-calibration.mjs --report [--json]
 * Options: --bank <dir>, --out <dir>
 */
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from "node:fs";
import { dirname, join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";

import {
  CALIBRATION_DIR,
  CALIBRATION_INDEX_FILE,
  buildCalibrationArtifact,
  formatCalibrationProblems,
  formatCalibrationReport,
  parseCalibrationFiles,
  validateCalibrationArtifact,
} from "../../packages/db/scripts/lib/assessment-bank-v3-calibration.mjs";
import { BANK_V3_DIR, readBankV3, readBankV3Dir } from "./item-bank-v3.mjs";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..", "..");
export const MAX_TRACKED_BYTES = 5 * 1024 * 1024;

export function readCalibrationDir(dir) {
  if (!existsSync(dir)) return {};
  const files = {};
  for (const name of readdirSync(dir).sort()) {
    const path = join(dir, name);
    if (!statSync(path).isFile()) throw new Error(`${path}: calibration directory holds files only`);
    files[name] = readFileSync(path, "utf8");
  }
  return files;
}

function loadBank({ root, bankDir }) {
  const bank = bankDir ? readBankV3Dir(bankDir) : readBankV3(root);
  if (!bank) throw new Error(`the v3 item bank (${BANK_V3_DIR}/) is missing`);
  return bank;
}

const displayPath = (root, path) => (path.startsWith(root) ? relative(root, path) || "." : path);

export function generateCalibration({ root = ROOT, bankDir, outDir, write = true } = {}) {
  const out = outDir ?? join(root, CALIBRATION_DIR);
  const bank = loadBank({ root, bankDir });
  const tracked = readCalibrationDir(out);
  let previous = null;
  if (Object.keys(tracked).length > 0) {
    const parsed = parseCalibrationFiles(tracked);
    if (parsed.unreadable.length > 0) {
      throw new Error(
        `cannot read existing calibration at ${displayPath(root, out)}:\n${formatCalibrationProblems(parsed.unreadable)}`,
      );
    }
    previous = parsed.artifact;
  }

  const built = buildCalibrationArtifact({ bank, previous });
  const validated = validateCalibrationArtifact({ files: built.files, bank });
  if (validated.problems.length > 0) {
    throw new Error(
      `generated calibration breaks ${validated.problems.length} rule(s); nothing written:\n${formatCalibrationProblems(validated.problems)}`,
    );
  }
  for (const [name, text] of Object.entries(built.files)) {
    const bytes = Buffer.byteLength(text);
    if (bytes > MAX_TRACKED_BYTES) {
      throw new Error(`${name} would be ${bytes} bytes, over the ${MAX_TRACKED_BYTES}-byte ceiling`);
    }
  }

  const stale = Object.keys(tracked).filter((name) => !Object.hasOwn(built.files, name));
  const changed = stale.length > 0 || Object.entries(built.files).some(([name, text]) => tracked[name] !== text);
  if (write && changed) {
    const unknown = stale.filter((name) => !(previous?.index?.shards ?? []).some((s) => s?.file === name));
    if (unknown.length > 0) {
      throw new Error(`${displayPath(root, out)}: unlisted file(s) ${unknown.join(", ")}`);
    }
    mkdirSync(out, { recursive: true });
    for (const name of stale) rmSync(join(out, name));
    for (const [name, text] of Object.entries(built.files)) {
      if (tracked[name] !== text) writeFileSync(join(out, name), text);
    }
  }
  return { files: built.files, index: built.index, report: validated.report, changed };
}

export function checkCalibration({ root = ROOT, bankDir, outDir } = {}) {
  const out = outDir ?? join(root, CALIBRATION_DIR);
  const files = readCalibrationDir(out);
  if (Object.keys(files).length === 0) {
    throw new Error(`${displayPath(root, out)} is missing: run node scripts/curriculum/k12-7-v3-calibration.mjs`);
  }
  const bank = loadBank({ root, bankDir });
  return validateCalibrationArtifact({ files, bank });
}

function parseArgs(argv) {
  const options = { check: false, report: false, json: false };
  const valued = { "--bank": "bankDir", "--out": "outDir" };
  const usage = "Usage: node scripts/curriculum/k12-7-v3-calibration.mjs [--check | --report [--json]] [--bank <dir>] [--out <dir>]";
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
  return options;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    const options = parseArgs(process.argv.slice(2));
    const paths = {
      bankDir: options.bankDir ? resolve(options.bankDir) : undefined,
      outDir: options.outDir ? resolve(options.outDir) : undefined,
    };
    if (options.check || options.report) {
      const result = checkCalibration(paths);
      if (options.report && result.report) {
        if (options.json) console.log(JSON.stringify(result.report, null, 2));
        else for (const line of formatCalibrationReport(result.report)) console.log(line);
      }
      if (result.problems.length > 0) {
        console.error(`K12-7 v3 calibration: ${result.problems.length} problem(s)\n${formatCalibrationProblems(result.problems)}`);
        process.exitCode = 1;
      } else if (options.check) {
        const t = result.report.totals;
        console.log(
          `✓ K12-7 v3 calibration in sync: ${t.items} items — authored_provisional ${t.provisionallyCalibrated}, ` +
            `field_calibrated ${t.fieldCalibrated}, zero_sample ${t.zeroSample}`,
        );
      }
    } else {
      const { index, changed } = generateCalibration(paths);
      const t = index.totals;
      console.log(
        `K12-7 v3 calibration ${changed ? "written" : "unchanged"}: ${t.items} items — ` +
          `authored_provisional ${t.provisionallyCalibrated}, field_calibrated ${t.fieldCalibrated}, zero_sample ${t.zeroSample}`,
      );
    }
  } catch (error) {
    console.error(`K12-7 v3 calibration: ${error.message}`);
    process.exitCode = 1;
  }
}
