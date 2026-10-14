import assert from "node:assert/strict";
import { test } from "node:test";
import { randomBytes, createHmac } from "node:crypto";
import { fixture } from "./enrollment-route-executor.fixture.mjs";
import { makeCertificationFixture } from "./enrollment-certification.fixture.mjs";
import { canonicalOfferJson } from "../launch-enrollment-reader.mjs";
import { certificationDigest as digest, signCertificationPermit, CERTIFICATION_WORKFLOW } from "../enrollment-certification-permit.mjs";
import { executeEnrollmentRoutes, loadRouteCertificationContext, servingOriginProblems } from "../execute-enrollment-routes.mjs";
import { enrollmentRouteReceiptProblems } from "../enrollment-route-receipts.mjs";
import { evaluateCertificate, REQUIREMENTS_SCHEMA, STATUS, sealCertificate } from "../production-certificate-core.mjs";
import { canonicalJson } from "../../ci/candidate-evidence-core.mjs";
import { publishedCertificationWorld } from "./enrollment-certification-api.fixture.mjs";

// Only synthetic transports/API-fact fixtures. This exercises consumers, NOT deployed qualification or real permits/approvals.
function controlledFixture() {
  const f = fixture(), base = makeCertificationFixture({ repository: f.context.repository, now: f.context.now() });
  f.plan.environment = f.context.environment = f.context.runtime.environment = "production";
  f.plan.authorizationClass = "CERTIFICATION_ONLY";
  const producer = (path, id, name, file, job) => ({ workflowPath: path, workflowId: id, branches: ["main"], events: ["workflow_dispatch"], candidateBinding: "record-and-title", bindAttempt: true, requiredJobs: [job], artifact: { name, file } });
  const condition = { id: "enrollment.runtime-enforcement", kind: "protected-observation", observationKind: "enrollment-runtime", producer: producer(".github/workflows/enrollment-runtime-evidence.yml", 77, "enrollment-runtime-evidence", "protected-observation-enrollment-runtime.json", "observe"), routeProducer: { ...producer(".github/workflows/enrollment-route-certification.yml", 78, "enrollment-route-receipts", "enrollment-route-receipts.json", "execute"), environmentFrom: "^Enrollment routes (staging|production) candidate [0-9a-f]{40}$" }, certificationProducer: producer(CERTIFICATION_WORKFLOW, 43, "enrollment-certification-permit", "web-permit.json", "issue") };
  const requirements = { schema: REQUIREMENTS_SCHEMA, targetEnvironment: "production", freshness: { preMutationVerdictMaxAgeHours: 168 }, conditions: [condition, { id: "independent.unavailable-release-proof", kind: "release-identity" }], journeys: [] }, requirementsBytes = Buffer.from(JSON.stringify(requirements));
  base.assessment.requirements.sha256 = digest(requirementsBytes); base.assessment = sealCertificate(base.assessment, { hmacKey: base.keys.p11 });
  base.catalog.requirementsSha256 = digest(requirementsBytes); base.catalog.offers[0].operations = ["checkout", "free", "subjects", "provider-assignment", "sponsored-seat"]; base.catalog.offers[0].paymentProviders = ["stripe", "apple", "google"];
  const catalogBytes = Buffer.from(JSON.stringify({ ...base.catalog, integrity: { hmac: createHmac("sha256", base.keys.catalog).update(canonicalOfferJson(base.catalog)).digest("hex") } }));
  const policy = { policySha256: digest(base.guardBytes), readerSha256: digest(base.readerBytes) };
  const certificationKeys = { web: base.keys.certification, billing: `${base.keys.certification}-billing` };
  Object.assign(f.context, { policy: base.policy, policySha256: digest(base.policyBytes), authority: base.p01Verdict, authorityKey: base.keys.p01, certificationKey: base.keys.certification, certificationKeys, p11Key: base.keys.p11, maxSourceAgeHours: 168, approvedCatalogSha256: digest(catalogBytes), requirementsSha256: digest(requirementsBytes), matrixSha256: digest(base.matrixBytes), issuerWorkflowId: 43, certifications: {} });
  f.context.candidate.enrollmentPolicy = policy; f.plan.mutationAuthoritySha256 = digest(canonicalJson(base.p01Verdict));
  f.io.provider = async (config) => ({ state: [f.counts[config.url.split("/").at(-1)]], writeIds: f.counts[config.url.split("/").at(-1)] ? [`synthetic-${f.counts[config.url.split("/").at(-1)]}`] : [], livemode: true });
  const facts = (doc, p, id, title) => {
    const bytes = Buffer.from(`${JSON.stringify(doc)}\n`);
    return { verified: true, content: { fromArtifact: true, artifact: p.artifact.name, file: p.artifact.file, sha256: digest(bytes), archiveDigest: `sha256:${digest(`synthetic-archive-${id}`)}`, createdAt: new Date(f.context.now()).toISOString() }, run: { id: String(id), path: p.workflowPath, workflowId: p.workflowId, repository: f.context.repository, headRepository: f.context.repository, headBranch: "main", headSha: "e".repeat(40), event: "workflow_dispatch", status: "completed", conclusion: "success", attempt: 1, displayTitle: title, startedAt: new Date(f.context.now() - 1000).toISOString(), completedAt: new Date(f.context.now() + 30_000).toISOString(), jobs: p.requiredJobs.map((name) => ({ name, conclusion: "success" })) } };
  };
  for (const [i, service] of ["web", "billing"].entries()) {
    const body = structuredClone(base.body); body.service = service; body.issuer.runId = body.workflowRun.id = "43"; body.paymentProviders = ["stripe", "apple", "google"]; body.sourceMaxAgeHours = 168; body.issuanceVerification.policy.sha256 = body.p01PolicySha256;
    body.baselineConfigSha256 = String(i + 1).repeat(64); body.catalogSha256 = digest(catalogBytes); body.requirementsSha256 = digest(requirementsBytes); body.assessmentSha256 = base.assessment.integrity.sha256;
    body.fixtures = [];
    for (const entry of f.plan.routes.filter((entry) => entry.service === service)) {
      if (entry.route === "provider-assignment") {
        entry.paymentProvider = "apple";
        entry.allowed.paymentProvider = "apple";
        entry.allowed.path = "/api/billing/apple/verify";
        entry.denied.paymentProvider = "google";
        entry.denied.path = "/api/billing/google/verify";
      }
      entry.provider.sandboxAssertion.equals = true;
      const operation = { "web-checkout": "checkout", "billing-checkout": "checkout", "free-enrollment": "free", "subject-enrollment": "subjects", "provider-assignment": "provider-assignment", "sponsored-seat": "sponsored-seat" }[entry.route];
      for (const variant of ["allowed", "denied"]) {
        const token = randomBytes(32).toString("base64url"), ref = `AIVO_ROUTE_${entry.route.replaceAll("-", "_").toUpperCase()}_${variant.toUpperCase()}`;
        f.context.env[ref] = token; entry[variant].headers["x-aivo-certification-token"] = ref;
        body.fixtures.push({ ...base.body.fixtures[0], operation, routeId: entry.route, tokenSha256: digest(token) });
      }
    }
    const doc = signCertificationPermit(body, certificationKeys[service]), provenance = facts(doc, condition.certificationProducer, 43, `Enrollment certification production ${service} candidate ${f.context.candidate.sha}`);
    f.context.certifications[service] = { doc, sha256: provenance.content.sha256, provenance, governance: { verified: true, facts: { workflowId: 43 } }, authorities: { p01Verdict: base.p01Verdict, assessment: base.assessment } };
    const snapshot = f.context.runtime.payload.workers.find((w) => w.service === service).snapshot;
    Object.assign(snapshot, { ...policy, environment: "production", service, baselineConfigSha256: body.baselineConfigSha256, certificationPermitSha256: doc.integrity.sha256 });
  }
  f.context.runtime.workflowRun = { id: "77", attempt: 1, path: condition.producer.workflowPath };
  const runtimeRecord = { doc: f.context.runtime, provenance: facts(f.context.runtime, condition.producer, 77, `Enrollment runtime production candidate ${f.context.candidate.sha}`) }; runtimeRecord.sha256 = runtimeRecord.provenance.content.sha256;
  const evaluate = (routes) => evaluateCertificate({ requirements, requirementsSha256: digest(requirementsBytes), candidate: f.context.candidate, p01: { policy: base.policy, policySha256: digest(base.policyBytes), hmacKey: base.keys.p01, preMutation: { verdict: base.p01Verdict } }, evidence: { protectedObservations: [runtimeRecord], enrollmentRoutes: routes, coverage: { doc: JSON.parse(base.matrixBytes), sha256: digest(base.matrixBytes) } }, certification: { keys: certificationKeys, p11Key: base.keys.p11 }, now: f.context.now() });
  const finish = async () => {
    const result = await executeEnrollmentRoutes(f.plan, f.context, f.io);
    const provenance = facts(result.doc, condition.routeProducer, 1, `Enrollment routes production candidate ${f.context.candidate.sha}`);
    return { doc: result.doc, sha256: provenance.content.sha256, certifications: f.context.certifications, provenance: { ...provenance, reportFiles: result.reportFiles } };
  };
  return { ...f, base, requirementsBytes, catalogBytes, facts, condition, evaluate, finish };
}

