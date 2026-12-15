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
 * the all-green path, and the journeys that skip for a failed fixture alias
 * (Deploy — Staging 1292 to 1297: `lesson.servable` failed, five Focus
 * journeys skipped, and the log named Focus ten times), which are reported
 * under the alias and its refusal while the lane stays red.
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
    // A plain string is the test's cross-retry status; an object carries the
    // per-attempt `results` the real reporter writes (status + error).
    const t = typeof status === "string" ? { status } : status;
    byFile.get(file).push({ title, file: `tests/staging/${file}`, tests: [t] });
  }
  return { suites: [...byFile].map(([file, specs]) => ({ title: file, file: `tests/staging/${file}`, specs })), errors: [] };
}

function run(dir, reportName, extra = [], env = {}) {
  const summary = path.join(dir, "summary.json");
  const res = spawnSync(process.execPath, [SCRIPT, path.join(dir, reportName), "--summary-out", summary, ...extra], {
    encoding: "utf8",
    env: { ...process.env, MIN_JOURNEYS: "", ALLOW_SKIPS: "", JOURNEY_FIXTURE_MANIFEST: "", ...env },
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
  assert.equal(r.summary.flaky, 0);
  assert.equal(r.summary.timedOut, 0);
  assert.doesNotMatch(r.out, /passed only on retry/);
});

test("Deploy — Staging #1069 shape: fixture-setup timeouts → exit 1 naming the failure class, per-attempt outcomes and the error line", () => {
  const dir = tmp();
  const statuses = { ...allPass };
  const collab = fixtureIds.filter((id) => id.startsWith("invitation-collaboration-acceptance.spec.ts::"));
  const timeoutError = { message: 'Test timeout of 60000ms exceeded while setting up "collaborationInvite".' };
  for (const id of collab.slice(1, 3)) {
    statuses[id] = {
      status: "unexpected",
      results: [
        { status: "timedOut", retry: 0, error: timeoutError },
        { status: "timedOut", retry: 1, error: timeoutError },
      ],
    };
  }
  // A red assertion in the same lane is a DIFFERENT class and must read as one.
  statuses[collab[3]] = {
    status: "unexpected",
    results: [{ status: "failed", retry: 0, error: { message: "\u001b[31mexpect(received).toBe(expected)\u001b[39m\n\nExpected: 409\nReceived: 201" } }],
  };
  fs.writeFileSync(path.join(dir, "r.json"), JSON.stringify(reportFor(statuses)));
  const r = run(dir, "r.json", ["--expect", EXPECT, "--lane", "fixture"]);
  assert.equal(r.code, 1);
  assert.equal(r.summary.verdict, "fail");
  assert.equal(r.summary.failed, 3);
  assert.equal(r.summary.timedOut, 2);
  assert.deepEqual(r.summary.details[collab[1]], {
    attempts: ["timedOut", "timedOut"],
    firstError: 'Test timeout of 60000ms exceeded while setting up "collaborationInvite".',
  });
  // ANSI colour is stripped and only the first line is kept.
  assert.deepEqual(r.summary.details[collab[3]], { attempts: ["failed"], firstError: "expect(received).toBe(expected)" });
  assert.match(r.out, /\[unexpected: timedOut, timedOut\] — Test timeout of 60000ms exceeded while setting up "collaborationInvite"\./);
  assert.match(r.out, /\[unexpected: failed\] — expect\(received\)\.toBe\(expected\)/);
  assert.doesNotMatch(r.out, /\u001b\[/, "no ANSI escapes reach the gate output");
  // Remediation matches the classes present — not the generic "provision a prerequisite".
  assert.match(r.out, /Next action by failure class/);
  assert.match(r.out, /timed-out journeys never reached their assertions/);
  assert.match(r.out, /failed journeys are red assertions/);
  assert.doesNotMatch(r.out, /Provision the missing prerequisite/);
  assert.doesNotMatch(r.out, /skipped journeys name an unprovisioned prerequisite/);
  assert.match(r.out, /Do not relax this gate to get green/);
});

test("a journey that passed only on retry still passes, but is named in the output and recorded as flaky", () => {
  const dir = tmp();
  const statuses = { ...allPass };
  const identity = fixtureIds.find((id) => id.startsWith("invitation-identity-acceptance.spec.ts::previews twice"));
  statuses[identity] = {
    status: "flaky",
    results: [
      { status: "timedOut", retry: 0, error: { message: 'Test timeout of 60000ms exceeded while setting up "identityInvite".' } },
      { status: "passed", retry: 1 },
    ],
  };
  fs.writeFileSync(path.join(dir, "r.json"), JSON.stringify(reportFor(statuses)));
  const r = run(dir, "r.json", ["--expect", EXPECT, "--lane", "fixture"]);
  assert.equal(r.code, 0, r.out);
  assert.equal(r.summary.verdict, "pass");
  assert.equal(r.summary.passed, fixtureIds.length);
  assert.equal(r.summary.flaky, 1);
  assert.deepEqual(r.summary.flakyIds, [identity]);
  assert.equal(r.summary.timedOut, 1);
  assert.deepEqual(r.summary.details[identity].attempts, ["timedOut", "passed"]);
  assert.match(r.out, /NOTE: 1 journey\(s\) passed only on retry/);
  assert.match(r.out, /\[flaky: timedOut, passed\]/);
});

test("error lines are sanitized: URL query strings (where invitation tokens travel) never reach the log or summary", () => {
  const dir = tmp();
  const statuses = { ...allPass };
  const [victim] = fixtureIds;
  const token = "CH26iYuCtXto_ZxNSA4voNLMHRhrUxy30iZFtuWG_sU";
  statuses[victim] = {
    status: "unexpected",
    results: [{ status: "failed", error: { message: `expect(page).toHaveURL(expected)\nExpected: "/accept-invite?token=${token}&email=a%40b"\nReceived: "/signin?returnTo=%2Faccept-invite%3Ftoken%3D${token}"` } }],
  };
  fs.writeFileSync(path.join(dir, "r.json"), JSON.stringify(reportFor(statuses)));
  const r = run(dir, "r.json", ["--expect", EXPECT, "--lane", "fixture"]);
  assert.equal(r.code, 1);
  assert.doesNotMatch(r.out, new RegExp(token));
  assert.doesNotMatch(JSON.stringify(r.summary), new RegExp(token));
  // The first line is kept (it is where the assertion name lives); later lines never are.
  assert.equal(r.summary.details[victim].firstError, "expect(page).toHaveURL(expected)");
});

test("a very long first error line is bounded", () => {
  const dir = tmp();
  const statuses = { ...allPass };
  const [victim] = fixtureIds;
  statuses[victim] = { status: "unexpected", results: [{ status: "failed", error: { message: `boom ${"x".repeat(2000)}` } }] };
  fs.writeFileSync(path.join(dir, "r.json"), JSON.stringify(reportFor(statuses)));
  const r = run(dir, "r.json", ["--expect", EXPECT, "--lane", "fixture"]);
  assert.equal(r.code, 1);
  assert.ok(r.summary.details[victim].firstError.length <= 240);
  assert.ok(r.summary.details[victim].firstError.endsWith("…"));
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

/** A skipped test carrying the `fixme` annotation Playwright writes for test.fixme(). */
const deferredRow = { status: "skipped", annotations: [{ type: "fixme", description: "mock-bridge row — hermetic" }] };

test("deferred test.fixme rows with no waiver are labelled deferred, never as an operator waiver or missing credentials", () => {
  const dir = tmp();
  const statuses = {
    "x.spec.ts::live one": "expected",
    "x.spec.ts::live two": "expected",
    "x.spec.ts::fixme one": deferredRow,
    "x.spec.ts::fixme two": deferredRow,
  };
  fs.writeFileSync(path.join(dir, "r.json"), JSON.stringify(reportFor(statuses)));
  const r = run(dir, "r.json", ["--allow-skips", "--waiver", "none"]);
  assert.equal(r.code, 0, r.out);
  assert.equal(r.summary.verdict, "partial");
  assert.equal(r.summary.waiver, "none");
  assert.deepEqual(r.summary.deferredIds, ["x.spec.ts::fixme one", "x.spec.ts::fixme two"]);
  assert.deepEqual(r.summary.nonDeferredSkippedIds, []);
  assert.match(r.out, /OK \(PARTIAL — no waiver in effect\): 2 staging journey\(s\) ran, 2 deferred \(test\.fixme\), 0 failed/);
  assert.doesNotMatch(r.out, /operator waiver/);
  assert.doesNotMatch(r.out, /missing credentials/);
});

test("credential skips under an operator waiver are labelled as the waiver and listed apart from deferred rows", () => {
  const dir = tmp();
  const statuses = {
    "x.spec.ts::live": "expected",
    "x.spec.ts::needs creds": "skipped",
    "x.spec.ts::fixme": deferredRow,
  };
  fs.writeFileSync(path.join(dir, "r.json"), JSON.stringify(reportFor(statuses)));
  const r = run(dir, "r.json", ["--allow-skips", "--waiver", "operator"]);
  assert.equal(r.code, 0, r.out);
  assert.equal(r.summary.waiver, "operator");
  assert.deepEqual(r.summary.deferredIds, ["x.spec.ts::fixme"]);
  assert.deepEqual(r.summary.nonDeferredSkippedIds, ["x.spec.ts::needs creds"]);
  assert.match(r.out, /OK \(PARTIAL — operator waiver\): 1 staging journey\(s\) ran, 1 skipped, 1 deferred \(test\.fixme\), 0 failed/);
  const waived = r.out.indexOf("Skipped under the waiver");
  const deferredHeading = r.out.indexOf("Deferred by the spec");
  assert.ok(waived !== -1 && deferredHeading !== -1, r.out);
  assert.ok(r.out.indexOf("needs creds") > waived && r.out.indexOf("needs creds") < deferredHeading, r.out);
});

test("a non-deferred skip with no waiver is named as such; the verdict and exit code are unchanged", () => {
  const dir = tmp();
  const statuses = { "x.spec.ts::live": "expected", "x.spec.ts::odd skip": "skipped" };
  fs.writeFileSync(path.join(dir, "r.json"), JSON.stringify(reportFor(statuses)));
  const r = run(dir, "r.json", ["--allow-skips", "--waiver", "none"]);
  assert.equal(r.code, 0, r.out);
  assert.equal(r.summary.verdict, "partial");
  assert.match(r.out, /Skipped WITHOUT a recorded waiver and not deferred/);
  const unrecorded = run(dir, "r.json", ["--allow-skips"]);
  assert.equal(unrecorded.code, 0, unrecorded.out);
  assert.equal(unrecorded.summary.waiver, "unrecorded");
  assert.match(unrecorded.out, /waiver not recorded by the caller/);
});

test("--waiver rejects an unknown value", () => {
  const dir = tmp();
  fs.writeFileSync(path.join(dir, "r.json"), JSON.stringify(reportFor({ "x.spec.ts::live": "expected" })));
  const r = run(dir, "r.json", ["--allow-skips", "--waiver", "maybe"]);
  assert.equal(r.code, 1);
  assert.match(r.out, /--waiver must be one of/);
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

test("absent fixture report with failed --fixture-diagnostics surfaces 'blocked before Playwright' while failing closed with all 20 missing IDs", () => {
  const dir = tmp();
  const diagPath = path.join(dir, "journey-fixture-diagnostics.json");
  fs.writeFileSync(
    diagPath,
    JSON.stringify({
      schemaVersion: "aivo.staging-fixture-diagnostics/v1",
      readinessStatus: "not-ready",
      primaryFailure: {
        alias: "session.completed_alpha",
        safeReasonCode: "lesson_gate_failed",
        requestId: "fxc-prep-abc123",
        failedGates: ["redteam-review"],
        detail: "lesson-shell prepare failed: HTTP 503 lesson_gate_failed (failedGates: redteam-review)",
      },
      blockedDependencies: [
        { alias: "notification.destination_rows", blockedBy: "session.completed_alpha", detail: "blocked: session.completed_alpha must verify" },
      ],
    }),
  );
  const r = run(dir, "absent.json", ["--expect", EXPECT, "--lane", "fixture", "--fixture-diagnostics", diagPath]);
  assert.equal(r.code, 1, "still fails closed when Playwright never ran");
  assert.equal(r.summary.verdict, "no-report");
  assert.equal(r.summary.missing, 20);
  assert.equal(r.summary.missingIds.length, 20);
  assert.equal(r.summary.blockedBeforePlaywright, true);
  assert.match(r.summary.blockedReason, /blocked before Playwright: fixture converge failed on session\.completed_alpha \(lesson_gate_failed\)/);
  assert.equal(r.summary.primaryFailure.alias, "session.completed_alpha");
  assert.equal(r.summary.primaryFailure.requestId, "fxc-prep-abc123");
  assert.deepEqual(r.summary.primaryFailure.failedGates, ["redteam-review"]);
  assert.match(r.out, /blocked before Playwright/);
});

// ── Deploy — Staging #1262: the journeys now run after a failed converge ─────

const GATE_DIAGNOSTICS = {
  schemaVersion: "aivo.staging-fixture-diagnostics/v1",
  readinessStatus: "not-ready",
  primaryFailure: {
    alias: "session.completed_alpha",
    safeReasonCode: "lesson_gate_failed",
    requestId: "fxc-prep-abc123",
    failedGates: ["redteam-review"],
    detail: "lesson-shell prepare failed: HTTP 503 lesson_gate_failed (failedGates: redteam-review)",
    refusal: {
      retryable: false,
      verdictOutcome: "rejected",
      verdictSource: "cache_hit",
      reviewFailureReasons: ["grade_fit:low_confidence"],
      verdictId: "rtv_0123456789abcdef01234567",
      lessonDigestPrefix: "0a1b2c3d4e5f",
      contentSource: "authored",
      fallbacksTried: [],
      scriptRetired: false,
    },
    prepareAttempts: 1,
    hint: "the reviewer named no fault but answered below the confidence threshold on the listed checks",
  },
};

test("a report in which EVERY journey passed still fails when the fixture diagnostics are not ready", () => {
  const dir = tmp();
  const diagPath = path.join(dir, "journey-fixture-diagnostics.json");
  fs.writeFileSync(diagPath, JSON.stringify(GATE_DIAGNOSTICS));
  fs.writeFileSync(path.join(dir, "r.json"), JSON.stringify(reportFor(allPass)));
  const r = run(dir, "r.json", ["--expect", EXPECT, "--lane", "fixture", "--fixture-diagnostics", diagPath]);
  assert.equal(r.code, 1, "a lane never passes on a fixture set its controller could not establish");
  assert.equal(r.summary.verdict, "fail");
  assert.equal(r.summary.passed, fixtureIds.length);
  assert.equal(r.summary.fixtureConvergeFailed, true);
  assert.equal(r.summary.blockedBeforePlaywright, false, "Playwright did run");
  assert.equal(r.summary.fixtureFailureReason, "fixture converge failed on session.completed_alpha (lesson_gate_failed)");
  assert.equal(r.summary.primaryFailure.refusal.verdictId, "rtv_0123456789abcdef01234567");
  assert.equal(r.summary.primaryFailure.prepareAttempts, 1);
  assert.match(r.summary.primaryFailure.hint, /below the confidence threshold/);
  assert.match(r.out, /fixture converge failed on session\.completed_alpha \(lesson_gate_failed\)/);
  assert.match(r.out, /below the confidence threshold/);
});

test("with a failed converge, the journeys that ran are counted and the ones that needed the alias are named", () => {
  const dir = tmp();
  const diagPath = path.join(dir, "journey-fixture-diagnostics.json");
  fs.writeFileSync(diagPath, JSON.stringify(GATE_DIAGNOSTICS));
  const dependent = fixtureIds.filter((id) => id.startsWith("notification-destinations.spec.ts::"));
  assert.ok(dependent.length > 0, "the fixture lane enumerates the notification journeys");
  const statuses = { ...allPass };
  for (const id of dependent) {
    statuses[id] = {
      status: "unexpected",
      results: [{ status: "failed", error: { message: 'Error: fixture alias "session.completed_alpha" is not verified (lesson_gate_failed) — refusing to run against it' } }],
    };
  }
  fs.writeFileSync(path.join(dir, "r.json"), JSON.stringify(reportFor(statuses)));
  const r = run(dir, "r.json", ["--expect", EXPECT, "--lane", "fixture", "--fixture-diagnostics", diagPath]);
  assert.equal(r.code, 1);
  assert.equal(r.summary.passed, fixtureIds.length - dependent.length, "the other journeys left evidence");
  assert.deepEqual(r.summary.failedIds, [...dependent].sort());
  assert.equal(r.summary.missing, 0);
  assert.match(r.out, /is not verified/);
});

test("ready fixture diagnostics change nothing: all pass → exit 0", () => {
  const dir = tmp();
  const diagPath = path.join(dir, "journey-fixture-diagnostics.json");
  fs.writeFileSync(diagPath, JSON.stringify({ schemaVersion: "aivo.staging-fixture-diagnostics/v1", readinessStatus: "ready", primaryFailure: null }));
  fs.writeFileSync(path.join(dir, "r.json"), JSON.stringify(reportFor(allPass)));
  const r = run(dir, "r.json", ["--expect", EXPECT, "--lane", "fixture", "--fixture-diagnostics", diagPath]);
  assert.equal(r.code, 0);
  assert.equal(r.summary.verdict, "pass");
  assert.equal(r.summary.fixtureConvergeFailed, false);
});

// ── FC-9: a journey that skipped for a FAILED fixture alias ──────────────────
// Deploy — Staging 1292, 1294, 1296 and 1297: lesson.servable did not converge,
// the five Focus journeys skipped in their beforeAll, and the assert listed
// ten Focus lines under one alias line and advised "provision it ... and
// re-run". The failure is the alias and its refusal. The journeys are its
// dependents. The lane is red either way.

const PREREQUISITES_SRC = fs.readFileSync(path.join(ROOT, "e2e", "utils", "focus-staging-prerequisites.ts"), "utf8");
const FOCUS_SPEC_SRC = fs.readFileSync(path.join(ROOT, "e2e", "tests", "staging", "focus-browser-strict-lock.spec.ts"), "utf8");
const CONTROLLER_SRC = fs.readFileSync(path.join(ROOT, "scripts", "ops", "staging-fixture-controller.mts"), "utf8");
const LESSON_ALIAS = /export const LESSON_SERVABLE_ALIAS = "([^"]+)";/.exec(PREREQUISITES_SRC)?.[1];
const LESSON_PREFIX = /export const LESSON_PREREQUISITE_PREFIX = "([^"]+)";/.exec(PREREQUISITES_SRC)?.[1];
// The reason the Focus spec's beforeAll gives when the alias is not verified,
// built from the spec's own template so that a reworded skip the assert can no
// longer tie to the alias fails here, before a staging run.
const FOCUS_SKIP_TEMPLATE = /formatLessonPrerequisiteError\(\s*`(fixture alias "\$\{LESSON_SERVABLE_ALIAS\}"[^`]*)`/.exec(FOCUS_SPEC_SRC)?.[1];
const FOCUS_SKIP_REASON = `${LESSON_PREFIX} ${String(FOCUS_SKIP_TEMPLATE).replace("${LESSON_SERVABLE_ALIAS}", LESSON_ALIAS)}`;
// The controller bounds every diagnostics detail (sanitizeDiagnosticText).
const DIAGNOSTICS_DETAIL_MAX = Number(/export const UPSTREAM_ERROR_FIELD_MAX = (\d+);/.exec(CONTROLLER_SRC)?.[1]);

const LAST_REFUSAL = "last refusal: lesson_generation_unavailable reason=ai_unreachable";
// The controller's line for run 1296 (staging-fixture-controller-core.mts, lesson.servable below the floor).
const SERVABLE_DETAIL =
  `learner.alpha's next lesson start for tutor "nova" (objective ccss-math.4.NF.B.3d) can claim 0 reviewed lesson(s), below the floor of 2 ` +
  `(2 ready in the reserve, the rest for other cells); after one lesson start and a 360s wait; ${LAST_REFUSAL}. ` +
  "A journey that opens a lesson would depend on a live generation and its review. This is the lesson pipeline's outcome, not the journey's.";
const SERVABLE_DETAIL_IN_DIAGNOSTICS = `${SERVABLE_DETAIL.slice(0, DIAGNOSTICS_DETAIL_MAX)}…`;

const focusIds = fixtureIds.filter((id) => id.startsWith("focus-browser-strict-lock.spec.ts::"));
const focusTitles = focusIds.map((id) => id.split("::")[1]);

/** The shape the JSON reporter writes for a test skipped by test.skip(condition, reason) in a beforeAll (Playwright 1.63). */
function skippedFor(reason) {
  const annotations = [{ type: "serial" }, { type: "skip", description: reason }];
  return { status: "skipped", expectedStatus: "skipped", annotations, results: [{ status: "skipped", retry: 0, annotations }] };
}

/** Fixture diagnostics as the controller writes them when lesson.servable is the one alias that failed. */
function servableDiagnostics(overrides = {}) {
  const failed = { alias: LESSON_ALIAS, safeReasonCode: "convergence_failed", detail: SERVABLE_DETAIL_IN_DIAGNOSTICS };
  return {
    schemaVersion: "aivo.staging-fixture-diagnostics/v1",
    readinessStatus: "not-ready",
    selectedAliases: [
      { alias: "focus.entitlement", status: "verified", action: "reused", blockedByDependency: false, safeReasonCode: null, detail: "Focus projection active" },
      { ...failed, status: "failed", action: "reset", blockedByDependency: false },
    ],
    primaryFailure: { ...failed, requestId: null, failedGates: [], refusal: null, prepareAttempts: null, hint: null },
    blockedDependencies: [],
    ...overrides,
  };
}

/** Run the fixture lane on `statuses` with the given diagnostics (and, optionally, the fixture manifest). */
function runFixtureLane(statuses, diagnostics, { manifestEntries, extra = [] } = {}) {
  const dir = tmp();
  const args = ["--expect", EXPECT, "--lane", "fixture"];
  if (diagnostics) {
    const diagPath = path.join(dir, "journey-fixture-diagnostics.json");
    fs.writeFileSync(diagPath, JSON.stringify(diagnostics));
    args.push("--fixture-diagnostics", diagPath);
  }
  if (manifestEntries) {
    const manifestPath = path.join(dir, "journey-fixture-manifest.json");
    fs.writeFileSync(manifestPath, JSON.stringify({ entries: manifestEntries, readiness: { status: "not-ready", failedAliases: [LESSON_ALIAS], failedPostconditions: [] } }));
    args.push("--fixture-manifest", manifestPath);
  }
  fs.writeFileSync(path.join(dir, "r.json"), JSON.stringify(reportFor(statuses)));
  return run(dir, "r.json", [...args, ...extra], { MIN_JOURNEYS: "20" });
}

const focusSkippedForLesson = () => ({ ...allPass, ...Object.fromEntries(focusIds.map((id) => [id, skippedFor(FOCUS_SKIP_REASON)])) });

// Advice to run the job again, in any wording. A failed staging job is never run again to get green.
const RUN_AGAIN_ADVICE = /re-?run|run (it|them|this|the job|the lane) again|again to get|retry|try again/i;

test("the Focus spec's skip reason names the alias in the form the assert reads (lockstep with e2e/utils/focus-staging-prerequisites.ts)", () => {
  assert.equal(LESSON_ALIAS, "lesson.servable");
  assert.equal(LESSON_PREFIX, "lesson prerequisite, not the Focus lock:");
  assert.ok(FOCUS_SKIP_TEMPLATE, "the spec's beforeAll must skip with formatLessonPrerequisiteError(`fixture alias \"${LESSON_SERVABLE_ALIAS}\" …`)");
  assert.match(FOCUS_SKIP_REASON, /^lesson prerequisite, not the Focus lock: fixture alias "lesson\.servable" is not /);
  assert.equal(focusIds.length, 5);
  assert.ok(Number.isInteger(DIAGNOSTICS_DETAIL_MAX) && DIAGNOSTICS_DETAIL_MAX > 0);
  assert.ok(!SERVABLE_DETAIL_IN_DIAGNOSTICS.includes("last refusal"), "the diagnostics bound cuts the last refusal off this line; the manifest is what carries it");
});

test("FC-9: journeys skipped for a failed prerequisite alias → the alias and its refusal are the failure class, the journeys are counted dependents, and nothing advises running again", () => {
  const r = runFixtureLane(focusSkippedForLesson(), servableDiagnostics());
  // (b) The verdict is unchanged: red.
  assert.equal(r.code, 1, r.out);
  assert.equal(r.summary.verdict, "fail");
  // (a) The class is the alias, by name, with the controller's refusal.
  assert.match(r.out, /LESSON SUPPLY PREREQUISITE FAILED: fixture alias lesson\.servable did not converge \(convergence_failed\)/);
  assert.ok(r.out.includes(`· refusal: ${SERVABLE_DETAIL_IN_DIAGNOSTICS}`), r.out);
  assert.match(r.out, /can claim 0 reviewed lesson\(s\), below the floor of 2/);
  assert.match(r.out, /5 journey\(s\) did not run because of it; they are its dependents, not the failure\./);
  assert.match(r.out, /dependents that did not run: focus-browser-strict-lock\.spec\.ts \(5\)/);
  assert.match(r.out, /their stated reason: lesson prerequisite, not the Focus lock: fixture alias "lesson\.servable"/);
  // The dependents are not listed as failures: no journey title, neither list.
  for (const title of focusTitles) assert.ok(!r.out.includes(title), `the dependent journey "${title}" must not be listed`);
  assert.doesNotMatch(r.out, /journey\(s\) were SKIPPED/);
  assert.doesNotMatch(r.out, /REQUIRED journey id\(s\) ran but did not pass/);
  assert.doesNotMatch(r.out, /journey\(s\) did not pass/);
  // The next action is the fix, never another run.
  assert.match(r.out, /lesson\.servable is a failed prerequisite, not a journey failure: fix what its refusal names \(the lesson supply for the fixture learner/);
  assert.match(r.out, /Its 5 dependent journey\(s\) need no change\./);
  assert.doesNotMatch(r.out, RUN_AGAIN_ADVICE);
  assert.doesNotMatch(r.out, /provision it/);
  assert.match(r.out, /Do not relax this gate to get green\./);
  // The evidence record still counts every one of them as not run.
  assert.equal(r.summary.passed, 15);
  assert.equal(r.summary.failed, 0);
  assert.equal(r.summary.skipped, 5);
  assert.equal(r.summary.notRun, 5);
  assert.deepEqual(r.summary.skippedIds, [...focusIds].sort());
  assert.equal(r.summary.fixtureConvergeFailed, true);
  assert.equal(r.summary.fixtureFailureReason, "fixture converge failed on lesson.servable (convergence_failed)");
  assert.deepEqual(r.summary.prerequisiteFailures, [
    {
      alias: "lesson.servable",
      class: "lesson-supply",
      safeReasonCode: "convergence_failed",
      refusal: SERVABLE_DETAIL_IN_DIAGNOSTICS,
      refusalSource: "diagnostics",
      dependentIds: [...focusIds].sort(),
    },
  ]);
  assert.ok(r.summary.problems.some((p) => p.startsWith("LESSON SUPPLY PREREQUISITE FAILED: fixture alias lesson.servable")));
});

test("FC-9: with --fixture-manifest the refusal is the controller's whole line, including the last refusal the diagnostics bound cuts off", () => {
  const manifestEntries = [
    { alias: "focus.entitlement", verification: { status: "verified", detail: "Focus projection active" } },
    { alias: LESSON_ALIAS, verification: { status: "failed", detail: SERVABLE_DETAIL } },
  ];
  const r = runFixtureLane(focusSkippedForLesson(), servableDiagnostics(), { manifestEntries });
  assert.equal(r.code, 1, r.out);
  assert.ok(r.out.includes(`· refusal: ${SERVABLE_DETAIL}`), r.out);
  assert.ok(r.out.includes(LAST_REFUSAL));
  assert.equal(r.summary.prerequisiteFailures[0].refusalSource, "manifest");
  assert.equal(r.summary.prerequisiteFailures[0].refusal, SERVABLE_DETAIL);
  for (const title of focusTitles) assert.ok(!r.out.includes(title));
  assert.doesNotMatch(r.out, RUN_AGAIN_ADVICE);

  // The manifest only adds text. Absent, unreadable, or silent about the alias: the diagnostics line is used and the lane is as red.
  const dir = tmp();
  fs.writeFileSync(path.join(dir, "bad-manifest.json"), "{ nope");
  for (const manifestArg of [path.join(dir, "no-such-manifest.json"), path.join(dir, "bad-manifest.json")]) {
    const fallback = runFixtureLane(focusSkippedForLesson(), servableDiagnostics(), { extra: ["--fixture-manifest", manifestArg] });
    assert.equal(fallback.code, 1, fallback.out);
    assert.equal(fallback.summary.prerequisiteFailures[0].refusalSource, "diagnostics");
    assert.ok(fallback.out.includes(`· refusal: ${SERVABLE_DETAIL_IN_DIAGNOSTICS}`));
  }
  // A manifest alone decides nothing: with no diagnostics the skips are reported as they always were.
  const manifestOnly = runFixtureLane(focusSkippedForLesson(), null, { manifestEntries });
  assert.equal(manifestOnly.code, 1);
  assert.deepEqual(manifestOnly.summary.prerequisiteFailures, []);
  assert.match(manifestOnly.out, /5 journey\(s\) were SKIPPED — a missing prerequisite is a red gate, not a pass:/);
});

test("FC-9: a journey skipped for another reason is still reported as before, beside the prerequisite class", () => {
  const other = fixtureIds.find((id) => id.startsWith("notification-destinations.spec.ts::"));
  const otherTitle = other.split("::")[1];
  const statuses = { ...focusSkippedForLesson(), [other]: skippedFor("missing staging prerequisites: E2E_STAGING_PARENT_EMAIL") };
  const r = runFixtureLane(statuses, servableDiagnostics());
  assert.equal(r.code, 1, r.out);
  // The other skip: the same two lists and the same next action as before.
  assert.ok(r.out.includes(`  - 1 journey(s) were SKIPPED — a missing prerequisite is a red gate, not a pass:\n        · notification-destinations.spec.ts › ${otherTitle}\n`), r.out);
  assert.ok(r.out.includes(`  - 1 REQUIRED journey id(s) ran but did not pass:\n        · ${other} [skipped]\n`), r.out);
  assert.ok(r.out.includes("    · skipped journeys name an unprovisioned prerequisite: provision it (credentials, fixture token, manifest). A run is not repeated to turn it green; the next candidate's run proves them.\n"), r.out);
  assert.doesNotMatch(r.out, /and re-run/);
  // The Focus journeys: dependents of the alias, in neither list.
  assert.match(r.out, /LESSON SUPPLY PREREQUISITE FAILED: fixture alias lesson\.servable did not converge/);
  assert.match(r.out, /5 journey\(s\) did not run because of it/);
  for (const title of focusTitles) assert.ok(!r.out.includes(title), `the dependent journey "${title}" must not be listed`);
  assert.equal(r.summary.skipped, 6);
  assert.deepEqual(r.summary.skippedIds, [...focusIds, other].sort());
  assert.deepEqual(r.summary.prerequisiteFailures[0].dependentIds, [...focusIds].sort());
});

test("FC-9: a failed journey is never folded into the prerequisite class, even when its error names the failed alias", () => {
  const notif = fixtureIds.filter((id) => id.startsWith("notification-destinations.spec.ts::"));
  const error = { message: `Error: fixture alias "${LESSON_ALIAS}" is not verified (below the floor) — refusing to run against it` };
  const statuses = { ...focusSkippedForLesson(), [notif[0]]: { status: "unexpected", results: [{ status: "failed", error }] } };
  const r = runFixtureLane(statuses, servableDiagnostics());
  assert.equal(r.code, 1, r.out);
  assert.equal(r.summary.failed, 1);
  assert.deepEqual(r.summary.failedIds, [notif[0]]);
  assert.match(r.out, /1 journey\(s\) did not pass:/);
  assert.ok(r.out.includes(`  - 1 REQUIRED journey id(s) ran but did not pass:\n        · ${notif[0]} [unexpected: failed] — Error: fixture alias "lesson.servable" is not verified`), r.out);
  assert.match(r.out, /failed journeys are red assertions against the deployed build/);
  assert.deepEqual(r.summary.prerequisiteFailures[0].dependentIds, [...focusIds].sort());
});

test("FC-9: no prerequisite class without the controller's word — an alias it verified, or no diagnostics at all, leaves the skips reported as before", () => {
  const verified = servableDiagnostics({
    readinessStatus: "ready",
    selectedAliases: [{ alias: LESSON_ALIAS, status: "verified", action: "reused", blockedByDependency: false, safeReasonCode: null, detail: "3 reviewed lesson(s) ready" }],
    primaryFailure: null,
  });
  for (const diagnostics of [verified, null]) {
    const r = runFixtureLane(focusSkippedForLesson(), diagnostics);
    assert.equal(r.code, 1, r.out);
    assert.deepEqual(r.summary.prerequisiteFailures, []);
    assert.doesNotMatch(r.out, /PREREQUISITE FAILED/);
    assert.match(r.out, /5 journey\(s\) were SKIPPED — a missing prerequisite is a red gate, not a pass:/);
    assert.match(r.out, /5 REQUIRED journey id\(s\) ran but did not pass:/);
    for (const title of focusTitles) assert.ok(r.out.includes(title));
    assert.match(r.out, /skipped journeys name an unprovisioned prerequisite/);
  }
});

test("FC-9: another failed alias is classed the same way, under its own name and refusal", () => {
  const detail = "focus entitlement projection write refused: HTTP 409 projection_conflict";
  const diagnostics = servableDiagnostics({
    selectedAliases: [{ alias: "focus.entitlement", status: "failed", action: "repaired", blockedByDependency: false, safeReasonCode: "http_409", detail }],
    primaryFailure: { alias: "focus.entitlement", safeReasonCode: "http_409", detail, requestId: null, failedGates: [], refusal: null, prepareAttempts: null, hint: null },
  });
  const reason = 'fixture alias "focus.entitlement" is not present and verified; refusing to fabricate Focus entitlement';
  const r = runFixtureLane({ ...allPass, ...Object.fromEntries(focusIds.map((id) => [id, skippedFor(reason)])) }, diagnostics);
  assert.equal(r.code, 1, r.out);
  assert.match(r.out, /FIXTURE PREREQUISITE FAILED: fixture alias focus\.entitlement did not converge \(http_409\)\. 5 journey\(s\) did not run because of it/);
  assert.doesNotMatch(r.out, /LESSON SUPPLY/);
  assert.ok(r.out.includes(`· refusal: ${detail}`));
  for (const title of focusTitles) assert.ok(!r.out.includes(title));
  assert.doesNotMatch(r.out, RUN_AGAIN_ADVICE);
  assert.equal(r.summary.prerequisiteFailures[0].class, "fixture");
});

test("run 1298: a refused fixture lease is named as the cause, with its holder, and the aliases are behind it", () => {
  const HOLDER = 'lease "learner.alpha.focus" is held by artpromedia/aivo_learning/49207841560/1#ios-shard2 until 2026-12-14T08:10:20.131Z';
  const blocked = (alias, detail) => ({ alias, status: "failed", action: "reused", blockedByDependency: false, safeReasonCode: "convergence_failed", detail });
  const diagnostics = {
    schemaVersion: "aivo.staging-fixture-diagnostics/v1",
    readinessStatus: "not-ready",
    failedAliasCount: 4,
    selectedAliases: [
      { alias: LESSON_ALIAS, status: "verified", action: "reused", blockedByDependency: false, safeReasonCode: null, detail: "3 reviewed lesson(s)" },
      blocked("brain.approved", "blocked: the learner.alpha.progress exclusive lease is required to converge this fixture (this run does not hold it)"),
      blocked("invite.collaboration_existing_account", "blocked: the invite.collaboration exclusive lease is required"),
    ],
    primaryFailure: { alias: "invite.collaboration_existing_account", safeReasonCode: "convergence_failed", detail: "blocked", requestId: null, failedGates: [], refusal: null, prepareAttempts: null, hint: null },
    blockedDependencies: [],
  };
  const dir = tmp();
  const diagPath = path.join(dir, "d.json");
  const manifestPath = path.join(dir, "m.json");
  fs.writeFileSync(diagPath, JSON.stringify(diagnostics));
  const manifest = (mutable) =>
    fs.writeFileSync(manifestPath, JSON.stringify({ entries: [], lease: { mutable }, readiness: { status: "not-ready", failedAliases: [], failedPostconditions: ["lease.exclusive"] } }));
  fs.writeFileSync(path.join(dir, "r.json"), JSON.stringify(reportFor(allPass)));
  const lane = () => run(dir, "r.json", ["--expect", EXPECT, "--lane", "fixture", "--fixture-diagnostics", diagPath, "--fixture-manifest", manifestPath], { MIN_JOURNEYS: "20" });

  manifest([
    { resource: "invite.collaboration", mode: "exclusive", status: "released", detail: "released immediately" },
    { resource: "learner.alpha.focus", mode: "exclusive", status: "refused", detail: HOLDER },
    { resource: "learner.alpha.focus", mode: "exclusive", status: "refused", detail: HOLDER },
  ]);
  const r = lane();
  assert.equal(r.code, 1, r.out);
  assert.ok(r.out.includes(`FIXTURE LEASE REFUSED: learner.alpha.focus (${HOLDER}). The converge released its other leases and changed nothing; 4 alias(es) failed behind the refusal, the first of them invite.collaboration_existing_account`), r.out);
  assert.doesNotMatch(r.out, /fixture converge failed on invite\.collaboration_existing_account/);
  assert.deepEqual(r.summary.refusedLeases, [{ resource: "learner.alpha.focus", detail: HOLDER }]);
  assert.equal(r.summary.fixtureConvergeFailed, true);
  assert.equal(r.summary.verdict, "fail");
  assert.equal(r.summary.primaryFailure.alias, "invite.collaboration_existing_account", "the controller's own primary failure is kept as data");
  assert.doesNotMatch(r.out, RUN_AGAIN_ADVICE);

  // No refused lease: the alias is named as before.
  manifest([{ resource: "invite.collaboration", mode: "exclusive", status: "held", detail: "held" }]);
  const plain = lane();
  assert.equal(plain.code, 1);
  assert.match(plain.out, /fixture converge failed on invite\.collaboration_existing_account \(convergence_failed\)/);
  assert.deepEqual(plain.summary.refusedLeases, []);
});

test("a lease the converge could not release is not reported as released, nor as refused by another holder", () => {
  // The controller marks a lease it had taken and could not give back as
  // "refused" too, with its own detail. The summary said "released its other
  // leases" whatever that cleanup did.
  const HOLDER = 'lease "learner.alpha.focus" is held by artpromedia/aivo_learning/49207841560/1#ios-shard2 until 2026-12-14T08:10:20.131Z';
  const STUCK = "could not release after a partial acquisition (contended)";
  const diagnostics = {
    schemaVersion: "aivo.staging-fixture-diagnostics/v1",
    readinessStatus: "not-ready",
    failedAliasCount: 2,
    selectedAliases: [
      { alias: LESSON_ALIAS, status: "verified", action: "reused", blockedByDependency: false, safeReasonCode: null, detail: "3 reviewed lesson(s)" },
      { alias: "brain.approved", status: "failed", action: "reused", blockedByDependency: false, safeReasonCode: "convergence_failed", detail: "blocked: the learner.alpha.progress exclusive lease is required" },
    ],
    primaryFailure: { alias: "brain.approved", safeReasonCode: "convergence_failed", detail: "blocked", requestId: null, failedGates: [], refusal: null, prepareAttempts: null, hint: null },
    blockedDependencies: [],
  };
  const dir = tmp();
  const diagPath = path.join(dir, "d.json");
  const manifestPath = path.join(dir, "m.json");
  fs.writeFileSync(diagPath, JSON.stringify(diagnostics));
  const manifest = (mutable) =>
    fs.writeFileSync(manifestPath, JSON.stringify({ entries: [], lease: { mutable }, readiness: { status: "not-ready", failedAliases: [], failedPostconditions: ["lease.exclusive"] } }));
  fs.writeFileSync(path.join(dir, "r.json"), JSON.stringify(reportFor(allPass)));
  const lane = () => run(dir, "r.json", ["--expect", EXPECT, "--lane", "fixture", "--fixture-diagnostics", diagPath, "--fixture-manifest", manifestPath], { MIN_JOURNEYS: "20" });

  // One lease refused by another run, and one of this run's own that stayed held.
  manifest([
    { resource: "invite.collaboration", mode: "exclusive", status: "refused", detail: STUCK },
    { resource: "tenant.entitlements", mode: "shared", status: "released", detail: "released immediately" },
    { resource: "learner.alpha.focus", mode: "exclusive", status: "refused", detail: HOLDER },
  ]);
  const r = lane();
  assert.equal(r.code, 1, r.out);
  assert.ok(
    r.out.includes(
      `FIXTURE LEASE REFUSED: learner.alpha.focus (${HOLDER}). The converge changed nothing and could NOT release 1 lease(s) it had taken: invite.collaboration (${STUCK}). Each may stay held until it expires; 2 alias(es) failed behind the refusal, the first of them brain.approved`,
    ),
    r.out,
  );
  assert.doesNotMatch(r.out, /released its other leases/);
  assert.deepEqual(r.summary.refusedLeases, [{ resource: "learner.alpha.focus", detail: HOLDER }], "only the lease another run holds is a refusal");
  assert.deepEqual(r.summary.unreleasedLeases, [{ resource: "invite.collaboration", detail: STUCK }]);
  assert.equal(r.summary.verdict, "fail");
  assert.doesNotMatch(r.out, RUN_AGAIN_ADVICE);

  // Every release went through: the line is as it was.
  manifest([
    { resource: "invite.collaboration", mode: "exclusive", status: "released", detail: "released immediately" },
    { resource: "learner.alpha.focus", mode: "exclusive", status: "refused", detail: HOLDER },
  ]);
  const clean = lane();
  assert.ok(clean.out.includes(`FIXTURE LEASE REFUSED: learner.alpha.focus (${HOLDER}). The converge released its other leases and changed nothing; 2 alias(es) failed behind the refusal`), clean.out);
  assert.deepEqual(clean.summary.unreleasedLeases, []);

  // Only a failed release is on record (a cancel before any lease was refused).
  manifest([{ resource: "invite.collaboration", mode: "exclusive", status: "refused", detail: STUCK }]);
  const only = lane();
  assert.equal(only.code, 1);
  assert.ok(only.out.includes(`FIXTURE LEASE CLEANUP FAILED: the converge changed nothing and could NOT release 1 lease(s) it had taken: invite.collaboration (${STUCK})`), only.out);
  assert.doesNotMatch(only.out, /FIXTURE LEASE REFUSED/);
  assert.deepEqual(only.summary.refusedLeases, []);
});
