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
import { mkdtempSync, writeFileSync, mkdirSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { buildCertification, readJournals } from "../generate-e2e-certification.mjs";
import { classifyCertFailures, defaultLoadSelection, verifyOne, verifySet } from "../verify-e2e-certification.mjs";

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

test("verifySet: duplicate manifests for one platform are ambiguous evidence → refuse", async () => {
  const dir = mkdtempSync(join(tmpdir(), "certdup-"));
  writeFileSync(join(dir, "e2e-certification-android-1.json"), JSON.stringify(greenCert()));
  writeFileSync(join(dir, "e2e-certification-android-2.json"), JSON.stringify(greenCert()));
  const res = await verifySet({ dir, sha: SHA, requirePlatforms: ["android"] });
  assert.equal(res.certified, false);
  assert.ok(res.problems.some((p) => p.includes("duplicate manifest")));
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
