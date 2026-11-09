import { createHash, createHmac, timingSafeEqual } from "node:crypto";
import {
  canonicalJson,
  checkVerdictExpectations,
  verifyVerdictIntegrity,
} from "../ci/candidate-evidence-core.mjs";
import {
  OUTCOME,
  STATUS,
  verifyCertificateIntegrity,
} from "./production-certificate-core.mjs";
import { DIMENSIONS } from "./launch-coverage-core.mjs";

export const CERTIFICATION_SCHEMA = "aivo.enrollment-certification-permit/v1";
export const CERTIFICATION_WORKFLOW = ".github/workflows/enrollment-certification-permit.yml";
const SHA = /^[a-f0-9]{40}$/;
const DIGEST = /^[a-f0-9]{64}$/;
const RUN = /^[1-9]\d*$/;
const MAX_AGE_MS = 5 * 60_000;
const OPERATIONS = new Set(["checkout", "free", "subjects", "provider-assignment", "sponsored-seat"]);
const ROUTE_OPERATION = Object.freeze({ "web-checkout": "checkout", "billing-checkout": "checkout", "free-enrollment": "free", "subject-enrollment": "subjects", "provider-assignment": "provider-assignment", "sponsored-seat": "sponsored-seat" });
export const enrollmentRouteService = (route) => ["web-checkout", "subject-enrollment"].includes(route) ? "web" : Object.hasOwn(ROUTE_OPERATION, route) ? "billing" : null;
export const certificationDigest = (bytes) => createHash("sha256").update(bytes).digest("hex");

export function signCertificationPermit(body, key) {
  if (typeof key !== "string" || Buffer.byteLength(key) < 32) throw new Error("dedicated certification signing key missing");
  const bytes = canonicalJson(body);
  return {
    ...body,
    integrity: {
      sha256: certificationDigest(bytes),
      hmac: createHmac("sha256", key).update(`AIVO-CERTIFICATION-ONLY/v1\n${bytes}`).digest("hex"),
    },
  };
}

