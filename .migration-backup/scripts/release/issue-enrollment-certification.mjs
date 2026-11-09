import { createHmac } from "node:crypto";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { canonicalJson, checkVerdictRunProvenance, evaluateCandidate, resolveScope, verifyVerdictIntegrity } from "../ci/candidate-evidence-core.mjs";
import { collectSnapshot, createGitHubClient, fetchRunVerdict } from "../ci/candidate-evidence-github.mjs";
import { candidateTreeSha, fetchCertificateRun, fetchRunArtifactFiles } from "./production-certificate.mjs";
import { checkCertificateRunProvenance, CERTIFICATE_WORKFLOW } from "./production-certificate-core.mjs";
import { canonicalOfferJson } from "./launch-enrollment-reader.mjs";
import { qualifiedEnrollmentScope } from "./launch-enrollment-guard.mjs";
import { enrollmentRouteService } from "./enrollment-certification-permit.mjs";
import { DIMENSIONS } from "./launch-coverage-core.mjs";
import { CERTIFICATION_SCHEMA, CERTIFICATION_WORKFLOW, certificationDigest, certificationPermitProblems, signCertificationPermit } from "./enrollment-certification-permit.mjs";

const fail = (reason) => { throw new Error(reason); };
const DIGEST = /^[a-f0-9]{64}$/;
const RUN = /^[1-9]\d*$/;
export const CERTIFICATION_ENVIRONMENT = "enrollment-certification-production";

export async function readCertificationGovernance(client, { repository, runId, workflowId, candidateSha, approvedPlanSha256, attempt, issuing = false }) {
  if (!RUN.test(String(runId)) || !Number.isSafeInteger(workflowId) || workflowId <= 0 || attempt !== 1 || !DIGEST.test(approvedPlanSha256 ?? "")) fail("registered numeric producer and fresh independently approved exact plan/run (not a rerun) required");
  const base = `/repos/${repository}`;
  const [run, environment, branch, reviews] = await Promise.all([
    client.getJson(`${base}/actions/runs/${runId}`),
    client.getJson(`${base}/environments/${CERTIFICATION_ENVIRONMENT}`),
    client.getJson(`${base}/branches/main`),
    client.getJson(`${base}/actions/runs/${runId}/approvals`),
  ]);
  if (run.id !== Number(runId) || run.repository?.full_name !== repository || run.head_repository?.full_name !== repository || run.path !== CERTIFICATION_WORKFLOW || run.workflow_id !== workflowId || run.head_branch !== "main" || run.event !== "workflow_dispatch" || run.run_attempt !== attempt || run.display_title !== `Enrollment certification production candidate ${candidateSha}` || !/^[a-f0-9]{40}$/.test(run.head_sha ?? "") || (issuing ? run.status !== "in_progress" : run.status !== "completed" || run.conclusion !== "success")) fail("actual protected current producer run identity mismatch");
  const rule = environment.protection_rules?.find((r) => r.type === "required_reviewers");
  if (branch.protected !== true || !rule?.reviewers?.length || rule.prevent_self_review !== true || environment.name !== CERTIFICATION_ENVIRONMENT || !(environment.deployment_branch_policy?.protected_branches || environment.deployment_branch_policy?.custom_branch_policies)) fail("actual independent protected environment/main controls missing");
  if (!Array.isArray(reviews) || reviews.length >= 100) fail("complete environment review history required");
  const actor = run.triggering_actor?.login ?? run.actor?.login;
  const approved = reviews.filter((r) => r.state === "approved" && r.user?.type === "User" && r.user.login !== actor && r.comment?.trim() === `CERTIFICATION_ONLY ${approvedPlanSha256}` && r.environments?.some((e) => e.id === environment.id && e.name === CERTIFICATION_ENVIRONMENT));
  if (!actor || !approved.length || reviews.some((r) => r.state === "rejected" && r.environments?.some((e) => e.id === environment.id))) fail("actual independent approval for this fresh production issuer run required");
  return { runId: String(runId), workflowId, attempt, workflowPath: CERTIFICATION_WORKFLOW, headBranch: "main", headSha: run.head_sha, actor, reviewers: [...new Set(approved.map((r) => r.user.login))], environmentId: environment.id, approvedPlanSha256 };
}

