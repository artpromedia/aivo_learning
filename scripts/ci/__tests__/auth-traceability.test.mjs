import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import crypto from "node:crypto";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { loadExecution, evaluateAuthTraceability } from "../auth-traceability.mjs";
import { playwrightCases } from "../journey-execution.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../..");
const manifest = JSON.parse(fs.readFileSync(path.join(ROOT, "e2e/fixtures/auth-traceability.expected.json")));
const expected = { candidateSha: "a".repeat(40), runId: "123", attempt: "2",
  workflowRef: "artpromedia/AIVO-LEARNING-ENTERPRISE-READY/.github/workflows/deploy-staging.yml@refs/heads/main" };
function live(status = "passed") {
  return { errors: [], suites: [{ specs: [{ file: "tests/staging/clerk-adult-journeys.spec.ts", title: "J11",
    tests: [{ status: "expected", expectedStatus: "passed", results: [{ status }] }] }] }] };
}
const simple = { requirements: [{ id: "review", row: "review placeholder", evidenceClass: "DELEGATED",
  evidence: [{ evidenceClass: "LIVE", lane: "clerk", file: "clerk-adult-journeys.spec.ts", tests: ["J11"] }] }] };
function setup(t, report = live(), kind = "LIVE", mutate = () => {}) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "auth-trace-"));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const reportFile = path.join(dir, "report.json"), summaryFile = path.join(dir, "summary.json");
  fs.writeFileSync(reportFile, JSON.stringify(report));
  const summary = { mode: "ran", execution: { ...expected, checkoutSha: expected.candidateSha,
    observedAt: new Date().toISOString(), reportSha256: crypto.createHash("sha256").update(fs.readFileSync(reportFile)).digest("hex") } };
  mutate(summary);
  fs.writeFileSync(summaryFile, JSON.stringify(summary));
  return { dir, reportFile, summaryFile, source: loadExecution(summaryFile, reportFile, expected, kind) };
}
test("exact file/title plus full execution identity satisfies a delegated row", (t) => {
  const { source } = setup(t);
  const result = evaluateAuthTraceability(simple, { clerk: source });
  assert.equal(result.verdict, "pass");
  assert.deepEqual(result.rows[0].records[0].execution, source.identity);
});
for (const [label, mutate] of Object.entries({
  "wrong candidate": (s) => { s.execution.candidateSha = "b".repeat(40); },
  "wrong checkout": (s) => { s.execution.checkoutSha = "b".repeat(40); },
  "wrong run": (s) => { s.execution.runId = "124"; },
  "wrong attempt": (s) => { s.execution.attempt = "1"; },
  "wrong producer ref": (s) => { s.execution.workflowRef = "other.yml@refs/heads/main"; },
  "bad digest": (s) => { s.execution.reportSha256 = "0".repeat(64); },
  "missing observation": (s) => { s.execution.observedAt = ""; },
  "collected only": (s) => { s.mode = "collected"; },
})) test(`rejects ${label}`, (t) => {
  const { source } = setup(t, live(), "LIVE", mutate);
  assert.equal(evaluateAuthTraceability(simple, { clerk: source }).verdict, "HOLD");
});
for (const status of ["failed", "skipped", "timedOut", "interrupted"]) test(`rejects named result ${status}`, (t) => {
  const { source } = setup(t, live(status));
  assert.equal(evaluateAuthTraceability(simple, { clerk: source }).verdict, "HOLD");
});
test("a failed retry, expected failure, missing or duplicate test never proves the row", (t) => {
  for (const change of [
    (r) => { r.suites[0].specs[0].tests[0].results.unshift({ status: "failed" }); },
    (r) => { r.suites[0].specs[0].tests[0].expectedStatus = "failed"; },
    (r) => { r.suites[0].specs[0].title = "J12"; },
    (r) => { r.suites[0].specs.push(structuredClone(r.suites[0].specs[0])); },
    (r) => { r.errors = [{ message: "runner error" }]; },
    (r) => { r.suites[0].specs[0].tests[0].results = []; },
  ]) {
    const report = live(); change(report);
    assert.equal(evaluateAuthTraceability(simple, { clerk: setup(t, report).source }).verdict, "HOLD");
  }
});
test("missing execution and comment-only owner names stay BLOCKED", () => {
  const result = evaluateAuthTraceability(simple, {});
  assert.equal(result.verdict, "HOLD");
  assert.equal(result.rows[0].records[0].execution, null);
  assert.equal(evaluateAuthTraceability({ requirements: [] }, {}).verdict, "HOLD");
  const noTitles = structuredClone(simple);
  noTitles.requirements[0].evidence[0].tests = [];
  assert.equal(evaluateAuthTraceability(noTitles, { clerk: { identity: expected, cases: [] } }).verdict, "HOLD");
});
test("hermetic JSON validates named assertion results, not just a green job", (t) => {
  const report = { success: true, numFailedTests: 0, numFailedTestSuites: 0,
    testResults: [{ name: path.join(ROOT, "state.test.ts"), assertionResults: [{ title: "fault", status: "passed" }] }] };
  const requirement = { requirements: [{ id: "fault", row: "fault", evidenceClass: "HERMETIC",
    deploymentGap: "deployed proxy proof missing", evidence: [{ evidenceClass: "HERMETIC", lane: "unit", file: "state.test.ts", tests: ["fault"] }] }] };
  const result = evaluateAuthTraceability(requirement, { unit: setup(t, report, "HERMETIC").source });
  assert.equal(result.rows[0].status, "verified");
  assert.equal(result.rows[0].launchStatus, "HOLD");
  report.testResults[0].assertionResults[0].status = "pending";
  assert.equal(evaluateAuthTraceability(requirement, { unit: setup(t, report, "HERMETIC").source }).rows[0].status, "BLOCKED");
});
test("report tamper after recording identity is rejected", (t) => {
  const { reportFile, summaryFile } = setup(t);
  fs.appendFileSync(reportFile, " ");
  assert.match(loadExecution(summaryFile, reportFile, expected, "LIVE").problem, /mismatch/);
});
test("registry covers exactly 20 fixmes + history + two live comments + five host checks", () => {
  assert.equal(manifest.requirements.length, 28);
  assert.equal(new Set(manifest.requirements.map((r) => r.id)).size, 28);
  const host = manifest.requirements.filter((r) => r.id.startsWith("canonical-host."));
  assert.equal(host.length, 5);
  const staging = JSON.parse(fs.readFileSync(path.join(ROOT, "e2e/fixtures/staging-journeys.expected.json")));
  assert.deepEqual(host.map((r) => `${r.evidence[0].file}::${r.evidence[0].tests[0]}`), staging.lanes.contract.journeys);
  assert.equal(evaluateAuthTraceability(manifest, {}).blocked, 28);
});
test("nested Playwright reports preserve exact leaf ownership", () => {
  assert.deepEqual(playwrightCases({ suites: [{ suites: live().suites }] }),
    [{ file: "clerk-adult-journeys.spec.ts", title: "J11", passed: true }]);
});
test("summary emits explicit launch HOLD without required reports, never extra journey passes", (t) => {
  const { dir } = setup(t);
  const out = path.join(dir, "evidence.json");
  const result = spawnSync(process.execPath, [path.join(ROOT, "scripts/ci/journey-evidence-summary.mjs"),
    "--auth-expect", path.join(ROOT, "e2e/fixtures/auth-traceability.expected.json"), "--out", out], {
    encoding: "utf8", env: { ...process.env, CANDIDATE_SHA: expected.candidateSha },
  });
  assert.equal(result.status, 0, result.stderr);
  const summary = JSON.parse(fs.readFileSync(out));
  assert.equal(summary.authTraceability.blocked, 28);
  assert.equal(summary.launchAuthVerdict, "HOLD");
  assert.equal(summary.requiredLanesPassed, false);
  assert.deepEqual(summary.lanes, []);
});

test("strict advertised-host gate rejects retries, missing execution, duplicates and expected failures", (t) => {
  const { dir } = setup(t);
  const reportFile = path.join(dir, "strict.json");
  for (const [index, change] of [
    () => {},
    (r) => { r.suites[0].specs[0].tests[0].results.unshift({ status: "failed" }); },
    (r) => { r.suites[0].specs[0].tests[0].expectedStatus = "failed"; },
    (r) => { r.suites[0].specs[0].tests[0].results = []; },
    (r) => { r.suites[0].specs.push(structuredClone(r.suites[0].specs[0])); },
  ].entries()) {
    const report = live(); change(report);
    fs.writeFileSync(reportFile, JSON.stringify(report));
    const run = spawnSync(process.execPath, [path.join(ROOT, "scripts/ci/assert-journeys-ran.mjs"), reportFile, "--strict-execution"], { encoding: "utf8" });
    assert.equal(run.status, index === 0 ? 0 : 1, run.stdout + run.stderr);
  }
});
