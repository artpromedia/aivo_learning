#!/usr/bin/env node
/**
 * Serving-coverage sync gate (Workstream 8 Admin 1/2/4; extended by B24).
 *
 * The admin console renders qualification truth from @aivo/serving-coverage,
 * whose data/ files are COPIES of the governed sources. A copy that drifts
 * would let a dashboard show a state the matrix never granted. This gate
 * fails CI when either copy differs byte-for-byte from its source.
 *
 * B24 adds flip-readiness validation: a pool cell may name a `probePack`
 * (its B24 cell probe pack) and `evidence`. Such a cell is a candidate for
 * the DOCUMENTED flip process — qualification run through the gateway
 * (EVALUATION_RUNBOOK.md §10) → signed verdict set
 * (ml/scripts/review_serving_scorecards.py) → ceiling pin + reviewed matrix
 * edit — and this gate verifies the named inputs actually exist and match
 * the cell, so no flip ever rests on a dangling reference. Nothing here
 * changes a state: states move only through that process.
 */
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import process from "node:process";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
const PAIRS = [
  ["ml/evals/coverage/supported-matrix.json", "packages/serving-coverage/data/supported-matrix.json"],
  ["docs/aivo-model-program/MODEL_PROGRAM_TRUTH.json", "packages/serving-coverage/data/model-program-truth.json"],
];
const CELL_DIMENSIONS = ["subject", "gradeBand", "language", "jurisdiction", "curriculum"];
let failed = false;
for (const [src, copy] of PAIRS) {
  const a = readFileSync(path.join(ROOT, src), "utf8");
  const b = readFileSync(path.join(ROOT, copy), "utf8");
  if (a !== b) {
    failed = true;
    console.error(`✗ ${copy} differs from ${src} — run: cp ${src} ${copy}`);
  }
}

// ── B24 flip-readiness: probePack / evidence references must be real ──────
const matrix = JSON.parse(readFileSync(path.join(ROOT, PAIRS[0][0]), "utf8"));
const evidenceByPath = new Map((matrix.evidence ?? []).map((e) => [e.path, e]));
let flipCandidates = 0;
for (const [poolId, pool] of Object.entries(matrix.pools ?? {})) {
  for (const cell of pool.cells ?? []) {
    const cellRef = `${poolId}/${CELL_DIMENSIONS.map((d) => cell[d]).join("/")}`;
    if (cell.probePack !== undefined) {
      flipCandidates += 1;
      const packPath = path.join(ROOT, String(cell.probePack));
      if (!existsSync(packPath)) {
        failed = true;
        console.error(`✗ ${cellRef}: probePack missing on disk: ${cell.probePack}`);
        continue;
      }
      let pack;
      try {
        pack = JSON.parse(readFileSync(packPath, "utf8"));
      } catch (err) {
        failed = true;
        console.error(`✗ ${cellRef}: probePack unreadable: ${cell.probePack}: ${err}`);
        continue;
      }
      if (pack.kind !== "aivo.cell-probe-pack/1") {
        failed = true;
        console.error(`✗ ${cellRef}: probePack kind ${pack.kind} is not aivo.cell-probe-pack/1`);
      }
      for (const dim of CELL_DIMENSIONS) {
        const packValue = String(pack.cell?.[dim] ?? "").toLowerCase();
        if (packValue !== String(cell[dim] ?? "").toLowerCase()) {
          failed = true;
          console.error(
            `✗ ${cellRef}: probePack cell.${dim}=${pack.cell?.[dim]} does not match the matrix cell`,
          );
        }
      }
    }
    for (const evidencePath of cell.evidence ?? []) {
      if (!evidenceByPath.has(evidencePath)) {
        failed = true;
        console.error(`✗ ${cellRef}: evidence not registered in matrix.evidence: ${evidencePath}`);
      }
      if (!existsSync(path.join(ROOT, evidencePath))) {
        failed = true;
        console.error(`✗ ${cellRef}: evidence file missing on disk: ${evidencePath}`);
      }
    }
  }
}

if (failed) process.exit(1);
console.log(
  "✓ serving-coverage copies match their governed sources; " +
    `${flipCandidates} probe-pack cell(s) flip-ready pending the documented process ` +
    "(EVALUATION_RUNBOOK.md §10 qualification → signed verdicts → ceiling pin + reviewed matrix edit)",
);
