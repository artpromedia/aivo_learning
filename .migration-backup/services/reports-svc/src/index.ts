import { buildApp } from "./server.js";

export { buildApp } from "./server.js";
export * from "./registry/index.js";
export { validateParams, prepareRun, executeRun } from "./runners/engine.js";
export { encodeCsv, encodeJson, encodeParquet, encodeRoleReportPdf } from "./runners/formats.js";
export { captureLineage, reportVersion } from "./lineage.js";
export {
  cacheKeyOf,
  quotaDay,
  runId,
  scheduleId,
  DAILY_QUOTA,
  PLATFORM_TENANT_KEY,
  type ReportRun,
  type ReportSchedule,
  type RunStatus,
} from "./domain.js";
export {
  InMemoryReportsRepository,
  OptimisticLockError,
  type ReportsRepository,
  type ReportRunPatch,
  type QuotaResult,
} from "./repository.js";
export { DrizzleReportsRepository } from "./db-repository.js";
export {
  putReportArtifact,
  readReportArtifact,
  deleteReportArtifact,
  reportArtifactExists,
  assertReportArtifactStorageConfigured,
  sha256Hex,
} from "./lib/report-artifact-store.js";
export { resolveCallerScope } from "./scope.js";
export {
  registerRoleExportRoutes,
  renderRoleExport,
  exportStatus,
  jobWire,
  ROLE_EXPORT_CONTRACT,
  ROLE_EXPORT_DOWNLOAD_PATH,
} from "./routes/role-exports.js";
export { ROLE_REPORTS, ROLE_REPORT_KINDS, getRoleReport, validateKpis, validateReports, kpiLine } from "./registry/role.reports.js";
export { FamilyReadClient, SourceDeniedError, SourceUnavailableError } from "./role-exports/family-source.js";
export { renderTextPdf, extractPdfText, pdfLiteral } from "./runners/pdf-document.js";

const PORT = parseInt(process.env.PORT || process.env.REPORTS_SVC_PORT || "3018", 10);

const isMain = (() => {
  try {
    return process.argv[1] && import.meta.url === new URL(`file://${process.argv[1]}`).href;
  } catch {
    return false;
  }
})();

if (isMain) {
  buildApp()
    .then((app) => app.listen({ port: PORT, host: "0.0.0.0" }))
    .then(() => {
      console.log(`Reports service listening on port ${PORT}`);
    })
    .catch((error) => {
      console.error(error);
      process.exit(1);
    });
}