/** All identity/qualification inputs are server-owned; no HTTP request may supply them. */
export function certificationPermitProblems(permit, context) {
  const problems = [];
  const { integrity, ...body } = permit ?? {};
  const key = context?.certificationKey;
  if (typeof key !== "string" || Buffer.byteLength(key) < 32) return ["dedicated certification signing key missing"];
  if ([context?.p01Key, context?.p11Key].some((other) => other && Buffer.from(other).equals(Buffer.from(key)))) return ["certification cannot share P01/P11 signing authority"];
  const bytes = canonicalJson(body),
    signature = createHmac("sha256", key).update(`AIVO-CERTIFICATION-ONLY/v1\n${bytes}`).digest("hex");
  if (!DIGEST.test(integrity?.sha256 ?? "") || integrity.sha256 !== certificationDigest(bytes)) problems.push("permit content changed");
  const suppliedSignature = DIGEST.test(integrity?.hmac ?? "") ? integrity.hmac : null;
  if (!suppliedSignature || !timingSafeEqual(Buffer.from(suppliedSignature, "hex"), Buffer.from(signature, "hex"))) problems.push("separate certification signature invalid");
  const now = context?.now ?? Date.now(), start = Date.parse(body.issuedAt ?? ""), expiry = Date.parse(body.expiresAt ?? "");
  if (!Number.isFinite(start) || !Number.isFinite(expiry) || start > now || expiry <= now || expiry - start <= 0 || expiry - start > MAX_AGE_MS) problems.push("certification window expired, future or too long");
  if (body.schema !== CERTIFICATION_SCHEMA || body.authorizationClass !== "CERTIFICATION_ONLY" || !["web", "billing"].includes(body.service) || body.service !== context?.service || body.environment !== "production" || context?.environment !== "production" || body.candidateSha !== context?.candidateSha || !SHA.test(body.candidateSha ?? "") || body.repository !== context?.repository || !body.repository) problems.push("production service/candidate/issuer identity mismatch");
  const issuance = body.issuanceVerification;
  if (issuance?.phase !== "post-rollout" || issuance?.decision !== "ROLLOUT_VERIFIED" || issuance?.candidate?.sha !== body.candidateSha || issuance?.policy?.sha256 !== body.p01PolicySha256 || issuance?.scope?.mode !== "full" || issuance?.summary?.hold !== 0 || issuance?.generatedAt !== body.issuedAt) problems.push("canonical live issuance-time identity/deployment/quiescence/approval verification missing");
  for (const [name, expected] of Object.entries({ manifestSha256: context?.manifestSha256, policySha256: context?.policySha256, readerSha256: context?.readerSha256, baselineConfigSha256: context?.baselineConfigSha256, catalogSha256: context?.catalogSha256, requirementsSha256: context?.requirementsSha256, matrixSha256: context?.matrixSha256, p01VerdictSha256: context?.p01VerdictSha256, assessmentSha256: context?.assessmentSha256 })) {
    if (!DIGEST.test(body[name] ?? "") || !DIGEST.test(expected ?? "") || body[name] !== expected) problems.push(`${name} is not the actual current approved source`);
  }
  if (!Number.isSafeInteger(body.issuer?.workflowId) || body.issuer.workflowId <= 0 || !Number.isSafeInteger(context?.issuerWorkflowId) || body.issuer.workflowId !== context.issuerWorkflowId || !RUN.test(String(body.issuer?.runId ?? "")) || body.issuer?.attempt !== 1 || body.issuer.workflowPath !== CERTIFICATION_WORKFLOW || body.issuer.headBranch !== "main" || body.issuer.approvedPlanSha256 !== body.approvedPlanSha256 || !SHA.test(body.issuer.headSha ?? "") || !Array.isArray(body.issuer.reviewers) || !body.issuer.reviewers.length || body.issuer.reviewers.includes(body.issuer.actor)) problems.push("independently reviewed protected producer/run identity missing");
  if (!DIGEST.test(body.approvedPlanSha256 ?? "") || !Array.isArray(body.fixtures) || !body.fixtures.length || new Set(body.fixtures.map((f) => f?.tokenSha256)).size !== body.fixtures.length || body.fixtures.some((f) => !f || [f.actorId, f.actorTenantId, f.tenantId, f.planId].some((v) => typeof v !== "string" || !v.trim()) || !(f.learnerId === null || typeof f.learnerId === "string" && f.learnerId.length) || !OPERATIONS.has(f.operation) || ROUTE_OPERATION[f.routeId] !== f.operation || enrollmentRouteService(f.routeId) !== body.service || !DIGEST.test(f.tokenSha256 ?? "") || !Array.isArray(f.subjects) || new Set(f.subjects).size !== f.subjects.length || !Array.isArray(f.sliceIds) || !f.sliceIds.length || new Set(f.sliceIds).size !== f.sliceIds.length || [...f.subjects, ...f.sliceIds].some((v) => typeof v !== "string" || !v.trim()) || !Array.isArray(f.scopes) || !f.scopes.length || f.scopes.some((scope) => DIMENSIONS.some((dimension) => typeof scope?.[dimension] !== "string" || !scope[dimension].trim())))) problems.push("complete explicit one-use approved actor/tenant/learner/route/operation/token/full-offer scope missing");
  const maxSourceAgeHours = context?.maxSourceAgeHours;
  if (!Number.isFinite(maxSourceAgeHours) || maxSourceAgeHours <= 0 || body.sourceMaxAgeHours !== maxSourceAgeHours) problems.push("source freshness policy is not the current requirements policy");
  const sourceMaxAgeMs = Number.isFinite(body.sourceMaxAgeHours) && body.sourceMaxAgeHours > 0 ? body.sourceMaxAgeHours * 3_600_000 : 0;
  const p01 = context?.p01Verdict;
  const p01Integrity = verifyVerdictIntegrity(p01, { hmacKey: context?.p01Key });
  const p01Age = start - Date.parse(p01?.generatedAt ?? "");
  if (!p01Integrity.ok || p01Integrity.signature !== "verified" || !Number.isFinite(p01Age) || p01Age < 0 || p01Age > sourceMaxAgeMs || p01?.decision !== "PHASE_PASS" || !p01 || certificationDigest(canonicalJson(p01)) !== body.p01VerdictSha256 || p01?.candidate?.manifest?.sha256 !== body.manifestSha256 || checkVerdictExpectations(p01, { expectSha: body.candidateSha, expectPhase: "pre-mutation", expectEnvironment: "production", policy: context?.p01Policy, policySha256: context?.p01PolicySha256, maxAgeHours: body.sourceMaxAgeHours, now: start }).length) problems.push("current signed P01 production PHASE_PASS is required, not a GO substitute");
  const assessment = context?.assessment;
  const integrityCheck = verifyCertificateIntegrity(assessment, { hmacKey: context?.p11Key, requireSignature: true });
  const coverage = Array.isArray(assessment?.conditions) ? assessment.conditions.filter((c) => c?.id === "coverage.launch-matrix") : [];
  const assessmentAge = start - Date.parse(assessment?.generatedAt ?? "");
  const offerSliceIds = [...new Set((Array.isArray(body.fixtures) ? body.fixtures : []).flatMap((f) => Array.isArray(f?.sliceIds) ? f.sliceIds : []))];
  if (!integrityCheck.ok || integrityCheck.signature !== "verified" || assessment?.outcome !== OUTCOME.HOLD && assessment?.outcome !== OUTCOME.BLOCKED_REAL_ENV || !Number.isFinite(assessmentAge) || assessmentAge < 0 || assessmentAge > sourceMaxAgeMs || assessment?.candidate?.sha !== body.candidateSha || assessment?.candidate?.manifest?.sha256 !== body.manifestSha256 || assessment?.repository !== body.repository || assessment?.targetEnvironment !== "production" || assessment?.requirements?.sha256 !== body.requirementsSha256 || assessment?.integrity?.sha256 !== body.assessmentSha256 || coverage.length !== 1 || coverage[0]?.status !== STATUS.SATISFIED || coverage[0]?.matrix?.sha256 !== body.matrixSha256 || !Array.isArray(coverage[0]?.slices) || !coverage[0].slices.length || !offerSliceIds.length || !Array.isArray(assessment?.scope?.supportedScope) || offerSliceIds.some((id) => coverage[0]?.slices?.filter((s) => s.id === id && s.status === "qualified").length !== 1 || !assessment.scope.supportedScope.includes(id))) problems.push("real signed current P11 HOLD assessment with independently satisfied full coverage required (never interim GO)");
  return problems;
}