function orderedRuns(items) {
  return [...items].sort((a, b) => Date.parse(b.run_started_at ?? b.created_at ?? "") - Date.parse(a.run_started_at ?? a.created_at ?? "") || Number(b.id) - Number(a.id));
}

async function latestCandidateRun(client, { repository, workflowId, candidateSha, workflowPath }) {
  const listing = await client.listAll(`/repos/${repository}/actions/workflows/${workflowId}/runs?branch=main&event=workflow_dispatch&per_page=100`, "workflow_runs", { maxPages: 20 });
  if (!listing.complete) fail(`complete Actions run history required for ${workflowPath}`);
  return orderedRuns(listing.items).find((run) =>
    run.repository?.full_name === repository &&
    run.head_repository?.full_name === repository &&
    run.workflow_id === workflowId &&
    run.path?.split("@")[0] === workflowPath &&
    run.head_branch === "main" &&
    run.event === "workflow_dispatch" &&
    (run.head_sha === candidateSha || String(run.display_title ?? "").includes(candidateSha))
  ) ?? null;
}

export async function protectedCertificationSourceFile(client, repository, runId, name, file, expectedArtifactId, doc) {
  const source = await fetchRunArtifactFiles({ client, repository, runId, artifactName: name, files: [file] });
  const list = await client.listAll(`/repos/${repository}/actions/runs/${runId}/artifacts`, "artifacts", { maxPages: 3 });
  if (!list.complete || source.artifactId !== expectedArtifactId || !/^sha256:[a-f0-9]{64}$/.test(source.archiveDigest ?? "") || !source.files[file] || canonicalJson(JSON.parse(source.files[file])) !== canonicalJson(doc)) fail("same API archive/digest/document source required");
  return { runId: String(runId), artifactId: source.artifactId, archiveSha256: source.archiveDigest.slice(7), fileSha256: certificationDigest(source.files[file]) };
}

