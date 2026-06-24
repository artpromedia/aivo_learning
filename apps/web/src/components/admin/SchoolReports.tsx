"use client";

import * as React from "react";
import { useTranslations } from "next-intl";
import * as api from "@/lib/api";
import type { SchoolReportDef, SchoolReportParam, SchoolReportResult } from "@/lib/api";
import type { Result } from "@/lib/contracts/types";
import { useResult } from "@/lib/api/useResult";
import { cn } from "@/lib/cn";
import { Loading } from "@/components/states/Loading";
import { ErrorState } from "@/components/states/ErrorState";
import { EmptyState } from "@/components/states/EmptyState";

const titleCase = (s: string) =>
  s.toLowerCase().replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());

const cellText = (v: unknown): string => (v === null || v === undefined ? "—" : String(v));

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
  const reports = cat.status === "success" ? cat.data?.reports ?? [] : [];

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

  const header = (
    <>
      <h1 className="font-heading text-[28px] font-bold text-ink">{t("reportsTitle")}</h1>
      <p className="mb-5 text-sm text-muted-faint">{t("reportsSub")}</p>
    </>
  );

  if (cat.status === "loading") return <div>{header}<Loading label={tc("states.loading")} /></div>;
  if (cat.status === "error")
    return (
      <div>
        {header}
        {schoolId ? (
          <ErrorState
            onRetry={cat.reload}
            retryLabel={tc("actions.tryAgain")}
            onGetHelp={() => undefined}
            helpLabel={tc("actions.getHelp")}
          />
        ) : (
          <EmptyState title={t("reportsTitle")} body={t("reportsSub")} />
        )}
      </div>
    );
  if (reports.length === 0)
    return <div>{header}<EmptyState title={t("reportsTitle")} body={t("reportsSub")} /></div>;

  return (
    <div>
      {header}

      {/* estimated-data disclosure — these reports are NOT source-of-record */}
      <div className="mb-5 flex items-start gap-2.5 rounded-[14px] border border-amber-200 bg-amber-50 px-4 py-3 text-[13px] text-amber-800">
        <span className="mt-0.5 shrink-0 rounded-full bg-amber-200 px-2 py-0.5 text-[10px] font-extrabold uppercase tracking-wide text-amber-900">
          {t("estimatedBadge")}
        </span>
        <span>{t("estimatedNote")}</span>
      </div>

      {/* report picker */}
      <div className="mb-4 flex flex-wrap gap-2">
        {reports.map((r) => (
          <button
            key={r.id}
            type="button"
            onClick={() => selectReport(r.id)}
            className={cn(
              "rounded-full border px-3.5 py-1.5 text-[13px] font-bold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary",
              r.id === selectedId
                ? "border-primary bg-primary/10 text-primary"
                : "border-default bg-card text-muted-strong hover:border-primary/50",
            )}
          >
            {r.name}
          </button>
        ))}
      </div>

      {selected && (
        <div className="rounded-[18px] border border-default bg-card p-5 shadow-card">
          <div className="font-heading text-base font-bold text-ink">{selected.name}</div>
          <p className="mt-1 text-[13px] text-muted">{selected.description}</p>

          {selected.params.length > 0 && (
            <div className="mt-4 grid gap-3.5 sm:grid-cols-2 lg:grid-cols-3">
              {selected.params.map((p) => (
                <label key={p.name} className="flex flex-col gap-1">
                  <span className="text-xs font-extrabold text-muted">
                    {titleCase(p.name)}
                    {p.required ? <span className="ml-1 text-red-600">*</span> : null}
                  </span>
                  <input
                    type={inputType(p)}
                    value={params[p.name] ?? ""}
                    onChange={(e) =>
                      setParams((prev) => ({ ...prev, [p.name]: e.target.value }))
                    }
                    placeholder={p.description}
                    className="rounded-[10px] border border-default bg-surface px-3 py-2 text-[13px] text-ink outline-none focus-visible:ring-2 focus-visible:ring-primary"
                  />
                </label>
              ))}
            </div>
          )}

          <button
            type="button"
            onClick={run}
            disabled={running || missingRequired}
            className="mt-4 rounded-[12px] bg-primary px-4 py-2 text-[13px] font-extrabold text-white transition-opacity hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
          >
            {running ? t("running") : t("runReport")}
          </button>

          {result && result.status === "error" && (
            <div className="mt-4">
              <ErrorState
                onRetry={run}
                retryLabel={tc("actions.tryAgain")}
                onGetHelp={() => undefined}
                helpLabel={tc("actions.getHelp")}
              />
            </div>
          )}
          {result && result.status === "success" && result.data && <ReportResult data={result.data} />}
        </div>
      )}
    </div>
  );
}

function ReportResult({ data }: { data: SchoolReportResult }) {
  const t = useTranslations("admin.school.pages");
  const cols = data.columns;
  return (
    <div className="mt-5 border-t border-subtle pt-4">
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <span className="font-heading text-sm font-bold text-ink">{t("resultsTitle")}</span>
        {data.estimated && (
          <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-extrabold uppercase tracking-wide text-amber-800">
            {t("estimatedBadge")}
          </span>
        )}
        <span className="text-[12px] text-muted-faint">
          · {data.total} {t("rowsUnit")}
        </span>
      </div>
      {data.rows.length === 0 ? (
        <EmptyState title={t("resultsTitle")} body={t("noReportRows")} />
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[640px] border-collapse text-[13px]">
            <thead>
              <tr className="border-b border-subtle text-left text-[11px] font-extrabold uppercase tracking-wide text-muted-faint">
                {cols.map((c) => (
                  <th key={c} className="py-2.5 pr-4 font-extrabold">
                    {titleCase(c)}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {data.rows.map((row, i) => (
                <tr key={i} className="border-b border-subtle last:border-0">
                  {cols.map((c) => (
                    <td key={c} className="py-2.5 pr-4 text-muted-strong">
                      {cellText(row[c])}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
