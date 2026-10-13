import { createHash } from "node:crypto";
import { DIMENSIONS, MATRIX_SCHEMA, MOBILE_DEVICE_RE, SLICE_STATUS } from "./launch-coverage-core.mjs";
import { OUTCOME, SCOPE_SCHEMA, STATUS, productionGoSection, resolveCertificateScope } from "./production-certificate-core.mjs";

const SHA = /^[0-9a-f]{40}$/;
const DIGEST = /^[0-9a-f]{64}$/;
const deny = (reason) => ({ allowed: false, code: "UNSUPPORTED_FEATURE", reason });

/** Server-only inputs: authority from the canonical P11 reader; offer from the approved catalogue, never the request body. */
export function authorizeQualifiedEnrollment({ authority, matrixBytes, requirementsBytes, offer, scope } = {}) {
  if (!authority || !SHA.test(authority.expectSha ?? "") || !DIGEST.test(authority.requirementsSha256 ?? "") || !DIGEST.test(authority.matrixSha256 ?? "")) return deny("release_identity_missing");
  const { certificate, now = Date.now(), maxAgeHours } = authority;
  if (!Number.isFinite(maxAgeHours) || maxAgeHours <= 0 || !Number.isFinite(now)) return deny("freshness_policy_missing");
  const generatedAt = Date.parse(certificate?.generatedAt ?? "");
  if (!Number.isFinite(generatedAt) || generatedAt > now) return deny("release_time_invalid");
  const go = productionGoSection({ ...authority, now });
  if (!go.valid || !go.provenance || ![OUTCOME.FULL_GO, OUTCOME.PARTIAL_SCOPED].includes(go.outcome)) return deny("release_not_authorized");
  if (!(typeof requirementsBytes === "string" || Buffer.isBuffer(requirementsBytes)) || createHash("sha256").update(requirementsBytes).digest("hex") !== authority.requirementsSha256) return deny("requirements_source_mismatch");
  let requirements;
  try { requirements = JSON.parse(String(requirementsBytes)); } catch { return deny("requirements_source_invalid"); }
  const releaseScope = resolveCertificateScope({ schema: SCOPE_SCHEMA, constraints: certificate.scope?.constraints }, { requirements, now });
  if (releaseScope.problems.length || releaseScope.constraints.some((constraint) => constraint.component === "model")) return deny("instructional_scope_not_authorized");
  if (!authority.repository || certificate.repository !== authority.repository || !authority.targetEnvironment || certificate.targetEnvironment !== authority.targetEnvironment) return deny("release_environment_mismatch");
  const coverage = certificate.conditions?.filter((condition) => condition.id === "coverage.launch-matrix") ?? [];
  if (coverage.length !== 1 || coverage[0].status !== STATUS.SATISFIED || coverage[0].matrix?.sha256 !== authority.matrixSha256) return deny("coverage_not_bound");
  if (!(typeof matrixBytes === "string" || Buffer.isBuffer(matrixBytes)) || createHash("sha256").update(matrixBytes).digest("hex") !== authority.matrixSha256) return deny("matrix_source_mismatch");
  let matrix;
  try { matrix = JSON.parse(String(matrixBytes)); } catch { return deny("matrix_source_invalid"); }
  if (matrix?.schema !== MATRIX_SCHEMA || !Array.isArray(matrix.slices)) return deny("matrix_source_invalid");
  if (!Array.isArray(offer?.sliceIds) || !offer.sliceIds.length || new Set(offer.sliceIds).size !== offer.sliceIds.length) return deny("approved_offer_scope_missing");
  if (!scope || DIMENSIONS.some((key) => typeof scope[key] !== "string" || !scope[key].trim())) return deny("learner_scope_incomplete");
  if (!Array.isArray(coverage[0].slices) || !Array.isArray(certificate.scope?.supportedScope)) return deny("coverage_not_bound");
  const supported = new Set(certificate.scope?.supportedScope ?? []);
  const offered = [];
  for (const id of offer.sliceIds) {
    const matches = matrix?.slices?.filter((slice) => slice.id === id) ?? [];
    const evaluated = coverage[0].slices.filter((slice) => slice.id === id);
    if (matches.length !== 1 || evaluated.length !== 1 || evaluated[0].status !== SLICE_STATUS.QUALIFIED || !supported.has(id)) return deny("offer_contains_unqualified_slice");
    if (releaseScope.constraints.some((constraint) => constraint.component === "mobile") && matches[0].dimensions?.device?.some((device) => MOBILE_DEVICE_RE.test(device))) return deny("offer_contains_scoped_out_device");
    offered.push(matches[0]);
  }
  if (!offered.some((slice) => DIMENSIONS.every((key) => Array.isArray(slice.dimensions?.[key]) && slice.dimensions[key].includes(scope[key])))) return deny("learner_outside_approved_scope");
  return {
    allowed: true,
    authorization: Object.freeze({ candidateSha: authority.expectSha, certificateSha256: certificate.integrity.sha256, matrixSha256: authority.matrixSha256, sliceIds: Object.freeze([...offer.sliceIds]) }),
  };
}

/** Place provider creation / enrollment persistence in this callback, after existing tenant/learner/consent authorization. */
export async function withQualifiedEnrollment(input, commit) {
  const decision = authorizeQualifiedEnrollment(input);
  if (!decision.allowed) return decision;
  return { ...decision, result: await commit(decision.authorization) };
}
