// =============================================================================
// E2E certification generate + verify — the release-evidence contracts
// (Prompt 4 WS6/WS7):
//  - completeness is judged against the PLAN (missing/duplicate/extra flows
//    are named problems, never silently ignored);
//  - a red or partial run yields complete:false and the verifier refuses it;
//  - a hand-edited "complete": true with failed rows is caught;
//  - sha binding: a manifest for another commit never certifies this one;
//  - suite coverage: a full-suite cert satisfies release-critical (supersets
//    certify subsets), and a missing required flow is named.
// =============================================================================
import assert from "node:assert/strict";
import { test } from "node:test";
import { mkdtempSync, writeFileSync, mkdirSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { spawn, spawnSync } from "node:child_process";
import { createServer } from "node:http";
import { fileURLToPath } from "node:url";
import {
  SERVED_RELEASE_SCHEMA,
  buildCertification,
  buildTestPlanBinding,
  normalizeServedRelease,
  readJournals,
} from "../generate-e2e-certification.mjs";
import {
  REQUIRED_SERVED_SURFACES,
  classifyCertFailures,
  defaultLoadSelection,
  releaseBindingProblems,
  verifyOne,
  verifySet,
} from "../verify-e2e-certification.mjs";
import { laneFlows, testPlanDigest } from "../../../apps/mobile/scripts/e2e-test-plan.mjs";
import { deviceLanes, plan, shardMatrix, testPlanRecord } from "../../../apps/mobile/scripts/e2e-plan.mjs";

const SHA = "a".repeat(40);

function finalRec(flow, status = "passed", extra = {}) {
  return {
    kind: "flow-final",
    flow,
    status,
    classification: status === "passed" ? "passed" : "product-failure",
    attempts: 1,
    startedAt: "2026-08-26T10:00:00.000Z",
    finishedAt: "2026-08-26T10:02:00.000Z",
    durationMs: 120000,
    ...extra,
  };
}

const META = {
  sha: SHA,
  workflow: "mobile-e2e.yml",
  runId: "123",
  runAttempt: "1",
  platform: "android",
  suite: "release-critical",
  appVersion: "1.0.0",
  buildNumber: "42",
  artifact: { name: "app-release.apk", sha256: "b".repeat(64) },
  device: { profile: "pixel_7", apiLevel: 36 },
  fixtures: null,
  toolchain: null,
};

test("green run over the full plan → complete:true with exact counts", () => {
  const cert = buildCertification({
    journalEntries: [finalRec("a.yaml"), finalRec("b.yaml")],
    plannedFlows: ["a.yaml", "b.yaml"],
    meta: META,
  });
  assert.equal(cert.complete, true);
  assert.deepEqual(cert.counts, { planned: 2, passed: 2, failed: 0, notExecuted: 0, missing: 0 });
  assert.deepEqual(cert.problems, []);
});

test("a failed flow, a missing flow, and an unplanned flow are ALL named problems", () => {
  const cert = buildCertification({
    journalEntries: [finalRec("a.yaml", "failed", { failureMessage: "boom" }), finalRec("rogue.yaml")],
    plannedFlows: ["a.yaml", "b.yaml"],
    meta: META,
  });
  assert.equal(cert.complete, false);
  assert.ok(cert.problems.some((p) => p.includes("a.yaml: failed")));
  assert.ok(cert.problems.some((p) => p.includes("never recorded a verdict: b.yaml")));
  assert.ok(cert.problems.some((p) => p.includes("not in the plan: rogue.yaml")));
  assert.equal(cert.counts.missing, 1);
});

test("an empty plan can never be complete (a suite that ran nothing certifies nothing)", () => {
  const cert = buildCertification({ journalEntries: [], plannedFlows: [], meta: META });
  assert.equal(cert.complete, false);
});

test("readJournals merges shard journals and flags corrupt lines", () => {
  const dir = mkdtempSync(join(tmpdir(), "cert-"));
  writeFileSync(join(dir, "journal-shard1.jsonl"), `${JSON.stringify(finalRec("a.yaml"))}\n`);
  writeFileSync(join(dir, "journal-shard2.jsonl"), `not json\n${JSON.stringify(finalRec("b.yaml"))}\n`);
  const entries = readJournals(dir);
  assert.equal(entries.filter((e) => e.kind === "flow-final").length, 2);
  assert.equal(entries.filter((e) => e.kind === "corrupt-line").length, 1);
  const cert = buildCertification({ journalEntries: entries, plannedFlows: ["a.yaml", "b.yaml"], meta: META });
  assert.equal(cert.complete, false); // a corrupt journal line is a problem, not noise
});

function greenCert(overrides = {}) {
  const base = buildCertification({
    journalEntries: [finalRec("a.yaml"), finalRec("b.yaml")],
    plannedFlows: ["a.yaml", "b.yaml"],
    meta: META,
  });
  base.journeyCoverage = { "07-legacy-identity-user": { flows: ["a.yaml"] } };
  return Object.assign(base, overrides);
}

test("verifyOne: green manifest passes; sha mismatch and missing artifact hash fail", () => {
  assert.deepEqual(verifyOne(greenCert(), { sha: SHA }), []);
  assert.ok(verifyOne(greenCert({ sha: "c".repeat(40) }), { sha: SHA }).some((p) => p.includes("sha mismatch")));
  const noArtifact = greenCert();
  noArtifact.artifact = null;
  assert.ok(verifyOne(noArtifact, { sha: SHA }).some((p) => p.includes("artifact hash missing")));
});

test("verifyOne: a hand-edited complete:true over failed rows is caught", () => {
  const doctored = greenCert();
  doctored.flows[0].status = "failed";
  doctored.complete = true; // the lie
  const problems = verifyOne(doctored, { sha: SHA });
  assert.ok(problems.some((p) => p.includes("did not pass")));
});

test("verifyOne: unsupported schema version fails closed", () => {
  assert.ok(
    verifyOne(greenCert({ e2eCertificationVersion: 99 }), { sha: SHA }).some((p) => p.includes("unsupported")),
  );
});

test("verifySet: both platforms required — a missing platform and a red platform each refuse certification", async () => {
  const dir = mkdtempSync(join(tmpdir(), "certset-"));
  writeFileSync(join(dir, "e2e-certification-android.json"), JSON.stringify(greenCert()));
  const one = await verifySet({ dir, sha: SHA, requirePlatforms: ["android", "ios"] });
  assert.equal(one.certified, false);
  assert.ok(one.problems.some((p) => p.includes("required platform ios")));

  const red = greenCert({ platform: "ios" });
  red.flows[1].status = "failed";
  red.complete = false;
  red.counts = { planned: 2, passed: 1, failed: 1, notExecuted: 0, missing: 0 };
  writeFileSync(join(dir, "e2e-certification-ios.json"), JSON.stringify(red));
  const two = await verifySet({ dir, sha: SHA, requirePlatforms: ["android", "ios"] });
  assert.equal(two.certified, false);
  assert.ok(two.problems.some((p) => p.includes("not complete")));
});

test("verifySet: suite coverage — a superset cert satisfies the required suite; a gap is named", async () => {
  const dir = mkdtempSync(join(tmpdir(), "certsuite-"));
  const cert = buildCertification({
    journalEntries: [finalRec("a.yaml"), finalRec("b.yaml"), finalRec("extra.yaml")],
    plannedFlows: ["a.yaml", "b.yaml", "extra.yaml"],
    meta: META,
  });
  cert.journeyCoverage = {};
  writeFileSync(join(dir, "e2e-certification-android.json"), JSON.stringify(cert));
  const selection = async (_suite, _platform) => ["a.yaml", "b.yaml"]; // required subset
  const ok = await verifySet({
    dir, sha: SHA, requirePlatforms: ["android"], requireSuite: "release-critical", loadSelection: selection,
  });
  assert.equal(ok.certified, true);
  const gap = await verifySet({
    dir, sha: SHA, requirePlatforms: ["android"], requireSuite: "release-critical",
    loadSelection: async () => ["a.yaml", "not-certified.yaml"],
  });
  assert.equal(gap.certified, false);
  assert.ok(gap.problems.some((p) => p.includes("not-certified.yaml")));
});

test("verifySet: planned-flow coverage accepts the plan without requiring an absent suite flow", async () => {
  const dir = mkdtempSync(join(tmpdir(), "certplanned-"));
  const cert = buildCertification({
    journalEntries: [finalRec("a.yaml")],
    plannedFlows: ["a.yaml"],
    meta: META,
  });
  cert.journeyCoverage = {};
  writeFileSync(join(dir, "e2e-certification-android.json"), JSON.stringify(cert));
  const res = await verifySet({
    dir,
    sha: SHA,
    requirePlatforms: ["android"],
    requireFlows: { android: ["a.yaml"] },
    loadSelection: async () => {
      throw new Error("planned-flow verification must not load suite selection");
    },
  });
  assert.equal(res.certified, true);
});

test("verifySet: failed and missing planned flows are named", async () => {
  const dir = mkdtempSync(join(tmpdir(), "certplanned-gap-"));
  const cert = buildCertification({
    journalEntries: [finalRec("a.yaml", "failed"), finalRec("b.yaml")],
    plannedFlows: ["a.yaml", "b.yaml"],
    meta: META,
  });
  cert.journeyCoverage = {};
  writeFileSync(join(dir, "e2e-certification-android.json"), JSON.stringify(cert));
  const res = await verifySet({
    dir,
    sha: SHA,
    requirePlatforms: ["android"],
    requireFlows: { android: ["a.yaml", "not-certified.yaml"] },
  });
  assert.ok(res.problems.includes("android: required planned flow not certified passed: a.yaml"));
  assert.ok(res.problems.includes("android: required planned flow not certified passed: not-certified.yaml"));
});

test("verifySet: an empty planned-flow list for a required platform fails closed", async () => {
  const dir = mkdtempSync(join(tmpdir(), "certplanned-empty-"));
  writeFileSync(join(dir, "e2e-certification-android.json"), JSON.stringify(greenCert()));
  const res = await verifySet({
    dir,
    sha: SHA,
    requirePlatforms: ["android"],
    requireFlows: { android: [] },
  });
  assert.equal(res.certified, false);
  assert.ok(res.problems.includes("android: no planned flows to certify (fail closed)"));

  const missing = await verifySet({
    dir,
    sha: SHA,
    requirePlatforms: ["ios"],
    requireFlows: { android: ["a.yaml"] },
  });
  assert.ok(missing.problems.includes("ios: no planned flows to certify (fail closed)"));
});

test("full required scope includes all seven C5 Android journeys", async () => {
  const required = await defaultLoadSelection("full", "android");
  for (const flow of [
    "collaboration-invitation-acceptance.yaml",
    "care-team-invitation-access.yaml",
    "iep-lifecycle.yaml",
    "baseline-handoff.yaml",
    "messages-notification-destinations.yaml",
    "session-review.yaml",
    "classroom-sync.yaml",
  ]) {
    assert.ok(required.includes(flow), `release-critical required scope lost ${flow}`);
  }
});

test("verifySet: duplicate manifests for one platform are ambiguous evidence → refuse", async () => {
  const dir = mkdtempSync(join(tmpdir(), "certdup-"));
  writeFileSync(join(dir, "e2e-certification-android-1.json"), JSON.stringify(greenCert()));
  writeFileSync(join(dir, "e2e-certification-android-2.json"), JSON.stringify(greenCert()));
  const res = await verifySet({ dir, sha: SHA, requirePlatforms: ["android"] });
  assert.equal(res.certified, false);
  assert.ok(res.problems.some((p) => p.includes("duplicate manifest")));
});

test("CLI rejects --require-suite combined with --require-flows-*", () => {
  const dir = mkdtempSync(join(tmpdir(), "certcli-conflict-"));
  const result = spawnSync(process.execPath, [
    join(REPO, "scripts", "ci", "verify-e2e-certification.mjs"),
    "--dir", dir,
    "--sha", SHA,
    "--require-platforms", "android",
    "--require-suite", "smoke",
    "--require-flows-android", "a.yaml",
  ], { encoding: "utf8" });
  assert.equal(result.status, 1);
  assert.match(result.stderr, /--require-suite and --require-flows-\* are mutually exclusive/);
});

test("CLI verifies explicit planned-flow arguments and reports planned-flow coverage", () => {
  const dir = mkdtempSync(join(tmpdir(), "certcli-planned-"));
  writeFileSync(join(dir, "e2e-certification-android.json"), JSON.stringify(greenCert()));
  const result = spawnSync(process.execPath, [
    join(REPO, "scripts", "ci", "verify-e2e-certification.mjs"),
    "--dir", dir,
    "--sha", SHA,
    "--require-platforms", "android",
    "--require-flows-android", "a.yaml",
  ], { encoding: "utf8" });
  assert.equal(result.status, 0, result.stderr);
  assert.match(result.stdout, /planned flows covered/);
});

// ── Count identities + failure classes (incident 2026-08-28) ────────────────

test("verifyOne: EVERY count must match the flow records — a doctored failed/notExecuted/missing count is caught", () => {
  const doctoredFailed = greenCert();
  doctoredFailed.counts = { ...doctoredFailed.counts, failed: 1 }; // records say 0
  assert.ok(verifyOne(doctoredFailed, { sha: SHA }).some((p) => p.includes("counts disagree")));

  const doctoredNotExecuted = greenCert();
  doctoredNotExecuted.counts = { ...doctoredNotExecuted.counts, notExecuted: 2 };
  assert.ok(verifyOne(doctoredNotExecuted, { sha: SHA }).some((p) => p.includes("counts disagree")));

  const doctoredMissing = greenCert();
  doctoredMissing.counts = { ...doctoredMissing.counts, missing: 1 };
  assert.ok(verifyOne(doctoredMissing, { sha: SHA }).some((p) => p.includes("counts disagree")));
});

test("verifyOne: zero EXECUTED flows never verifies, even with a nonempty plan (provisioning died before any test)", () => {
  const cert = buildCertification({
    journalEntries: [], // small-iphone lane, run 33147208992: no journal, nothing executed
    plannedFlows: ["a.yaml", "b.yaml"],
    meta: META,
  });
  cert.journeyCoverage = {};
  const problems = verifyOne(cert, { sha: SHA });
  assert.ok(problems.some((p) => p.includes("zero flows executed")));
});

test("verifyOne: a required flow marked not-executed never counts as clean", () => {
  const cert = greenCert();
  cert.flows[1] = { ...cert.flows[1], status: "not-executed", classification: "not-executed" };
  cert.counts = { planned: 2, passed: 1, failed: 0, notExecuted: 1, missing: 0 };
  cert.complete = false;
  const problems = verifyOne(cert, { sha: SHA });
  assert.ok(problems.some((p) => p.includes("did not pass")));
  assert.deepEqual(classifyCertFailures(cert), ["test_plan_failure"]);
});

test("verifyOne: flow accounting identity — planned == executed + notExecuted + missing", () => {
  const broken = greenCert();
  broken.flows = [...broken.flows, { flow: "ghost.yaml", status: "unknowable", classification: null }];
  const problems = verifyOne(broken, { sha: SHA });
  assert.ok(problems.some((p) => p.includes("flow accounting broken")));
});

test("classifyCertFailures: product / infra / plan classes derived from the records", () => {
  assert.deepEqual(classifyCertFailures(greenCert()), []);

  const product = greenCert();
  product.flows[0] = { ...product.flows[0], status: "failed", classification: "product-failure" };
  assert.deepEqual(classifyCertFailures(product), ["product_test_failure"]);

  const infra = greenCert();
  infra.flows[0] = { ...infra.flows[0], status: "failed", classification: "infrastructure" };
  assert.deepEqual(classifyCertFailures(infra), ["infra_failure"]);

  const plan = greenCert();
  plan.flows[1] = { ...plan.flows[1], status: "not-executed", classification: "not-executed" };
  assert.deepEqual(classifyCertFailures(plan), ["test_plan_failure"]);

  const nothingRan = greenCert();
  nothingRan.flows = nothingRan.flows.map((f) => ({ ...f, status: "missing", classification: "missing" }));
  assert.deepEqual(classifyCertFailures(nothingRan), ["test_plan_failure"]);

  const mixed = greenCert();
  mixed.flows[0] = { ...mixed.flows[0], status: "failed", classification: "infrastructure" };
  mixed.flows[1] = { ...mixed.flows[1], status: "failed", classification: "product-failure" };
  assert.deepEqual(classifyCertFailures(mixed), ["infra_failure", "product_test_failure"]);
});

test("defaultLoadSelection returns the suite's FLOW NAMES, not the manifest envelope keys", async () => {
  // Run 33587934938: the CLI's inline loader took Object.keys of the whole
  // manifest() envelope, so the "required flows" were suite/platform/flows/
  // required and a fully green certification could never verify. Pin the
  // contract against the real manifest module.
  const flows = await defaultLoadSelection("smoke", "android");
  assert.ok(flows.length > 0, "smoke/android selects at least one flow");
  assert.ok(flows.every((f) => f.endsWith(".yaml")), `flow names expected, got: ${flows.join(", ")}`);
  assert.ok(flows.includes("learner-lesson-complete.yaml"), "smoke must include learner-lesson-complete.yaml");
  for (const envelopeKey of ["suite", "platform", "flows", "required"]) {
    assert.ok(!flows.includes(envelopeKey), `envelope key '${envelopeKey}' must not appear as a flow`);
  }
});

// ── Release binding: executed test plan + served-service SHAs (P06; g4) ─────
//
// The manifest used to record the commit, the binary hash and the fixture
// manifest only: nothing said WHICH plan (shards, leases, timing baseline,
// journey groups) the run executed, nor which service builds staging served.
// The P01 validator (requireReleaseBinding) now demands both.

const REPO = fileURLToPath(new URL("../../..", import.meta.url));

/** The real nightly plan for SHA, as the plan job builds it. */
function nightlyRecord(sha = SHA) {
  const p = plan({ event: "schedule" });
  return testPlanRecord({
    releaseSha: sha,
    event: "schedule",
    p,
    androidShards: shardMatrix(p, "android"),
    iosShards: shardMatrix(p, "ios"),
    devices: deviceLanes(p, "schedule"),
  });
}

function servedRelease(sha = SHA, overrides = {}) {
  return {
    schema: SERVED_RELEASE_SCHEMA,
    mode: "strict",
    expectedSha: sha,
    reference: sha,
    verified: true,
    observedAt: "2026-08-26T09:55:00.000Z",
    surfaces: REQUIRED_SERVED_SURFACES.map((name) => ({ name, status: 200, sha })),
    ...overrides,
  };
}

/** A green, fully bound manifest for one lane of the real nightly plan. */
function boundCert(lane = "android", { record = nightlyRecord(), served = servedRelease() } = {}) {
  const planned = laneFlows(record, lane);
  const platform = lane.split("-")[0];
  const plan = buildTestPlanBinding({ record, expectedDigest: testPlanDigest(record), lane, plannedFlows: planned, sha: SHA });
  const srv = normalizeServedRelease(served);
  const cert = buildCertification({
    journalEntries: planned.map((f) => finalRec(f)),
    plannedFlows: planned,
    meta: { ...META, platform },
    binding: { testPlan: plan.testPlan, servedRelease: srv.servedRelease, problems: [...plan.problems, ...srv.problems] },
  });
  // Ledger checks for the lesson-completion flows (P04), so the flow side is green.
  for (const f of cert.flows) if (f.ledgerCheck === "missing") f.ledgerCheck = "passed";
  cert.problems = cert.problems.filter((p) => !p.includes("ledger check"));
  cert.complete = cert.problems.length === 0;
  cert.journeyCoverage = {};
  return cert;
}

test("the plan's digest covers the shard/lease matrices, device lanes, tags, timing baseline and journey groups", () => {
  const record = nightlyRecord();
  assert.match(record.timingBaselineSha256, /^[0-9a-f]{64}$/);
  assert.match(record.journeyGroupsSha256, /^[0-9a-f]{64}$/);
  assert.equal(record.releaseSha, SHA);
  const digest = testPlanDigest(record);
  assert.equal(testPlanDigest(JSON.parse(JSON.stringify(record))), digest, "the digest is stable over a JSON round trip");
  for (const [what, edit] of [
    ["a shard's flows", (r) => { r.shards.ios[0].flows = r.shards.ios[0].flows.split(" ").slice(1).join(" "); }],
    ["a shard's lease resources", (r) => { r.shards.android[0].leaseResources = ""; }],
    ["a device lane's budget", (r) => { r.deviceMatrix.ios[0].budgetSeconds += 1; }],
    ["the include/exclude tags", (r) => { r.tags.ios = "--include-tags smoke"; }],
    ["the timing baseline", (r) => { r.timingBaselineSha256 = "0".repeat(64); }],
    ["the journey groups", (r) => { r.journeyGroupsSha256 = "0".repeat(64); }],
    ["the release", (r) => { r.releaseSha = "c".repeat(40); }],
  ]) {
    const r = structuredClone(record);
    edit(r);
    assert.notEqual(testPlanDigest(r), digest, `${what} is covered by the digest`);
  }
});

test("laneFlows: the sharded lane is every shard's flows; a device lane is its own smoke selection", () => {
  const record = nightlyRecord();
  const android = laneFlows(record, "android");
  assert.equal(android.length, record.shards.android.flatMap((s) => s.flows.split(" ").filter(Boolean)).length);
  assert.ok(android.every((f) => f.endsWith(".yaml")));
  const tablet = laneFlows(record, "android-device:tablet-api36");
  assert.deepEqual([...tablet].sort(), [...record.smokeFlows.android].sort());
  assert.equal(laneFlows(record, "android-device:nope"), null);
  assert.equal(laneFlows(record, "windows"), null);
});

test("generator: a bound manifest records the plan digest + lane and the served SHAs, and verifies with requireReleaseBinding", () => {
  for (const lane of ["android", "ios", "android-device:small-phone-api30", "ios-device:ipad"]) {
    const cert = boundCert(lane);
    assert.equal(cert.complete, true, cert.problems.join("; "));
    assert.equal(cert.testPlan.lane, lane);
    assert.equal(cert.testPlan.digest, testPlanDigest(cert.testPlan.record));
    assert.deepEqual(cert.servedRelease.surfaces.map((s) => s.name), [...REQUIRED_SERVED_SURFACES]);
    assert.deepEqual(verifyOne(cert, { sha: SHA, requireReleaseBinding: true }), [], lane);
  }
});

test("generator: the record must be the plan job's (digest), for this release, and list exactly the certified flows", () => {
  const record = nightlyRecord();
  const planned = laneFlows(record, "ios");
  const digest = testPlanDigest(record);
  const bind = (over) => buildTestPlanBinding({ record, expectedDigest: digest, lane: "ios", plannedFlows: planned, sha: SHA, ...over });
  assert.deepEqual(bind({}).problems, []);
  assert.match(bind({ expectedDigest: "f".repeat(64) }).problems.join(), /not the plan job's/);
  assert.match(bind({ expectedDigest: "" }).problems.join(), /no plan-job digest/);
  assert.match(bind({ sha: "c".repeat(40) }).problems.join(), /made for release/);
  // The shard lane planned a flow the cert job was not told to certify (a
  // silently dropped flow) — and the reverse.
  assert.match(bind({ plannedFlows: planned.slice(1) }).problems.join(), /planned but not certified: /);
  assert.match(bind({ plannedFlows: [...planned, "rogue.yaml"] }).problems.join(), /certified but not planned: rogue\.yaml/);
  assert.match(bind({ lane: "ios-device:no-such-device" }).problems.join(), /no lane ios-device:no-such-device/);
  // The plan job published a digest but the record never arrived.
  const lost = buildTestPlanBinding({ record: null, expectedDigest: digest, lane: "ios", plannedFlows: planned, sha: SHA });
  assert.equal(lost.testPlan, null);
  assert.match(lost.problems.join(), /plan record is missing/);
  // Nothing supplied: recorded as unbound (null), never guessed.
  const none = buildTestPlanBinding({ record: null, expectedDigest: "", lane: "ios", plannedFlows: planned, sha: SHA });
  assert.deepEqual(none, { testPlan: null, problems: [] });
  // A binding problem makes the manifest incomplete, like any flow problem.
  const cert = buildCertification({
    journalEntries: [finalRec("a.yaml")],
    plannedFlows: ["a.yaml"],
    meta: META,
    binding: { testPlan: null, servedRelease: null, problems: ["test-plan record digest x is not the plan job's y"] },
  });
  assert.equal(cert.complete, false);
});

test("generator: a served-release document that is not the verifier's record is a named problem", () => {
  assert.deepEqual(normalizeServedRelease(null), { servedRelease: null, problems: [] });
  assert.match(normalizeServedRelease({ surfaces: [] }).problems.join(), /not a aivo\.staging-release-verify\/v1 document/);
  const n = normalizeServedRelease(servedRelease(SHA, { surfaces: [{ name: "web", status: 200, sha: SHA.toUpperCase(), token: "x" }] }));
  assert.deepEqual(n.servedRelease.surfaces, [{ name: "web", status: 200, sha: SHA }], "only identity fields are kept, lowercased");
});

test("verifyOne: without requireReleaseBinding an unbound manifest keeps its old verdict; with it, unbound manifests fail", () => {
  const unbound = greenCert();
  assert.equal(unbound.testPlan, null);
  assert.equal(unbound.servedRelease, null);
  assert.deepEqual(verifyOne(unbound, { sha: SHA }), []);
  const problems = verifyOne(unbound, { sha: SHA, requireReleaseBinding: true });
  assert.ok(problems.some((p) => p.includes("test-plan digest missing")), problems.join("; "));
  assert.ok(problems.some((p) => p.includes("served-service SHAs missing")), problems.join("; "));
});

test("releaseBindingProblems: each identity is checked, not just present", () => {
  const ok = boundCert("android");
  assert.deepEqual(releaseBindingProblems(ok, { sha: SHA }), []);
  const check = (mutate, re) => {
    const c = structuredClone(ok);
    mutate(c);
    const p = releaseBindingProblems(c, { sha: SHA });
    assert.ok(p.some((x) => re.test(x)), `expected ${re} in ${JSON.stringify(p)}`);
  };
  // Test plan.
  check((c) => { c.testPlan.digest = "0".repeat(64); }, /does not match its recorded plan/);
  check((c) => { c.testPlan.record.shards.android[0].flows = "x.yaml"; }, /does not match its recorded plan/);
  check((c) => { c.testPlan.record.releaseSha = "c".repeat(40); c.testPlan.digest = testPlanDigest(c.testPlan.record); }, /made for release/);
  check((c) => { delete c.testPlan.record.timingBaselineSha256; c.testPlan.digest = testPlanDigest(c.testPlan.record); }, /no timing-baseline digest/);
  check((c) => { delete c.testPlan.record.journeyGroupsSha256; c.testPlan.digest = testPlanDigest(c.testPlan.record); }, /no journey-group digest/);
  check((c) => { c.testPlan.lane = "ios"; }, /not a android lane/);
  // A failing flow dropped from the manifest (and its counts) no longer matches the plan's lane.
  check((c) => { c.flows = c.flows.slice(1); c.counts.planned -= 1; c.counts.passed -= 1; }, /certified flows are not the plan's android lane/);
  check((c) => { c.testPlan = null; }, /test-plan digest missing/);
  // Served release.
  check((c) => { c.servedRelease.surfaces[4].sha = "c".repeat(40); }, /learning-svc served c{40} .*not a{40}/);
  check((c) => { c.servedRelease.surfaces[0].status = 502; }, /web served .*HTTP 502/);
  check((c) => { c.servedRelease.surfaces = c.servedRelease.surfaces.filter((s) => s.name !== "tutor-svc"); }, /tutor-svc not observed/);
  check((c) => { c.servedRelease.surfaces.push({ ...c.servedRelease.surfaces[1] }); }, /identity-svc observed 2 times/);
  check((c) => { c.servedRelease.verified = false; }, /release verification did not pass/);
  check((c) => { c.servedRelease = null; }, /served-service SHAs missing/);
});

test("verifySet: --require-release-binding is threaded through", async () => {
  const dir = mkdtempSync(join(tmpdir(), "certbind-"));
  writeFileSync(join(dir, "e2e-certification-android.json"), JSON.stringify(greenCert()));
  assert.equal((await verifySet({ dir, sha: SHA, requirePlatforms: ["android"] })).certified, true);
  const bound = await verifySet({ dir, sha: SHA, requirePlatforms: ["android"], requireReleaseBinding: true });
  assert.equal(bound.certified, false);
  assert.ok(bound.problems.some((p) => p.includes("served-service SHAs missing")));
});

test("REQUIRED_SERVED_SURFACES is exactly what seed-preflight's release verification observes", () => {
  const src = readFileSync(join(REPO, "scripts", "e2e", "staging-release-verify.mjs"), "utf8");
  const block = src.slice(src.indexOf("const SURFACES = ["), src.indexOf("];", src.indexOf("const SURFACES = [")));
  const names = [...block.matchAll(/name: "([a-z-]+)"/g)].map((m) => m[1]);
  assert.deepEqual(names, [...REQUIRED_SERVED_SURFACES]);
});

/** Serve fake health endpoints; `shaFor(surfacePath)` decides each answer. */
async function withHealthServer(shaFor, fn) {
  const server = createServer((req, res) => {
    const sha = shaFor(req.url);
    res.writeHead(sha ? 200 : 503, { "content-type": "application/json" });
    // The web app wraps its payload in the ok() envelope; services report flat.
    res.end(JSON.stringify(req.url === "/api/health" ? { status: "ok", data: { sha } } : { sha }));
  });
  await new Promise((r) => server.listen(0, "127.0.0.1", r));
  try {
    return await fn(`http://127.0.0.1:${server.address().port}`);
  } finally {
    await new Promise((r) => server.close(r));
  }
}

/**
 * Run the verifier as a child process. ASYNC on purpose: the fake health
 * server lives in THIS process, and a spawnSync would block the event loop
 * it answers on.
 */
async function runReleaseVerify(base, { mode = "strict", expected = SHA } = {}) {
  const out = join(mkdtempSync(join(tmpdir(), "served-")), "served-release.json");
  const child = spawn(process.execPath, [join(REPO, "scripts", "e2e", "staging-release-verify.mjs")], {
    env: { PATH: process.env.PATH, BASE: base, EXPECTED_SHA: expected, MODE: mode, RETRIES: "1", RETRY_DELAY_S: "0", RELEASE_VERIFY_OUT: out },
    stdio: ["ignore", "pipe", "pipe"],
  });
  let stdout = "";
  let stderr = "";
  child.stdout.on("data", (c) => { stdout += c; });
  child.stderr.on("data", (c) => { stderr += c; });
  const killer = setTimeout(() => child.kill("SIGKILL"), 30_000);
  const status = await new Promise((r) => child.on("close", (code) => r(code)));
  clearTimeout(killer);
  return { status, stdout, stderr, record: JSON.parse(readFileSync(out, "utf8")) };
}

test("staging-release-verify writes the served-release record it verified (strict pass) — and it binds a manifest", async () => {
  const { status, record } = await withHealthServer(() => SHA, (base) => runReleaseVerify(base));
  assert.equal(status, 0);
  assert.equal(record.schema, SERVED_RELEASE_SCHEMA);
  assert.equal(record.verified, true);
  assert.deepEqual(record.surfaces, REQUIRED_SERVED_SURFACES.map((name) => ({ name, status: 200, sha: SHA })));
  const cert = boundCert("android", { served: record });
  assert.deepEqual(verifyOne(cert, { sha: SHA, requireReleaseBinding: true }), []);
});

test("staging-release-verify records a failed observation too (one service on another build) — the binding refuses it", async () => {
  const OTHER = "c".repeat(40);
  const { status, record } = await withHealthServer(
    (url) => (url.includes("/tutor/") ? OTHER : SHA),
    (base) => runReleaseVerify(base),
  );
  assert.equal(status, 1, "strict verification fails");
  assert.equal(record.verified, false);
  assert.equal(record.surfaces.find((s) => s.name === "tutor-svc").sha, OTHER);
  const p = releaseBindingProblems(boundCert("android", { served: record }), { sha: SHA });
  assert.ok(p.some((x) => /release verification did not pass/.test(x)));
  assert.ok(p.some((x) => /tutor-svc served c{40}/.test(x)));
});

test("a consistent-mode lane whose staging serves another commit verifies its surfaces but never binds the candidate", async () => {
  const OTHER = "c".repeat(40);
  const { status, record } = await withHealthServer(() => OTHER, (base) => runReleaseVerify(base, { mode: "consistent" }));
  assert.equal(status, 0, "all five surfaces agree with each other");
  assert.equal(record.verified, true);
  const p = releaseBindingProblems(boundCert("android", { served: record }), { sha: SHA });
  assert.equal(p.filter((x) => /served c{40}/.test(x)).length, REQUIRED_SERVED_SURFACES.length);
});

test("CLI end to end: generate with the plan record + served release, then verify --require-release-binding", async () => {
  const dir = mkdtempSync(join(tmpdir(), "certcli-"));
  const record = nightlyRecord();
  const planned = laneFlows(record, "ios-device:ipad");
  writeFileSync(join(dir, "e2e-test-plan.json"), JSON.stringify(record, null, 2));
  writeFileSync(join(dir, "served-release.json"), JSON.stringify(servedRelease()));
  writeFileSync(join(dir, "app.tar.gz"), "binary");
  mkdirSync(join(dir, "journals"));
  writeFileSync(
    join(dir, "journals", "journal.jsonl"),
    planned.map((f) => JSON.stringify(finalRec(f))).concat(planned.map((flow) => JSON.stringify({ kind: "ledger-check", flow, status: "passed" }))).join("\n"),
  );
  const gen = (extra, out) =>
    spawnSync(process.execPath, [
      join(REPO, "scripts", "ci", "generate-e2e-certification.mjs"),
      "--journals", join(dir, "journals"), "--planned-flows", planned.join(" "),
      "--sha", SHA, "--run-id", "1", "--run-attempt", "1", "--platform", "ios", "--suite", "smoke",
      "--app-version", "1.0.0", "--build-number", "1", "--artifact", join(dir, "app.tar.gz"),
      "--device-json", "{}", ...extra, "--out", out,
    ], { encoding: "utf8" });
  const certDir = join(dir, "bound");
  mkdirSync(certDir);
  const g = gen([
    "--test-plan", join(dir, "e2e-test-plan.json"), "--plan-digest", testPlanDigest(record), "--plan-lane", "ios-device:ipad",
    "--served-release", join(dir, "served-release.json"),
  ], join(certDir, "e2e-certification-ios.json"));
  assert.equal(g.status, 0, g.stderr);
  const verify = (d) => spawnSync(process.execPath, [
    join(REPO, "scripts", "ci", "verify-e2e-certification.mjs"), "--dir", d, "--sha", SHA, "--require-platforms", "ios", "--require-release-binding",
  ], { encoding: "utf8" });
  assert.equal(verify(certDir).status, 0, verify(certDir).stderr);

  // The plan job's digest disagrees with the record the cert job received.
  const bad = join(dir, "bad");
  mkdirSync(bad);
  const g2 = gen(["--test-plan", join(dir, "e2e-test-plan.json"), "--plan-digest", "f".repeat(64), "--plan-lane", "ios-device:ipad"], join(bad, "e2e-certification-ios.json"));
  assert.equal(g2.status, 2, "an unbound plan makes the manifest incomplete (exit 2, manifest still written)");
  assert.equal(JSON.parse(readFileSync(join(bad, "e2e-certification-ios.json"), "utf8")).complete, false);
  const v2 = verify(bad);
  assert.equal(v2.status, 1);
  assert.match(v2.stderr, /served-service SHAs missing/);
});
