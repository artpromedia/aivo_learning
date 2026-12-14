/**
 * Staging repair P3: a failed Clerk lane must leave a truthful, named summary
 * and can never read as an overall pass. Replays the trimmed report from
 * Deploy — Staging run 38675319380 (18 passed, J3/J12/J17 failed), whose lane
 * summary was lost because the runner's nonzero exit aborted the step first.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..", "..");
const ASSERT = path.join(ROOT, "scripts", "ci", "assert-journeys-ran.mjs");
const SUMMARY = path.join(ROOT, "scripts", "ci", "journey-evidence-summary.mjs");
const EXPECT = path.join(ROOT, "e2e", "fixtures", "staging-journeys.expected.json");
const REPLAY = path.join(ROOT, "scripts", "ci", "__tests__", "fixtures", "run-38675319380-clerk.json");
const SPEC = path.join(ROOT, "e2e", "tests", "staging", "clerk-adult-journeys.spec.ts");

const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), "clerk-lane-"));

function assertLane(report, extra = []) {
  const dir = tmp();
  const out = path.join(dir, "summary.json");
  const res = spawnSync(process.execPath, [ASSERT, report, "--summary-out", out, ...extra], { encoding: "utf8" });
  return { code: res.status, out: res.stdout + res.stderr, summary: JSON.parse(fs.readFileSync(out, "utf8")), file: out };
}
const clerkLane = (report, rc) =>
  assertLane(report, ["--expect", EXPECT, "--lane", "clerk", ...(rc === undefined ? [] : ["--runner-exit", String(rc)])]);

function syntheticReport(titles, statusFor = () => "expected", annotations = () => []) {
  const dir = tmp();
  const file = path.join(dir, "report.json");
  const specs = titles.map((title) => ({
    title, file: "staging/clerk-adult-journeys.spec.ts",
    tests: [{ status: statusFor(title), annotations: annotations(title), results: [{ status: statusFor(title) === "expected" ? "passed" : "failed" }] }],
  }));
  fs.writeFileSync(file, JSON.stringify({ suites: [{ title: "clerk-adult-journeys.spec.ts", file: "staging/clerk-adult-journeys.spec.ts", specs }], errors: [] }));
  return file;
}
const J = Array.from({ length: 21 }, (_, i) => `J${i + 1} journey ${i + 1}`);

test("clerk lane is the exact named J1–J21 inventory and matches the spec", () => {
  const lane = JSON.parse(fs.readFileSync(EXPECT, "utf8")).lanes.clerk;
  assert.equal(lane.matchBy, "journey-key");
  assert.deepEqual(lane.journeys, J.map((_, i) => `clerk-adult-journeys.spec.ts::J${i + 1}`));
  const want = lane.journeys.map((id) => id.split("::")[1]).sort();
  // Literal titles plus the J7/J8/J9 role-loop keys ({ TEACHER: "J7", … }).
  const src = fs.readFileSync(SPEC, "utf8");
  const literal = [...src.matchAll(/^\s*test\(\s*["'`](J\d+)\b/gm)].map((m) => m[1]);
  const looped = [...src.matchAll(/[A-Z]+:\s*"(J\d+)"/g)].map((m) => m[1]);
  assert.equal(literal.length, new Set(literal).size, "every literal journey key is claimed once");
  assert.deepEqual([...new Set([...literal, ...looped])].sort(), want);
  // The real report of run 38675319380 carries exactly the same 21 keys.
  const keys = [];
  const walk = (s) => { for (const sp of s.specs ?? []) keys.push(/^(J\d+)\b/.exec(sp.title)?.[1]); (s.suites ?? []).forEach(walk); };
  JSON.parse(fs.readFileSync(REPLAY, "utf8")).suites.forEach(walk);
  assert.deepEqual(keys.sort(), want);
});

test("replay of run 38675319380 yields 18 passed and named J3/J12/J17 failures", () => {
  const r = clerkLane(REPLAY, 1);
  assert.equal(r.code, 1);
  assert.equal(r.summary.passed, 18);
  assert.equal(r.summary.failed, 3);
  assert.deepEqual(r.summary.failedIds, ["J12", "J17", "J3"].map((k) => `clerk-adult-journeys.spec.ts::${k}`));
  assert.equal(r.summary.missing, 0);
  assert.equal(r.summary.executionStatus, "test-failure");
  assert.equal(r.summary.runnerExit, 1);
  assert.equal(r.summary.verdict, "fail");
  assert.ok(r.summary.execution, "provenance (run/attempt/candidate) is recorded");
});

test("all-green report with a nonzero runner exit is a runner error, not a pass", () => {
  const r = clerkLane(syntheticReport(J), 130);
  assert.equal(r.code, 1);
  assert.equal(r.summary.executionStatus, "runner-error");
  assert.equal(r.summary.verdict, "fail");
});

test("all 21 passing with runner exit 0 passes", () => {
  const r = clerkLane(syntheticReport(J), 0);
  assert.equal(r.code, 0, r.out);
  assert.equal(r.summary.verdict, "pass");
  assert.equal(r.summary.executionStatus, "completed");
});

test("a dropped journey is named as missing; a duplicated key fails", () => {
  const dropped = clerkLane(syntheticReport(J.filter((t) => !t.startsWith("J17 "))), 0);
  assert.equal(dropped.code, 1);
  assert.deepEqual(dropped.summary.missingIds, ["clerk-adult-journeys.spec.ts::J17"]);
  const dup = clerkLane(syntheticReport([...J, "J5 a second J5"]), 0);
  assert.equal(dup.code, 1);
  assert.match(dup.summary.problems.join("\n"), /J5 is claimed by 2 tests/);
});

test("absent and malformed reports fail closed with every id missing", () => {
  const dir = tmp();
  const absent = clerkLane(path.join(dir, "nope.json"), 1);
  assert.equal(absent.summary.executionStatus, "no-report");
  assert.equal(absent.summary.missing, 21);
  fs.writeFileSync(path.join(dir, "bad.json"), "{");
  const bad = clerkLane(path.join(dir, "bad.json"), 1);
  assert.equal(bad.summary.executionStatus, "malformed-report");
  assert.equal(bad.code, 1);
});

test("test.fixme skips are recorded as deferred coverage, distinct from skips", () => {
  const file = syntheticReport(["E1 live", "E2 server fault"], (t) => (t.startsWith("E2") ? "skipped" : "expected"), (t) => (t.startsWith("E2") ? [{ type: "fixme" }] : []));
  const r = assertLane(file, ["--allow-skips", "--runner-exit", "0"]);
  assert.equal(r.code, 0, r.out);
  assert.equal(r.summary.verdict, "partial");
  assert.equal(r.summary.deferredIds.length, 1);
});

function evidence(lanes, env) {
  const dir = tmp();
  const out = path.join(dir, "evidence.json");
  const args = [SUMMARY, ...Object.entries(lanes).flatMap(([k, f]) => ["--lane", `${k}=${f}`]), "--expect", EXPECT, "--out", out, "--markdown-out", path.join(dir, "e.md")];
  const res = spawnSync(process.execPath, args, { encoding: "utf8", env: { ...process.env, ...env } });
  assert.equal(res.status, 0, res.stderr);
  return { record: JSON.parse(fs.readFileSync(out, "utf8")), md: fs.readFileSync(path.join(dir, "e.md"), "utf8") };
}

test("a failed full Clerk lane keeps its counts and makes the overall verdict fail", () => {
  const pass = (p) => { const f = path.join(tmp(), "s.json"); fs.writeFileSync(f, JSON.stringify({ verdict: "pass", passed: 1 })); return f; };
  const clerk = clerkLane(REPLAY, 1).file;
  const exchange = assertLane(syntheticReport(["E1 live", "E2 fixme"], (t) => (t.startsWith("E2") ? "skipped" : "expected"), (t) => (t.startsWith("E2") ? [{ type: "fixme" }] : [])), ["--allow-skips", "--runner-exit", "0"]).file;
  const { record, md } = evidence({ core: pass(), fixture: pass(), contract: pass(), "clerk-exchange": exchange, clerk }, { CLERK_MODE: "full", CLERK_WAIVED: "false" });
  const lane = record.lanes.find((l) => l.lane === "clerk");
  assert.equal(lane.status, "fail");
  assert.equal(lane.passed, 18);
  assert.equal(lane.failedIds.length, 3);
  assert.equal(record.requiredLanesPassed, true, "native-lane field keeps its documented scope");
  assert.deepEqual(record.requiredLanesScope, ["core", "fixture", "contract"]);
  assert.equal(record.overall.verdict, "fail");
  assert.deepEqual(record.overall.failingLanes, ["clerk"]);
  assert.equal(record.clerk.requestedMode, "full");
  assert.match(md, /Overall .*\*\*fail\*\* — failing: clerk/);

  const missing = evidence({ core: pass(), fixture: pass(), contract: pass(), "clerk-exchange": exchange, clerk: path.join(tmp(), "absent.json") }, { CLERK_MODE: "full", CLERK_WAIVED: "false" });
  assert.equal(missing.record.overall.verdict, "fail");

  const waived = evidence({ core: pass(), fixture: pass(), contract: pass() }, { CLERK_MODE: "not-configured", CLERK_WAIVED: "true" });
  assert.equal(waived.record.overall.verdict, "pass-with-clerk-waiver");
});

test("a failed prerequisite is named in the step summary and its dependents are listed as dependents, still not proven (D17 item F7)", () => {
  const write = (body) => { const f = path.join(tmp(), "s.json"); fs.writeFileSync(f, JSON.stringify(body)); return f; };
  const pass = () => write({ verdict: "pass", passed: 1 });
  const fixture = write({
    verdict: "fail",
    passed: 3,
    skipped: 3,
    skippedIds: ["focus.strict-lock.a", "focus.strict-lock.b", "notifications.destination"],
    prerequisiteFailures: [
      { alias: "lesson.servable", class: "lesson-supply", safeReasonCode: "convergence_failed", refusal: "reserve depth 1 of 2\nfor the fixture learner", dependentIds: ["focus.strict-lock.a", "focus.strict-lock.b"] },
    ],
  });
  const { record, md } = evidence({ core: pass(), fixture, contract: pass() }, { CLERK_MODE: "not-configured", CLERK_WAIVED: "true" });
  const lane = record.lanes.find((l) => l.lane === "fixture");
  assert.equal(lane.status, "fail");
  assert.equal(lane.skipped, 3, "the dependents still count as skipped");
  assert.deepEqual(lane.prerequisiteFailures.map((f) => f.alias), ["lesson.servable"]);
  assert.equal(record.requiredLanesPassed, false);
  assert.match(md, /> \*\*fixture\*\*: prerequisite `lesson\.servable` failed \(convergence_failed\)\. 2 journey\(s\) did not run because of it; they are its dependents, not the failure\. Refusal: reserve depth 1 of 2 for the fixture learner/);
  assert.match(md, /- not-run: focus\.strict-lock\.a \(dependent of failed prerequisite lesson\.servable\)/);
  assert.match(md, /- not-run: notifications\.destination\n/);
  assert.match(md, /fixture: 3 journey\(s\) not proven/);

  // A lane summary written before this field existed reads as before.
  const older = evidence({ core: pass(), fixture: write({ verdict: "fail", skipped: 1, skippedIds: ["x.y"] }), contract: pass() }, { CLERK_MODE: "not-configured", CLERK_WAIVED: "true" });
  assert.match(older.md, /- not-run: x\.y\n/);
  assert.doesNotMatch(older.md, /prerequisite/);
});
