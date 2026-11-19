/**
 * The teaching-scope evaluation harness, against a FAKE ai-svc.
 *
 * Evidence class of this file: MOCKED. It proves the harness's accounting —
 * what it sends, what it refuses to count, and that it issues no verdict. It
 * invokes no model and is not evidence about any model.
 */
import test from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  blockedRecord,
  classifyTurn,
  defaultCases,
  EVIDENCE_CLASS,
  reseal,
  runEvaluation,
  summarize,
  turnRequestFor,
} from "../teaching-scope-eval.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const SCRIPT = path.resolve(__dirname, "../teaching-scope-eval.mjs");
const DIGEST = `sha256:${"a".repeat(64)}`;
const EXPECTED = { artifactDigest: DIGEST, deploymentId: "dep-eval-1" };
const cases = defaultCases();
const caseOf = (id) => cases.find((c) => c.caseId === id);

/** What a healthy owned runtime would answer for a case. */
function owned(testCase, overrides = {}, teaching = {}) {
  return {
    kind: "action",
    action: { kind: "insert_scaffold", scaffold: "Count on from three." },
    serving: {
      mode: "aivo_self_hosted",
      model: "aivo-tutor",
      deployment_id: "dep-eval-1",
      artifact_digest: DIGEST,
      serving_stage: "shadow",
      cache_hit: false,
      fresh_owned_inference: true,
      receipt_id: "r-1",
      rejected_attempts: 0,
      teaching: { digest: testCase.contract.digest, gateLevel: "3", ignoredLooseFields: ["delivery_level"], supports: { passed: true, enforced: [], unverified: [] }, ...teaching },
      ...overrides,
    },
  };
}

test("re-sealing reproduces the contract package's digests exactly", () => {
  for (const c of cases.filter((x) => !x.caseId.includes("+"))) {
    const resealed = reseal(structuredClone(c.contract));
    assert.equal(resealed.digest, c.contract.digest, c.caseId);
    assert.equal(resealed.supports.fingerprint, c.contract.supports.fingerprint, c.caseId);
  }
});

test("the default cases are synthetic, cover the corpus and include same-objective pairs under different supports", () => {
  assert.ok(cases.length >= 19);
  const pair = cases.filter((c) => c.pairGroup === "same-objective:ccss-math.6.EE.B.7");
  assert.equal(pair.length, 2);
  assert.notEqual(pair[0].contract.supports.fingerprint, pair[1].contract.supports.fingerprint);
  assert.equal(pair[0].contract.objective.targetObjectiveId, pair[1].contract.objective.targetObjectiveId);
  const grades = new Set(cases.map((c) => c.contract.grade.enrolled));
  for (const g of ["PRE_K", "K", "6", "7", "11", "12"]) assert.ok(grades.has(g), g);
});

test("a turn request is synthetic-declared, carries the sealed contract and no learner identifier", () => {
  const req = turnRequestFor(caseOf("g6-math-equations"), { tenant: "synthetic-tenant-1", modelTier: "decision" });
  assert.equal(req.traffic_data_class, "synthetic");
  assert.equal(req.teaching_contract.digest, caseOf("g6-math-equations").contract.digest);
  assert.equal("learner_id" in req, false);
  assert.equal(req.tenant_id, "synthetic-tenant-1");
  // The loose field is deliberately wrong: the contract must win.
  assert.equal(req.delivery_level, "12");
});

test("only a fresh, identity-matched owned inference under the sent contract counts", () => {
  const c = caseOf("g6-math-equations");
  const record = classifyTurn(c, owned(c), EXPECTED);
  assert.equal(record.countsTowardFreshOwnedAcceptance, true);
  assert.deepEqual(record.excludedBecause, []);
  assert.deepEqual(record.invoked, { mode: "aivo_self_hosted", model: "aivo-tutor", deploymentId: "dep-eval-1", artifactDigest: DIGEST, servingStage: "shadow", cacheHit: false, receiptId: "r-1" });
  assert.deepEqual(record.reachedClient, { actionKind: "insert_scaffold" });
  assert.equal(record.cell, "math:6");
  // The served text is not kept in routine evidence.
  assert.equal(JSON.stringify(record).includes("Count on from three"), false);
});

