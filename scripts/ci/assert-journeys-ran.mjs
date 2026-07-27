#!/usr/bin/env node
/**
 * Gate: a staging certification run must PROVE its journeys, not merely exit 0.
 *
 * Playwright reports a skipped test as a non-failure, so a run in which every
 * journey self-skipped — because E2E_BASE_URL or the staging credentials were
 * never provisioned — exits 0 exactly like a run in which they all passed. The
 * certify job then stamps `staging-certified-<sha>`, and deploy-production's
 * promotion check only verifies that marker exists and the digests match. Net:
 * a release could be promoted having proved nothing.
 *
 * This asserts, from the JSON reporter output, that:
 *   1. no test was skipped;
 *   2. at least MIN_JOURNEYS tests actually ran (so a spec silently dropped
 *      from the matcher is red, not invisible);
 *   3. nothing failed or timed out.
 *
 * Usage:
 *   node scripts/ci/assert-journeys-ran.mjs <results.json> [--min N]
 */
import fs from "node:fs";
import path from "node:path";

const args = process.argv.slice(2);
const file = args.find((a) => !a.startsWith("--"));
const minIdx = args.indexOf("--min");
const MIN = minIdx !== -1 ? Number(args[minIdx + 1]) : Number(process.env.MIN_JOURNEYS ?? 0);

if (!file) {
  console.error("FAIL: usage: assert-journeys-ran.mjs <results.json> [--min N]");
  process.exit(1);
}
if (!fs.existsSync(file)) {
  // A missing report is itself a failure: the run did not produce evidence.
  console.error(
    `FAIL: no Playwright JSON report at ${path.resolve(file)} — the journey run produced no evidence.\n` +
      `      A certification lane must not pass on an absent report.`,
  );
  process.exit(1);
}

let report;
try {
  report = JSON.parse(fs.readFileSync(file, "utf8"));
} catch (err) {
  console.error(`FAIL: could not parse ${file}: ${err.message}`);
  process.exit(1);
}

/** Walk suites recursively; Playwright nests suite → spec → test → results. */
const byStatus = new Map();
const skipped = [];
const failed = [];
let total = 0;

function visitSuite(suite, trail = []) {
  const here = suite.title ? [...trail, suite.title] : trail;
  for (const spec of suite.specs ?? []) {
    for (const t of spec.tests ?? []) {
      total += 1;
      // `status` is the test's expected-vs-actual outcome across retries.
      const status = t.status ?? t.results?.[t.results.length - 1]?.status ?? "unknown";
      byStatus.set(status, (byStatus.get(status) ?? 0) + 1);
      const name = [...here, spec.title].join(" › ");
      if (status === "skipped") skipped.push(name);
      else if (status !== "expected" && status !== "passed" && status !== "flaky") {
        failed.push(`${name} [${status}]`);
      }
    }
  }
  for (const child of suite.suites ?? []) visitSuite(child, here);
}
for (const suite of report.suites ?? []) visitSuite(suite);

const problems = [];
if (skipped.length > 0) {
  problems.push(
    `${skipped.length} journey(s) were SKIPPED — a missing prerequisite is a red gate, not a pass:\n` +
      skipped.map((s) => `        · ${s}`).join("\n"),
  );
}
if (failed.length > 0) {
  problems.push(`${failed.length} journey(s) did not pass:\n` + failed.map((s) => `        · ${s}`).join("\n"));
}
if (MIN > 0 && total < MIN) {
  problems.push(
    `only ${total} journey(s) ran, expected at least ${MIN}. A spec dropped from the ` +
      `project matcher disappears silently otherwise — raise MIN_JOURNEYS when adding specs.`,
  );
}

if (problems.length > 0) {
  console.error("FAIL: staging journey evidence is incomplete\n");
  for (const p of problems) console.error(`  - ${p}`);
  console.error(
    "\n  This release is NOT certified. Provision the missing prerequisite and re-run;\n" +
      "  do not relax this gate to get green.",
  );
  process.exit(1);
}

console.log(
  `OK: ${total} staging journey(s) ran, 0 skipped, 0 failed` +
    (MIN > 0 ? ` (minimum ${MIN}).` : "."),
);
for (const [status, n] of [...byStatus].sort()) console.log(`  - ${status}: ${n}`);
