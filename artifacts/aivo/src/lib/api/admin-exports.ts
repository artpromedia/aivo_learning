/**
 * District/school export-job API (admin remediation packet A6).
 *
 * Rides data-governance-svc through the BFF (`governance` key). The org scope
 * is server-derived from the verified session — the browser never names the
 * tenant. Endpoints (the packet's flagged backend requirement on
 * data-governance-svc):
 *
 *   GET  /api/governance/org/exports                      list jobs (org-scoped)
 *   POST /api/governance/org/exports                      create job (step-up gated per policy)
 *   POST /api/governance/org/exports/:id/cancel
 *   POST /api/governance/org/exports/:id/retry
 *   POST /api/governance/org/exports/:id/download-sign    audited, short-lived link
 *   POST /api/governance/org/exports/estimate             server row estimate
 *
 * No fixture fallback here even in dev: an export console that invents jobs
 * teaches exactly the wrong lesson. Unreachable service → honest error state.
 */
import type { Result } from "@/lib/contracts/types";
import type { ExportDatasetId, ExportJob } from "@aivo/admin-contracts/export-policy";
import { viaService, viaServiceWrite } from "./wire/transport";

export type { ExportDatasetId, ExportJob };

export interface OrgExportSubmission {
  dataset: ExportDatasetId;
  fields: readonly string[];
  filters: string;
  reason: string;
  reference: string | null;
}

const noFallback = <T>(): Promise<Result<T>> =>
  Promise.resolve({
    status: "error",
    error: { code: "SERVICE_UNCONFIGURED", message: "Export service is not configured", ref: "AIVO-EXPORT-503" },
  });

export const listOrgExports = () =>
  viaService<{ jobs?: ExportJob[] } | ExportJob[], ExportJob[]>(
    "governance",
    "/api/governance/org/exports",
    (w) => (Array.isArray(w) ? w : w.jobs ?? []),
    noFallback,
  );

export const createOrgExport = (submission: OrgExportSubmission) =>
  viaServiceWrite<{ id?: string }, string>(
    "governance",
    "/api/governance/org/exports",
    { method: "POST", body: submission },
    (w) => {
      if (!w?.id) throw new Error("no job id");
      return w.id;
    },
    noFallback,
  );

export const estimateOrgExport = (input: Omit<OrgExportSubmission, "reason" | "reference">) =>
  viaServiceWrite<{ rows?: number }, number>(
    "governance",
    "/api/governance/org/exports/estimate",
    { method: "POST", body: input },
    (w) => {
      if (typeof w?.rows !== "number") throw new Error("no estimate");
      return w.rows;
    },
    noFallback,
  );

export const cancelOrgExport = (id: string) =>
  viaServiceWrite<{ ok?: boolean }, boolean>(
    "governance",
    `/api/governance/org/exports/${encodeURIComponent(id)}/cancel`,
    { method: "POST" },
    (w) => w?.ok === true,
    noFallback,
  );

export const retryOrgExport = (id: string) =>
  viaServiceWrite<{ ok?: boolean }, boolean>(
    "governance",
    `/api/governance/org/exports/${encodeURIComponent(id)}/retry`,
    { method: "POST" },
    (w) => w?.ok === true,
    noFallback,
  );

/** Mints the short-lived signed URL; the click is audited server-side. */
export const signOrgExportDownload = (id: string) =>
  viaServiceWrite<{ url?: string }, string>(
    "governance",
    `/api/governance/org/exports/${encodeURIComponent(id)}/download-sign`,
    { method: "POST" },
    (w) => {
      if (!w?.url) throw new Error("no url");
      return w.url;
    },
    noFallback,
  );
