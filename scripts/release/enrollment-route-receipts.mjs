import { isDeepStrictEqual } from "node:util";
import { REQUIRED_ENROLLMENT_ROUTES } from "./protected-observation-core.mjs";
import { CERTIFICATION_SCHEMA, enrollmentRouteService } from "./enrollment-certification-permit.mjs";

export const ROUTE_RECEIPT_SCHEMA = "aivo.enrollment-route-receipts/v1";
export const routeReportFile = (route) => `${route}-report.json`;
const DIGEST = /^[0-9a-f]{64}$/;

export function enrollmentRouteReceiptProblems(
  rec,
  { candidate, repository, environment, now },
) {
  const doc = rec?.doc;
  const problems = [];
  const identityMatches = (value) =>
    value?.candidateSha === candidate.sha &&
    value?.manifestSha256 === candidate.manifest?.sha256 &&
    value?.repository === repository &&
    value?.environment === environment &&
    isDeepStrictEqual(value?.images, candidate.manifest?.doc?.images) &&
    isDeepStrictEqual(value?.schemaJournals, candidate.schemaJournals);
  const current = (at) =>
    Number.isFinite(Date.parse(at)) &&
    now - Date.parse(at) >= 0 &&
    now - Date.parse(at) <= 5 * 60_000;
  if (
    doc?.schema !== ROUTE_RECEIPT_SCHEMA ||
    doc?.evidenceClass !== "deployed" ||
    !identityMatches(doc) ||
    !current(doc?.observedAt)
  )
    problems.push(
      "transactional route receipt schema, deployed identity or freshness mismatch",
    );
  if (doc?.authorizationClass !== undefined && !["PUBLIC_GO", "CERTIFICATION_ONLY"].includes(doc.authorizationClass)) problems.push("unknown route authorization class");
  const controlled = doc?.authorizationClass === "CERTIFICATION_ONLY";
  if (controlled && (environment !== "production" || Object.keys(doc?.certifications ?? {}).sort().join(",") !== "billing,web")) problems.push("production controlled certification requires both service-specific permit sources");
  if (!controlled && doc?.certifications) problems.push("public GO receipt cannot borrow certification permit metadata");
  for (const service of controlled ? ["web", "billing"] : []) {
    const source = rec.certifications?.[service], permit = source?.doc, pointer = doc.certifications?.[service];
    if (permit?.schema !== CERTIFICATION_SCHEMA || permit.authorizationClass !== "CERTIFICATION_ONLY" || permit.service !== service || permit.candidateSha !== candidate.sha || permit.manifestSha256 !== candidate.manifest?.sha256 || permit.repository !== repository || permit.environment !== environment || !source?.governance?.verified || source?.provenance?.verified !== true || source.provenance?.content?.fromArtifact !== true || !DIGEST.test(source.sha256 ?? "") || !DIGEST.test(pointer?.permitSha256 ?? "") || pointer.permitSha256 !== permit.integrity?.sha256 || pointer.fileSha256 !== source.sha256 || pointer.archiveDigest !== source.provenance.content.archiveDigest || pointer.workflowRun?.id !== source.provenance.run?.id || pointer.workflowRun?.attempt !== source.provenance.run?.attempt || source.provenance.run?.workflowId !== source.governance.facts.workflowId)
      problems.push(`${service}: signed controlled service permit is not from its approved protected API run/archive`);
  }
  if (
    !Array.isArray(doc?.receipts) ||
    doc.receipts.length !== REQUIRED_ENROLLMENT_ROUTES.length ||
    doc.receipts.some(
      (receipt) =>
        !receipt || !REQUIRED_ENROLLMENT_ROUTES.includes(receipt.route),
    )
  )
    return [
      ...problems,
      "complete canonical transactional route receipt inventory unavailable",
    ];
  for (const route of REQUIRED_ENROLLMENT_ROUTES) {
    const receipts = doc.receipts.filter((receipt) => receipt.route === route);
    const service = enrollmentRouteService(route), permit = rec.certifications?.[service]?.doc;
    const file = rec.provenance?.reportFiles?.[routeReportFile(route)];
    const report = file?.doc;
    const db = (result) => result?.database;
    const provider = (result) => result?.provider;
    const measured = (state, source) =>
      state?.source === source &&
      Number.isSafeInteger(state.writeCount) &&
      state.writeCount >= 0 &&
      DIGEST.test(state.beforeSha256 ?? "") &&
      DIGEST.test(state.afterSha256 ?? "");
    const unchanged = (state) =>
      state.writeCount === 0 && state.beforeSha256 === state.afterSha256;
    if (
      receipts.length !== 1 ||
      file?.fromArtifact !== true ||
      !DIGEST.test(receipts[0]?.reportSha256 ?? "") ||
      file.sha256 !== receipts[0]?.reportSha256 ||
      report?.schema !== "aivo.enrollment-route-report/v1" ||
      report?.route !== route ||
      (route.endsWith("checkout") && report?.paymentProvider !== "stripe") ||
      (route === "provider-assignment" && ["allowed", "denied"].some((variant) => {
        const provider = report?.[variant]?.paymentProvider, path = report?.[variant]?.requestPath;
        return !["apple", "google"].includes(provider) || path !== `/api/billing/${provider}/verify`;
      })) ||
      (controlled &&
        ((route.endsWith("checkout") &&
          !permit?.paymentProviders?.includes("stripe")) ||
          (route === "provider-assignment" &&
            ["allowed", "denied"].some((variant) => !permit?.paymentProviders?.includes(report?.[variant]?.paymentProvider))))) ||
      report?.evidenceClass !== "deployed" ||
      !identityMatches(report) ||
      !current(report?.observedAt) ||
      (doc?.authorizationClass && report?.authorizationClass !== doc.authorizationClass) ||
      (controlled && (report?.certificationPermitSha256 !== permit?.integrity?.sha256 || report?.allowed?.authorizationClass !== "CERTIFICATION_ONLY" || report?.denied?.authorizationClass !== "CERTIFICATION_ONLY" || !DIGEST.test(report?.allowed?.tokenSha256 ?? "") || !DIGEST.test(report?.denied?.tokenSha256 ?? "") || report.allowed.tokenSha256 === report.denied.tokenSha256 || ![report.allowed.tokenSha256, report.denied.tokenSha256].every((token) => permit.fixtures?.some((f) => f.routeId === route && f.tokenSha256 === token)))) ||
      (!controlled && (report?.certificationPermitSha256 || report?.allowed?.authorizationClass === "CERTIFICATION_ONLY" || report?.denied?.authorizationClass === "CERTIFICATION_ONLY")) ||
      !DIGEST.test(report?.fixtureAuthorizationSha256 ?? "") ||
      !DIGEST.test(report?.mutationAuthoritySha256 ?? "") ||
      report?.allowed?.completed !== true ||
      ![200, 201, 204].includes(report?.allowed?.httpStatus) ||
      !DIGEST.test(report?.allowed?.requestSha256 ?? "") ||
      report?.denied?.httpStatus !== 409 ||
      report?.denied?.errorCode !== "UNSUPPORTED_FEATURE" ||
      !DIGEST.test(report?.denied?.requestSha256 ?? "") ||
      report?.allowed?.requestSha256 === report?.denied?.requestSha256 ||
      ![report?.allowed, report?.denied].every(
        (result) =>
          measured(db(result), "serving-database") &&
          measured(provider(result), "provider-readback"),
      ) ||
      db(report.allowed).writeCount + provider(report.allowed).writeCount ===
        0 ||
      !unchanged(db(report.denied)) ||
      !unchanged(provider(report.denied))
    )
      problems.push(
        `${route}: artifact-bound completed allowed/unsupported denied route with DB/provider readback unavailable`,
      );
  }
  if (controlled) {
    const providers = new Set(["web", "billing"].flatMap((service) => rec.certifications?.[service]?.doc?.paymentProviders ?? []));
    const reports = rec.provenance?.reportFiles ?? {};
    for (const provider of providers) {
      if (provider === "stripe") {
        if (!["web-checkout", "billing-checkout"].every((route) => reports[routeReportFile(route)]?.doc?.paymentProvider === "stripe")) problems.push("catalog Stripe provider requires both web and billing checkout denial coverage");
      } else if (["apple", "google"].includes(provider)) {
        const report = reports[routeReportFile("provider-assignment")]?.doc;
        if (!["allowed", "denied"].some((variant) => report?.[variant]?.paymentProvider === provider && report?.[variant]?.requestPath === `/api/billing/${provider}/verify`)) problems.push(`catalog ${provider} provider has no matching verification-route case`);
      } else problems.push(`catalog advertised unsupported provider ${provider}`);
    }
  }
  return problems;
}
