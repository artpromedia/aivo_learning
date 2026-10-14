import assert from "node:assert/strict";
import test from "node:test";
import { authorizeQualifiedEnrollment } from "../launch-enrollment-guard.mjs";
import { CERTIFICATION_WORKFLOW, certificationDigest, certificationPermitProblems, signCertificationPermit } from "../enrollment-certification-permit.mjs";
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

function p11At({ billing, web }, observedAt, now, declaredIssuerWorkflowId = 43) {
  const repository = billing.context.repository;
  const candidateSha = billing.context.candidateSha;
  const manifestSha256 = billing.context.manifestSha256;
  const imageDigest = "c".repeat(64);
  const configDigest = "d".repeat(64);
  const images = Object.fromEntries(["web", "billing"].map((service) => [service, { digest: `sha256:${imageDigest}` }]));
  const candidate = {
    sha: candidateSha,
    manifest: { sha256: manifestSha256, doc: { images } },
    schemaJournals: {},
    enrollmentPolicy: {
      policySha256: billing.context.policySha256,
      readerSha256: billing.context.readerSha256,
      baselineConfigSha256: billing.context.baselineConfigSha256,
    },
  };
  const producerRecord = ({ doc, id, workflowId, workflowPath, job, artifact, title, createdAt }) => {
    const digest = certificationDigest(JSON.stringify(doc));
    const startedAt = new Date(start - 60_000).toISOString();
    const completedAt = new Date(now).toISOString();
    return {
      doc,
      sha256: digest,
      source: `fixture ${artifact.name}`,
      provenance: {
        verified: true,
        run: {
          id: String(id),
          attempt: 1,
          workflowId,
          path: workflowPath,
          repository,
          headRepository: repository,
          headSha: candidateSha,
          headBranch: "main",
          event: "workflow_dispatch",
          displayTitle: title,
          status: "completed",
          conclusion: "success",
          createdAt: startedAt,
          startedAt,
          completedAt,
          jobs: [{ name: job, conclusion: "success", startedAt, completedAt }],
        },
        content: {
          artifact: artifact.name,
          file: artifact.file,
          sha256: digest,
          fromArtifact: true,
          archiveDigest: `sha256:${"e".repeat(64)}`,
          createdAt: new Date(createdAt).toISOString(),
        },
      },
    };
  };
  const issuerProducer = {
    workflowPath: CERTIFICATION_WORKFLOW,
    workflowId: declaredIssuerWorkflowId,
    branches: ["main"],
    events: ["workflow_dispatch"],
    candidateBinding: "record-and-title",
    bindAttempt: true,
    requiredJobs: ["issue"],
    artifact: { name: "enrollment-certification-permit", file: "web-permit.json" },
  };
  const issuerRecord = (fixture, id) => {
    const doc = fixture.permit;
    return {
      ...producerRecord({
        doc,
        id,
        workflowId: issuerProducer.workflowId,
        workflowPath: issuerProducer.workflowPath,
        job: "issue",
        artifact: issuerProducer.artifact,
        title: `Enrollment certification production candidate ${candidateSha}`,
        createdAt: doc.issuedAt,
      }),
      authorities: { p01Verdict: fixture.p01Verdict, assessment: fixture.assessment },
      governance: { verified: true, facts: { workflowId: issuerProducer.workflowId } },
    };
  };
  const issuerRecords = {
    web: issuerRecord(web, 43),
    billing: issuerRecord(billing, 43),
  };
  const certificates = Object.fromEntries(Object.entries(issuerRecords).map(([service, issuer]) => [service, {
    permitSha256: issuer.doc.integrity.sha256,
    fileSha256: issuer.sha256,
    archiveDigest: issuer.provenance.content.archiveDigest,
    workflowRun: { id: issuer.provenance.run.id, attempt: issuer.provenance.run.attempt },
  }]));
  const routePath = ".github/workflows/enrollment-route-certification.yml";
  const routeProducer = {
    workflowPath: routePath,
    workflowId: 62,
    branches: ["main"],
    events: ["workflow_dispatch"],
    candidateBinding: "record-and-title",
    bindAttempt: true,
    requiredJobs: ["execute"],
    artifact: { name: "transactional-enrollment-routes", file: "receipts.json" },
    environmentFrom: "Enrollment route evidence for (production)",
  };
  const routeDoc = {
    schema: "aivo.enrollment-route-receipts/v1",
    evidenceClass: "deployed",
    authorizationClass: "CERTIFICATION_ONLY",
    candidateSha,
    manifestSha256,
    repository,
    environment: "production",
    images,
    schemaJournals: {},
    observedAt: new Date(observedAt).toISOString(),
    workflowRun: { id: "62", attempt: 1, path: routePath },
    certifications: certificates,
    receipts: [],
  };
  const routes = {
    ...producerRecord({
      doc: routeDoc,
      id: 62,
      workflowId: routeProducer.workflowId,
      workflowPath: routePath,
      job: "execute",
      artifact: routeProducer.artifact,
      title: `Enrollment route evidence for production candidate ${candidateSha}`,
      createdAt: observedAt,
    }),
    certifications: issuerRecords,
  };
  const observationPath = ".github/workflows/enrollment-runtime-evidence.yml";
  const observationProducer = {
    workflowPath: observationPath,
    workflowId: 61,
    branches: ["main"],
    events: ["workflow_dispatch"],
    candidateBinding: "record-and-title",
    bindAttempt: true,
    requiredJobs: ["observe"],
    artifact: { name: "enrollment-runtime-observation", file: "observation.json" },
  };
  const workers = ["web", "billing"].map((service) => {
    const podUid = `fixture-${service}-pod`;
    return {
      deployment: service,
      service,
      imageKey: service,
      podUid,
      ready: true,
      imageId: `fixture@sha256:${imageDigest}`,
      snapshot: {
        state: "ACTIVE",
        workerId: podUid,
        service,
        candidateSha,
        repository,
        environment: "production",
        policySha256: candidate.enrollmentPolicy.policySha256,
        readerSha256: candidate.enrollmentPolicy.readerSha256,
        configSha256: configDigest,
        currentConfigSha256: configDigest,
        baselineConfigSha256: candidate.enrollmentPolicy.baselineConfigSha256,
        certificationPermitSha256: issuerRecords[service].doc.integrity.sha256,
        observedAt: new Date(observedAt).toISOString(),
      },
    };
  });
  const observationDoc = {
    schema: "aivo.protected-launch-observation/v1",
    kind: "enrollment-runtime",
    candidateSha,
    manifestSha256,
    repository,
    environment: "production",
    images,
    schemaJournals: {},
    observedAt: new Date(observedAt).toISOString(),
    workflowRun: { id: "61", attempt: 1, path: observationPath },
    payload: {
      workers,
      inventory: workers.map((worker) => ({
        name: worker.deployment,
        service: worker.service,
        replicas: 1,
        podUids: [worker.podUid],
      })),
      routeExecutions: [],
    },
  };
  const observation = producerRecord({
    doc: observationDoc,
    id: 61,
    workflowId: observationProducer.workflowId,
    workflowPath: observationPath,
    job: "observe",
    artifact: observationProducer.artifact,
    title: `Enrollment runtime observation production candidate ${candidateSha}`,
    createdAt: observedAt,
  });
  const certificationProducer = { ...issuerProducer };
  const condition = {
    id: "enrollment.runtime-enforcement",
    kind: "protected-observation",
    observationKind: "enrollment-runtime",
    producer: observationProducer,
    routeProducer,
    certificationProducer,
  };
  const certificate = evaluateCertificate({
    requirements: {
      schema: "aivo.production-certificate.requirements/v1",
      targetEnvironment: "production",
      freshness: { preMutationVerdictMaxAgeHours: billing.body.sourceMaxAgeHours },
      journeys: [],
      conditions: [condition],
    },
    candidate,
    p01: {
      policy: billing.policy,
      policySha256: certificationDigest(billing.policyBytes),
      hmacKey: billing.keys.p01,
      preMutation: { verdict: billing.p01Verdict },
    },
    evidence: {
      protectedObservations: [observation],
      enrollmentRoutes: routes,
      coverage: { sha256: billing.context.matrixSha256 },
    },
    certification: { key: billing.keys.certification, p11Key: billing.keys.p11 },
    requirementsSha256: billing.context.requirementsSha256,
    now,
  });
  return certificate.conditions.find((entry) => entry.id === condition.id);
}