test("controlled producer emits distinct private per-service proof; P11 joins signed HOLD authorities without mistaking permit for public GO", async () => {
  const f = controlledFixture(), routes = await f.finish(); assert.equal(f.calls(), 12);
  assert.equal(routes.doc.authorizationClass, "CERTIFICATION_ONLY"); assert.deepEqual(enrollmentRouteReceiptProblems(routes, { candidate: f.context.candidate, repository: f.context.repository, environment: "production", now: f.context.now() }), []);
  const certificate = f.evaluate(routes), runtime = certificate.conditions.find((c) => c.id === "enrollment.runtime-enforcement");
  assert.equal(runtime.status, STATUS.SATISFIED, JSON.stringify(runtime.reasons));
  assert.equal(runtime.enrollmentAuthorityClass, "CONTROLLED_CERTIFICATION_FIXTURE"); assert.equal(certificate.outcome, "HOLD"); assert.equal(f.base.assessment.outcome, "HOLD");
});

for (const [name, change] of [
  ["no genuine service permit", (f) => { delete f.context.certifications.web; }],
  ["tampered signature", (f) => { f.context.certifications.web.doc.integrity.hmac = "f".repeat(64); }],
  ["missing actual approval", (f) => { f.context.certifications.billing.governance.verified = false; }],
  ["public nonce instead of fixture", (f) => { f.context.env[f.plan.routes[0].allowed.headers["x-aivo-certification-token"]] = "unknown-fixture-nonce"; }],
  ["same consumed nonce for denied variant", (f) => { f.plan.routes[0].denied.headers["x-aivo-certification-token"] = f.plan.routes[0].allowed.headers["x-aivo-certification-token"]; }],
  ["wrong signed service config", (f) => { f.context.runtime.payload.workers[0].snapshot.baselineConfigSha256 = "f".repeat(64); }],
  ["staging reused production permit", (f) => { f.plan.environment = f.context.environment = "staging"; }],
]) test(`${name} rejects controlled route execution before any mutation`, async () => {
  const f = controlledFixture(); change(f); await assert.rejects(executeEnrollmentRoutes(f.plan, f.context, f.io)); assert.equal(f.calls(), 0);
});

