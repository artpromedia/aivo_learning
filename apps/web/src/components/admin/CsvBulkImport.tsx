"use client";

import * as React from "react";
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
    run: (csv: string) => Promise<{ status: string; data?: unknown }>;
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

/**
 * Reusable enterprise bulk-import wizard for schools/teachers. Validate a CSV
 * (preview per-row issues), then run the idempotent upsert. Tenant scope is
 * derived server-side from the admin's JWT — no ids are entered here.
 */
export function CsvBulkImport({ entity }: { entity: Entity }) {
  const c = CONFIG[entity];
  const [csvText, setCsvText] = React.useState("");
  const [validation, setValidation] = React.useState<EntityImportValidation | null>(null);
  const [valError, setValError] = React.useState(false);
  const [validating, setValidating] = React.useState(false);
  const [running, setRunning] = React.useState(false);
  const [result, setResult] = React.useState<RunSummary | null>(null);
  const [runError, setRunError] = React.useState(false);

  function reset() {
    setValidation(null);
    setValError(false);
    setResult(null);
    setRunError(false);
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
      setValError(false);
    } else {
      setValidation(null);
      setValError(true);
    }
    setValidating(false);
  }

  async function run() {
    if (!csvText.trim()) return;
    setRunning(true);
    setRunError(false);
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
      // the users-table reconcile can't confirm — so we don't record a
      // provisioning batch for teachers rather than log a false "failed".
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
    } else setRunError(true);
    setRunning(false);
  }

  const canImport = validation && validation.missingColumns.length === 0 && validation.summary.validRows > 0;

  return (
    <div className="space-y-5">
      <header>
        <h1 className="font-heading text-xl font-semibold text-ink">{c.title}</h1>
        <p className="mt-1 max-w-2xl text-sm text-slate-500">{c.blurb}</p>
      </header>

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
        <p className="mt-2 text-xs text-slate-400">
          Columns: <code>{c.columns.join(", ")}</code>
        </p>
        <textarea
          value={csvText}
          onChange={(e) => {
            setCsvText(e.target.value);
            reset();
          }}
          placeholder={c.sample}
          rows={6}
          className="mt-3 w-full rounded-xl border border-plane-200 p-3 font-mono text-xs text-ink outline-none focus:border-aivo-primary-light"
        />
        <div className="mt-3 flex gap-2.5">
          <button
            onClick={validate}
            disabled={!csvText.trim() || validating}
            className="inline-flex h-9 items-center rounded-xl bg-slate-100 px-4 text-sm font-bold text-ink disabled:opacity-50"
          >
            {validating ? "Validating…" : "Validate"}
          </button>
          <button
            onClick={run}
            disabled={!canImport || running}
            className="inline-flex h-9 items-center rounded-xl bg-aivo-primary px-4 text-sm font-bold text-white shadow-purple disabled:opacity-40"
          >
            {running ? "Importing…" : `Import ${validation?.summary.validRows ?? ""} ${entity}`}
          </button>
        </div>
      </div>

      {valError ? (
        <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-semibold text-error">
          Validation failed — the admin backend is unavailable or the CSV could not be read.
        </div>
      ) : null}

      {validation ? (
        <div className="rounded-2xl border border-plane-200 bg-white p-4">
          <div className="flex flex-wrap gap-4 text-sm">
            <span><b className="text-ink">{validation.summary.totalRows}</b> rows</span>
            <span className="text-emerald-700"><b>{validation.summary.validRows}</b> valid</span>
            <span className={cn(validation.summary.errorRows ? "text-internal" : "text-slate-400")}>
              <b>{validation.summary.errorRows}</b> with errors
            </span>
            <span className="text-amber-600"><b>{validation.summary.warningRows}</b> warnings</span>
          </div>
          {validation.missingColumns.length ? (
            <p className="mt-2 text-sm font-semibold text-internal">
              Missing required columns: {validation.missingColumns.join(", ")}
            </p>
          ) : null}
          {validation.issues.length ? (
            <ul className="mt-3 max-h-64 space-y-1 overflow-auto text-xs">
              {validation.issues.slice(0, MAX_ISSUES_SHOWN).map((iss, i) => (
                <li key={i} className={iss.level === "error" ? "text-internal" : "text-amber-600"}>
                  Row {iss.rowNumber} · {iss.field}: {iss.message}
                </li>
              ))}
              {validation.issues.length > MAX_ISSUES_SHOWN ? (
                <li className="text-slate-400">…and {validation.issues.length - MAX_ISSUES_SHOWN} more</li>
              ) : null}
            </ul>
          ) : null}
        </div>
      ) : null}

      {runError ? (
        <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-semibold text-error">
          Import failed — please retry. No partial duplicates are created (the import is idempotent).
        </div>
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
            <p className="mt-1 text-[13px] text-emerald-700">
              Invited teachers receive an email to set their password; their account is created when
              they accept.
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
