#!/usr/bin/env node
/**
 * Serving-coverage sync gate (Workstream 8 Admin 1/2/4).
 *
 * The admin console renders qualification truth from @aivo/serving-coverage,
 * whose data/ files are COPIES of the governed sources. A copy that drifts
 * would let a dashboard show a state the matrix never granted. This gate
 * fails CI when either copy differs byte-for-byte from its source.
 */
import { readFileSync } from "node:fs";
import path from "node:path";
import process from "node:process";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
const PAIRS = [
  ["ml/evals/coverage/supported-matrix.json", "packages/serving-coverage/data/supported-matrix.json"],
  ["docs/aivo-model-program/MODEL_PROGRAM_TRUTH.json", "packages/serving-coverage/data/model-program-truth.json"],
];
let failed = false;
for (const [src, copy] of PAIRS) {
  const a = readFileSync(path.join(ROOT, src), "utf8");
  const b = readFileSync(path.join(ROOT, copy), "utf8");
  if (a !== b) {
    failed = true;
    console.error(`✗ ${copy} differs from ${src} — run: cp ${src} ${copy}`);
  }
}
if (failed) process.exit(1);
console.log("✓ serving-coverage copies match their governed sources");
