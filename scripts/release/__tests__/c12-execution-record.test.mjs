// C12 — the committed rounds of the signed-in learner release matrix say only
// what their receipts support. A round with no verified live receipt reports
// every journey as untested and awards nothing, and its record cannot
// recommend promotion. This guards the record against being edited into a claim.
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { EXPECTED_JOURNEYS, PLATFORMS, candidateProblems } from "../../curriculum/journey-evidence.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..", "..");
const ROUNDS = path.join(ROOT, "docs/release/c12-signed-in-learner-matrix");
const LEDGER = path.join(ROOT, "docs/curriculum/k12-7/grade-learner-coverage.generated.json");

const jsonFilesUnder = (dir) =>
  fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) =>
    entry.isDirectory() ? jsonFilesUnder(path.join(dir, entry.name)) : entry.name.endsWith(".json") ? [path.join(dir, entry.name)] : [],
  );
const rounds = fs.readdirSync(ROUNDS, { withFileTypes: true }).filter((entry) => entry.isDirectory()).map((entry) => entry.name).sort();

test("every round's report keeps all 672 journeys in the denominator and counts only verified live receipts", () => {
  assert.ok(rounds.includes("2026-11-24"));
  for (const round of rounds) {
    const dir = path.join(ROUNDS, round);
    const report = JSON.parse(fs.readFileSync(path.join(dir, "evidence/journey-evidence.json"), "utf8"));
    assert.deepEqual(report.denominator, { journeys: EXPECTED_JOURNEYS, expected: 672, complete: true }, round);
    assert.equal(report.cells.length, 672, round);
    const counted = report.cells.filter((cell) => cell.status !== "untested").length;
    assert.equal(report.totals.resolved.untested, 672 - counted, round);
    // A cell has a status other than untested only through a verified attempt, and a pass only through a live receipt.
    for (const cell of report.cells) assert.equal(cell.status === "untested", cell.attempts.length === 0, `${round} ${cell.id}`);
    assert.equal(report.totals.resolved.passed, report.receipts.passesAwarded, round);
    assert.ok(report.receipts.acceptedLive <= report.receipts.read, round);
    if (jsonFilesUnder(path.join(dir, "receipts")).length === 0) assert.equal(report.receipts.read, 0, `${round}: no receipt file, so none was read`);
    if (report.candidate.synthetic) assert.equal(report.receipts.acceptedLive, 0, `${round}: a synthetic candidate awards nothing`);
  }
});

test("the 2026-11-24 round ran nothing: no receipt, no export, 672 untested, every measure unavailable", () => {
  const dir = path.join(ROUNDS, "2026-11-24");
  assert.deepEqual(jsonFilesUnder(path.join(dir, "receipts")), [], "no live receipt exists for this round");
  assert.equal(fs.readdirSync(dir).some((name) => /server-evidence/.test(name)), false, "there was no candidate to export from");

  const candidate = JSON.parse(fs.readFileSync(path.join(dir, "candidate.no-candidate.synthetic.json"), "utf8"));
  assert.deepEqual(candidateProblems(candidate), []);
  assert.equal(candidate.synthetic, true);
  assert.match(candidate.notice, /^NO CANDIDATE EXISTS/);
  assert.deepEqual(candidate.builds, { web: null, ios: null, android: null });

  const report = JSON.parse(fs.readFileSync(path.join(dir, "evidence/journey-evidence.json"), "utf8"));
  assert.equal(report.candidate.synthetic, true);
  assert.deepEqual(report.receipts, { read: 0, acceptedLive: 0, refusedNonLive: 0, rejected: 0, passesAwarded: 0 });
  assert.deepEqual(report.provenance, { serverEvidence: "not_verified", reason: "server_evidence_absent", sessions: 0, syntheticExport: false });
  const untested = (total) => ({ passed: 0, failed: 0, held: 0, unavailable: 0, untested: total, total });
  assert.deepEqual(report.totals.resolved, untested(672));
  assert.deepEqual(report.totals.firstAttempt, untested(672));
  for (const platform of PLATFORMS) assert.deepEqual(report.totals.byPlatform.resolved[platform], untested(224), platform);
  assert.equal(Object.keys(report.totals.byGrade.resolved).length, 14);
  assert.equal(Object.keys(report.totals.bySubject.resolved).length, 16);
  for (const counts of [...Object.values(report.totals.byGrade.resolved), ...Object.values(report.totals.bySubject.resolved)]) {
    assert.equal(counts.untested, counts.total);
  }
  assert.ok(report.cells.every((cell) => cell.status === "untested" && cell.auditStatus === "untested" && cell.ledgerStatus === "untested" && cell.attempts.length === 0));
  assert.deepEqual(report.totals.retests, { cellsRetested: 0, firstFailureRetained: 0, passedOnRetest: 0, attemptsRecorded: 0 });
  assert.deepEqual(report.clientCertificationGate.allClientsCertified, false);
  // A zero denominator is unavailable, never 0% and never 100%.
  for (const scope of ["resolved", "firstAttempt"]) {
    for (const [name, value] of Object.entries(report.measures[scope].overall)) {
      if (name === "help") continue;
      assert.deepEqual([value.denominator, value.rate, value.status], [0, null, "unavailable"], `${scope}.${name}`);
    }
  }
  assert.equal(report.rehearsal, null);

  const record = fs.readFileSync(path.join(ROOT, "docs/release/2026-11-24-c12-signed-in-learner-matrix-execution-record.md"), "utf8");
  assert.match(record, /No journey was run\. 0 of 672 were executed and 0 passed\. This record does not recommend promotion\./);
  assert.match(record, /\*\*Do not promote\.\*\*/);
  assert.match(record, /\| \*\*Total\*\* \| \*\*672\*\* \| \*\*0\*\* \| \*\*0\*\* \| \*\*0\*\* \| \*\*0\*\* \| \*\*0\*\* \| \*\*672\*\* \|/);
  assert.ok(record.includes(candidate.commit), "the record names the source tree the placeholder manifest names");
});

test("the committed ledger still records 672 untested journeys", () => {
  const ledger = JSON.parse(fs.readFileSync(LEDGER, "utf8"));
  assert.equal(ledger.platformRows.length, 672);
  assert.ok(ledger.platformRows.every((row) => row.status === "untested"), "no status in the committed ledger was changed from untested");
});