/** Gate a single actual authenticated product request; the caller reserves the nonce atomically before any effect. */
export function certificationFixture(permit, request, scope, offer) {
  if (!request?.actorId || !request?.actorTenantId || !request?.tenantId || !request?.planId || !OPERATIONS.has(request.operation) || ROUTE_OPERATION[request.routeId] !== request.operation || typeof request?.token !== "string" || !/^[A-Za-z0-9_-]{32,128}$/.test(request.token)) return null;
  const tokenSha256 = certificationDigest(request.token);
  const matches = permit.fixtures.filter((f) => f.actorId === request.actorId && f.actorTenantId === request.actorTenantId && f.tenantId === request.tenantId && f.learnerId === request.learnerId && f.planId === request.planId && f.operation === request.operation && f.routeId === request.routeId && f.tokenSha256 === tokenSha256 && canonicalJson([...f.subjects].sort()) === canonicalJson([...(request.subjects ?? [])].sort()) && canonicalJson([...f.sliceIds].sort()) === canonicalJson([...(offer?.sliceIds ?? [])].sort()) && f.scopes.some((approved) => DIMENSIONS.every((dimension) => approved[dimension] === scope?.[dimension])));
  return matches.length === 1 ? { tokenSha256, permitSha256: permit.integrity.sha256, candidateSha: permit.candidateSha, repository: permit.repository, expiresAt: permit.expiresAt, actorId: request.actorId, actorTenantId: request.actorTenantId, tenantId: request.tenantId, learnerId: request.learnerId, routeId: request.routeId } : null;
}