for (const [name, change] of [
  ["missing registered issuer", (_f, r) => { r.certifications.web.doc.issuer.workflowId = null; }],
  ["old requirements", (f, r) => { r.certifications.web.doc.requirementsSha256 = "f".repeat(64); }],
  ["operator metadata only", (_f, r) => { r.certifications.billing.provenance.verified = false; }],
  ["missing actual P01", (_f, r) => { delete r.certifications.web.authorities.p01Verdict; }],
  ["missing current P11 assessment", (_f, r) => { delete r.certifications.billing.authorities.assessment; }],
  ["catalog Google provider missing its verification case", (_f, r) => { r.provenance.reportFiles["provider-assignment-report.json"].doc.denied.paymentProvider = "apple"; }],
  ["catalog Stripe provider missing checkout mapping", (_f, r) => { delete r.provenance.reportFiles["billing-checkout-report.json"].doc.paymentProvider; }],
  ["different current P01", (f) => { f.base.p01Verdict.generatedAt = new Date(f.context.now() - 10_000).toISOString(); }],
  ["partial serving worker permit", (f) => { delete f.context.runtime.payload.workers[0].snapshot.certificationPermitSha256; }],
  ["public GO relabel", (_f, r) => { r.doc.authorizationClass = "PUBLIC_GO"; }],
  ["per-route permit omitted", (_f, r) => { delete Object.values(r.provenance.reportFiles)[0].doc.certificationPermitSha256; }],
  ["borrowed private file digest", (_f, r) => { r.doc.certifications.web.fileSha256 = "f".repeat(64); }],
]) test(`${name} cannot certify enrollment prevention in P11`, async () => {
  const f = controlledFixture(), routes = await f.finish(); change(f, routes);
  const certificate = f.evaluate(routes), runtime = certificate.conditions.find((c) => c.id === "enrollment.runtime-enforcement");
  assert.notEqual(runtime.status, STATUS.SATISFIED); assert.equal(certificate.outcome, "HOLD");
});

