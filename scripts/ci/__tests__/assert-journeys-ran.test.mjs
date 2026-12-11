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
