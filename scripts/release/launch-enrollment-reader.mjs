import { createHash, createHmac, timingSafeEqual } from "node:crypto";
import { readFile, stat } from "node:fs/promises";
import { isAbsolute, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { canonicalJson } from "../ci/candidate-evidence-core.mjs";

const hash = (bytes) => createHash("sha256").update(bytes).digest("hex");
export function canonicalOfferJson(value) {
  if (value === null || typeof value !== "object") return JSON.stringify(value);
  if (Array.isArray(value))
    return `[${value.map(canonicalOfferJson).join(",")}]`;
  return `{${Object.keys(value)
    .sort()
    .map((key) => `${JSON.stringify(key)}:${canonicalOfferJson(value[key])}`)
    .join(",")}}`;
}

/** Protected server-only P11 and approved offer inputs. No request-supplied certificate or scope. */
export async function createEnrollmentReader({
  env = process.env,
  policyRoot,
  loadLearnerScope = null,
  now = Date.now,
  policySha256,
  readerSha256,
  baselineConfigSha256,
  service,
} = {}) {
  const certificationKeyEnv = service === "web"
    ? "AIVO_CERTIFICATION_WEB_PERMIT_HMAC_KEY"
    : "AIVO_CERTIFICATION_BILLING_PERMIT_HMAC_KEY";
  let cachedPermit = null;
  const required = [
    "AIVO_RELEASE_SHA",
    "AIVO_RELEASE_ENVIRONMENT",
    "AIVO_RELEASE_REPOSITORY",
    "AIVO_P11_CERTIFICATE",
    "AIVO_OFFER_BINDINGS",
    "AIVO_OFFER_BINDINGS_HMAC_KEY",
    "PRODUCTION_CERTIFICATE_HMAC_KEY",
    "AIVO_RELEASE_REQUIREMENTS",
    "AIVO_RELEASE_MATRIX",
  ];
  if (required.some((name) => !env[name]))
    throw new Error(
      "Enrollment reader requires protected release, P11 and approved offer configuration",
    );
  if (!/^[a-f0-9]{40}$/.test(env.AIVO_RELEASE_SHA))
    throw new Error("Full release SHA required");
  const maxAgeHours = Number(env.AIVO_P11_MAX_AGE_HOURS);
  if (!Number.isFinite(maxAgeHours) || maxAgeHours <= 0)
    throw new Error("Explicit P11 freshness policy required");
  if (env.AIVO_CERTIFICATION_PERMIT_FILE) {
    if (!isAbsolute(env.AIVO_CERTIFICATION_PERMIT_FILE))
      throw new Error("AIVO_CERTIFICATION_PERMIT_FILE must be absolute");
    const requiredCertification = [certificationKeyEnv, "AIVO_RELEASE_MANIFEST_SHA256", "AIVO_P01_PRE_MUTATION_VERDICT", "AIVO_P01_POLICY", "CANDIDATE_EVIDENCE_HMAC_KEY"];
    if (env.AIVO_RELEASE_ENVIRONMENT !== "production" || !["web", "billing"].includes(service) || requiredCertification.some((name) => !env[name]) || !/^[a-f0-9]{64}$/.test(env.AIVO_RELEASE_MANIFEST_SHA256) || ![policySha256, readerSha256, baselineConfigSha256].every((value) => /^[a-f0-9]{64}$/.test(value ?? "")) || Buffer.byteLength(env[certificationKeyEnv] ?? "") < 32 || [env.PRODUCTION_CERTIFICATE_HMAC_KEY, env.CANDIDATE_EVIDENCE_HMAC_KEY, env.AIVO_OFFER_BINDINGS_HMAC_KEY].includes(env[certificationKeyEnv]))
      throw new Error("Certification-only requires separate protected production issuer/current identities and keys");
  }
  if (!loadLearnerScope && env.AIVO_LEARNER_SCOPE_READER) {
    const module = await import(
      pathToFileURL(resolve(env.AIVO_LEARNER_SCOPE_READER)).href
    );
    loadLearnerScope = module.loadLearnerScope;
    if (typeof loadLearnerScope !== "function")
      throw new Error("Server-owned learner scope reader missing");
  }
  return {
    async resolveInput(db, request) {
      const [certificateBytes, requirementsBytes, matrixBytes, offerBytes] =
        await Promise.all(
          [
            env.AIVO_P11_CERTIFICATE,
            env.AIVO_RELEASE_REQUIREMENTS,
            env.AIVO_RELEASE_MATRIX,
            env.AIVO_OFFER_BINDINGS,
          ].map((path) => readFile(path)),
        );
      const certificate = JSON.parse(certificateBytes),
        signed = JSON.parse(offerBytes);
      const { integrity, ...catalog } = signed;
      const expected = createHmac("sha256", env.AIVO_OFFER_BINDINGS_HMAC_KEY)
        .update(canonicalOfferJson(catalog))
        .digest("hex");
      if (
        !/^[a-f0-9]{64}$/.test(integrity?.hmac ?? "") ||
        !timingSafeEqual(
          Buffer.from(expected, "hex"),
          Buffer.from(integrity.hmac, "hex"),
        )
      )
        throw new Error("Approved offer signature invalid");
      const time = now();
      if (
        catalog.schema !== "aivo.approved-enrollment-offers/v1" ||
        catalog.candidateSha !== env.AIVO_RELEASE_SHA ||
        catalog.repository !== env.AIVO_RELEASE_REPOSITORY ||
        catalog.targetEnvironment !== env.AIVO_RELEASE_ENVIRONMENT ||
        catalog.matrixSha256 !== hash(matrixBytes) ||
        catalog.requirementsSha256 !== hash(requirementsBytes) ||
        !catalog.approvedBy ||
        !Number.isFinite(Date.parse(catalog.approvedAt)) ||
        Date.parse(catalog.approvedAt) > time ||
        !Number.isFinite(Date.parse(catalog.expiresAt)) ||
        Date.parse(catalog.expiresAt) <= time
      )
        throw new Error(
          "Approved offer release identity, review or expiry invalid",
        );
      const offers = (catalog.offers ?? []).filter(
        (offer) =>
          offer.planId === request.planId &&
          offer.operations?.includes(request.operation),
      );
      if (
        offers.length !== 1 ||
        !["full-offer", "learner-bound"].includes(offers[0].scopeMode)
      )
        return {};
      const offer = offers[0];
      const paymentProvider = request.operation === "checkout"
        ? "stripe"
        : request.operation === "provider-assignment"
          ? request.paymentProvider
          : null;
      if (paymentProvider && (!Array.isArray(offer.paymentProviders) || !offer.paymentProviders.includes(paymentProvider)))
        return {};
      let scope =
        request.learnerId && loadLearnerScope
          ? await loadLearnerScope(db, request)
          : null;
      if (!request.learnerId && offer.scopeMode === "full-offer") {
        scope = offer.prelearnerScope ?? null;
      }
      const input = {
        authority: {
          source: env.AIVO_P11_CERTIFICATE,
          certificate,
          expectSha: env.AIVO_RELEASE_SHA,
          repository: env.AIVO_RELEASE_REPOSITORY,
          targetEnvironment: env.AIVO_RELEASE_ENVIRONMENT,
          hmacKey: env.PRODUCTION_CERTIFICATE_HMAC_KEY,
          requirementsSha256: hash(requirementsBytes),
          matrixSha256: hash(matrixBytes),
          maxAgeHours,
          now: time,
        },
        requirementsBytes,
        matrixBytes,
        offer: { sliceIds: offer.sliceIds },
        scope,
        certificationRequested: Boolean(request.certificationToken),
      };
      if (request.certificationToken && env.AIVO_CERTIFICATION_PERMIT_FILE) {
        try {
          const declaredIssuer = JSON.parse(requirementsBytes).conditions?.find((c) => c.id === "enrollment.runtime-enforcement")?.certificationProducer?.workflowId;
          const permitPath = env.AIVO_CERTIFICATION_PERMIT_FILE;
          const fileStats = await stat(permitPath);
          if (!fileStats.isFile()) throw new Error("Permit path is not a file");
          const [permitBytes, verdictBytes, policyBytes] = await Promise.all([readFile(permitPath), readFile(env.AIVO_P01_PRE_MUTATION_VERDICT), readFile(env.AIVO_P01_POLICY)]);
          const permitDigest = hash(permitBytes);
          if (!cachedPermit || cachedPermit.mtimeMs !== fileStats.mtimeMs || cachedPermit.digest !== permitDigest) {
            cachedPermit = null;
            const permit = JSON.parse(permitBytes);
            if (!permit || typeof permit !== "object" || permit.service !== service) throw new Error("Mounted permit service mismatch");
            cachedPermit = { mtimeMs: fileStats.mtimeMs, digest: permitDigest, permit };
          }
          const issuerWorkflowId = cachedPermit.permit.issuer?.workflowId;
          if (!Number.isSafeInteger(declaredIssuer) || declaredIssuer <= 0 || !Number.isSafeInteger(issuerWorkflowId) || issuerWorkflowId <= 0 || declaredIssuer !== issuerWorkflowId) return input;
          const p01Verdict = JSON.parse(verdictBytes);
          input.certification = {
            permit: cachedPermit.permit,
            context: {
              certificationKey: env[certificationKeyEnv],
              service,
              candidateSha: env.AIVO_RELEASE_SHA,
              manifestSha256: env.AIVO_RELEASE_MANIFEST_SHA256,
              repository: env.AIVO_RELEASE_REPOSITORY,
              environment: env.AIVO_RELEASE_ENVIRONMENT,
              policySha256,
              readerSha256,
              baselineConfigSha256,
              catalogSha256: hash(offerBytes),
              requirementsSha256: hash(requirementsBytes),
              matrixSha256: hash(matrixBytes),
              issuerWorkflowId,
              p01Verdict,
              p01VerdictSha256: hash(canonicalJson(p01Verdict)),
              p01Key: env.CANDIDATE_EVIDENCE_HMAC_KEY,
              p01Policy: JSON.parse(policyBytes),
              p01PolicySha256: hash(policyBytes),
              assessment: certificate,
              assessmentSha256: certificate.integrity?.sha256,
              p11Key: env.PRODUCTION_CERTIFICATE_HMAC_KEY,
              maxSourceAgeHours: JSON.parse(requirementsBytes).freshness?.preMutationVerdictMaxAgeHours,
            },
            request: { ...request, token: request.certificationToken },
          };
        } catch (error) {
          cachedPermit = null;
          if (error?.code !== "ENOENT") return input;
        }
      }
      if (!request.subjects?.length) return input;
      if (!scope || new Set(request.subjects).size !== request.subjects.length)
        return {};
      const subjects = request.subjects.map((selection) =>
        Object.hasOwn(offer.subjectBindings ?? {}, selection)
          ? offer.subjectBindings[selection]
          : null,
      );
      if (
        subjects.some(
          (subject) => typeof subject !== "string" || !subject.trim(),
        )
      )
        return {};
      return subjects.map((subject) => ({
        ...input,
        scope: { ...scope, subject },
      }));
    },
  };
}
