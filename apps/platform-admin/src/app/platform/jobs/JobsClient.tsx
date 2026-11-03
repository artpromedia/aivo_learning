"use client";

import { useMemo, useState } from "react";
import { useTranslations } from "next-intl";
import { Badge } from "@/components/primitives";
import { AdminDataGrid, type GridColumn, type GridRowAction } from "@/components/ui/AdminDataGrid";
import { SOURCE_IDS } from "@/lib/platform-api/source-ids";
import { ConfirmDialog, type ConfirmConfig } from "@/components/ui/ConfirmDialog";
import { useStepUp, type Operator } from "@/components/auth/useStepUp";
import { cursorFetcher } from "@/lib/platform-api/grid";
import { runJob } from "@/lib/platform-api";
import type { JobRow } from "@/lib/platform-api/types";

const statusTone = (s: JobRow["status"]) => (s === "ok" ? "ok" : s === "running" ? "warn" : "danger");

// Client-safe mirror of the server getter's row adapter (server.ts getJobs):
// same field fallbacks, same status normalisation, no server-only imports.
const adaptJob = (wire: unknown): JobRow => {
  const r = wire as Record<string, unknown>;
  const last = r?.lastRun ?? r?.lastSeenAt ?? r?.lastRunAt;
  const s = String(r?.status ?? r?.freshness ?? "ok").toLowerCase();
  return {
    id: String(r?.id ?? r?.name ?? ""),
    name: String(r?.name ?? r?.jobName ?? ""),
    schedule: r?.schedule == null ? "—" : String(r.schedule),
    lastRun: (typeof last === "string" ? last : last ? String(last) : "") || "—",
    status: s.includes("fail") || s.includes("error") ? "failed" : s.includes("request") ? "requested" : s.includes("run") ? "running" : "ok",
  };
};

/**
 * Background jobs on the server-cursor grid: search, tabs, sort and paging
 * round-trip through the BFF; the browser holds one page, never the full job
 * list (D20). Tab keys equal the old DataTable tab labels so existing ?tab=
 * deep links keep resolving. Run-now stays step-up-gated; the useStepUp
 * router.refresh() only reaches the server-rendered stat strip now, so
 * reloadKey re-fetches the grid page after a successful run.
 */
export function JobsClient({
  canManage,
  operator,
}: {
  canManage: boolean;
  operator: Operator;
}) {
  const t = useTranslations("platformB.jobs");
  const [confirm, setConfirm] = useState<ConfirmConfig | null>(null);
  const [reload, setReload] = useState(0);
  const { run, node } = useStepUp(operator);

  const fetcher = useMemo(() => cursorFetcher("admin/api/admin-svc/jobs", adaptJob), []);

  const columns: GridColumn<JobRow>[] = [
    { key: "name", label: t("columns.job"), sortable: true, cardRole: "title", cell: (r) => <span className="font-bold text-ink">{r.name}</span> },
    { key: "schedule", label: t("columns.schedule"), sortable: true, cell: (r) => <code>{r.schedule}</code> },
    { key: "lastRun", label: t("columns.lastRun"), sortable: true, cell: (r) => <span className="text-slate-500">{r.lastRun}</span> },
    { key: "status", label: t("columns.status"), sortable: true, cardRole: "badge", cell: (r) => <Badge tone={statusTone(r.status)}>{t(`status.${r.status}`)}</Badge> },
  ];

  const rowActions = (r: JobRow): GridRowAction<JobRow>[] => [
    {
      label: t("runNow"), manage: true,
      onSelect: () =>
        setConfirm({
          operationKey: `job.run:${r.id}`,
          title: t("runTitle", { name: r.name }),
          confirmLabel: t("runJob"), tone: "neutral", needReason: false,
          // reload bumps only once the mutation lands — including the step-up
          // retry path, where `run` re-invokes this fn after elevation.
          onConfirm: () =>
            run("jobs.destructive", t("runTitle", { name: r.name }), async (stepUpToken) => {
              const res = await runJob(r.id, undefined, stepUpToken);
              if (res.status === "success") setReload((n) => n + 1);
              return res;
            }),
        }),
    },
  ];

  return (
    <>
      <AdminDataGrid
        sourceId={SOURCE_IDS.jobs}
        heading={t("heading")}
        columns={columns}
        fetcher={fetcher}
        rowName={(r) => r.name}
        canManage={canManage}
        rowActions={rowActions}
        reloadKey={reload}
        tabs={[
          { key: "OK", label: t("status.ok") },
          { key: "Running", label: t("status.running") },
          { key: "requested", label: t("status.requested") },
          { key: "Failed", label: t("status.failed") },
        ]}
        emptyTitle={t("emptyTitle")}
        emptyBody={t("emptyBody")}
      />
      <ConfirmDialog config={confirm} onClose={() => setConfirm(null)} />
      {node}
    </>
  );
}
