import { createHmac } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { canonicalJson, checkVerdictRunProvenance } from "../ci/candidate-evidence-core.mjs";
import { createGitHubClient, fetchRunVerdict } from "../ci/candidate-evidence-github.mjs";
import { candidateTreeSha, fetchCertificateRun, fetchRunArtifactFiles } from "./production-certificate.mjs";
import { checkCertificateRunProvenance } from "./production-certificate-core.mjs";
import { canonicalOfferJson } from "./launch-enrollment-reader.mjs";
import { qualifiedEnrollmentScope } from "./launch-enrollment-guard.mjs";
import { DIMENSIONS } from "./launch-coverage-core.mjs";
import { CERTIFICATION_SCHEMA, CERTIFICATION_WORKFLOW, certificationDigest, certificationPermitProblems, signCertificationPermit } from "./enrollment-certification-permit.mjs";

const fail = (reason) => { throw new Error(reason); };
const DIGEST = /^[a-f0-9]{64}$/;
const RUN = /^[1-9]\d*$/;
export const CERTIFICATION_ENVIRONMENT = "enrollment-certification-production";

export async function readCertificationGovernance(client, { repository, runId, workflowId, candidateSha, service, approvedPlanSha256, attempt, issuing = false }) {
  if (!RUN.test(String(runId)) || !Number.isSafeInteger(workflowId) || workflowId <= 0 || attempt !== 1 || !DIGEST.test(approvedPlanSha256 ?? "")) fail("registered numeric producer and fresh independently approved exact plan/run (not a rerun) required");
  const base = `/repos/${repository}`;
  const [run, environment, branch, reviews] = await Promise.all([
    client.getJson(`${base}/actions/runs/${runId}`),
    client.getJson(`${base}/environments/${CERTIFICATION_ENVIRONMENT}`),
    client.getJson(`${base}/branches/main`),
    client.getJson(`${base}/actions/runs/${runId}/approvals`),
  ]);
  if (!["web", "billing"].includes(service) || run.id !== Number(runId) || run.repository?.full_name !== repository || run.head_repository?.full_name !== repository || run.path !== CERTIFICATION_WORKFLOW || run.workflow_id !== workflowId || run.head_branch !== "main" || run.event !== "workflow_dispatch" || run.run_attempt !== attempt || run.display_title !== `Enrollment certification production ${service} candidate ${candidateSha}` || !/^[a-f0-9]{40}$/.test(run.head_sha ?? "") || (issuing ? run.status !== "in_progress" : run.status !== "completed" || run.conclusion !== "success")) fail("actual protected current producer run identity mismatch");
  const rule = environment.protection_rules?.find((r) => r.type === "required_reviewers");
  if (branch.protected !== true || !rule?.reviewers?.length || rule.prevent_self_review !== true || environment.name !== CERTIFICATION_ENVIRONMENT || !(environment.deployment_branch_policy?.protected_branches || environment.deployment_branch_policy?.custom_branch_policies)) fail("actual independent protected environment/main controls missing");
  if (!Array.isArray(reviews) || reviews.length >= 100) fail("complete environment review history required");
  const actor = run.triggering_actor?.login ?? run.actor?.login;
  const approved = reviews.filter((r) => r.state === "approved" && r.user?.type === "User" && r.user.login !== actor && r.comment?.trim() === `CERTIFICATION_ONLY ${approvedPlanSha256}` && r.environments?.some((e) => e.id === environment.id && e.name === CERTIFICATION_ENVIRONMENT));
  if (!actor || !approved.length || reviews.some((r) => r.state === "rejected" && r.environments?.some((e) => e.id === environment.id))) fail("actual independent approval for this fresh production issuer run required");
  return { runId: String(runId), workflowId, attempt, workflowPath: CERTIFICATION_WORKFLOW, headBranch: "main", headSha: run.head_sha, actor, reviewers: [...new Set(approved.map((r) => r.user.login))], environmentId: environment.id, approvedPlanSha256 };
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
  if (env.GITHUB_ACTIONS !== "true" || env.GITHUB_REF !== "refs/heads/main" || env.GITHUB_REPOSITORY !== policy.repository || treeSha !== env.CANDIDATE_SHA || plan.schema !== "aivo.enrollment-certification-plan/v1" || !["web", "billing"].includes(plan.service) || plan.service !== env.TARGET_SERVICE || plan.environment !== "production" || plan.candidateSha !== treeSha || plan.repository !== policy.repository || req.targetEnvironment !== "production" || certificationDigest(planBytes) !== env.AIVO_CERTIFICATION_FIXTURE_PLAN_SHA256 || !DIGEST.test(plan.manifestSha256 ?? "") || !DIGEST.test(plan.baselineConfigSha256 ?? "") || !RUN.test(String(plan.p01RunId)) || !RUN.test(String(plan.assessmentRunId)) || declared?.workflowPath !== CERTIFICATION_WORKFLOW) fail("approved exact production service/fixture plan/candidate/protected source required");
  for (const [field, expected] of Object.entries({ catalogSha256: certificationDigest(offerBytes), requirementsSha256: certificationDigest(requirementsBytes), matrixSha256: certificationDigest(matrixBytes), policySha256: certificationDigest(guardBytes), readerSha256: certificationDigest(readerBytes) })) if (plan[field] !== expected) fail("independent approved fixture plan does not pin all actual current source bytes");
  const issuer = await readCertificationGovernance(client, { repository: policy.repository, runId: env.GITHUB_RUN_ID, attempt: Number(env.GITHUB_RUN_ATTEMPT), workflowId: declared.workflowId, candidateSha: treeSha, service: plan.service, approvedPlanSha256: certificationDigest(planBytes), issuing: true });
  const p01Run = await fetchRunVerdict({ client, policy, runId: plan.p01RunId, phase: "pre-mutation" });
  const p01 = checkVerdictRunProvenance({ policy, phase: "pre-mutation", run: p01Run });
  const assessmentRun = await fetchCertificateRun({ client, repository: policy.repository, runId: plan.assessmentRunId });
  const assessment = checkCertificateRunProvenance({ repository: policy.repository, run: assessmentRun });
  if (!p01.ok || !assessment.ok || p01Run.status === "completed" && p01Run.conclusion !== "success" || String(p01.verdict?.evaluator?.runAttempt) !== String(p01Run.runAttempt) || String(assessment.certificate?.evaluator?.runAttempt) !== String(assessmentRun.runAttempt)) fail("actual latest protected P01/P11 producer/attempt provenance required");
  if (plan.p01VerdictSha256 !== certificationDigest(canonicalJson(p01.verdict)) || plan.assessmentSha256 !== assessment.certificate.integrity?.sha256) fail("independent fixture approval must pin the actual current signed P01/P11 documents");
  const p01Source = await protectedCertificationSourceFile(client, policy.repository, plan.p01RunId, policy.phases["pre-mutation"].verdictArtifact.name, policy.phases["pre-mutation"].verdictArtifact.file, p01.artifactId, p01.verdict);
  const assessmentSource = await protectedCertificationSourceFile(client, policy.repository, plan.assessmentRunId, assessment.artifactName, "certificate.json", assessment.artifactId, assessment.certificate);
  const { integrity, ...catalog } = JSON.parse(offerBytes);
  const catalogHmac = env.AIVO_OFFER_BINDINGS_HMAC_KEY && createHmac("sha256", env.AIVO_OFFER_BINDINGS_HMAC_KEY).update(canonicalOfferJson(catalog)).digest("hex");
  if (!catalogHmac || integrity?.hmac !== catalogHmac || catalog.schema !== "aivo.approved-enrollment-offers/v1" || catalog.candidateSha !== treeSha || catalog.repository !== policy.repository || catalog.targetEnvironment !== "production" || catalog.requirementsSha256 !== certificationDigest(requirementsBytes) || catalog.matrixSha256 !== certificationDigest(matrixBytes) || !catalog.approvedBy || !Number.isFinite(Date.parse(catalog.approvedAt)) || Date.parse(catalog.approvedAt) > now || Date.parse(catalog.expiresAt) <= now || !Number.isFinite(Date.parse(catalog.expiresAt)) || env.AIVO_CERTIFICATION_PERMIT_HMAC_KEY === env.AIVO_OFFER_BINDINGS_HMAC_KEY) fail("actual complete independently signed catalogue/subject source required");
  const context = {
    certificationKey: env.AIVO_CERTIFICATION_PERMIT_HMAC_KEY,
    service: plan.service,
    candidateSha: treeSha, manifestSha256: plan.manifestSha256, repository: policy.repository, environment: "production",
    policySha256: certificationDigest(guardBytes), readerSha256: certificationDigest(readerBytes), baselineConfigSha256: plan.baselineConfigSha256,
    catalogSha256: certificationDigest(offerBytes), requirementsSha256: certificationDigest(requirementsBytes), matrixSha256: certificationDigest(matrixBytes),
    issuerWorkflowId: declared.workflowId, p01Verdict: p01.verdict, p01VerdictSha256: certificationDigest(canonicalJson(p01.verdict)),
    p01Key: env.CANDIDATE_EVIDENCE_HMAC_KEY, p01Policy: policy, p01PolicySha256: certificationDigest(policyBytes),
    assessment: assessment.certificate, assessmentSha256: assessment.certificate.integrity?.sha256, p11Key: env.PRODUCTION_CERTIFICATE_HMAC_KEY, now,
  };
  const body = {
    schema: CERTIFICATION_SCHEMA, authorizationClass: "CERTIFICATION_ONLY", service: plan.service, candidateSha: treeSha, repository: policy.repository, environment: "production",
    ...Object.fromEntries(Object.entries(context).filter(([name]) => name.endsWith("Sha256"))),
    approvedPlanSha256: certificationDigest(planBytes), issuedAt: new Date(now).toISOString(), expiresAt: new Date(now + 300_000).toISOString(),
    issuer: { ...issuer, p01: { ...p01Source, attempt: p01Run.runAttempt }, assessment: { ...assessmentSource, attempt: assessmentRun.runAttempt } },
    workflowRun: { id: issuer.runId, attempt: issuer.attempt, path: issuer.workflowPath }, fixtures: plan.fixtures,
  };
  const permit = signCertificationPermit(body, context.certificationKey);
  if (certificationPermitProblems(permit, context).length) fail("current signed production P01/P11/fixture identity qualification failed");
  for (const fixture of body.fixtures) {
    const offers = catalog.offers?.filter((offer) => offer.planId === fixture.planId && offer.operations?.includes(fixture.operation)) ?? [];
    const offer = offers[0];
    if (offers.length !== 1 || !["full-offer", "learner-bound"].includes(offer.scopeMode) || canonicalJson([...fixture.sliceIds].sort()) !== canonicalJson([...(offer.sliceIds ?? [])].sort()) || (!fixture.learnerId && (offer.scopeMode !== "full-offer" || fixture.scopes.length !== 1 || DIMENSIONS.some((d) => fixture.scopes[0][d] !== offer.prelearnerScope?.[d])))) fail("fixture cannot narrow an approved full offer or invent prelearner scope");
    if (fixture.subjects.length && (fixture.subjects.some((s) => !Object.hasOwn(offer.subjectBindings ?? {}, s)) || fixture.scopes.length !== fixture.subjects.length || fixture.scopes.some((scope) => !fixture.subjects.some((s) => offer.subjectBindings[s] === scope.subject)))) fail("all selected subjects must retain actual signed bindings and entire offer");
    for (const scope of fixture.scopes) if (!qualifiedEnrollmentScope({ authority: { certificate: assessment.certificate, repository: policy.repository, targetEnvironment: "production", requirementsSha256: context.requirementsSha256, matrixSha256: context.matrixSha256, now }, requirementsBytes, matrixBytes, offer: { sliceIds: offer.sliceIds }, scope }).allowed) fail("actual canonical full-offer/scope qualification missing");
  }
  return permit;
}

async function main() {
  const env = process.env;
  const read = (path) => readFileSync(path);
  const permit = await issueEnrollmentCertification({
    env, client: createGitHubClient({ token: env.GITHUB_TOKEN }), treeSha: candidateTreeSha(process.cwd()),
    planBytes: read(env.CERTIFICATION_PLAN_FILE), offerBytes: read(env.CERTIFICATION_OFFER_FILE),
    policyBytes: read("scripts/ci/candidate-evidence-policy.json"), requirementsBytes: read("docs/release/production-certificate-requirements.json"), matrixBytes: read("docs/release/launch-coverage-matrix.json"),
    guardBytes: read("scripts/release/launch-enrollment-guard.mjs"), readerBytes: read("scripts/release/launch-enrollment-reader.mjs"),
  });
  writeFileSync(env.CERTIFICATION_PERMIT_OUT, `${JSON.stringify(permit, null, 2)}\n`, { mode: 0o600 });
}
if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) main().catch(() => {
  console.error("[certification-only] protected source or qualification failed; no permit published");
  process.exitCode = 1;
});
