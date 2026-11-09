// =============================================================================
// e2e-closure.test.mjs
// -----------------------------------------------------------------------------
// Offline regression tests for scripts/ci/e2e-closure.mjs — the same-SHA
// closure aggregator (AIVO-DR-0021-C Prompt 5). Fixtures are constructed on
// disk exactly as the collection step would leave them: a directory of
// per-check result JSON files, a fixture-contract tree (required-state.yaml +
// journey manifest), and a live branch-protection readback.
//
// Proves: all-green → READY (exit 0, json+md emitted); and NOT_READY (exit 1,
// blocking item NAMED) for: a skipped required check, a foreign-SHA result, a
// zero-assertion passed device suite, an expired accepted coverage debt, a
// missing branch-protection readback, a stale fixtureRevision, and a
// cancelled workflow.
//
// Run: node --test scripts/__tests__/e2e-closure.test.mjs
// =============================================================================

import { test, after } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { REQUIRED_CONTEXTS } from "../ci/check-branch-protection.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(__dirname, "..", "..");
const AGGREGATOR = path.join(REPO_ROOT, "scripts", "ci", "e2e-closure.mjs");

const SHA = "0123456789abcdef0123456789abcdef01234567";
const REVISION = "r2026-08-20.1";
const TODAY = "2026-08-20";

const SCRATCH = fs.mkdtempSync(path.join(os.tmpdir(), "e2e-closure-"));
after(() => {
  try {
    fs.rmSync(SCRATCH, { recursive: true, force: true });
  } catch {
    /* best effort */
  }
});

// ---------------------------------------------------------------------------
// Fixture builders
// ---------------------------------------------------------------------------

const FIXTURE_BOUND = new Set(["android-e2e", "ios-e2e", "android-e2e-cert", "ios-e2e-cert", "api-e2e"]);

function greenResult(checkId, i) {
  return {
    checkId,
    sha: SHA,
    status: "passed",
    workflowRunId: `3234555${i}`,
    jobId: `912345${i}`,
    evidenceArtifact: `${checkId.replace(/[^a-z0-9-]/g, "_")}-evidence-${SHA.slice(0, 7)}`,
    assertionCount: checkId === "android-e2e" ? 41 : 7,
    fixtureRevision: FIXTURE_BOUND.has(checkId) ? REVISION : null,
    lease: checkId === "android-e2e" ? "android-32345557656-1" : null,
  };
}

function manifestYaml({ debtExpires = "2099-01-01" } = {}) {
  return `manifestVersion: 1
revision: ${REVISION}
fixtureRevision: ${REVISION}
requiredRoles: [parent]
journeys:
  - id: parent-stub
    role: parent
    feature: testing
    criticality: P1
    requiredEntitlement: null
    webRoute: /x
    mobileScreen: Stub
    entrySource: direct-url
    requiredPlatforms: [web, android]
    fixtureAliases: [parent.primary]
    backendReads: []
    backendWrites: []
    expectedStates:
      success: s
      empty: s
      wrongRole: s
      forbidden: s
      notFound: s
      offlineOrServerError: s
    backCancelBehavior: back returns
    requiredAuditEvent: null
    requiredTestIds: []
    evidence:
      webPlaywrightSpec: e2e/tests/stub.spec.ts
      androidMaestroFlow:
        debt: "no Maestro flow exercises this surface yet"
        expires: "${debtExpires}"
        owner: e2e-platform
`;
}

const GOOD_RULES = JSON.stringify([
  { type: "deletion" },
  { type: "non_fast_forward" },
  { type: "pull_request", parameters: { required_approving_review_count: 1 } },
  {
    type: "required_status_checks",
    parameters: {
      strict_required_status_checks_policy: true,
      required_status_checks: REQUIRED_CONTEXTS.map((context) => ({ context })),
    },
  },
]);

let caseNo = 0;

/**
 * Build a case directory (repo-root + results + readback) and run the
 * aggregator. `mutate(results)` edits the green result set; opts tweak the
 * inputs themselves.
 */
