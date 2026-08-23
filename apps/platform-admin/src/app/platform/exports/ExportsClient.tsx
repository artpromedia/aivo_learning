"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { FileDown, RotateCw } from "lucide-react";
import {
  EXPORT_POLICIES, mayExport,
  type ExportDatasetId, type ExportJob,
} from "@aivo/admin-contracts/export-policy";
import type { PlatformRole } from "@/lib/rbac/roles";
import { ExportJobCard } from "@/components/export/ExportJobCard";
import { ExportWizard, type ExportField } from "@/components/export/ExportWizard";
import { bffGet, bffMutate } from "@/lib/platform-api/client";
import { StepUpDialog } from "@/components/auth/StepUpDialog";
import type { Operator } from "@/components/auth/useStepUp";
import { COPY } from "@/copy";

/**
 * Export queue client (packet A6). Jobs ride data-governance-svc via the BFF
 * (`governance` service key):
 *
 *   GET    /api/governance/exports            → { jobs: ExportJob[] }
 *   POST   /api/governance/exports            → { id }              (step-up gated)
 *   POST   /api/governance/exports/:id/cancel → { ok }
 *   POST   /api/governance/exports/:id/retry  → { ok }
 *   POST   /api/governance/exports/:id/download-sign → { url }      (audited)
 *   POST   /api/governance/exports/estimate   → { rows }
 *
 * BACKEND REQUIREMENT (flagged per packet A6): the endpoints above on
 * data-governance-svc. Until they land, this console renders its honest error
 * state with retry — never an empty success and never a synchronous dump.
 */
const EXPORTS_PATH = "governance/api/governance/exports";

/** Exportable fields per dataset — the policy-removed set is derived, not listed. */
const FIELDS: Partial<Record<ExportDatasetId, ExportField[]>> = {
  "platform.tenants": [
    { key: "name", label: "Organization name" }, { key: "orgKind", label: "Organization kind" },
    { key: "plan", label: "Plan" }, { key: "seats", label: "Seats" }, { key: "status", label: "Status" },
    { key: "created", label: "Created" },
  ],
  "platform.operators": [
    { key: "name", label: "Name" }, { key: "email", label: "Email" }, { key: "role", label: "Role family" },
    { key: "lastActive", label: "Last active" }, { key: "mfa", label: "MFA state" },
  ],
  "platform.learners": [
    { key: "tenant", label: "Tenant" }, { key: "grade", label: "Grade" }, { key: "level", label: "Support level" },
    { key: "status", label: "Status" },
  ],
  "platform.financial": [
    { key: "tenant", label: "Tenant" }, { key: "mrr", label: "MRR" }, { key: "invoices", label: "Invoices" },
    { key: "seats", label: "Seat count" },
  ],
  "platform.audit": [
    { key: "actor", label: "Actor" }, { key: "action", label: "Action" }, { key: "resource", label: "Resource" },
    { key: "result", label: "Result" }, { key: "timestamp", label: "Timestamp" },
  ],
  "platform.compliance": [
    { key: "control", label: "Control" }, { key: "status", label: "Status" }, { key: "owner", label: "Owner" },
  ],
};

