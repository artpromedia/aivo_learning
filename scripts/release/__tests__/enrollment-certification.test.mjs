import { test } from "node:test";
import assert from "node:assert/strict";
import { canonicalJson, sealVerdict } from "../../ci/candidate-evidence-core.mjs";
import { sealCertificate, productionGoSection, OUTCOME } from "../production-certificate-core.mjs";
import { authorizeQualifiedEnrollment, withQualifiedEnrollment } from "../launch-enrollment-guard.mjs";
import { certificationDigest, certificationPermitProblems, signCertificationPermit } from "../enrollment-certification-permit.mjs";
import { makeCertificationFixture } from "./enrollment-certification.fixture.mjs";

const refreshPermit = (f) => { f.input.certification.permit = signCertificationPermit(f.body, f.keys.certification); };
const refreshP01 = (f) => {
  f.context.p01Verdict = sealVerdict(f.context.p01Verdict, { hmacKey: f.keys.p01 });
  f.context.p01VerdictSha256 = certificationDigest(canonicalJson(f.context.p01Verdict));
  f.body.p01VerdictSha256 = f.context.p01VerdictSha256;
  refreshPermit(f);
};
const refreshAssessment = (f) => {
  f.context.assessment = sealCertificate(f.context.assessment, { hmacKey: f.keys.p11 });
  f.context.assessmentSha256 = f.context.assessment.integrity.sha256;
  f.input.authority.certificate = f.context.assessment;
  f.body.assessmentSha256 = f.context.assessmentSha256;
  refreshPermit(f);
};

test("archived bootstrap before/after: signed P11 HOLD denies public commerce, then exact one-use fixture reaches effects without changing that HOLD", async () => {
  const f = makeCertificationFixture(), used = new Set();
  assert.deepEqual(certificationPermitProblems(f.permit, f.context), []);
  assert.equal(authorizeQualifiedEnrollment({ ...f.input, certificationRequested: false }).allowed, false);
  let provider = 0, database = 0;
  const input = { ...f.input, reserveCertification: async (reservation) => {
    if (used.has(reservation.tokenSha256)) return false;
    used.add(reservation.tokenSha256); return true;
  } };
  const commit = (authorization) => {
    assert.equal(authorization.authorizationClass, "CERTIFICATION_ONLY");
    provider++; database++; return "completed";
  };
  assert.equal((await withQualifiedEnrollment(input, commit)).result, "completed");
  assert.equal((await withQualifiedEnrollment(input, commit)).allowed, false);
  assert.equal(provider, 1); assert.equal(database, 1);
  assert.equal(f.context.assessment.outcome, OUTCOME.HOLD);
  assert.equal(productionGoSection(f.input.authority).outcome, OUTCOME.HOLD);
  assert.equal(authorizeQualifiedEnrollment({ ...f.input, certificationRequested: false }).allowed, false);
});

