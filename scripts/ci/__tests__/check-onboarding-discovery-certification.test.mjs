/**
 * Self-test for the onboarding and discovery certification ledger gate.
 * Run: node --test scripts/ci/__tests__/check-onboarding-discovery-certification.test.mjs
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  evaluateLedger,
  LEDGER_PATH,
  LEDGER_VERSION,
} from "../check-onboarding-discovery-certification.mjs";

const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../..");
const SHA = "a".repeat(40);
const noFiles = { fileExists: () => false };

const lane = (over = {}) => ({
  id: "api-lane",
  proofClass: "real_service_api",
  role: "certifying",
  status: "passed",
  command: "pnpm e2e:example",
  sha: SHA,
  schema: "0001_example",
  executed: 4,
  passed: 4,
  failed: 0,
  skipped: 0,
  ...over,
});
const certifiedPath = (over = {}) => ({
  id: "P1",
  role: "primary_parent",
  entry: "family_onboarding",
  platform: "api",
  policy: "family_default",
  checkpoints: ["consent", "finalize"],
  status: "certified",
  lanes: ["api-lane"],
  blocker: null,
  ...over,
});
const openPath = (over = {}) => ({
  id: "P2",
  role: "primary_parent",
  entry: "family_onboarding",
  platform: "android",
  policy: "family_default",
  checkpoints: ["consent"],
  status: "open",
  lanes: [],
  blocker: "fixture not provisioned",
  owner: "mobile",
  recovery: "provision the fixture and run the lane",
  ...over,
});
const ledger = (over = {}) => ({
  ledgerVersion: LEDGER_VERSION,
  release: { verdict: "certified" },
  lanes: [lane()],
  paths: [certifiedPath()],
  ...over,
});
const codes = (l, ctx = noFiles) => evaluateLedger(l, ctx).failures.map((f) => f.code);

test("a ledger whose every path is proven by a passed lane of the right class is certified", () => {
  const r = evaluateLedger(ledger(), noFiles);
  assert.deepEqual(r.failures, []);
  assert.equal(r.verdict, "certified");
});

test("one open path keeps the release open, and the ledger must say so", () => {
  const withOpen = ledger({ paths: [certifiedPath(), openPath()] });
  assert.deepEqual(codes(withOpen), ["release.verdict"]);
  const honest = ledger({ release: { verdict: "open" }, paths: [certifiedPath(), openPath()] });
  const r = evaluateLedger(honest, noFiles);
  assert.deepEqual(r.failures, []);
  assert.deepEqual(r.open, ["P2"]);
  assert.equal(r.verdict, "open");
});

test("an open path names its blocker, owner and recovery", () => {
  const l = ledger({ release: { verdict: "open" }, paths: [openPath({ blocker: "", owner: undefined })] });
  assert.deepEqual(codes(l), ["path.unexplained", "path.unexplained"]);
});

test("a lane of the wrong proof class cannot certify a path", () => {
  // A real-service API lane cited for a browser path.
  assert.deepEqual(codes(ledger({ paths: [certifiedPath({ platform: "web" })] })), ["path.proof-class"]);
  // A unit lane cited for an API path.
  assert.deepEqual(codes(ledger({ lanes: [lane({ proofClass: "unit" })] })), ["path.proof-class"]);
});

test("a failed, unrun or skipping lane cannot certify a path", () => {
  const failed = lane({ status: "failed", blocker: "b", owner: "o", recovery: "r" });
  assert.deepEqual(codes(ledger({ lanes: [failed] })), ["path.lane-not-passed"]);
  const notRun = lane({ status: "not_run", blocker: "b", owner: "o", recovery: "r" });
  assert.deepEqual(codes(ledger({ lanes: [notRun] })), ["path.lane-not-passed"]);
  assert.deepEqual(codes(ledger({ lanes: [lane({ skipped: 2 })] })), ["lane.skips"]);
  const regression = lane({ role: "regression", skipped: 2 });
  assert.deepEqual(codes(ledger({ lanes: [regression] })), ["path.lane-not-certifying"]);
});

test("a passed lane carries a real commit, a schema, consistent counts and meets its floor", () => {
  assert.deepEqual(codes(ledger({ lanes: [lane({ sha: "latest" })] })), ["lane.sha"]);
  assert.deepEqual(codes(ledger({ lanes: [lane({ schema: "" })] })), ["lane.schema"]);
  assert.deepEqual(codes(ledger({ lanes: [lane({ passed: 3 })] })), ["lane.count-mismatch"]);
  assert.deepEqual(codes(ledger({ lanes: [lane({ failed: 1, passed: 3 })] })), ["lane.failed-cases", "lane.count-mismatch"]);
  assert.deepEqual(codes(ledger({ lanes: [lane({ executed: 0, passed: 0 })] })), ["lane.empty"]);
  assert.deepEqual(codes(ledger({ lanes: [lane({ floor: 20 })] })), ["lane.floor"]);
  assert.deepEqual(codes(ledger({ lanes: [lane({ floor: 4 })] })), []);
});

test("a lane that did not pass names its blocker, owner and recovery", () => {
  const l = ledger({
    release: { verdict: "open" },
    lanes: [lane(), lane({ id: "device-lane", proofClass: "device", status: "not_run" })],
    paths: [certifiedPath(), openPath()],
  });
  assert.deepEqual(codes(l), ["lane.unexplained", "lane.unexplained", "lane.unexplained"]);
});

test("a path that depends on a pending-fixture flow cannot be certified while the flow is still pending", () => {
  const flow = "apps/mobile/.maestro/pending-fixture/fd2-example.yaml";
  const l = ledger({
    lanes: [lane({ id: "device-lane", proofClass: "device" })],
    paths: [certifiedPath({ platform: "android", lanes: ["device-lane"], pendingFixtureFlows: [flow] })],
  });
  assert.deepEqual(codes(l, { fileExists: (f) => f === flow }), ["path.pending-fixture"]);
  // Once the flow has been promoted out of pending-fixture the rule is satisfied.
  assert.deepEqual(codes(l, noFiles), []);
});

test("a path cannot cite a lane the ledger does not list, and ids are unique", () => {
  assert.deepEqual(codes(ledger({ paths: [certifiedPath({ lanes: ["ghost"] })] })), ["path.unknown-lane"]);
  assert.deepEqual(codes(ledger({ paths: [certifiedPath(), certifiedPath()] })), ["path.duplicate"]);
  assert.deepEqual(codes(ledger({ lanes: [lane(), lane()] })), ["lane.duplicate"]);
});

test("the committed ledger is consistent, and every lane and path it cites is what it claims", () => {
  const committed = JSON.parse(fs.readFileSync(path.join(REPO_ROOT, LEDGER_PATH), "utf8"));
  const r = evaluateLedger(committed, { fileExists: (rel) => fs.existsSync(path.join(REPO_ROOT, rel)) });
  assert.deepEqual(r.failures, []);
  // The three FD-2 native flows are not provisioned, so the release is open.
  for (const flow of ["fd2-assessment-discovery", "fd2-consent-to-discovery", "fd2-teacher-parent-readiness"]) {
    const pending = `apps/mobile/.maestro/pending-fixture/${flow}.yaml`;
    if (!fs.existsSync(path.join(REPO_ROOT, pending))) continue;
    const dependents = committed.paths.filter((p) => (p.pendingFixtureFlows ?? []).includes(pending));
    assert.ok(dependents.length > 0, `${flow} is pending and no path tracks it`);
    assert.ok(dependents.every((p) => p.status === "open"), `${flow} is pending and a path that needs it is not open`);
  }
});
