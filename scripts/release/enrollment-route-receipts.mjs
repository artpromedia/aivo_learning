import { isDeepStrictEqual } from "node:util";
import { REQUIRED_ENROLLMENT_ROUTES } from "./protected-observation-core.mjs";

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
      report?.evidenceClass !== "deployed" ||
      !identityMatches(report) ||
      !current(report?.observedAt) ||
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
  return problems;
}
