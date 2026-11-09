"use client";

import * as React from "react";
import { useTranslations } from "next-intl";
import * as api from "@/lib/api";
import type { SchoolReportDef, SchoolReportParam, SchoolReportResult } from "@/lib/api";
import type { Result } from "@/lib/contracts/types";
import { useResult } from "@/lib/api/useResult";
import { cn } from "@/lib/cn";
import { AdminPageHeader } from "@/components/admin/ui/AdminPageHeader";
import { AdminDataGrid, type AdminGridColumn } from "@/components/admin/ui/AdminDataGrid";
import { useAdminSectionSource } from "@/components/admin/ui/AdminSectionState";
import {
  AdminEmptyPanel,
  AdminNotConfiguredPanel,
  AdminUnavailablePanel,
} from "@/components/admin/ui/AdminStatePanels";
import {
  ADMIN_FIELD_LABEL,
  ADMIN_INPUT,
  ADMIN_PANEL,
  ADMIN_PANEL_TITLE,
  ADMIN_PRIMARY_BUTTON,
} from "@/components/admin/ui/admin-console-classes";

const titleCase = (s: string) =>
  s.toLowerCase().replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());


function inputType(p: SchoolReportParam): "date" | "number" | "text" {
  if (p.type === "date") return "date";
  if (p.type === "integer") return "number";
  return "text";
}

/** Coerce form strings to each param's type; drop empty optionals. */
function coerceParams(
  defs: SchoolReportParam[],
  values: Record<string, string>,
): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const p of defs) {
    const raw = (values[p.name] ?? "").trim();
    if (raw === "") continue;
    out[p.name] = p.type === "integer" ? Number(raw) : raw;
  }
  return out;
}

/**
 * School reports — real catalog (GET /admin/schools/:id/reports) + parameterized
 * run (POST .../run), school-scoped. The backend tags every report
 * `estimated: true` until source-of-record tables land, so the UI shows a
 * persistent disclosure + per-result "Estimated" badge and never presents these
 * rows as authoritative.
 */
