"use client";

import * as React from "react";
import Link from "next/link";
import { AlertCircle, AlertTriangle } from "lucide-react";
import { AdminPageHeader, type AdminPageBreadcrumb } from "@/components/admin/ui/AdminPageHeader";
import * as api from "@/lib/api";
import type { EntityImportValidation } from "@/lib/api";
import { cn } from "@/lib/cn";

const MAX_ISSUES_SHOWN = 50;

type Entity = "schools" | "teachers";

const CONFIG: Record<
  Entity,
  {
    title: string;
    blurb: string;
    columns: string[];
    sample: string;
    validate: (csv: string) => ReturnType<typeof api.validateSchoolImport>;
    run: (csv: string) => Promise<{ status: string; data?: unknown; error?: { code?: string; message?: string } }>;
  }
> = {
  schools: {
    title: "Bulk import schools",
    blurb:
      "Upload a CSV of schools to provision them for this organization. Re-running updates existing schools (matched by name) — safe to run again.",
    columns: ["name", "city", "state", "zip", "principal_email", "principal_name"],
    sample: "name,city,state,zip,principal_email\nNorth High,Riverside,CA,92501,principal@north.org",
    validate: api.validateSchoolImport,
    run: api.runSchoolImport,
  },
  teachers: {
    title: "Bulk import teachers",
    blurb:
      "Upload a CSV of teachers. New teachers are emailed an invite to set their password (their account is created when they accept); existing teachers are updated in place. Match a teacher to a school by its name in the school_name column. Re-running is safe — a pending invite is never duplicated.",
    columns: ["email", "first_name", "last_name", "role", "school_name"],
    sample:
      "email,first_name,last_name,role,school_name\namy@example.org,Amy,Ng,teacher,North High\nbob@example.org,Bob,Lee,sped_lead,North High",
    validate: api.validateTeacherImport,
    run: api.runTeacherImport,
  },
};

interface RunSummary {
  created?: number;
  updated: number;
  assigned?: number;
  invited?: number;
  alreadyInvited?: number;
  emailsSent?: number;
  totalValid: number;
  unresolvedSchools?: string[];
  /** Ids of persisted schools (schools import only) — reconciles the batch. */
  createdIds?: string[];
}

/** Service outage vs unreadable file need DIFFERENT user actions (F18). */
type ValFailure = { kind: "service" | "parse"; detail?: string };

const classifyFailure = (code?: string, message?: string): ValFailure =>
  /UNCONFIGURED|NETWORK|TIMEOUT|HTTP_5|MOCK_5XX/i.test(code ?? "")
    ? { kind: "service", detail: message }
    : { kind: "parse", detail: message };

/** Full issue list as a client-side CSV blob download (D-10) — the on-screen
 * list caps at 50 rows, the download never does. */
function issuesCsv(validation: EntityImportValidation): string {
  if (validation.errorReportCsv) return validation.errorReportCsv;
  const esc = (s: string) => `"${String(s).replace(/"/g, '""')}"`;
  return [
    "row,field,level,code,message",
    ...validation.issues.map((i) => [i.rowNumber, esc(i.field), i.level, esc(i.code), esc(i.message)].join(",")),
  ].join("\n") + "\n";
}

/**
 * Reusable enterprise bulk-import wizard for schools/teachers. Validate a CSV
 * (preview per-row issues), then run the idempotent upsert. Tenant scope is
 * derived server-side from the admin's JWT — no ids are entered here. The
 * decision point states BOTH counts (imported + skipped) and offers the full
 * issue report; nothing is skipped silently (F17).
 */