/** This producer reads genuine P01/P11 API artifacts; the plan is fixture configuration, never evidence. */
export async function issueEnrollmentCertification({ env, client, planBytes, offerBytes, policyBytes, requirementsBytes, matrixBytes, guardBytes, readerBytes, treeSha, now = Date.now() }) {
  const plan = JSON.parse(planBytes), policy = JSON.parse(policyBytes), req = JSON.parse(requirementsBytes);
  const declared = req.conditions?.find((c) => c.id === "enrollment.runtime-enforcement")?.certificationProducer;
  if (env.GITHUB_ACTIONS !== "true" || env.GITHUB_REF !== "refs/heads/main" || env.GITHUB_REPOSITORY !== policy.repository || treeSha !== env.CANDIDATE_SHA || plan.schema !== "aivo.enrollment-certification-plan/v1" || !Array.isArray(plan.services) || canonicalJson([...plan.services].sort()) !== canonicalJson(["billing", "web"]) || plan.environment !== "production" || plan.candidateSha !== treeSha || plan.repository !== policy.repository || req.targetEnvironment !== "production" || certificationDigest(planBytes) !== env.AIVO_CERTIFICATION_FIXTURE_PLAN_SHA256 || !DIGEST.test(plan.manifestSha256 ?? "") || !DIGEST.test(plan.baselineConfigSha256 ?? "") || ["p01RunId", "p01VerdictSha256", "assessmentRunId", "assessmentSha256"].some((field) => Object.hasOwn(plan, field)) || declared?.workflowPath !== CERTIFICATION_WORKFLOW) fail("approved exact production fixture plan/candidate/protected source required");
  for (const [field, expected] of Object.entries({ catalogSha256: certificationDigest(offerBytes), requirementsSha256: certificationDigest(requirementsBytes), matrixSha256: certificationDigest(matrixBytes), policySha256: certificationDigest(guardBytes), readerSha256: certificationDigest(readerBytes) })) if (plan[field] !== expected) fail("independent approved fixture plan does not pin all actual current source bytes");
  const fixturesByService = Object.fromEntries(plan.services.map((service) => [service, plan.fixtures?.filter((fixture) => enrollmentRouteService(fixture.routeId) === service) ?? []]));
  if (!Array.isArray(plan.fixtures) || plan.fixtures.some((fixture) => !["web", "billing"].includes(enrollmentRouteService(fixture.routeId))) || plan.services.some((service) => fixturesByService[service].length === 0)) fail("approved fixture plan must cover both web and billing services");
  const issuerWorkflow = await client.getJson(`/repos/${policy.repository}/actions/workflows/${CERTIFICATION_WORKFLOW.split("/").at(-1)}`);
  if (!Number.isSafeInteger(declared?.workflowId) || declared.workflowId <= 0 || !Number.isSafeInteger(issuerWorkflow.id) || issuerWorkflow.path !== CERTIFICATION_WORKFLOW || declared.workflowId !== issuerWorkflow.id) fail("registered numeric certification issuer workflow id required");
  const issuer = await readCertificationGovernance(client, { repository: policy.repository, runId: env.GITHUB_RUN_ID, attempt: Number(env.GITHUB_RUN_ATTEMPT), workflowId: issuerWorkflow.id, candidateSha: treeSha, approvedPlanSha256: certificationDigest(planBytes), issuing: true });
  const p01WorkflowId = policy.phases?.["pre-mutation"]?.evaluatorWorkflow?.id;
  if (!Number.isSafeInteger(p01WorkflowId) || p01WorkflowId <= 0) fail("registered numeric P01 workflow id required");
  const p01RunRecord = await latestCandidateRun(client, { repository: policy.repository, workflowId: p01WorkflowId, candidateSha: treeSha, workflowPath: policy.phases["pre-mutation"].evaluatorWorkflow.path });
  if (!p01RunRecord) fail("latest candidate P01 workflow_dispatch run not found");
  const p01Run = await fetchRunVerdict({ client, policy, runId: String(p01RunRecord.id), phase: "pre-mutation" });
  const p01 = checkVerdictRunProvenance({ policy, phase: "pre-mutation", run: p01Run });
  const workflow = await client.getJson(`/repos/${policy.repository}/actions/workflows/${CERTIFICATE_WORKFLOW.path.split("/").at(-1)}`);
  if (!Number.isSafeInteger(workflow.id) || workflow.path !== CERTIFICATE_WORKFLOW.path) fail("registered numeric P11 workflow id required");
  const assessmentRunRecord = await latestCandidateRun(client, { repository: policy.repository, workflowId: workflow.id, candidateSha: treeSha, workflowPath: CERTIFICATE_WORKFLOW.path });
  if (!assessmentRunRecord) fail("latest candidate P11 workflow_dispatch run not found");
  const assessmentRun = await fetchCertificateRun({ client, repository: policy.repository, runId: String(assessmentRunRecord.id) });
  const assessment = checkCertificateRunProvenance({ repository: policy.repository, run: assessmentRun });
  if (!p01.ok || !assessment.ok || p01Run.status !== "completed" || p01Run.conclusion !== "success" || String(p01Run.id) !== String(p01RunRecord.id) || String(assessmentRun.id) !== String(assessmentRunRecord.id) || p01Run.workflowId !== p01WorkflowId || assessmentRun.workflowId !== workflow.id || p01Run.headBranch !== "main" || assessmentRun.headBranch !== "main" || p01Run.event !== "workflow_dispatch" || assessmentRun.event !== "workflow_dispatch" || p01Run.runAttempt !== p01RunRecord.run_attempt || assessmentRun.runAttempt !== assessmentRunRecord.run_attempt || String(p01.verdict?.evaluator?.runAttempt) !== String(p01Run.runAttempt) || String(assessment.certificate?.evaluator?.runAttempt) !== String(assessmentRun.runAttempt) || p01.verdict?.decision !== "PHASE_PASS") fail(`latest protected P01/P11 producer/attempt provenance required: ${JSON.stringify({ p01: p01.problems, assessment: assessment.problems, p01Run: { status: p01Run.status, conclusion: p01Run.conclusion, id: p01Run.id, workflowId: p01Run.workflowId, headBranch: p01Run.headBranch, event: p01Run.event, runAttempt: p01Run.runAttempt, recordAttempt: p01RunRecord.run_attempt, verdictAttempt: p01.verdict?.evaluator?.runAttempt }, assessmentRun: { id: assessmentRun.id, workflowId: assessmentRun.workflowId, headBranch: assessmentRun.headBranch, event: assessmentRun.event, runAttempt: assessmentRun.runAttempt, recordAttempt: assessmentRunRecord.run_attempt, certificateAttempt: assessment.certificate?.evaluator?.runAttempt }, decision: p01.verdict?.decision })}`);
  const sourceMaxAgeHours = req.freshness?.preMutationVerdictMaxAgeHours;
  if (!Number.isFinite(sourceMaxAgeHours) || sourceMaxAgeHours <= 0 || now - Date.parse(p01.verdict.generatedAt) > sourceMaxAgeHours * 3_600_000 || now - Date.parse(assessment.certificate.generatedAt) > sourceMaxAgeHours * 3_600_000) fail("latest P01/P11 source exceeds requirement-declared issuance freshness");
  const p01Source = await protectedCertificationSourceFile(client, policy.repository, String(p01RunRecord.id), policy.phases["pre-mutation"].verdictArtifact.name, policy.phases["pre-mutation"].verdictArtifact.file, p01.artifactId, p01.verdict);
  const assessmentSource = await protectedCertificationSourceFile(client, policy.repository, String(assessmentRunRecord.id), assessment.artifactName, "certificate.json", assessment.artifactId, assessment.certificate);
  const { integrity, ...catalog } = JSON.parse(offerBytes);
  const catalogHmac = env.AIVO_OFFER_BINDINGS_HMAC_KEY && createHmac("sha256", env.AIVO_OFFER_BINDINGS_HMAC_KEY).update(canonicalOfferJson(catalog)).digest("hex");
  const serviceKeys = {
    web: env.AIVO_CERTIFICATION_WEB_PERMIT_HMAC_KEY,
    billing: env.AIVO_CERTIFICATION_BILLING_PERMIT_HMAC_KEY,
  };
  if (!serviceKeys.web || !serviceKeys.billing || serviceKeys.web === serviceKeys.billing || Object.values(serviceKeys).includes(env.AIVO_OFFER_BINDINGS_HMAC_KEY)) fail("separate service permit signing keys are required");
  if (!catalogHmac || integrity?.hmac !== catalogHmac || catalog.schema !== "aivo.approved-enrollment-offers/v1" || catalog.candidateSha !== treeSha || catalog.repository !== policy.repository || catalog.targetEnvironment !== "production" || catalog.requirementsSha256 !== certificationDigest(requirementsBytes) || catalog.matrixSha256 !== certificationDigest(matrixBytes) || !catalog.approvedBy || !Number.isFinite(Date.parse(catalog.approvedAt)) || Date.parse(catalog.approvedAt) > now || Date.parse(catalog.expiresAt) <= now || !Number.isFinite(Date.parse(catalog.expiresAt))) fail("actual complete independently signed catalogue/subject source required");
  if (!Array.isArray(catalog.offers) || catalog.offers.length === 0 || catalog.offers.some((offer) => !Array.isArray(offer.paymentProviders) || offer.paymentProviders.some((provider) => !["stripe", "apple", "google"].includes(provider)))) fail("approved offers must bind every advertised payment provider to Stripe, Apple or Google");
  const catalogPaymentProviders = [...new Set(catalog.offers.flatMap((offer) => offer.paymentProviders))].sort();
  const snapshot = await collectSnapshot({ client, policy, phase: "post-rollout", candidateSha: treeSha, currentRun: p01Run, now });
  const preMutationIntegrity = verifyVerdictIntegrity(p01.verdict, { hmacKey: env.CANDIDATE_EVIDENCE_HMAC_KEY, requireSignature: true });
  if (!preMutationIntegrity.ok || preMutationIntegrity.signature !== "verified") fail("current signed P01 evidence is required for issuance-time re-evaluation");
  const scope = resolveScope({ policy, now });
  if (scope.problems.length || scope.mode !== "full") fail("full live candidate scope is required for issuance-time re-evaluation");
  const sourceCandidate = p01.verdict.candidate;
  const candidate = {
    sha: treeSha,
    manifest: {
      sha256: sourceCandidate?.manifest?.sha256,
      doc: {
        schemaVersion: 1,
        commit: sourceCandidate?.manifest?.commit,
        images: Object.fromEntries(Object.entries(sourceCandidate?.manifest?.images ?? {}).map(([name, digest]) => [name, { digest }])),
        opsImages: Object.fromEntries(Object.entries(sourceCandidate?.manifest?.opsImages ?? {}).map(([name, digest]) => [name, { digest }])),
      },
    },
    images: sourceCandidate?.promotedImages ?? [],
  };
  const issuanceVerification = { phase: "post-rollout", generatedAt: new Date(now).toISOString(), ...evaluateCandidate({
    policy, policySha256: certificationDigest(policyBytes), phase: "post-rollout", candidate, scope, snapshot,
    context: { preMutation: { verdict: p01.verdict, integrity: preMutationIntegrity } },
    currentRun: p01Run,
    evaluator: { mode: "issuer-read-only", repository: policy.repository, workflowRef: `${policy.repository}/${CERTIFICATION_WORKFLOW}@refs/heads/main`, workflowSha: issuer.headSha, runId: issuer.runId, runAttempt: issuer.attempt },
    now,
  }) };
  if (issuanceVerification.decision !== "ROLLOUT_VERIFIED" || issuanceVerification.summary.hold !== 0) fail(`live issuance-time candidate identity/deployment/quiescence/approval re-evaluation did not pass: ${JSON.stringify(issuanceVerification)}`);
  const sourceDocuments = {
    p01Verdict: p01.verdict,
    p01VerdictSha256: certificationDigest(canonicalJson(p01.verdict)),
    assessment: assessment.certificate,
    assessmentSha256: assessment.certificate.integrity?.sha256,
  };
  const permits = {};
  for (const service of plan.services) {
    const context = {
      certificationKey: serviceKeys[service], service, candidateSha: treeSha, manifestSha256: plan.manifestSha256, repository: policy.repository, environment: "production",
      policySha256: certificationDigest(guardBytes), readerSha256: certificationDigest(readerBytes), baselineConfigSha256: plan.baselineConfigSha256,
      catalogSha256: certificationDigest(offerBytes), requirementsSha256: certificationDigest(requirementsBytes), matrixSha256: certificationDigest(matrixBytes),
      issuerWorkflowId: issuer.workflowId, ...sourceDocuments, p01Key: env.CANDIDATE_EVIDENCE_HMAC_KEY, p01Policy: policy, p01PolicySha256: certificationDigest(policyBytes),
      p11Key: env.PRODUCTION_CERTIFICATE_HMAC_KEY, maxSourceAgeHours: sourceMaxAgeHours, now,
    };
    const body = {
      schema: CERTIFICATION_SCHEMA, authorizationClass: "CERTIFICATION_ONLY", service, candidateSha: treeSha, repository: policy.repository, environment: "production",
      ...Object.fromEntries(Object.entries(context).filter(([name]) => name.endsWith("Sha256"))),
      sourceMaxAgeHours, approvedPlanSha256: certificationDigest(planBytes), issuedAt: new Date(now).toISOString(), expiresAt: new Date(now + 300_000).toISOString(),
      issuer: { ...issuer, p01: { ...p01Source, attempt: p01Run.runAttempt }, assessment: { ...assessmentSource, attempt: assessmentRun.runAttempt } },
      workflowRun: { id: issuer.runId, attempt: issuer.attempt, path: issuer.workflowPath }, issuanceVerification, paymentProviders: catalogPaymentProviders, fixtures: fixturesByService[service],
    };
    const permit = signCertificationPermit(body, context.certificationKey);
    const permitProblems = certificationPermitProblems(permit, context);
    if (permitProblems.length) fail(`${service} permit failed current signed production P01/P11/fixture qualification: ${permitProblems.join("; ")}`);
    for (const fixture of body.fixtures) {
    const offers = catalog.offers?.filter((offer) => offer.planId === fixture.planId && offer.operations?.includes(fixture.operation)) ?? [];
    const offer = offers[0];
    if (offers.length !== 1 || !["full-offer", "learner-bound"].includes(offer.scopeMode) || canonicalJson([...fixture.sliceIds].sort()) !== canonicalJson([...(offer.sliceIds ?? [])].sort()) || (!fixture.learnerId && (offer.scopeMode !== "full-offer" || fixture.scopes.length !== 1 || DIMENSIONS.some((d) => fixture.scopes[0][d] !== offer.prelearnerScope?.[d])))) fail("fixture cannot narrow an approved full offer or invent prelearner scope");
    if (fixture.subjects.length && (fixture.subjects.some((s) => !Object.hasOwn(offer.subjectBindings ?? {}, s)) || fixture.scopes.length !== fixture.subjects.length || fixture.scopes.some((scope) => !fixture.subjects.some((s) => offer.subjectBindings[s] === scope.subject)))) fail("all selected subjects must retain actual signed bindings and entire offer");
    for (const scope of fixture.scopes) if (!qualifiedEnrollmentScope({ authority: { certificate: assessment.certificate, repository: policy.repository, targetEnvironment: "production", requirementsSha256: context.requirementsSha256, matrixSha256: context.matrixSha256, now }, requirementsBytes, matrixBytes, offer: { sliceIds: offer.sliceIds }, scope }).allowed) fail("actual canonical full-offer/scope qualification missing");
    }
    permits[service] = permit;
  }
  return { permits, issuanceVerification };
}