export function SchoolReports({ schoolId }: { schoolId: string | null }) {
  const t = useTranslations("admin.school.pages");
  const tc = useTranslations("common");
  const ts = useTranslations("admin.schoolConsole");

  const cat = useResult<{ reports: SchoolReportDef[] }>(
    () =>
      schoolId
        ? api.getSchoolReports(schoolId)
        : Promise.resolve({
            status: "error",
            error: { code: "NO_TENANT", message: "No school context", ref: "AIVO-NO-TENANT" },
          } satisfies Result<{ reports: SchoolReportDef[] }>),
    [schoolId],
  );
  const reports = React.useMemo(
    () => (cat.status === "success" ? cat.data?.reports ?? [] : []),
    [cat.status, cat.data],
  );
  useAdminSectionSource(
    "school-reports-catalog",
    !schoolId
      ? null
      : cat.status === "loading"
        ? { kind: "list", status: "loading", freshness: "live" }
        : cat.status === "error"
          ? { kind: "list", status: "failed", freshness: "unavailable" }
          : { kind: "list", status: "ready", freshness: "estimated" },
    cat.reload,
  );

  const [selectedId, setSelectedId] = React.useState<string>("");
  const [params, setParams] = React.useState<Record<string, string>>({});
  const [result, setResult] = React.useState<Result<SchoolReportResult> | null>(null);
  const [running, setRunning] = React.useState(false);

  // Default to the first report once the catalog arrives.
  React.useEffect(() => {
    if (!selectedId && reports.length > 0) setSelectedId(reports[0].id);
  }, [reports, selectedId]);

  const selected = reports.find((r) => r.id === selectedId) ?? null;

  function selectReport(id: string) {
    setSelectedId(id);
    setParams({});
    setResult(null);
  }

  const missingRequired = selected
    ? selected.params.some((p) => p.required && !(params[p.name] ?? "").trim())
    : true;

  async function run() {
    if (!schoolId || !selected || missingRequired) return;
    setRunning(true);
    const r = await api.runSchoolReport(schoolId, selected.id, coerceParams(selected.params, params));
    setResult(r);
    setRunning(false);
  }

  const header = <AdminPageHeader title={t("reportsTitle")} lede={t("reportsSub")} />;

  if (!schoolId)
    return (
      <div>
        {header}
        <AdminNotConfiguredPanel title={ts("noSchoolTitle")} body={ts("noSchoolBody")} />
      </div>
    );
  if (cat.status === "loading")
    return (
      <div>
        {header}
        <p role="status" className="text-sm text-ink-2">{tc("states.loading")}</p>
      </div>
    );
  if (cat.status === "error")
    return (
      <div>
        {header}
        <AdminUnavailablePanel reason={ts("reports.catalogUnavailable")} reference={cat.error?.ref} onRetry={cat.reload} />
      </div>
    );
  if (reports.length === 0)
    return (
      <div>
        {header}
        <AdminEmptyPanel title={ts("reports.emptyTitle")} body={ts("reports.emptyBody")} />
      </div>
    );

  return (
    <div className="flex flex-col gap-4">
      {header}

      {/* estimated-data disclosure — these reports are NOT source-of-record */}
      <div className="flex items-start gap-2.5 rounded-lg border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-900">
        <span className="mt-0.5 shrink-0 rounded-sm bg-amber-200 px-2 py-0.5 text-xs font-bold text-amber-900">
          {t("estimatedBadge")}
        </span>
        <span>{t("estimatedNote")}</span>
      </div>

      {/* report picker */}
      <div role="group" aria-label={ts("reports.pickerLabel")} className="flex flex-wrap gap-2">
        {reports.map((r) => (
          <button
            key={r.id}
            type="button"
            aria-pressed={r.id === selectedId}
            onClick={() => selectReport(r.id)}
            className={cn(
              "min-h-[44px] rounded-sm border px-4 text-sm font-bold transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-action",
              r.id === selectedId
                ? "border-primary bg-ws-panel text-ink"
                : "border-default bg-card text-ink-2 hover:bg-surface-hover",
            )}
          >
            {r.name}
          </button>
        ))}
      </div>

      {selected && (
        <section aria-labelledby="school-report-selected" className={ADMIN_PANEL}>
          <h2 id="school-report-selected" className={ADMIN_PANEL_TITLE}>{selected.name}</h2>
          <p className="mt-1 text-sm text-ink-2">{selected.description}</p>

          {selected.params.length > 0 && (
            <div className="mt-4 grid gap-3.5 min-[834px]:grid-cols-2 min-[1200px]:grid-cols-3">
              {selected.params.map((p) => (
                <label key={p.name} className="flex flex-col gap-1">
                  <span className={ADMIN_FIELD_LABEL}>
                    {titleCase(p.name)}
                    {p.required ? <span className="ms-1 text-red-700">* <span className="sr-only">{t("requiredHint")}</span></span> : null}
                  </span>
                  <input
                    type={inputType(p)}
                    value={params[p.name] ?? ""}
                    onChange={(e) =>
                      setParams((prev) => ({ ...prev, [p.name]: e.target.value }))
                    }
                    placeholder={p.description}
                    required={p.required}
                    className={ADMIN_INPUT}
                  />
                </label>
              ))}
            </div>
          )}

          <button
            type="button"
            onClick={run}
            disabled={running || missingRequired}
            className={`${ADMIN_PRIMARY_BUTTON} mt-4`}
          >
            {running ? t("running") : t("runReport")}
          </button>

          {result && result.status === "error" && (
            <AdminUnavailablePanel
              className="mt-4"
              reason={ts("reports.runFailed")}
              reference={result.error?.ref}
              onRetry={() => void run()}
            />
          )}
          {result && result.status === "success" && result.data && <ReportResult data={result.data} />}
        </section>
      )}
    </div>
  );
}

type ReportRow = { id: string; values: Record<string, unknown> };

function ReportResult({ data }: { data: SchoolReportResult }) {
  const t = useTranslations("admin.school.pages");
  const ts = useTranslations("admin.schoolConsole");
  const rows: ReportRow[] = data.rows.map((values, i) => ({ id: String(i), values }));
  const columns: AdminGridColumn<ReportRow>[] = data.columns.map((c, i) => ({
    key: c,
    label: titleCase(c),
    cardRole: i === 0 ? "title" : undefined,
    cell: (row) => {
      const v = row.values[c];
      return v === null || v === undefined ? ts("notRecorded") : String(v);
    },
  }));
  return (
    <div className="mt-5 border-t border-default pt-4">
      {data.estimated && (
        <p className="mb-2">
          <span className="rounded-sm bg-amber-100 px-2 py-0.5 text-xs font-bold text-amber-900">{t("estimatedBadge")}</span>
        </p>
      )}
      <AdminDataGrid
        heading={t("resultsTitle")}
        columns={columns}
        state={{ status: "ready", rows, total: data.total }}
        rowName={(row) => String(row.values[data.columns[0] ?? ""] ?? row.id)}
        emptyTitle={t("noReportRows")}
      />
    </div>
  );
}