for (const [name, mutate] of [
  ["no certification authority", (f) => { delete f.input.certification; }],
  ["no signing key", (f) => { delete f.context.certificationKey; }],
  ["shared P01 key", (f) => { f.context.certificationKey = f.keys.p01; }],
  ["shared P11 key", (f) => { f.context.certificationKey = f.keys.p11; }],
  ["no signature", (f) => { delete f.input.certification.permit.integrity.hmac; }],
  ["short malformed signature", (f) => { f.input.certification.permit.integrity.hmac = "abc"; }],
  ["tampered permit", (f) => { f.input.certification.permit.fixtures[0].actorId = "public-user"; }],
  ["staging", (f) => { f.body.environment = "staging"; f.context.environment = "staging"; refreshPermit(f); }],
  ["wrong candidate", (f) => { f.body.candidateSha = "c".repeat(40); refreshPermit(f); }],
  ["wrong repository", (f) => { f.body.repository = "operator/repo"; refreshPermit(f); }],
  ["expired at boundary", (f) => { f.input.authority.now += 300_000; }],
  ["issued in future", (f) => { f.body.issuedAt = new Date(f.now + 1).toISOString(); refreshPermit(f); }],
  ["TTL longer than five minutes", (f) => { f.body.expiresAt = new Date(f.now + 300_001).toISOString(); refreshPermit(f); }],
  ["missing issuer workflow registration", (f) => { f.context.issuerWorkflowId = null; }],
  ["wrong issuer workflow ID", (f) => { f.body.issuer.workflowId = 99; refreshPermit(f); }],
  ["self-reviewed issuer", (f) => { f.body.issuer.reviewers = [f.body.issuer.actor]; refreshPermit(f); }],
  ["non-main issuer", (f) => { f.body.issuer.headBranch = "devin/fixture"; refreshPermit(f); }],
  ["operator issuer path", (f) => { f.body.issuer.workflowPath = ".github/workflows/ci.yml"; refreshPermit(f); }],
  ["unknown actor", (f) => { f.request.actorId = "public-user"; }],
  ["wrong actor tenant", (f) => { f.request.actorTenantId = "other-tenant"; }],
  ["wrong target tenant", (f) => { f.request.tenantId = "other-tenant"; }],
  ["wrong learner", (f) => { f.request.learnerId = "other-learner"; }],
  ["unapproved prelearner", (f) => { f.request.learnerId = null; }],
  ["wrong operation", (f) => { f.request.operation = "free"; }],
  ["wrong canonical route", (f) => { f.request.routeId = "web-checkout"; }],
  ["wrong plan", (f) => { f.request.planId = "premium"; }],
  ["wrong subject selection", (f) => { f.request.subjects = ["coding"]; }],
  ["wrong nonce", (f) => { f.request.token = "x".repeat(43); }],
  ["missing authenticated actor", (f) => { delete f.request.actorId; }],
  ["unqualified slice", (f) => { f.input.offer.sliceIds.push("coding"); }],
  ["narrowed approved full offer", (f) => { f.body.fixtures[0].sliceIds.push("coding"); refreshPermit(f); }],
  ["unqualified learner scope", (f) => { f.input.scope.language = "unsupported"; }],
  ["missing scope dimension", (f) => { delete f.input.scope.learningProfile; }],
  ["missing current P01", (f) => { delete f.context.p01Verdict; }],
  ["unsigned P01", (f) => { f.context.p01Verdict = sealVerdict(f.context.p01Verdict); f.body.p01VerdictSha256 = f.context.p01VerdictSha256 = certificationDigest(canonicalJson(f.context.p01Verdict)); refreshPermit(f); }],
  ["stale P01", (f) => { f.context.p01Verdict.generatedAt = new Date(f.now - 3_600_001).toISOString(); refreshP01(f); }],
  ["future P01", (f) => { f.context.p01Verdict.generatedAt = new Date(f.now + 1).toISOString(); refreshP01(f); }],
  ["wrong P01 environment", (f) => { f.context.p01Verdict.environment = "staging"; refreshP01(f); }],
  ["wrong P01 candidate", (f) => { f.context.p01Verdict.candidate.sha = "c".repeat(40); refreshP01(f); }],
  ["wrong P01 policy", (f) => { f.context.p01Verdict.policy.sha256 = "c".repeat(64); refreshP01(f); }],
  ["wrong P01 phase", (f) => { f.context.p01Verdict.phase = "post-rollout"; refreshP01(f); }],
  ["wrong P01 repository", (f) => { f.context.p01Verdict.repository = "other/repo"; refreshP01(f); }],
  ["wrong P01 manifest", (f) => { f.context.p01Verdict.candidate.manifest.sha256 = "c".repeat(64); refreshP01(f); }],
  ["P01 HOLD cannot authorize", (f) => { f.context.p01Verdict.decision = "HOLD"; refreshP01(f); }],
  ["missing P11 assessment", (f) => { delete f.context.assessment; }],
  ["unsigned P11 assessment", (f) => { f.context.assessment = sealCertificate(f.context.assessment); f.input.authority.certificate = f.context.assessment; f.body.assessmentSha256 = f.context.assessmentSha256 = f.context.assessment.integrity.sha256; refreshPermit(f); }],
  ["stale P11 assessment", (f) => { f.context.assessment.generatedAt = new Date(f.now - 3_600_001).toISOString(); refreshAssessment(f); }],
  ["wrong P11 candidate", (f) => { f.context.assessment.candidate.sha = "c".repeat(40); refreshAssessment(f); }],
  ["unqualified P11 coverage", (f) => { f.context.assessment.conditions[0].slices[0].status = "unqualified"; refreshAssessment(f); }],
  ["missing P11 covered offer", (f) => { f.context.assessment.scope.supportedScope = []; refreshAssessment(f); }],
  ["unrelated authority assessment", (f) => { f.input.authority.certificate = structuredClone(f.context.assessment); }],
  ...["manifestSha256", "policySha256", "readerSha256", "baselineConfigSha256", "catalogSha256", "requirementsSha256", "matrixSha256"].map((field) => [`wrong ${field}`, (f) => { f.body[field] = "c".repeat(64); refreshPermit(f); }]),
]) test(`${name} cannot reserve a nonce or create product/provider writes`, async () => {
  const f = makeCertificationFixture(); mutate(f);
  let reservations = 0, effects = 0;
  const result = await withQualifiedEnrollment({ ...f.input, reserveCertification: async () => { reservations++; return true; } }, () => { effects++; });
  assert.equal(result.allowed, false, name); assert.equal(result.code, "UNSUPPORTED_FEATURE");
  assert.equal(reservations, 0); assert.equal(effects, 0);
});

test("missing or failed shared nonce storage denies; failed provider/DB effects never release the claimed nonce", async () => {
  for (const reserveCertification of [undefined, async () => false, async () => { throw new Error("store unavailable"); }]) {
    let effects = 0;
    assert.equal((await withQualifiedEnrollment({ ...makeCertificationFixture().input, reserveCertification }, () => { effects++; })).allowed, false);
    assert.equal(effects, 0);
  }
  const f = makeCertificationFixture(); let used = false;
  const input = { ...f.input, reserveCertification: async () => { if (used) return false; used = true; return true; } };
  await assert.rejects(withQualifiedEnrollment(input, () => { throw new Error("provider write failed"); }), /provider write failed/);
  let retry = 0;
  assert.equal((await withQualifiedEnrollment(input, () => { retry++; })).allowed, false);
  assert.equal(retry, 0);
});
