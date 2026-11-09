import { assertServiceProductionEnv } from "@aivo/security";
import { buildApp } from "./server.js";
import {
  GovernanceConfigError,
  resolveGovernanceSubscribers,
} from "./orchestrator/subscribers.js";

export { buildApp } from "./server.js";
export * from "./services/export-builder.js";
export * from "./services/deletion-workflow.js";
export * from "./services/dpa-store.js";
export * from "./services/retention-policy.js";

const PORT = parseInt(process.env.PORT || process.env.DATA_GOVERNANCE_PORT || "3070", 10);

const isMain = (() => {
  try {
    return process.argv[1] && import.meta.url === new URL(`file://${process.argv[1]}`).href;
  } catch {
    return false;
  }
})();

if (isMain) {
  // Fail-closed env preflight: throws (and the pod crash-loops visibly) in
  // production/staging on missing/placeholder/localhost configuration; in dev
  // it only returns a report. DSAR/deletion records must survive restarts
  // (Postgres), and both internal S2S credentials gate the reporting surface
  // and the enterprise auth hook. Export storage is asserted separately by
  // assertExportStorageConfigured() in buildApp().
  const envReport = assertServiceProductionEnv("data-governance-svc", [
    { name: "DATABASE_URL", format: "postgres" },
    { name: "INTERNAL_SERVICE_TOKEN" },
    { name: "INTERNAL_SERVICE_KEY" },
  ]);
  if (!envReport.ok) {
    console.warn(`data-governance-svc env preflight: ${envReport.problems.join("; ")}`);
  }
  // GL-F02: the preflight above covered the database and the two internal
  // credentials but NOT the governance data-owner manifest — so a
  // production pod could boot with every subscriber URL unset, fan an
  // erasure out to zero owners, and still report a confirmed erasure. A
  // missing required owner now crash-loops the pod visibly in
  // production/staging, and warns loudly in dev.
  const ownerResolution = resolveGovernanceSubscribers();
  if (ownerResolution.missing.length > 0) {
    const error = new GovernanceConfigError(ownerResolution.missing);
    if (process.env.NODE_ENV === "production" || process.env.NODE_ENV === "staging") {
      throw error;
    }
    console.warn(error.message);
  }
  buildApp()
    .then((app) => app.listen({ port: PORT, host: "0.0.0.0" }))
    .then(() => {
      console.log(`Data governance service listening on port ${PORT}`);
    })
    .catch((error) => {
      console.error(error);
      process.exit(1);
    });
}
