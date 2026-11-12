/**
 * Self-test for the readable view of the onboarding and discovery
 * certification ledger.
 * Run: node --test scripts/ci/__tests__/render-onboarding-discovery-certification.test.mjs
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import {
  LEDGER_PATH,
  VIEW_PATH,
  renderCertificationView,
} from "../render-onboarding-discovery-certification.mjs";

const SHA = "b".repeat(40);
const ledger = () => ({
  candidate: {
    evidenceSha: SHA,
    serviceSchema: "0001_service",
    webSchema: "0001_web",
    baseline: { sha: "c".repeat(40), serviceSchema: "0000_before", assessmentCertification: "5 of 5" },
    laterCommits: "none",
    environment: "scratch",
    clientBranch: ["client line"],
    coverageChanges: ["coverage line"],
    nativeLanes: ["native line"],
    migrations: ["migration line"],
    recovery: ["recovery line"],
    findings: ["finding one"],
  },
  proofClasses: { browser: "a browser" },
  release: { verdict: "open", openPaths: ["P2"] },
  lanes: [
    {
      id: "discovery-ui-browser", proofClass: "browser", role: "certifying", status: "passed", command: "pnpm e2e:x",
      covers: "journeys | with a pipe", floor: 7, executed: 9, passed: 9, failed: 0, skipped: 0,
    },
    {
      id: "device-lane", proofClass: "device", role: "certifying", status: "not_run", command: "maestro test",
      covers: "native", blocker: "No device.", owner: "mobile", recovery: "Run it.",
    },
  ],
  paths: [
    { id: "P1", role: "parent", entry: "web", platform: "web", policy: "default", checkpoints: ["a", "b"], lanes: ["discovery-ui-browser"], status: "certified", blocker: null },
    {
      id: "P2", role: "parent", entry: "native", platform: "android", policy: "default", checkpoints: ["a"], lanes: ["device-lane"],
      supportingLanes: ["discovery-ui-browser"], pendingFixtureFlows: ["apps/mobile/.maestro/pending-fixture/x.yaml"],
      status: "open", blocker: "Lane not run.", owner: "mobile", recovery: "Run the lane.",
    },
  ],
});

test("the checked-in view is what the checked-in ledger renders to", () => {
  const rendered = renderCertificationView(JSON.parse(fs.readFileSync(LEDGER_PATH, "utf8")));
  assert.equal(
    fs.readFileSync(VIEW_PATH, "utf8"),
    rendered,
    "the readable view is stale: run `pnpm onboarding-discovery:certification:render` and commit it",
  );
});

test("the verdict line counts paths from the ledger", () => {
  const view = renderCertificationView(ledger());
  assert.match(view, /\*\*Release verdict: open\.\*\* 1 of 2 paths are certified\. 1 are open/);
});

test("a passed lane shows its own counts and floor; a lane that did not run shows no counts", () => {
  const view = renderCertificationView(ledger());
  assert.ok(view.includes("| `discovery-ui-browser` | browser | 9 / 9 / 0 / 0 | 7 | journeys \\| with a pipe |"));
  assert.ok(view.includes("| `device-lane` | device | not run |  | native |"));
  assert.ok(view.includes("- `device-lane`. Blocker: No device. Owner: mobile. Recovery: Run it."));
  // The pinned table reads the same lane row, not a typed number.
  assert.ok(view.includes("| `e2e:discovery-ui` | 7 | 9 / 9 / 0 / 0 |"));
});

test("an open path lists its blocker, owner, recovery and pending flow; a certified path does not appear there", () => {
  const view = renderCertificationView(ledger());
  const open = view.slice(view.indexOf("## Open paths"), view.indexOf("## Native FD-2 lanes"));
  assert.ok(open.includes("### P2: parent, native (android)"));
  assert.ok(open.includes("- Blocker: Lane not run."));
  assert.ok(open.includes("- Owner: mobile"));
  assert.ok(open.includes("- Recovery: Run the lane."));
  assert.ok(open.includes("- Pending flow: `apps/mobile/.maestro/pending-fixture/x.yaml`"));
  assert.ok(!open.includes("P1"));
  assert.ok(view.includes("| P2 | parent | native | android | default | a | `device-lane` (supporting: `discovery-ui-browser`) | open |"));
});

test("a failed lane is shown as failed, never with counts", () => {
  const l = ledger();
  l.lanes[0] = { ...l.lanes[0], status: "failed", blocker: "Two journeys failed.", owner: "web", recovery: "Fix them." };
  const view = renderCertificationView(l);
  assert.ok(view.includes("| `discovery-ui-browser` | browser | failed | 7 |"));
  assert.ok(view.includes("- `discovery-ui-browser`. Blocker: Two journeys failed. Owner: web. Recovery: Fix them."));
});