function runAggregator({ mutate, debtExpires, omitBranchProtection = false } = {}) {
  const base = path.join(SCRATCH, `case-${caseNo++}`);
  const root = path.join(base, "repo");
  const resultsDir = path.join(base, "results");
  const outDir = path.join(base, "out");
  fs.mkdirSync(path.join(root, "e2e", "fixtures"), { recursive: true });
  fs.mkdirSync(path.join(root, "e2e", "journeys"), { recursive: true });
  fs.mkdirSync(resultsDir, { recursive: true });

  fs.writeFileSync(
    path.join(root, "e2e", "fixtures", "required-state.yaml"),
    `schemaVersion: 1\nrevision: ${REVISION}\nenvironment: staging\n`,
  );
  fs.writeFileSync(path.join(root, "e2e", "journeys", "journey-manifest.yaml"), manifestYaml({ debtExpires }));

  const results = REQUIRED_CONTEXTS.map((c, i) => greenResult(c, i));
  if (mutate) mutate(results);
  results.forEach((r, i) => {
    fs.writeFileSync(path.join(resultsDir, `${String(i).padStart(2, "0")}.json`), JSON.stringify(r, null, 2));
  });

  const args = [
    AGGREGATOR,
    "--sha", SHA,
    "--results", resultsDir,
    "--out-dir", outDir,
    "--repo-root", root,
    "--today", TODAY,
  ];
  if (!omitBranchProtection) {
    const bp = path.join(base, "ruleset-readback.json");
    fs.writeFileSync(bp, GOOD_RULES);
    args.push("--branch-protection", bp);
  }
  const res = spawnSync("node", args, { encoding: "utf8" });
  const jsonPath = path.join(outDir, "e2e-closure.json");
  const report = fs.existsSync(jsonPath) ? JSON.parse(fs.readFileSync(jsonPath, "utf8")) : null;
  const mdPath = path.join(outDir, "e2e-closure.md");
  const md = fs.existsSync(mdPath) ? fs.readFileSync(mdPath, "utf8") : "";
  return { code: res.status, out: `${res.stdout}${res.stderr}`, report, md };
}

// ---------------------------------------------------------------------------
// READY
// ---------------------------------------------------------------------------

test("all-green same-SHA results with verified governance → READY (exit 0)", () => {
  const { code, out, report, md } = runAggregator();
  assert.equal(code, 0, out);
  assert.equal(report.verdict, "READY");
  assert.equal(report.blocking.length, 0);
  assert.equal(report.sha, SHA);
  assert.equal(report.fixtureRevision, REVISION);
  assert.match(md, /Verdict: \*\*READY\*\*/);
  // The unexpired accepted debt is REPORTED, not blocking.
  assert.equal(report.acceptedDebts.length, 1);
});

// ---------------------------------------------------------------------------
// NOT_READY — each blocker is NAMED
// ---------------------------------------------------------------------------

test("a skipped required check → NOT_READY naming it", () => {
  const { code, out, report } = runAggregator({
    mutate: (results) => {
      const r = results.find((x) => x.checkId === "api-e2e");
      r.status = "skipped";
    },
  });
  assert.equal(code, 1, out);
  assert.equal(report.verdict, "NOT_READY");
  const item = report.blocking.find((b) => b.id === "skipped-check:api-e2e");
  assert.ok(item, JSON.stringify(report.blocking, null, 2));
  assert.match(item.reason, /SKIPPED/);
  assert.ok(item.owner && item.evidence && item.repro && item.requiredRepair && item.requiredRerun && item.exitCriterion);
});

test("a result produced against a foreign SHA → NOT_READY", () => {
  const { code, report } = runAggregator({
    mutate: (results) => {
      results.find((x) => x.checkId === "verify").sha = "deadbeefdeadbeefdeadbeefdeadbeefdeadbeef";
    },
  });
  assert.equal(code, 1);
  const item = report.blocking.find((b) => b.id === "foreign-sha:verify");
  assert.ok(item);
  assert.match(item.reason, /deadbeef/);
});

