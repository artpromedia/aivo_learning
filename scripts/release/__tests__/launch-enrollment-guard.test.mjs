import { test } from "node:test";
import assert from "node:assert/strict";
import { createHash, randomBytes } from "node:crypto";
import { MATRIX_SCHEMA } from "../launch-coverage-core.mjs";
import { authorizeQualifiedEnrollment, withQualifiedEnrollment } from "../launch-enrollment-guard.mjs";
import { CERTIFICATE_SCHEMA, OUTCOME, OUTCOME_CLASS, STATUS, sealCertificate } from "../production-certificate-core.mjs";

const key = randomBytes(32);
const NOW = Date.parse("2026-10-13T12:00:00Z");
const scope = { curriculum: "us-ccss", subject: "math", gradeBand: "3-5", language: "en", learningProfile: "functioning:standard", device: "web", connectivity: "online" };

// Signed synthetic consumer fixture only; never a production or deployment artifact.
function input() {
  const requirementsBytes = JSON.stringify({ journeys: [] });
  const requirementsSha256 = createHash("sha256").update(requirementsBytes).digest("hex");
  const matrixBytes = JSON.stringify({ schema: MATRIX_SCHEMA, slices: [{ id: "math", dimensions: Object.fromEntries(Object.entries(scope).map(([k, v]) => [k, [v]])) }] });
  const matrixSha256 = createHash("sha256").update(matrixBytes).digest("hex");
  const certificate = sealCertificate({
    schema: CERTIFICATE_SCHEMA, generatedAt: new Date(NOW).toISOString(), repository: "unit-test/repository", targetEnvironment: "test",
    outcome: OUTCOME.FULL_GO, candidate: { sha: "a".repeat(40), manifest: { sha256: "b".repeat(64) }, schema: ["fixture-schema"] },
    scope: { mode: "full", constraints: [], supportedScope: ["math"] }, requirements: { sha256: requirementsSha256 },
    p01: { postRollout: { decision: "ROLLOUT_VERIFIED" } }, reasons: [],
    conditions: [{ id: "coverage.launch-matrix", kind: "coverage-matrix", status: STATUS.SATISFIED, outcomeClass: OUTCOME_CLASS.OK, matrix: { sha256: matrixSha256 }, slices: [{ id: "math", status: "qualified" }] }, { id: "enrollment.runtime-enforcement", status: STATUS.SATISFIED, outcomeClass: OUTCOME_CLASS.OK }],
    summary: { conditions: 2, satisfied: 2, notApplicable: 0, blockedRealEnv: 0, hold: 0 },
  }, { hmacKey: key });
  return {
    authority: { source: "test-certificate", certificate, expectSha: "a".repeat(40), requirementsSha256, matrixSha256, repository: "unit-test/repository", targetEnvironment: "test", hmacKey: key, now: NOW, maxAgeHours: 24 },
    matrixBytes, requirementsBytes,
    offer: { sliceIds: ["math"] }, scope: { ...scope },
  };
}

test("qualified exact scope reaches provider/persistence without changing its result", async () => {
  const result = await withQualifiedEnrollment(input(), async (identity) => {
    assert.equal(identity.candidateSha, "a".repeat(40));
    assert.deepEqual(identity.sliceIds, ["math"]);
    assert.ok(Object.isFrozen(identity));
    return { sessionId: "fixture-provider-session" };
  });
  assert.equal(result.allowed, true);
  assert.deepEqual(result.result, { sessionId: "fixture-provider-session" });
});

for (const [name, mutate] of [
  ["missing authority", (i) => { delete i.authority; }],
  ["hash-only certificate", (i) => { delete i.authority.hmacKey; }],
  ["tampered certificate", (i) => { i.authority.certificate.scope.supportedScope.push("coding"); }],
  ["HOLD even when signed", (i) => { i.authority.certificate = sealCertificate({ ...i.authority.certificate, outcome: OUTCOME.HOLD }, { hmacKey: key }); }],
  ["foreign candidate", (i) => { i.authority.expectSha = "e".repeat(40); }],
  ["foreign requirements", (i) => { i.authority.requirementsSha256 = "e".repeat(64); }],
  ["foreign matrix", (i) => { i.authority.matrixSha256 = "e".repeat(64); }],
  ["wrong environment", (i) => { i.authority.targetEnvironment = "production"; }],
  ["wrong repository", (i) => { i.authority.repository = "foreign/repository"; }],
  ["missing freshness policy", (i) => { delete i.authority.maxAgeHours; }],
  ["stale certificate", (i) => { i.authority.now += 25 * 3600000; }],
  ["future certificate", (i) => { i.authority.now -= 1000; }],
  ["unapproved offer", (i) => { i.offer.sliceIds = []; }],
  ["unsupported feature in a bundle", (i) => { i.offer.sliceIds.push("coding"); }],
  ["matrix bytes changed after evaluation", (i) => { i.matrixBytes += " "; }],
  ["matrix source absent", (i) => { delete i.matrixBytes; }],
  ["requirements bytes changed", (i) => { i.requirementsBytes += " "; }],
  ["requirements source absent", (i) => { delete i.requirementsBytes; }],
  ["unknown slice", (i) => { i.offer.sliceIds = ["unknown"]; }],
  ...Object.keys(scope).flatMap((key) => [
    [`missing ${key}`, (i) => { delete i.scope[key]; }],
    [`mismatched ${key}`, (i) => { i.scope[key] = "not-qualified"; }],
  ]),
]) {
  test(`${name} cannot create a provider session or write enrollment`, async () => {
    const i = input(); mutate(i);
    let providerCreates = 0, writes = 0;
    const result = await withQualifiedEnrollment(i, () => { providerCreates++; writes++; });
    assert.equal(result.allowed, false);
    assert.equal(result.code, "UNSUPPORTED_FEATURE");
    assert.equal(providerCreates, 0);
    assert.equal(writes, 0);
    assert.equal(JSON.stringify(result).includes(key.toString("hex")), false);
  });
}

test("provider/database faults remain failures, never unavailable-success envelopes", async () => {
  assert.equal(authorizeQualifiedEnrollment(input()).allowed, true);
  await assert.rejects(withQualifiedEnrollment(input(), async () => { throw new Error("database unavailable"); }), /database unavailable/);
});

test("partial release constraints are consumed, never a new scope authority", () => {
  for (const [component, expires, allowed] of [["mobile", "2026-10-14", true], ["model", "2026-10-14", false], ["mobile", "2026-10-12", false]]) {
    const i = input();
    i.authority.certificate = sealCertificate({ ...i.authority.certificate, outcome: OUTCOME.PARTIAL_SCOPED, scope: { ...i.authority.certificate.scope, mode: "scoped", constraints: [{ component, expires, ticket: "unit-fixture-ticket", justification: "synthetic unit-test constraint", publicClaimConstraint: "fixture web-only offer" }] } }, { hmacKey: key });
    assert.equal(authorizeQualifiedEnrollment(i).allowed, allowed, `${component}/${expires}`);
  }
});
