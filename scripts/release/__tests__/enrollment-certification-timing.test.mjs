import assert from "node:assert/strict";
import test from "node:test";
import { authorizeQualifiedEnrollment } from "../launch-enrollment-guard.mjs";
import { certificationPermitProblems } from "../enrollment-certification-permit.mjs";
import { enrollmentRouteReceiptProblems } from "../enrollment-route-receipts.mjs";
import { evaluateCertificate } from "../production-certificate-core.mjs";
import { makeCertificationFixture } from "./enrollment-certification.fixture.mjs";

const FIVE_MINUTES = 5 * 60_000;
const start = Date.parse("2026-10-14T00:00:00Z");

function routeAt(f, at) {
  return {
    doc: {
      schema: "aivo.enrollment-route-receipts/v1",
      evidenceClass: "deployed",
      candidateSha: f.context.candidateSha,
      manifestSha256: f.context.manifestSha256,
      repository: f.context.repository,
      environment: "production",
      images: [],
      schemaJournals: [],
      observedAt: new Date(at).toISOString(),
      receipts: [],
    },
  };
}

function p11At(f, at) {
  return evaluateCertificate({
    requirements: {
      schema: "aivo.production-certificate.requirements/v1",
      targetEnvironment: "production",
      freshness: {},
      journeys: [],
      conditions: [],
    },
    candidate: {
      sha: f.context.candidateSha,
      manifest: { sha256: f.context.manifestSha256 },
    },
    p01: { policy: { repository: f.context.repository } },
    evidence: {},
    now: at,
  });
}

function checkRequest(f, at, allowed) {
  const problems = certificationPermitProblems(f.permit, { ...f.context, now: at });
  const request = allowed ? f.request : { ...f.request, token: "x".repeat(43) };
  const authorization = authorizeQualifiedEnrollment({
    ...f.input,
    authority: { ...f.input.authority, now: at },
    certification: { ...f.input.certification, context: { ...f.context, now: at }, request },
    certificationRequested: true,
  });
  const receiptProblems = enrollmentRouteReceiptProblems(routeAt(f, at), {
    candidate: { sha: f.context.candidateSha, manifest: { sha256: f.context.manifestSha256, doc: { images: [] } }, schemaJournals: [] },
    repository: f.context.repository,
    environment: "production",
    now: at,
  });
  const p11 = p11At(f, at);
  if (allowed) {
    assert.deepEqual(problems, []);
    assert.equal(authorization.allowed, true);
    assert.equal(receiptProblems.some((problem) => /schema, deployed identity or freshness mismatch/.test(problem)), false);
  } else {
    assert.equal(authorization.allowed, false);
  }
  return { problems, authorization, receiptProblems, p11 };
}

test("simulated clock proves the enrollment certification timing boundary", () => {
  const f = makeCertificationFixture({ now: start });
  const web = makeCertificationFixture({
    now: start,
    keys: f.keys,
    request: { routeId: "web-checkout", operation: "checkout" },
  });
  const phases = [
    ["P01 generatedAt", 0],
    ["P11 HOLD assessment", 0],
    ["protected plan-var update pins P01/P11 IDs and digests", 0],
    ["web issuer queued", 0],
    ["web issuer approved", 0],
    ["web issuer issued", 0],
    ["serialized billing issuer queued", 0],
    ["billing issuer approved", 0],
    ["billing issuer issued", 0],
    ["installation on every worker", 0],
    ["runtime observation", 0],
  ];
  let elapsed = 0;
  const timeline = phases.map(([name, latency]) => {
    elapsed += latency;
    return { name, at: start + elapsed };
  });
  const requests = [];
  for (let index = 0; index < 12; index += 1) {
    const at = start;
    const allowed = index % 2 === 0;
    const fixture = index % 2 === 0 ? f : web;
    requests.push({ index: index + 1, service: fixture.context.service, at, allowed, ...checkRequest(fixture, at, allowed) });
  }
  assert.equal(requests.length, 12);
  assert.ok(requests.every((request) => request.p11));
  assert.equal(timeline.at(-1).name, "runtime observation");

  const latestPassing = start + FIVE_MINUTES - 1;
  const firstFailing = start + FIVE_MINUTES;
  assert.deepEqual(certificationPermitProblems(f.permit, { ...f.context, now: latestPassing }), []);
  const problems = certificationPermitProblems(f.permit, { ...f.context, now: firstFailing });
  assert.ok(problems.includes("certification window expired, future or too long"));
  assert.deepEqual(checkRequest(f, latestPassing, true).problems, []);
  assert.ok(checkRequest(f, firstFailing, false).problems.length > 0);
  assert.equal(firstFailing - start, FIVE_MINUTES);

  const simulateRealistic = ({ webApprovalMs, billingApprovalMs, rolloutMs }) => {
    const latency = { planUpdateMs: 20_000, webQueueMs: 5_000, webApprovalMs, webIssueMs: 5_000, billingQueueMs: 10_000, billingApprovalMs, billingIssueMs: 5_000, rolloutMs, requestMs: 1_000 };
    let at = start;
    at += latency.planUpdateMs + latency.webQueueMs + latency.webApprovalMs;
    const webApproval = certificationPermitProblems(web.permit, { ...web.context, now: at });
    at += latency.webIssueMs + latency.billingQueueMs + latency.billingApprovalMs;
    const billingApproval = certificationPermitProblems(f.permit, { ...f.context, now: at });
    at += latency.billingIssueMs + latency.rolloutMs;
    const runtime = checkRequest(f, at, false);
    return { latency, webApproval, billingApproval, runtime, runtimeAt: at };
  };
  const realistic = simulateRealistic({ webApprovalMs: 120_000, billingApprovalMs: 120_000, rolloutMs: 180_000 });
  assert.deepEqual(realistic.webApproval, []);
  assert.deepEqual(realistic.billingApproval, []);
  assert.ok(realistic.runtime.problems.includes("certification window expired, future or too long"));
  assert.ok(realistic.runtime.problems.some((problem) => /P01/.test(problem)));
  const slowApproval = simulateRealistic({ webApprovalMs: 600_000, billingApprovalMs: 120_000, rolloutMs: 180_000 });
  assert.ok(slowApproval.webApproval.some((problem) => /P01/.test(problem)));
  assert.ok(slowApproval.webApproval.some((problem) => /P11/.test(problem)));
});