function checkRequest(f, at, allowed, p11Context) {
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
  const p11 = p11At(p11Context, at, at);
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
  const issueAt = start + 40_000;
  for (const fixture of [f, web]) {
    fixture.body.issuedAt = new Date(issueAt).toISOString();
    fixture.body.expiresAt = new Date(issueAt + FIVE_MINUTES).toISOString();
    fixture.body.issuanceVerification.generatedAt = fixture.body.issuedAt;
    fixture.permit = signCertificationPermit(fixture.body, fixture.keys.certification);
    fixture.input.certification.permit = fixture.permit;
  }
  const p11Context = { billing: f, web };
  const timeline = [
    ["protected plan approved before source runs", start - 120_000],
    ["P01 signed PHASE_PASS", start],
    ["P11 qualified full-coverage HOLD", start + 30_000],
    ["one issuer issues both service permits", issueAt],
    ["mounted secrets synchronize (~60 seconds)", issueAt + 60_000],
    ["runtime observation begins", issueAt + 60_000],
  ];
  const requests = [];
  for (let index = 0; index < 12; index += 1) {
    const at = issueAt + 60_000 + index * 1_000;
    const allowed = index % 2 === 0;
    const fixture = index % 2 === 0 ? f : web;
    requests.push({ index: index + 1, service: fixture.context.service, at, allowed, ...checkRequest(fixture, at, allowed, p11Context) });
  }
  assert.equal(requests.length, 12);
  assert.ok(requests.every((request) => request.p11));
  assert.equal(timeline.at(-1)[0], "runtime observation begins");

  const latestPassing = issueAt + FIVE_MINUTES - 1;
  const firstFailing = issueAt + FIVE_MINUTES;
  assert.deepEqual(certificationPermitProblems(f.permit, { ...f.context, now: latestPassing }), []);
  const problems = certificationPermitProblems(f.permit, { ...f.context, now: firstFailing });
  assert.ok(problems.includes("certification window expired, future or too long"));
  assert.deepEqual(checkRequest(f, latestPassing, true, p11Context).problems, []);
  assert.ok(checkRequest(f, firstFailing, false, p11Context).problems.length > 0);
  const p11Passing = p11At(p11Context, latestPassing, latestPassing);
  assert.ok(!p11Passing.reasons.some((reason) => /certification window expired/.test(reason.detail)));
  const p11Expired = p11At(p11Context, firstFailing, firstFailing);
  assert.ok(p11Expired.reasons.some((reason) => /web: certification window expired/.test(reason.detail)));
  const staleRouteReceipt = enrollmentRouteReceiptProblems(routeAt(f, start - 60_000), {
    candidate: { sha: f.context.candidateSha, manifest: { sha256: f.context.manifestSha256, doc: { images: [] } }, schemaJournals: [] },
    repository: f.context.repository,
    environment: "production",
    now: latestPassing,
  });
  assert.ok(staleRouteReceipt.some((problem) => /schema, deployed identity or freshness mismatch/.test(problem)));
  assert.ok(!certificationPermitProblems(f.permit, { ...f.context, now: latestPassing }).includes("certification window expired, future or too long"));
  assert.equal(firstFailing - issueAt, FIVE_MINUTES);

  const realisticRuntime = checkRequest(f, issueAt + 60_000, true, p11Context);
  assert.deepEqual(realisticRuntime.problems, []);
  assert.equal(realisticRuntime.authorization.allowed, true);
  const lateRuntime = checkRequest(f, issueAt + FIVE_MINUTES, false, p11Context);
  assert.ok(lateRuntime.problems.includes("certification window expired, future or too long"));
  assert.ok(!lateRuntime.problems.some((problem) => /P01|P11/.test(problem)));
  const unregisteredIssuer = p11At(p11Context, issueAt + 60_000, issueAt + 60_000, null);
  assert.notEqual(unregisteredIssuer.status, "satisfied");
  assert.ok(unregisteredIssuer.reasons.some((reason) => reason.code === "evidence-producer-missing"));
});