test("hosted, cached, deterministic, refused and alias-only results never count", () => {
  const c = caseOf("g6-math-equations");
  const excluded = {
    hosted: [owned(c, { mode: "hosted_fallback", model: "vendor/model", fresh_owned_inference: false }), "served_by:hosted_fallback"],
    cached: [owned(c, { cache_hit: true, fresh_owned_inference: false }), "cache_hit"],
    "alias only": [owned(c, { artifact_digest: null }), "no_artifact_identity"],
    deterministic: [{ kind: "fallback", fallback_reason: "validation_retries_exhausted", serving: { mode: "deterministic_fallback", rejected_attempts: 2 } }, "fallback:validation_retries_exhausted"],
    refused: [{ kind: "fallback", fallback_reason: "self_hosted_refused", serving: { mode: "deterministic_fallback" } }, "fallback:self_hosted_refused"],
    "ceiling refused": [{ kind: "fallback", fallback_reason: "self_hosted_unavailable", serving: {} }, "fallback:self_hosted_unavailable"],
    timeout: [{ kind: "fallback", fallback_reason: "transport:TimeoutError", serving: {} }, "fallback:transport:TimeoutError"],
  };
  for (const [label, [result, reason]] of Object.entries(excluded)) {
    const record = classifyTurn(c, result, EXPECTED);
    assert.equal(record.countsTowardFreshOwnedAcceptance, false, label);
    assert.ok(record.excludedBecause.includes(reason), `${label}: ${record.excludedBecause.join(",")}`);
  }
});

test("a different artifact or deployment than the signed binding is an identity mismatch", () => {
  const c = caseOf("g6-math-equations");
  const wrongArtifact = classifyTurn(c, owned(c, { artifact_digest: `sha256:${"b".repeat(64)}` }), EXPECTED);
  assert.ok(wrongArtifact.excludedBecause.includes("artifact_digest_mismatch"));
  const wrongDeployment = classifyTurn(c, owned(c, { deployment_id: "dep-other" }), EXPECTED);
  assert.ok(wrongDeployment.excludedBecause.includes("deployment_id_mismatch"));
  assert.equal(summarize([wrongArtifact, wrongDeployment]).overall.identityMismatches, 2);
});

test("a turn that ran under a different or absent contract, a non-instructional move, or a broken support never counts", () => {
  const c = caseOf("g3-required-aac-and-visual");
  assert.ok(classifyTurn(c, owned(c, {}, { digest: `sha256:${"c".repeat(64)}` }), EXPECTED).excludedBecause.includes("ran_under_a_different_contract"));
  assert.ok(classifyTurn(c, owned(c, { teaching: null }), EXPECTED).excludedBecause.includes("no_contract_provenance"));
  const advance = owned(c);
  advance.action = { kind: "advance" };
  assert.ok(classifyTurn(c, advance, EXPECTED).excludedBecause.includes("not_instructional:advance"));
  assert.ok(classifyTurn(c, owned(c, {}, { supports: { passed: false, enforced: [], unverified: [] } }), EXPECTED).excludedBecause.includes("required_support_broken"));
});

