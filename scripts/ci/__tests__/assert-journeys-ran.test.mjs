/**
 * assert-journeys-ran.mjs — the required-lane evidence gate.
 *
 * Each case builds a synthetic Playwright JSON report and runs the real script
 * as a child process, asserting BOTH the exit code and the lane summary it
 * writes (--summary-out), because the summary is what the release record
 * carries. Covers: missing report, malformed JSON, empty suite, unexpected
 * skip, test-runner error, required journey ids missing from the report, a
 * serial group whose beforeAll failed (one failure + the rest "skipped" — the
 * Focus shape from Deploy — Staging #926, which must never count as
 * acceptable optional skips), the coverage floor, the partial-waiver mode,
 * and the all-green path.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..", "..");
const SCRIPT = path.join(ROOT, "scripts", "ci", "assert-journeys-ran.mjs");
const EXPECT = path.join(ROOT, "e2e", "fixtures", "staging-journeys.expected.json");
const manifest = JSON.parse(fs.readFileSync(EXPECT, "utf8"));

function tmp() {
  return fs.mkdtempSync(path.join(os.tmpdir(), "assert-journeys-"));
}

/** Build a report from `<file>::<title>` ids with per-id statuses. */
function reportFor(statusById) {
  const byFile = new Map();
  for (const [id, status] of Object.entries(statusById)) {
    const [file, title] = id.split("::");
    if (!byFile.has(file)) byFile.set(file, []);
    byFile.get(file).push({ title, file: `tests/staging/${file}`, tests: [{ status }] });
  }
  return { suites: [...byFile].map(([file, specs]) => ({ title: file, file: `tests/staging/${file}`, specs })), errors: [] };
}

function run(dir, reportName, extra = [], env = {}) {
  const summary = path.join(dir, "summary.json");
  const res = spawnSync(process.execPath, [SCRIPT, path.join(dir, reportName), "--summary-out", summary, ...extra], {
    encoding: "utf8",
    env: { ...process.env, MIN_JOURNEYS: "", ALLOW_SKIPS: "", ...env },
  });
  const parsed = fs.existsSync(summary) ? JSON.parse(fs.readFileSync(summary, "utf8")) : null;
  return { code: res.status, out: `${res.stdout}\n${res.stderr}`, summary: parsed };
}

const fixtureIds = manifest.lanes.fixture.journeys;
const allPass = Object.fromEntries(fixtureIds.map((id) => [id, "expected"]));

test("missing report → exit 1, verdict no-report, every required id missing", () => {
  const dir = tmp();
  const r = run(dir, "absent.json", ["--expect", EXPECT, "--lane", "fixture"]);
  assert.equal(r.code, 1);
  assert.equal(r.summary.verdict, "no-report");
  assert.equal(r.summary.missing, fixtureIds.length);
  assert.match(r.out, /produced no evidence/);
});

test("malformed JSON → exit 1, verdict malformed-report", () => {
  const dir = tmp();
  fs.writeFileSync(path.join(dir, "bad.json"), "{ nope");
  const r = run(dir, "bad.json", ["--expect", EXPECT, "--lane", "fixture"]);
  assert.equal(r.code, 1);
  assert.equal(r.summary.verdict, "malformed-report");
});

test("empty suite → exit 1 (zero tests prove nothing) and floor unmet", () => {
  const dir = tmp();
  fs.writeFileSync(path.join(dir, "r.json"), JSON.stringify({ suites: [], errors: [] }));
  const r = run(dir, "r.json", ["--min", "10"]);
  assert.equal(r.code, 1);
  assert.match(r.out, /ZERO tests/);
  assert.match(r.out, /expected at least 10/);
});

test("test-runner error with no tests → exit 1", () => {
  const dir = tmp();
  fs.writeFileSync(path.join(dir, "r.json"), JSON.stringify({ suites: [], errors: [{ message: "Error: Cannot find module './utils/missing'" }] }));
  const r = run(dir, "r.json");
  assert.equal(r.code, 1);
  assert.match(r.out, /test-runner error/);
});