async function main() {
  const env = process.env;
  const read = (path) => readFileSync(path);
  const result = await issueEnrollmentCertification({
    env, client: createGitHubClient({ token: env.GITHUB_TOKEN }), treeSha: candidateTreeSha(process.cwd()),
    planBytes: read(env.CERTIFICATION_PLAN_FILE), offerBytes: read(env.CERTIFICATION_OFFER_FILE),
    policyBytes: read("scripts/ci/candidate-evidence-policy.json"), requirementsBytes: read("docs/release/production-certificate-requirements.json"), matrixBytes: read("docs/release/launch-coverage-matrix.json"),
    guardBytes: read("scripts/release/launch-enrollment-guard.mjs"), readerBytes: read("scripts/release/launch-enrollment-reader.mjs"),
  });
  mkdirSync(resolve(env.CERTIFICATION_PERMIT_OUT), { recursive: true, mode: 0o700 });
  for (const service of ["web", "billing"]) writeFileSync(resolve(env.CERTIFICATION_PERMIT_OUT, `${service}-permit.json`), `${JSON.stringify(result.permits[service], null, 2)}\n`, { mode: 0o600 });
}
if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) main().catch(() => {
  console.error("[certification-only] protected source or qualification failed; no permit published");
  process.exitCode = 1;
});