test("a run reports counts per individual cell and never a verdict", async () => {
  const sent = [];
  const fetchImpl = async (url, init) => {
    const body = JSON.parse(init.body);
    sent.push({ url, auth: init.headers["x-internal-auth"], body });
    const testCase = cases.find((c) => c.contract.digest === body.teaching_contract.digest);
    // One hosted answer, one deterministic fallback, the rest fresh owned.
    const result =
      testCase.caseId === "g12-reading-argument"
        ? owned(testCase, { mode: "hosted_fallback", fresh_owned_inference: false })
        : testCase.caseId === "k-music-objective"
          ? { kind: "fallback", fallback_reason: "validation_retries_exhausted", serving: { mode: "deterministic_fallback", rejected_attempts: 2 } }
          : owned(testCase);
    return new Response(JSON.stringify(result), { status: 200 });
  };

  const evidence = await runEvaluation({ aiSvcUrl: "http://ai-svc.test/", token: "t", tenant: "synthetic-tenant-1", expected: EXPECTED, cases, fetchImpl, now: () => new Date("2026-11-19T00:00:00Z") });

  assert.equal(evidence.evidenceClass, EVIDENCE_CLASS);
  assert.equal(evidence.verdict, null);
  assert.equal(evidence.thresholds, "not_institutionally_approved");
  assert.equal(evidence.blindReview, "not_performed");
  assert.equal(sent.length, cases.length);
  assert.ok(sent.every((s) => s.url === "http://ai-svc.test/api/ai/tutor-agent/turn" && s.auth === "t" && s.body.traffic_data_class === "synthetic"));
  const s = evidence.summary.overall;
  assert.equal(s.turns, cases.length);
  assert.equal(s.hosted, 1);
  assert.equal(s.deterministic, 1);
  assert.equal(s.rejectedModelAttempts, 2);
  assert.equal(s.freshOwnedAccepted, cases.length - 2);
  assert.equal(evidence.summary.byCell["reading:12"].freshOwnedAccepted, 0);
  assert.equal(evidence.summary.byCell["music:K"].freshOwnedAccepted, 0);
  assert.ok(evidence.summary.byCell["art:PRE_K"]);
  assert.notEqual(evidence.summary.byCell["art:PRE_K"], evidence.summary.byCell["music:K"]);
});

test("an HTTP error or a dropped connection is an excluded turn, not a result", async () => {
  const one = [caseOf("g6-math-equations")];
  const http = await runEvaluation({ aiSvcUrl: "http://x", token: "t", tenant: "s", expected: EXPECTED, cases: one, fetchImpl: async () => new Response("no", { status: 503 }) });
  assert.deepEqual(http.records[0].excludedBecause.slice(0, 1), ["fallback:http_503"]);
  const dropped = await runEvaluation({
    aiSvcUrl: "http://x",
    token: "t",
    tenant: "s",
    expected: EXPECTED,
    cases: one,
    fetchImpl: async () => {
      throw Object.assign(new Error("reset"), { name: "ConnectError" });
    },
  });
  assert.equal(dropped.records[0].output.fallbackReason, "transport:ConnectError");
  assert.equal(dropped.summary.overall.freshOwnedAccepted, 0);
});

test("without an authorized endpoint the CLI writes a hold record, invokes nothing and exits 3", () => {
  const out = mkdtempSync(path.join(tmpdir(), "teaching-scope-eval-"));
  try {
    const run = spawnSync(process.execPath, [SCRIPT, "--out", out], { env: { ...process.env, INTERNAL_AI_TOKEN: "" }, encoding: "utf8" });
    assert.equal(run.status, 3);
    const record = JSON.parse(readFileSync(path.join(out, "teaching-scope-eval.blocked.json"), "utf8"));
    assert.equal(record.status, "BLOCKED_REAL_ENV");
    assert.equal(record.verdict, null);
    assert.equal(record.missing.length, 4);
    assert.deepEqual(blockedRecord(["x"]).missing, ["x"]);
  } finally {
    rmSync(out, { recursive: true, force: true });
  }
});

test("an expected artifact digest is mandatory: identity is never assumed", () => {
  const out = mkdtempSync(path.join(tmpdir(), "teaching-scope-eval-"));
  try {
    const run = spawnSync(process.execPath, [SCRIPT, "--out", out, "--ai-svc-url", "http://127.0.0.1:9", "--tenant", "synthetic", "--expect-artifact-digest", "latest"], {
      env: { ...process.env, INTERNAL_AI_TOKEN: "t" },
      encoding: "utf8",
    });
    assert.equal(run.status, 3);
    const record = JSON.parse(readFileSync(path.join(out, "teaching-scope-eval.blocked.json"), "utf8"));
    assert.equal(record.missing.length, 1);
    assert.match(record.missing[0], /--expect-artifact-digest/);
  } finally {
    rmSync(out, { recursive: true, force: true });
  }
});
