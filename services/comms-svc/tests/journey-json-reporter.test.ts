/**
 * The node:test → journey-report reporter (support/journey-json-reporter.mjs)
 * that turns the multi-replica suite into the P11 certificate's execution
 * record. What it must never do is make a run look better than it was: a
 * skipped, todo or failing case, and a file that failed to LOAD (the suite
 * throws at load when its database or broker is missing), must each keep
 * their status all the way through the certificate's own normalizer.
 *
 * Runs real `node --test` child processes over throwaway fixture files; no
 * database needed.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const REPORTER = path.join(HERE, "support", "journey-json-reporter.mjs");
const REPO_ROOT = path.resolve(HERE, "..", "..", "..");

function runWithReporter(files: Record<string, string>) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "p11-reporter-"));
  try {
    for (const [name, src] of Object.entries(files)) fs.writeFileSync(path.join(dir, name), src);
    const out = path.join(dir, "report.json");
    // A top-level run, not a child of THIS runner (which would swallow the reporters).
    const env = { ...process.env };
    delete env.NODE_TEST_CONTEXT;
    const res = spawnSync(
      process.execPath,
      ["--test", `--test-reporter=${REPORTER}`, `--test-reporter-destination=${out}`, ...Object.keys(files).map((f) => path.join(dir, f))],
      { cwd: dir, encoding: "utf8", env, timeout: 60_000 },
    );
    const report = JSON.parse(fs.readFileSync(out, "utf8"));
    return { exitCode: res.status, report, dir };
  } finally {
    // The report was parsed above; only its path strings outlive the fixtures.
    fs.rmSync(dir, { recursive: true, force: true });
  }
}

const statusesOf = (report: any, dir: string, file: string) =>
  (report.testResults.find((r: any) => r.name === path.join(dir, file))?.assertionResults ?? []).map((a: any) => `${a.title}:${a.status}`).sort();

test("each case keeps its own status: passed, failed, skipped and todo", () => {
  const { exitCode, report, dir } = runWithReporter({
    "mixed.test.mjs": [
      'import { test, describe } from "node:test";',
      'test("ok", () => {});',
      'test("broken", () => { throw new Error("red"); });',
      'test("not run", { skip: "no broker" }, () => {});',
      'test("later", { todo: true }, () => {});',
      'describe("group", () => { test("inner ok", () => {}); });',
    ].join("\n"),
  });
  assert.notEqual(exitCode, 0, "node --test itself fails the run");
  assert.deepEqual(statusesOf(report, dir, "mixed.test.mjs"), ["broken:failed", "inner ok:passed", "later:todo", "not run:skipped", "ok:passed"]);
  assert.equal(report.success, false);
  assert.equal(report.numFailedTests, 1);
  assert.equal(report.numPendingTests, 1);
  assert.equal(report.numTodoTests, 1);
});

test("a suite file that throws at load (missing database/broker) is a FAILED case, never an absent or skipped one", () => {
  const { report, dir } = runWithReporter({
    "needs-env.test.mjs": 'throw new Error("the suite needs DATABASE_URL and NATS_URL — it never skips");\n',
  });
  const results = statusesOf(report, dir, "needs-env.test.mjs");
  assert.equal(results.length, 1, JSON.stringify(report));
  assert.match(results[0], /:failed$/);
  assert.equal(report.success, false);
});

test("the certificate's own normalizer reads the report with the same counts (no status is upgraded on the way)", async () => {
  const { report, dir } = runWithReporter({
    "mixed.test.mjs": [
      'import { test } from "node:test";',
      'test("ok", () => {});',
      'test("not run", { skip: true }, () => {});',
      'test("broken", () => { throw new Error("red"); });',
    ].join("\n"),
  });
  const core: any = await import(pathToCore());
  const doc = core.normalizeVitestReport(report, { source: "ci-real-service:reporter-self-test", sha: "0".repeat(40), repoRoot: dir });
  assert.equal(doc.schema, "aivo.journey-execution/v1");
  assert.deepEqual(doc.specs["mixed.test.mjs"], { passed: 1, failed: 1, skipped: 1 });
  assert.ok(Number.isFinite(Date.parse(doc.observedAt)), "the record carries the run's start as its observation time");
});

function pathToCore() {
  return path.join(REPO_ROOT, "scripts", "release", "production-certificate-core.mjs");
}
