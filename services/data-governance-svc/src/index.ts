import { assertServiceProductionEnv } from "@aivo/security";
import { buildApp } from "./server.js";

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