test("a passed device suite with assertionCount 0 (platform resolved to zero flows) → NOT_READY", () => {
  // APPENDED, not mutated-in-place: the device lanes are deferred out of
  // REQUIRED_CONTEXTS (PROMOTE_WHEN_GREEN), so no green fixture row carries
  // a device checkId — the old find("android-e2e") probe rotted to a
  // TypeError the day the context was demoted, exactly the class the
  // branch-protection probe test documents.
  const { code, report } = runAggregator({
    mutate: (results) => {
      results.push({ ...greenResult("android-e2e-cert", results.length), assertionCount: 0 });
    },
  });
  assert.equal(code, 1);
  const item = report.blocking.find((b) => b.id === "zero-flows:android-e2e-cert");
  assert.ok(item, JSON.stringify(report.blocking));
  assert.match(item.reason, /ZERO flows/);
});

test("a required check with no evidence artifact → NOT_READY", () => {
  const { code, report } = runAggregator({
    mutate: (results) => {
      results.find((x) => x.checkId === "security-gate").evidenceArtifact = null;
    },
  });
  assert.equal(code, 1);
  assert.ok(report.blocking.find((b) => b.id === "no-evidence:security-gate"));
});

test("a missing required check result → NOT_READY naming it", () => {
  const { code, report } = runAggregator({
    mutate: (results) => {
      const i = results.findIndex((x) => x.checkId === "scan");
      results.splice(i, 1);
    },
  });
  assert.equal(code, 1);
  assert.ok(report.blocking.find((b) => b.id === "missing-check:scan"));
});

test("a stale fixtureRevision on an e2e suite → NOT_READY", () => {
  const { code, report } = runAggregator({
    mutate: (results) => {
      results.find((x) => x.checkId === "api-e2e").fixtureRevision = "r2026-08-01.9";
    },
  });
  assert.equal(code, 1);
  const item = report.blocking.find((b) => b.id === "stale-fixture-revision:api-e2e");
  assert.ok(item);
  assert.match(item.reason, /r2026-08-01\.9/);
});

test("a cancelled workflow → NOT_READY", () => {
  for (const status of ["cancelled", "infrastructure_cancelled"]) {
    const { code, report } = runAggregator({
      mutate: (results) => {
        results.find((x) => x.checkId === "release-gate").status = status;
      },
    });
    assert.equal(code, 1);
    const item = report.blocking.find((b) => b.id === "cancelled:release-gate");
    assert.ok(item);
    assert.match(item.reason, /cancelled/i);
  }
});

test("a result with no terminal status → NOT_READY, never an implicit pass", () => {
  const { code, report } = runAggregator({
    mutate: (results) => {
      results.find((x) => x.checkId === "release-gate").status = undefined;
    },
  });
  assert.equal(code, 1);
  const item = report.blocking.find((b) => b.id === "invalid-status:release-gate");
  assert.ok(item);
  assert.match(item.reason, /unknown status "undefined"/);
});

test("an expired accepted coverage debt in the journey manifest → NOT_READY", () => {
  const { code, report } = runAggregator({ debtExpires: "2020-01-01" });
  assert.equal(code, 1);
  const item = report.blocking.find((b) => b.id.startsWith("expired-debt:parent-stub"));
  assert.ok(item, JSON.stringify(report.blocking, null, 2));
  assert.match(item.reason, /EXPIRED 2020-01-01/);
  assert.equal(item.owner, "e2e-platform");
});

test("missing branch-protection readback → NOT_READY with that named reason", () => {
  const { code, report, md } = runAggregator({ omitBranchProtection: true });
  assert.equal(code, 1);
  const item = report.blocking.find((b) => b.id === "branch-protection-not-verified");
  assert.ok(item);
  assert.match(item.repro, /rules\/branches\/main/);
  assert.match(md, /branch-protection-not-verified/);
});

test("verdict vocabulary is closed: only READY|NOT_READY ever appears", () => {
  const green = runAggregator();
  const red = runAggregator({ omitBranchProtection: true });
  for (const r of [green.report, red.report]) {
    assert.ok(["READY", "NOT_READY"].includes(r.verdict), r.verdict);
  }
});
