/**
 * The committed 672-row journey ledger, read as it is on disk.
 *
 * `grade-learner-coverage.mjs` rebuilds the ledger from source (it needs the
 * built lesson-shell package) and `--check` proves the committed copy equals
 * that rebuild. A tool that only needs the denominator — the release
 * promotion decision, the pilot outcome report — reads the committed copy
 * here and needs no build.
 *
 * Nothing in the ledger is evidence that a journey ran: its `evidenceClass`
 * is `source/registry` and every row is `untested` until a verified
 * candidate-bound receipt says otherwise (see journey-evidence.mjs).
 */
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { EXPECTED_JOURNEYS } from "./journey-evidence.mjs";

export const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
export const COMMITTED_LEDGER_REL = "docs/curriculum/k12-7/grade-learner-coverage.generated.json";

/**
 * The ledger's platform rows (14 grades × 16 subjects × web/iOS/Android).
 * Throws unless the denominator is complete and every row is unique: a
 * short or duplicated ledger cannot be the denominator of anything.
 */
export function readCommittedJourneyLedger(root = REPO_ROOT) {
  const ledger = JSON.parse(readFileSync(path.join(root, COMMITTED_LEDGER_REL), "utf8"));
  const rows = ledger.platformRows;
  if (!Array.isArray(rows) || rows.length !== EXPECTED_JOURNEYS) {
    throw new Error(`${COMMITTED_LEDGER_REL}: expected ${EXPECTED_JOURNEYS} platform rows, found ${Array.isArray(rows) ? rows.length : "none"}`);
  }
  if (new Set(rows.map((row) => row.id)).size !== rows.length) {
    throw new Error(`${COMMITTED_LEDGER_REL}: platform rows are not unique`);
  }
  return {
    source: COMMITTED_LEDGER_REL,
    evidenceClass: ledger.evidenceClass,
    liveServingComparison: ledger.liveServingComparison,
    platformRows: rows,
  };
}