test("Focus shape: beforeAll failure = 1 unexpected + 4 skipped → exit 1, skips enumerated, never optional", () => {
  const dir = tmp();
  const statuses = { ...allPass };
  const focus = fixtureIds.filter((id) => id.startsWith("focus-browser-strict-lock.spec.ts::"));
  assert.equal(focus.length, 5);
  statuses[focus[0]] = "unexpected";
  for (const id of focus.slice(1)) statuses[id] = "skipped";
  fs.writeFileSync(path.join(dir, "r.json"), JSON.stringify(reportFor(statuses)));
  const r = run(dir, "r.json", ["--expect", EXPECT, "--lane", "fixture"]);
  assert.equal(r.code, 1);
  assert.equal(r.summary.passed, 15);
  assert.equal(r.summary.failed, 1);
  assert.equal(r.summary.skipped, 4);
  assert.deepEqual(r.summary.skippedIds.sort(), focus.slice(1).sort());
  assert.match(r.out, /4 journey\(s\) were SKIPPED/);
  assert.match(r.out, /5 REQUIRED journey id\(s\) ran but did not pass/);
});

test("a required spec deleted (ids absent) → exit 1 even when unrelated tests pad the count", () => {
  const dir = tmp();
  const statuses = { ...allPass };
  const notif = fixtureIds.filter((id) => id.startsWith("notification-destinations.spec.ts::"));
  for (const id of notif) delete statuses[id];
  // Pad with unrelated green tests so the raw count still clears the floor.
  for (let i = 0; i < notif.length; i += 1) statuses[`padding.spec.ts::unrelated ${i}`] = "expected";
  fs.writeFileSync(path.join(dir, "r.json"), JSON.stringify(reportFor(statuses)));
  const r = run(dir, "r.json", ["--expect", EXPECT, "--lane", "fixture"]);
  assert.equal(r.code, 1);
  assert.deepEqual(r.summary.missingIds.sort(), notif.sort());
  assert.match(r.out, /MISSING from the report/);
  assert.ok(r.summary.total >= 20, "the count alone would have passed — the id check is what catches it");
});

test("all required journeys pass → exit 0, verdict pass, floor taken from the manifest", () => {
  const dir = tmp();
  fs.writeFileSync(path.join(dir, "r.json"), JSON.stringify(reportFor(allPass)));
  const r = run(dir, "r.json", ["--expect", EXPECT, "--lane", "fixture"]);
  assert.equal(r.code, 0, r.out);
  assert.equal(r.summary.verdict, "pass");
  assert.equal(r.summary.passed, fixtureIds.length);
  assert.equal(r.summary.minimum, manifest.lanes.fixture.minimum);
  assert.equal(r.summary.missing, 0);
});

test("--expect refuses --allow-skips (required lanes have no optional journeys)", () => {
  const dir = tmp();
  fs.writeFileSync(path.join(dir, "r.json"), JSON.stringify(reportFor(allPass)));
  const r = run(dir, "r.json", ["--expect", EXPECT, "--lane", "fixture", "--allow-skips"]);
  assert.equal(r.code, 1);
  assert.match(r.out, /cannot be combined/);
});

test("partial-waiver mode (no --expect): skips tolerated and enumerated, failures still fatal, ran-count floor", () => {
  const dir = tmp();
  const statuses = { "a.spec.ts::one": "expected", "a.spec.ts::two": "skipped", "a.spec.ts::three": "expected" };
  fs.writeFileSync(path.join(dir, "r.json"), JSON.stringify(reportFor(statuses)));
  const ok = run(dir, "r.json", ["--allow-skips", "--min", "2"]);
  assert.equal(ok.code, 0, ok.out);
  assert.equal(ok.summary.verdict, "partial");
  const floor = run(dir, "r.json", ["--allow-skips", "--min", "3"]);
  assert.equal(floor.code, 1);
  statuses["a.spec.ts::three"] = "unexpected";
  fs.writeFileSync(path.join(dir, "r.json"), JSON.stringify(reportFor(statuses)));
  const failing = run(dir, "r.json", ["--allow-skips", "--min", "1"]);
  assert.equal(failing.code, 1);
});