test("controlled CLI context refuses operator JSON or missing registered source before creating any database client", async () => {
  const f = controlledFixture(); f.plan.certificationRuns = { web: "43", billing: "44" };
  await assert.rejects(loadRouteCertificationContext(f.plan, f.context, { env: {}, client: {}, requirementsBytes: f.requirementsBytes, matrixBytes: f.base.matrixBytes }));
  await assert.rejects(loadRouteCertificationContext(f.plan, f.context, { env: { AIVO_CERTIFICATION_WEB_PERMIT_HMAC_KEY: f.base.keys.certification, AIVO_CERTIFICATION_BILLING_PERMIT_HMAC_KEY: `${f.base.keys.certification}-billing`, PRODUCTION_CERTIFICATE_HMAC_KEY: f.base.keys.p11, AIVO_APPROVED_OFFER_BINDINGS: f.catalogBytes.toString() }, client: { getJson: async () => { throw new Error("no actual protected API artifacts"); } }, requirementsBytes: f.requirementsBytes, matrixBytes: f.base.matrixBytes }));
});

test("CLI imports BOTH signed independently approved service permits and their exact protected sources before any route request", async () => {
  const issuer = await publishedCertificationWorld({ service: "billing", runId: 43 });
  const context = { environment: "production", repository: issuer.f.context.repository, policy: issuer.f.policy };
  await loadRouteCertificationContext({ authorizationClass: "CERTIFICATION_ONLY", environment: "production", certificationRuns: { web: "43", billing: "43" } }, context, { env: { AIVO_CERTIFICATION_WEB_PERMIT_HMAC_KEY: issuer.f.keys.web, AIVO_CERTIFICATION_BILLING_PERMIT_HMAC_KEY: issuer.f.keys.billing, PRODUCTION_CERTIFICATE_HMAC_KEY: issuer.f.keys.p11, AIVO_APPROVED_OFFER_BINDINGS: issuer.f.offerBytes.toString() }, client: issuer.args.client, requirementsBytes: issuer.f.requirementsBytes, matrixBytes: issuer.f.matrixBytes });
  assert.deepEqual(context.certifications.web.doc, issuer.permits.web); assert.deepEqual(context.certifications.billing.doc, issuer.permits.billing);
  assert.equal(context.certifications.web.governance.verified, true); assert.equal(context.certifications.billing.governance.verified, true);
  assert.ok(issuer.calls.includes("archive:430")); assert.equal(context.approvedCatalogSha256, digest(issuer.f.offerBytes));
});

test("actual HTTPS origin must join an observed serving worker, exact config and installed permit; same SHA alone is insufficient", () => {
  const f = controlledFixture(), state = structuredClone(f.context.runtime.payload.workers[0].snapshot);
  assert.deepEqual(servingOriginProblems(state, "web", f.context), []);
  for (const patch of [{ workerId: "unobserved-worker" }, { configSha256: "f".repeat(64), currentConfigSha256: "f".repeat(64) }, { baselineConfigSha256: "f".repeat(64) }, { certificationPermitSha256: "f".repeat(64) }, { service: "billing" }]) assert.ok(servingOriginProblems({ ...state, ...patch }, "web", f.context).length);
});
