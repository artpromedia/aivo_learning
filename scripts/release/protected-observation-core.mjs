import { isDeepStrictEqual } from "node:util";

const SHA = /^[0-9a-f]{40}$/;
const DIGEST = /^[0-9a-f]{64}$/;

export function canonicalEnrollmentDeployments(registry) {
  return (registry?.components ?? [])
    .filter((component) =>
      ["apps/web", "services/billing-svc"].includes(component.source),
    )
    .map((component) => ({
      name: component.k8sDeployment,
      service: component.source === "apps/web" ? "web" : "billing",
      imageKey: component.name,
      port: component.port,
    }));
}
export const REQUIRED_ENROLLMENT_ROUTES = Object.freeze([
  "web-checkout",
  "billing-checkout",
  "free-enrollment",
  "subject-enrollment",
  "provider-assignment",
  "sponsored-seat",
]);

export function protectedObservationProblems(
  doc,
  { kind, candidate, now = Date.now() },
) {
  const problems = [];
  if (
    doc?.schema !== "aivo.protected-launch-observation/v1" ||
    doc.kind !== kind
  )
    problems.push("protected observation schema/kind mismatch");
  if (
    !SHA.test(doc?.candidateSha ?? "") ||
    doc.candidateSha !== candidate.sha ||
    doc.manifestSha256 !== candidate.manifest?.sha256 ||
    !DIGEST.test(doc.manifestSha256 ?? "")
  )
    problems.push("candidate/manifest mismatch");
  if (
    !isDeepStrictEqual(doc?.images, candidate.manifest?.doc?.images) ||
    !isDeepStrictEqual(doc?.schemaJournals, candidate.schemaJournals)
  )
    problems.push("image/schema identity mismatch");
  const payload = doc?.payload;
  if (
    kind === "auth-traceability" &&
    Array.isArray(payload?.rows) &&
    payload.rows.some(
      (row) =>
        !row ||
        !Array.isArray(row.records) ||
        row.records.some((record) => !record),
    )
  )
    return [...problems, "malformed auth traceability rows"];
  if (kind === "auth-traceability") {
    if (
      payload?.schema !== "aivo.auth-traceability/v1" ||
      payload.verdict !== "pass" ||
      payload.blocked !== 0 ||
      !Array.isArray(payload.rows) ||
      !payload.rows.length ||
      payload.rows.some(
        (row) =>
          row.launchStatus !== "SATISFIED" ||
          !row.records?.length ||
          row.records.some(
            (record) =>
              record.status !== "verified" ||
              record.execution?.candidateSha !== candidate.sha ||
              record.execution?.checkoutSha !== candidate.sha,
          ),
      )
    )
      problems.push(
        "canonical host/auth traceability is incomplete or not executed for this candidate",
      );
  } else if (kind === "focus-certification") {
    if (
      payload?.validator !== "scripts/focus/check-certification-evidence.mjs" ||
      payload.exitCode !== 0 ||
      payload.args?.sha !== candidate.sha ||
      payload.args?.manifestSha256 !== candidate.manifest?.sha256 ||
      !DIGEST.test(payload.evidenceSha256 ?? "")
    )
      problems.push(
        "Focus physical verifier did not pass with BOTH frozen identities",
      );
  } else if (kind === "enrollment-runtime") {
    const workers = payload?.workers;
    const inventory = payload?.inventory;
    const expectedInventory = candidate.enrollmentDeployments;
    if (
      !Array.isArray(expectedInventory) ||
      !expectedInventory.length ||
      !["web", "billing"].every((service) =>
        expectedInventory.some((deployment) => deployment.service === service),
      ) ||
      !Array.isArray(inventory) ||
      inventory.length !== expectedInventory.length ||
      expectedInventory.some(
        (expected) =>
          inventory.filter(
            (deployment) =>
              deployment?.name === expected.name &&
              deployment?.service === expected.service &&
              deployment?.imageKey === expected.imageKey,
          ).length !== 1,
      )
    )
      problems.push(
        "serving inventory differs from the frozen component registry",
      );
    if (
      !Array.isArray(workers) ||
      workers.some((worker) => !worker || typeof worker !== "object") ||
      !Array.isArray(inventory) ||
      inventory.some(
        (deployment) => !deployment || typeof deployment !== "object",
      ) ||
      !Array.isArray(payload?.routeExecutions) ||
      payload.routeExecutions.some(
        (route) => !route || typeof route !== "object",
      )
    )
      return [...problems, "malformed runtime inventory, workers or routes"];
    if (
      !Array.isArray(inventory) ||
      !inventory.length ||
      !["web", "billing"].every((service) =>
        inventory.some((deployment) => deployment.service === service),
      ) ||
      inventory.some(
        (deployment) =>
          !Number.isInteger(deployment.replicas) ||
          deployment.replicas <= 0 ||
          !Array.isArray(deployment.podUids) ||
          deployment.podUids.length !== deployment.replicas ||
          !Array.isArray(workers) ||
          workers.filter(
            (worker) =>
              worker.deployment === deployment.name &&
              worker.service === deployment.service,
          ).length !== deployment.replicas ||
          deployment.podUids.some(
            (uid) =>
              workers.filter(
                (worker) =>
                  worker.deployment === deployment.name &&
                  worker.podUid === uid,
              ).length !== 1,
          ),
      )
    )
      problems.push(
        "serving inventory is incomplete or has unobserved workers",
      );
    if (
      !Array.isArray(workers) ||
      !workers.length ||
      new Set(workers.map((w) => w.podUid)).size !== workers.length ||
      !["web", "billing"].every((service) =>
        workers.some((w) => w.service === service),
      )
    )
      problems.push("all web and billing serving workers must be observed");
    for (const worker of workers ?? []) {
      const snapshot = worker.snapshot;
      const image = candidate.manifest?.doc?.images?.[worker.imageKey];
      if (
        !DIGEST.test(candidate.enrollmentPolicy?.policySha256 ?? "") ||
        !DIGEST.test(candidate.enrollmentPolicy?.readerSha256 ?? "") ||
        snapshot?.policySha256 !== candidate.enrollmentPolicy.policySha256 ||
        snapshot?.readerSha256 !== candidate.enrollmentPolicy.readerSha256
      )
        problems.push(
          "installed policy/reader differs from the frozen candidate's canonical source",
        );
      if (
        !worker.podUid ||
        worker.ready !== true ||
        typeof worker.imageId !== "string" ||
        !worker.imageId.endsWith(image?.digest ?? "!missing!") ||
        snapshot?.state !== "ACTIVE" ||
        snapshot.candidateSha !== candidate.sha ||
        !snapshot.workerId ||
        !DIGEST.test(snapshot.policySha256 ?? "") ||
        !DIGEST.test(snapshot.readerSha256 ?? "") ||
        !DIGEST.test(snapshot.configSha256 ?? "") ||
        snapshot.currentConfigSha256 !== snapshot.configSha256 ||
        snapshot.repository !== doc.repository ||
        snapshot.environment !== doc.environment ||
        !Number.isFinite(Date.parse(snapshot.observedAt)) ||
        now - Date.parse(snapshot.observedAt) > 5 * 60_000 ||
        Date.parse(snapshot.observedAt) > now
      )
        problems.push(
          "LEGACY, stale, identity-mismatched or unprotected serving worker",
        );
    }
    const routes = payload?.routeExecutions;
    for (const route of REQUIRED_ENROLLMENT_ROUTES) {
      const results = routes?.filter((r) => r.route === route) ?? [];
      if (
        results.length !== 1 ||
        results[0].candidateSha !== candidate.sha ||
        results[0].allowedInScope !== true ||
        results[0].deniedOutOfScope !== true ||
        results[0].noProviderOrDurableWritesOnDenial !== true ||
        !DIGEST.test(results[0].reportSha256 ?? "") ||
        !results[0].producerRunId
      )
        problems.push(
          `${route}: actual allowed/denied transactional route execution unavailable`,
        );
    }
  } else problems.push("unknown protected observation kind");
  return problems;
}