/** A `playwright test --list --reporter=json` report: same shape, no results, placeholder statuses. */
function listedReportFor(ids, errors = []) {
  const report = reportFor(Object.fromEntries(ids.map((id) => [id, "skipped"])));
  for (const suite of report.suites) for (const spec of suite.specs) spec.tests = [{ status: "skipped", results: [] }];
  report.errors = errors;
  return report;
}

test("--collected: every required id loads → exit 0, verdict collected, placeholder statuses are not judged", () => {
  const dir = tmp();
  fs.writeFileSync(path.join(dir, "list.json"), JSON.stringify(listedReportFor(fixtureIds)));
  const r = run(dir, "list.json", ["--collected", "--expect", EXPECT, "--lane", "fixture"]);
  assert.equal(r.code, 0, r.out);
  assert.equal(r.summary.verdict, "collected");
  assert.equal(r.summary.mode, "collected");
  assert.equal(r.summary.total, fixtureIds.length);
  assert.equal(r.summary.missing, 0);
  assert.equal(r.summary.skipped, 0, "a --list placeholder status is not a skip");
  assert.deepEqual(r.summary.statusHistogram, { collected: fixtureIds.length });
  assert.match(r.out, /OK \(collected\).*nothing ran, nothing is proven beyond loading/);
});

test("--collected: the Deploy — Staging #927 shape (load error, zero tests) → exit 1 with the runner error and every id missing", () => {
  const dir = tmp();
  const message = "Cannot use({ trace }) in a describe group, because it forces a new worker.\nMake it top-level in the test file or put in the configuration file.";
  fs.writeFileSync(path.join(dir, "list.json"), JSON.stringify(listedReportFor([], [{ message }, { message }])));
  const r = run(dir, "list.json", ["--collected", "--expect", EXPECT, "--lane", "fixture"]);
  assert.equal(r.code, 1);
  assert.equal(r.summary.verdict, "fail");
  assert.equal(r.summary.missing, fixtureIds.length);
  assert.match(r.out, /does not LOAD completely/);
  assert.match(r.out, /2 test-runner error\(s\)/);
  assert.match(r.out, /Cannot use\(\{ trace \}\) in a describe group/);
  assert.match(r.out, /ZERO tests/);
});

test("--collected: one required journey renamed away → exit 1 even though the rest load", () => {
  const dir = tmp();
  const [dropped, ...rest] = fixtureIds;
  fs.writeFileSync(path.join(dir, "list.json"), JSON.stringify(listedReportFor([...rest, "focus-browser-strict-lock.spec.ts::a renamed title"])));
  const r = run(dir, "list.json", ["--collected", "--expect", EXPECT, "--lane", "fixture"]);
  assert.equal(r.code, 1);
  assert.deepEqual(r.summary.missingIds, [dropped]);
  assert.deepEqual(r.summary.unexpectedIds, ["focus-browser-strict-lock.spec.ts::a renamed title"]);
});

test("--collected refuses --allow-skips (it judges what loads, not what ran)", () => {
  const dir = tmp();
  fs.writeFileSync(path.join(dir, "list.json"), JSON.stringify(listedReportFor(fixtureIds)));
  const r = run(dir, "list.json", ["--collected", "--allow-skips"]);
  assert.equal(r.code, 1);
  assert.match(r.out, /cannot be combined with --allow-skips/);
});

test("the manifest floors match the historical lane minimums and may only rise", () => {
  assert.ok(manifest.lanes.core.minimum >= 10);
  assert.ok(manifest.lanes.fixture.minimum >= 20);
  assert.ok(manifest.lanes.core.journeys.length >= manifest.lanes.core.minimum);
  assert.equal(manifest.lanes.fixture.journeys.length, 20);
});