export function ExportsClient({
  role,
  canManage,
  operator,
}: {
  role: PlatformRole;
  canManage: boolean;
  operator: Operator;
}) {
  const [jobs, setJobs] = useState<ExportJob[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [wizardOpen, setWizardOpen] = useState(false);
  // Resolves the wizard's onStepUp promise with the EXACT identity-issued
  // grant (round 10), or null on cancel — the wizard threads it into submit.
  const [stepUpResolve, setStepUpResolve] = useState<((token: string | null) => void) | null>(null);

  const datasets = useMemo(
    () =>
      EXPORT_POLICIES
        .filter((p) => p.surface === "platform" && mayExport(p.dataset, role))
        .map((p) => p.dataset),
    [role],
  );

  const load = useCallback(async () => {
    setFailed(false);
    const res = await bffGet<ExportJob[]>(
      EXPORTS_PATH,
      () => [],
      (wire) => ((wire as { jobs?: ExportJob[] })?.jobs ?? (Array.isArray(wire) ? (wire as ExportJob[]) : [])),
    );
    if (res.status === "error") setFailed(true);
    else setJobs(res.status === "success" ? res.data : []);
  }, []);
  useEffect(() => { void load(); }, [load]);

  return (
    <div className="space-y-3">
      {canManage && datasets.length > 0 ? (
        <button
          type="button"
          onClick={() => setWizardOpen(true)}
          className="inline-flex items-center gap-2 rounded-full bg-aivo-primary px-4 py-2 text-[12.5px] font-bold text-white shadow-purple hover:bg-aivo-primary-dark"
        >
          <FileDown className="h-4 w-4" aria-hidden />
          New export…
        </button>
      ) : null}

      {failed ? (
        <div role="alert" className="flex flex-col items-center gap-3 rounded-2xl border border-plane-200 bg-white p-10 text-center">
          <p className="text-[13.5px] font-bold text-slate-600">{COPY.grid.errorTitle}</p>
          <p className="max-w-md text-[12.5px] text-slate-400">
            The export service did not respond. Jobs you have already submitted keep running server-side.
          </p>
          <button
            type="button"
            onClick={() => void load()}
            className="inline-flex items-center gap-1.5 rounded-full border border-plane-200 px-3.5 py-1.5 text-[12.5px] font-bold text-slate-600 hover:bg-plane-50"
          >
            <RotateCw className="h-3.5 w-3.5" aria-hidden /> {COPY.data.retry}
          </button>
        </div>
      ) : jobs === null ? (
        <div role="status" aria-label={COPY.grid.loading} className="space-y-2">
          {Array.from({ length: 3 }, (_, i) => (
            <div key={i} className="h-24 animate-pulse rounded-2xl bg-plane-100" />
          ))}
        </div>
      ) : jobs.length === 0 ? (
        <div className="rounded-2xl border border-plane-200 bg-white p-10 text-center">
          <p className="text-[13.5px] font-bold text-slate-600">No export jobs yet</p>
          <p className="mt-1 text-[12.5px] text-slate-400">
            Exports submitted from any console land here with their status, expiry and download history.
          </p>
        </div>
      ) : (
        jobs.map((job) => (
          <ExportJobCard
            key={job.id}
            job={job}
            onDownload={async (j) => {
              // The signed link is minted per click and the click itself is
              // audited server-side and appended to the job's download list.
              const res = await bffMutate<{ url?: string }>("POST", `${EXPORTS_PATH}/${encodeURIComponent(j.id)}/download-sign`);
              if (res.status === "success" && res.data?.url) window.open(res.data.url, "_blank", "noopener");
              void load();
            }}
            onCancel={async (j) => {
              await bffMutate("POST", `${EXPORTS_PATH}/${encodeURIComponent(j.id)}/cancel`);
              void load();
            }}
            onRetry={async (j) => {
              await bffMutate("POST", `${EXPORTS_PATH}/${encodeURIComponent(j.id)}/retry`);
              void load();
            }}
            onReRequest={() => setWizardOpen(true)}
          />
        ))
      )}

      {wizardOpen ? (
        <ExportWizard
          datasets={datasets}
          availableFields={(dataset) => FIELDS[dataset] ?? []}
          scopeSummary="Platform · all environments this operator may read"
          estimateRows={async (submission) => {
            const res = await bffMutate<{ rows?: number }>("POST", `${EXPORTS_PATH}/estimate`, submission);
            if (res.status !== "success" || typeof res.data?.rows !== "number") throw new Error("estimate_unavailable");
            return res.data.rows;
          }}
          requiresStepUp={(dataset) => EXPORT_POLICIES.find((p) => p.dataset === dataset)?.requiresStepUp ?? true}
          onStepUp={() =>
            new Promise<string | null>((resolve) => {
              setStepUpResolve(() => resolve);
            })
          }
          onSubmit={async (submission, stepUpToken) => {
            const res = await bffMutate<{ id?: string }>("POST", EXPORTS_PATH, submission, stepUpToken);
            if (res.status !== "success" || !res.data?.id) throw new Error("submit_failed");
            void load();
            return res.data.id;
          }}
          onClose={() => setWizardOpen(false)}
        />
      ) : null}

      {stepUpResolve ? (
        <StepUpDialog
          operation="data.export"
          actionLabel="Submit sensitive export"
          operator={operator}
          onClose={() => {
            stepUpResolve(null);
            setStepUpResolve(null);
          }}
          onElevated={(token) => {
            stepUpResolve(token);
            setStepUpResolve(null);
          }}
        />
      ) : null}
    </div>
  );
}
