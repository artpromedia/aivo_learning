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
import { useTranslations } from "next-intl";
import { useSectionSource } from "@/components/ui/SectionState";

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

const EXPORT_POLL_MS = 5_000;

export function ExportsClient({
  role,
  canManage,
  operator,
}: {
  role: PlatformRole;
  canManage: boolean;
  operator: Operator;
}) {
  const t = useTranslations("platformB.exportsWork");
  const fields = useMemo<Partial<Record<ExportDatasetId, ExportField[]>>>(() => ({
    "platform.tenants": [
      { key: "name", label: t("fields.organizationName") }, { key: "orgKind", label: t("fields.organizationKind") },
      { key: "plan", label: t("fields.plan") }, { key: "seats", label: t("fields.seats") }, { key: "status", label: t("fields.status") },
      { key: "created", label: t("fields.created") },
    ],
    "platform.operators": [
      { key: "name", label: t("fields.name") }, { key: "email", label: t("fields.email") }, { key: "role", label: t("fields.roleFamily") },
      { key: "lastActive", label: t("fields.lastActive") }, { key: "mfa", label: t("fields.mfaState") },
    ],
    "platform.learners": [
      { key: "tenant", label: t("fields.tenant") }, { key: "grade", label: t("fields.grade") }, { key: "level", label: t("fields.supportLevel") },
      { key: "status", label: t("fields.status") },
    ],
    "platform.financial": [
      { key: "tenant", label: t("fields.tenant") }, { key: "mrr", label: t("fields.recurringRevenue") }, { key: "invoices", label: t("fields.invoices") },
      { key: "seats", label: t("fields.seatCount") },
    ],
    "platform.audit": [
      { key: "actor", label: t("fields.actor") }, { key: "action", label: t("fields.action") }, { key: "resource", label: t("fields.resource") },
      { key: "result", label: t("fields.result") }, { key: "timestamp", label: t("fields.timestamp") },
    ],
    "platform.compliance": [
      { key: "control", label: t("fields.control") }, { key: "status", label: t("fields.status") }, { key: "owner", label: t("fields.owner") },
    ],
  }), [t]);
  const [jobs, setJobs] = useState<ExportJob[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [wizardOpen, setWizardOpen] = useState(false);
  // A failed per-row action stays visible until dismissed (PD-05) — the list
  // reload never silently swallows a refused or unknown outcome.
  const [actionError, setActionError] = useState<{ action: "download" | "cancel" | "retry"; id: string; reason: string } | null>(null);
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
      (wire) => {
        const list = Array.isArray(wire) ? wire : (wire as { jobs?: unknown })?.jobs;
        if (!Array.isArray(list) || !list.every((job) => job && typeof job.id === "string")) throw new Error("invalid_export_jobs");
        return list as ExportJob[];
      },
    );
    if (res.status === "error") setFailed(true);
    else setJobs(res.status === "success" ? res.data : []);
  }, []);
  useEffect(() => { void load(); }, [load]);
  // Generating jobs advance server-side; keep their status current while the
  // page is open, and stop once nothing is in flight.
  const inFlight = !!jobs?.some((j) => j.status === "queued" || j.status === "generating");
  useEffect(() => {
    if (!inFlight) return;
    const timer = window.setInterval(() => void load(), EXPORT_POLL_MS);
    return () => window.clearInterval(timer);
  }, [inFlight, load]);
  // Call sites pass the literal BFF path so the allowlist extractor sees it.
  const settleAction = useCallback(<T,>(action: "download" | "cancel" | "retry", id: string, res: Awaited<ReturnType<typeof bffMutate<T>>>) => {
    if (res.status === "error") setActionError({ action, id, reason: res.error });
    void load();
    return res;
  }, [load]);
  useSectionSource("data-governance-svc · exports", { kind: "list", status: failed ? "failed" : jobs === null ? "loading" : "ready", freshness: failed ? "unavailable" : "live" }, load);


  return (
    <div className="space-y-3">
      {canManage && datasets.length > 0 ? (
        <button
          type="button"
          onClick={() => setWizardOpen(true)}
          className="inline-flex items-center gap-2 rounded-md bg-aivo-primary px-4 py-2 text-xs font-bold text-white  hover:bg-aivo-primary-dark"
        >
          <FileDown className="h-4 w-4" aria-hidden />
          {t("newExport")}
        </button>
      ) : null}

      {actionError ? (
        <div role="alert" className="flex items-start gap-3 rounded-md border border-danger-confirm/30 bg-danger-wash px-3.5 py-2.5 text-xs text-danger-confirm">
          <span className="flex-1 font-semibold">{t(`actionFailed.${actionError.action}`, { id: actionError.id, reason: actionError.reason })}</span>
          <button type="button" onClick={() => setActionError(null)} className="font-bold underline-offset-2 hover:underline">
            {t("dismissError")}
          </button>
        </div>
      ) : null}

      {failed ? (
        <div role="alert" className="flex flex-col items-center gap-3 rounded-xl border border-plane-200 bg-white p-10 text-center">
          <p className="text-sm font-bold text-slate-600">{t("loadFailedTitle")}</p>
          <p className="max-w-md text-xs text-slate-500">
            {t("loadFailedBody")}
          </p>
          <button
            type="button"
            onClick={() => void load()}
            className="inline-flex items-center gap-1.5 rounded-md border border-plane-200 px-3.5 py-1.5 text-xs font-bold text-slate-600 hover:bg-plane-50"
          >
            <RotateCw className="h-3.5 w-3.5" aria-hidden /> {t("retry")}
          </button>
        </div>
      ) : jobs === null ? (
        <div role="status" aria-label={t("loading")} className="space-y-2">
          {Array.from({ length: 3 }, (_, i) => (
            <div key={i} className="h-24 animate-pulse rounded-xl bg-plane-100" />
          ))}
        </div>
      ) : jobs.length === 0 ? (
        <div className="rounded-xl border border-plane-200 bg-white p-10 text-center">
          <p className="text-sm font-bold text-slate-600">{t("emptyTitle")}</p>
          <p className="mt-1 text-xs text-slate-500">
            {t("emptyBody")}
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
              setActionError(null);
              const res = settleAction("download", j.id, await bffMutate<{ url?: string }>("POST", `${EXPORTS_PATH}/${encodeURIComponent(j.id)}/download-sign`));
              if (res.status === "success" && res.data?.url) window.open(res.data.url, "_blank", "noopener");
              else if (res.status === "success") setActionError({ action: "download", id: j.id, reason: "signed_url_missing" });
            }}
            onCancel={async (j) => {
              setActionError(null);
              settleAction("cancel", j.id, await bffMutate("POST", `${EXPORTS_PATH}/${encodeURIComponent(j.id)}/cancel`));
            }}
            onRetry={async (j) => {
              setActionError(null);
              settleAction("retry", j.id, await bffMutate("POST", `${EXPORTS_PATH}/${encodeURIComponent(j.id)}/retry`));
            }}
            onReRequest={() => setWizardOpen(true)}
          />
        ))
      )}

      {wizardOpen ? (
        <ExportWizard
          datasets={datasets}
          availableFields={(dataset) => fields[dataset] ?? []}
          scopeSummary={t("scopeSummary")}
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
          actionLabel={t("submitSensitive")}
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