export function CsvBulkImport({ entity, breadcrumbs = [] }: { entity: Entity; breadcrumbs?: AdminPageBreadcrumb[] }) {
  const c = CONFIG[entity];
  const [csvText, setCsvText] = React.useState("");
  const [validation, setValidation] = React.useState<EntityImportValidation | null>(null);
  const [valFailure, setValFailure] = React.useState<ValFailure | null>(null);
  const [validating, setValidating] = React.useState(false);
  const [running, setRunning] = React.useState(false);
  const [result, setResult] = React.useState<RunSummary | null>(null);
  const [runError, setRunError] = React.useState<ValFailure | null>(null);

  function reset() {
    setValidation(null);
    setValFailure(null);
    setResult(null);
    setRunError(null);
  }

  async function onFile(e: React.ChangeEvent<HTMLInputElement>) {
    const f = e.target.files?.[0];
    if (!f) return;
    setCsvText(await f.text());
    reset();
  }

  async function validate() {
    if (!csvText.trim()) return;
    setValidating(true);
    setResult(null);
    const r = await c.validate(csvText);
    if (r.status === "success" && r.data) {
      setValidation(r.data);
      setValFailure(null);
    } else {
      setValidation(null);
      const err = r.status === "error" ? (r as { error?: { code?: string; message?: string } }).error : undefined;
      setValFailure(classifyFailure(err?.code, err?.message));
    }
    setValidating(false);
  }

  async function run() {
    if (!csvText.trim()) return;
    setRunning(true);
    setRunError(null);
    const r = await c.run(csvText);
    if (r.status === "success" && r.data) {
      const data = r.data as RunSummary;
      setResult(data);
      // Best-effort: record this run in the district provisioning history so the
      // hub shows a real batch outcome with row-level errors. A failure here
      // never implies the import failed — the entities are already committed.
      // Only the SCHOOLS import produces real entity rows (in the `schools`
      // table the backend reconcile queries), so pass createdIds there. The
      // teachers import creates INVITES (accounts are created on accept), which
      // the users-table reconcile can't confirm — its receipt is the
      // Invitations page the success panel links to (F20).
      if (entity === "schools") {
        void api
          .recordProvisioningBatch({
            type: "schools_import",
            totalRows: validation?.summary.totalRows ?? data.totalValid,
            successRows: data.totalValid,
            errorRows: validation?.summary.errorRows ?? 0,
            createdIds: data.createdIds ?? [],
            rows: (validation?.issues ?? []).map((iss) => ({
              rowNumber: iss.rowNumber,
              field: iss.field,
              level: iss.level,
              code: iss.code,
              message: iss.message,
            })),
          })
          .catch(() => {});
      }
    } else {
      const err = (r as { error?: { code?: string; message?: string } }).error;
      setRunError(classifyFailure(err?.code, err?.message));
    }
    setRunning(false);
  }

  function downloadIssues() {
    if (!validation) return;
    const blob = new Blob([issuesCsv(validation)], { type: "text/csv" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `${entity}-import-issues.csv`;
    a.click();
    URL.revokeObjectURL(a.href);
  }

  const canImport = validation && validation.missingColumns.length === 0 && validation.summary.validRows > 0;
  const skipped = validation?.summary.errorRows ?? 0;

  return (
    <div className="space-y-5">
      <AdminPageHeader
        title={c.title}
        description={c.blurb}
        breadcrumbs={[...breadcrumbs, { label: c.title }]}
      />

      <div className="rounded-2xl border border-plane-200 bg-white p-4">
        <div className="flex flex-wrap items-center gap-3">
          <input type="file" accept=".csv,text/csv" onChange={onFile} className="text-sm" aria-label="CSV file" />
          <a
            href={`data:text/csv;charset=utf-8,${encodeURIComponent(c.columns.join(",") + "\n")}`}
            download={`${entity}-template.csv`}
            className="text-sm font-semibold text-aivo-primary underline"
          >
            Download template
          </a>
        </div>
        <p className="mt-2 text-xs text-muted">
          Columns: <code>{c.columns.join(", ")}</code>
        </p>
        <label htmlFor={`${entity}-csv-text`} className="mt-3 block text-sm font-bold text-ink">
          Or paste CSV rows
        </label>
        <textarea
          id={`${entity}-csv-text`}
          value={csvText}
          onChange={(e) => {
            setCsvText(e.target.value);
            reset();
          }}
          placeholder={c.sample}
          rows={6}
          className="mt-1.5 w-full rounded-sm border border-plane-200 p-3 font-mono text-xs text-ink outline-none focus:border-aivo-primary-light"
        />
        <div className="mt-3 flex flex-wrap items-center gap-2.5">
          <button
            onClick={validate}
            disabled={!csvText.trim() || validating}
            className="inline-flex h-9 items-center rounded-sm bg-slate-100 px-4 text-sm font-bold text-ink disabled:opacity-50"
          >
            {validating ? "Validating…" : "Validate"}
          </button>
          <button
            onClick={run}
            disabled={!canImport || running}
            className="inline-flex h-9 items-center rounded-sm bg-aivo-primary px-4 text-sm font-bold text-white  disabled:opacity-40"
          >
            {running ? "Importing…" : `Import ${validation?.summary.validRows ?? ""} valid row${(validation?.summary.validRows ?? 0) === 1 ? "" : "s"}`}
          </button>
          {/* The decision point never hides the skip (F17). */}
          {canImport && skipped > 0 ? (
            <span className="inline-flex items-center gap-1.5 text-sm font-bold text-internal" role="status">
              <AlertTriangle className="h-4 w-4" aria-hidden />
              {skipped} row{skipped === 1 ? "" : "s"} with errors will be skipped —{" "}
              <button onClick={downloadIssues} className="underline">
                download issues.csv
              </button>
            </span>
          ) : null}
        </div>
      </div>

      {valFailure ? (
        valFailure.kind === "service" ? (
          <div role="alert" className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-semibold text-error">
            The admin backend is unavailable — your file was not checked. Try Validate again in a moment; the CSV itself may be fine.
          </div>
        ) : (
          <div role="alert" className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm font-semibold text-amber-800">
            The CSV could not be read{valFailure.detail ? ` — ${valFailure.detail}` : ""}. Fix the file (check the header row and column
            separators) and validate again.
          </div>
        )
      ) : null}

      {validation ? (
        <div className="rounded-2xl border border-plane-200 bg-white p-4">
          <div className="flex flex-wrap items-center gap-4 text-sm">
            <span><b className="text-ink">{validation.summary.totalRows}</b> rows</span>
            <span className="text-emerald-700"><b>{validation.summary.validRows}</b> valid</span>
            <span className={cn(validation.summary.errorRows ? "text-internal" : "text-slate-400")}>
              <b>{validation.summary.errorRows}</b> with errors
            </span>
            <span className="text-amber-600"><b>{validation.summary.warningRows}</b> warnings</span>
            {validation.issues.length > 0 ? (
              <button onClick={downloadIssues} className="ml-auto text-sm font-bold text-aivo-primary underline">
                Download full issue report ({validation.issues.length})
              </button>
            ) : null}
          </div>
          {validation.missingColumns.length ? (
            <p className="mt-2 text-sm font-semibold text-internal">
              Missing required columns: {validation.missingColumns.join(", ")}
            </p>
          ) : null}
          {validation.issues.length ? (
            <ul className="mt-3 max-h-64 space-y-1 overflow-auto text-xs">
              {validation.issues.slice(0, MAX_ISSUES_SHOWN).map((iss, i) => (
                <li key={i} className={cn("flex items-start gap-1.5", iss.level === "error" ? "text-internal" : "text-amber-600")}>
                  {/* Severity carries a word + glyph, never color alone (F19). */}
                  {iss.level === "error" ? (
                    <AlertCircle className="mt-px h-3.5 w-3.5 shrink-0" aria-hidden />
                  ) : (
                    <AlertTriangle className="mt-px h-3.5 w-3.5 shrink-0" aria-hidden />
                  )}
                  <span>
                    <b className="uppercase">{iss.level}</b> · Row {iss.rowNumber} · {iss.field}: {iss.message}
                  </span>
                </li>
              ))}
              {validation.issues.length > MAX_ISSUES_SHOWN ? (
                <li className="text-slate-400">
                  …and {validation.issues.length - MAX_ISSUES_SHOWN} more —{" "}
                  <button onClick={downloadIssues} className="font-bold text-aivo-primary underline">download the full list</button>
                </li>
              ) : null}
            </ul>
          ) : null}
        </div>
      ) : null}

      {runError ? (
        runError.kind === "service" ? (
          <div role="alert" className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-semibold text-error">
            Import failed — the admin backend is unavailable. Please retry; no partial duplicates are created (the import is idempotent).
          </div>
        ) : (
          <div role="alert" className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-semibold text-error">
            Import failed{runError.detail ? ` — ${runError.detail}` : ""}. No partial duplicates are created (the import is idempotent).
          </div>
        )
      ) : null}

      {result ? (
        <div className="rounded-2xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-800">
          <p className="font-bold">Import complete</p>
          <p className="mt-1">
            {[
              typeof result.invited === "number" ? `${result.invited} invited` : null,
              typeof result.emailsSent === "number" ? `${result.emailsSent} invite emails sent` : null,
              typeof result.created === "number" ? `${result.created} created` : null,
              `${result.updated} updated`,
              typeof result.assigned === "number" ? `${result.assigned} assigned to schools` : null,
              `${result.totalValid} processed`,
            ]
              .filter(Boolean)
              .join(" · ")}
          </p>
          {entity === "teachers" ? (
            <p className="mt-1 text-sm text-emerald-700">
              Invited teachers receive an email to set their password; their account is created when
              they accept. The batch receipt is the pending-invite list —{" "}
              <Link href="/admin/district/invitations" className="font-bold underline">
                review it on Invitations
              </Link>
              .
            </p>
          ) : null}
          {result.unresolvedSchools && result.unresolvedSchools.length ? (
            <p className="mt-1 text-amber-700">
              Unmatched school names (no assignment made): {result.unresolvedSchools.join(", ")}. Import those
              schools first, then re-run.
            </p>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
