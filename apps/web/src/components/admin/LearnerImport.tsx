"use client";

import * as React from "react";
import { useTranslations } from "next-intl";
import * as api from "@/lib/api";
import type { LearnerImportJob, LearnerImportValidation } from "@/lib/api";
import { cn } from "@/lib/cn";
import { ErrorState } from "@/components/states/ErrorState";

const MAX_ISSUES_SHOWN = 50;

/**
 * School learner import — real, school-scoped bulk import. Validate a CSV
 * (POST .../import/validate), preview the per-row issues, then run the
 * resumable chunked import (POST .../import/run) and poll the job
 * (GET .../import/:jobId) to completion. The backend pins non-platform admins
 * to their own school and writes a WORM audit event when the job finishes.
 */
export function LearnerImport({ schoolId }: { schoolId: string | null }) {
  const t = useTranslations("admin.school.pages");
  const tc = useTranslations("common");

  const [csvText, setCsvText] = React.useState("");
  const [validation, setValidation] = React.useState<LearnerImportValidation | null>(null);
  const [valError, setValError] = React.useState(false);
  const [validating, setValidating] = React.useState(false);
  const [job, setJob] = React.useState<LearnerImportJob | null>(null);
  const [running, setRunning] = React.useState(false);

  // Screen-reader narration of the bulk-operation lifecycle (Prompt 5,
  // item 9): validation outcome, import start, coarse progress milestones
  // (quarters — a 1.2s poll must not turn into a live-region firehose) and
  // the terminal result all land in one polite status region.
  const live = React.useRef<HTMLDivElement>(null);
  const lastMilestone = React.useRef(-1);
  const announce = React.useCallback((text: string) => {
    if (live.current) live.current.textContent = text;
  }, []);
  React.useEffect(() => {
    if (!job) return;
    if (job.status === "running") {
      const { done, total } = job.progress;
      const milestone = total > 0 ? Math.floor((done / total) * 4) : 0;
      if (milestone > lastMilestone.current) {
        lastMilestone.current = milestone;
        announce(t("importProgress", { done, total }));
      }
    } else if (job.status === "done") {
      announce(
        t("importAnnounceDone", {
          created: job.progress.created,
          updated: job.progress.updated,
          skipped: job.progress.skipped,
        }),
      );
    } else if (job.status === "failed") {
      announce(t("importAnnounceFailed"));
    }
  }, [job, t, announce]);

  function resetDownstream() {
    setValidation(null);
    setValError(false);
    setJob(null);
  }

  async function onFile(e: React.ChangeEvent<HTMLInputElement>) {
    const f = e.target.files?.[0];
    if (!f) return;
    const text = await f.text();
    setCsvText(text);
    resetDownstream();
  }

  async function validate() {
    if (!schoolId || !csvText.trim()) return;
    setValidating(true);
    setJob(null);
    const r = await api.validateLearnerImport(schoolId, csvText);
    if (r.status === "success" && r.data) {
      setValidation(r.data);
      setValError(false);
      announce(
        t("importAnnounceValidated", {
          valid: r.data.summary.validRows,
          errors: r.data.summary.errorRows,
          warnings: r.data.summary.warningRows,
        }),
      );
    } else {
      setValidation(null);
      setValError(true);
    }
    setValidating(false);
  }

  async function run() {
    if (!schoolId || !csvText.trim()) return;
    setRunning(true);
    lastMilestone.current = -1;
    const r = await api.runLearnerImport(schoolId, csvText);
    if (r.status === "success" && r.data) setJob(r.data);
    setRunning(false);
  }

  function startOver() {
    setCsvText("");
    resetDownstream();
  }

  // Poll the running job to completion.
  React.useEffect(() => {
    if (!schoolId || !job || job.status !== "running") return;
    let alive = true;
    const id = setInterval(async () => {
      const r = await api.getLearnerImportJob(schoolId, job.jobId);
      if (alive && r.status === "success" && r.data) setJob(r.data);
    }, 1200);
    return () => {
      alive = false;
      clearInterval(id);
    };
  }, [schoolId, job?.jobId, job?.status]);

  const v = validation;
  const importable = v
    ? v.summary.errorRows === 0 && v.missingColumns.length === 0 && v.summary.validRows > 0
    : false;
  const shownIssues = v ? v.issues.slice(0, MAX_ISSUES_SHOWN) : [];
  const hiddenIssues = v ? Math.max(0, v.issues.length - MAX_ISSUES_SHOWN) : 0;

  const tiles = v
    ? [
        { label: t("totalRows"), value: v.summary.totalRows, tone: "text-ink" },
        { label: t("validRows"), value: v.summary.validRows, tone: "text-emerald-600" },
        { label: t("errorRows"), value: v.summary.errorRows, tone: "text-red-600" },
        { label: t("warningRows"), value: v.summary.warningRows, tone: "text-amber-600" },
      ]
    : [];

  return (
    <div>
      <h1 className="font-heading text-[28px] font-bold text-ink">{t("importTitle")}</h1>
      <p className="mb-5 text-sm text-muted-faint">{t("importSub")}</p>

      <div ref={live} role="status" aria-live="polite" className="sr-only" />

      {/* input */}
      <div className="mb-5 rounded-[18px] border border-default bg-card p-5 shadow-card">
        <label htmlFor="learner-import-file" className="text-xs font-extrabold text-muted">{t("chooseFile")}</label>
        <input
          id="learner-import-file"
          type="file"
          accept=".csv,text/csv"
          onChange={onFile}
          className="mt-1 block w-full text-[13px] text-muted-strong file:mr-3 file:rounded-[10px] file:border-0 file:bg-primary/10 file:px-3 file:py-2 file:text-[13px] file:font-extrabold file:text-primary hover:file:bg-primary/15"
        />
        <label htmlFor="learner-import-csv" className="mt-3 block text-xs font-extrabold text-muted">{t("orPaste")}</label>
        <textarea
          id="learner-import-csv"
          value={csvText}
          onChange={(e) => {
            setCsvText(e.target.value);
            resetDownstream();
          }}
          placeholder={t("pastePlaceholder")}
          rows={6}
          className="mt-1 w-full rounded-[12px] border border-default bg-surface px-3 py-2 font-mono text-[12.5px] text-ink outline-none focus-visible:ring-2 focus-visible:ring-primary"
        />
        <button
          type="button"
          onClick={validate}
          disabled={!csvText.trim() || validating}
          className="mt-3 rounded-[12px] bg-primary px-4 py-2 text-[13px] font-extrabold text-white transition-opacity hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
        >
          {validating ? t("validating") : t("validate")}
        </button>
      </div>

      {valError && (
        <div className="mb-5">
          <ErrorState
            onRetry={validate}
            retryLabel={tc("actions.tryAgain")}
            helpLabel={tc("actions.getHelp")}
          />
        </div>
      )}

      {/* validation result */}
      {v && (
        <div className="mb-5 rounded-[18px] border border-default bg-card p-5 shadow-card">
          <div className="mb-3.5 font-heading text-base font-bold text-ink">{t("summaryTitle")}</div>
          <div className="grid gap-3.5 sm:grid-cols-2 lg:grid-cols-4">
            {tiles.map((tile) => (
              <div key={tile.label} className="rounded-[14px] border border-subtle bg-surface p-3.5">
                <div className="text-xs font-extrabold text-muted">{tile.label}</div>
                <div className={cn("mt-0.5 font-heading text-[22px] font-bold", tile.tone)}>
                  {tile.value.toLocaleString()}
                </div>
              </div>
            ))}
          </div>

          {v.missingColumns.length > 0 && (
            <div className="mt-4 rounded-[12px] border border-red-200 bg-red-50 px-4 py-3 text-[13px] text-red-700">
              <span className="font-extrabold">{t("missingColumns")}:</span>{" "}
              {v.missingColumns.join(", ")}
            </div>
          )}

          {/* issues */}
          <div className="mt-4 font-heading text-sm font-bold text-ink">{t("issuesTitle")}</div>
          {v.issues.length === 0 ? (
            <p className="mt-1 text-[13px] text-emerald-600">{t("noIssues")}</p>
          ) : (
            <div className="mt-2 overflow-x-auto">
              <table aria-label={t("issuesTitle")} className="w-full min-w-[640px] border-collapse text-[13px]">
                <thead>
                  <tr className="border-b border-subtle text-left text-[11px] font-extrabold uppercase tracking-wide text-muted-faint">
                    <th scope="col" className="py-2.5 pr-4">{t("rowCol")}</th>
                    <th scope="col" className="py-2.5 pr-4">{t("fieldCol")}</th>
                    <th scope="col" className="py-2.5 pr-4">{t("levelCol")}</th>
                    <th scope="col" className="py-2.5 pr-4">{t("messageCol")}</th>
                  </tr>
                </thead>
                <tbody>
                  {shownIssues.map((iss, i) => (
                    <tr key={`${iss.rowNumber}-${iss.field}-${i}`} className="border-b border-subtle last:border-0">
                      <td className="py-2.5 pr-4 text-muted-strong">{iss.rowNumber}</td>
                      <td className="py-2.5 pr-4 font-bold text-ink">{iss.field}</td>
                      <td className="py-2.5 pr-4">
                        <span
                          className={cn(
                            "rounded-full px-2 py-0.5 text-[11px] font-extrabold",
                            iss.level === "error"
                              ? "bg-red-50 text-red-700"
                              : "bg-amber-50 text-amber-700",
                          )}
                        >
                          {iss.level === "error" ? t("errorRows") : t("warningRows")}
                        </span>
                      </td>
                      <td className="py-2.5 pr-4 text-muted-strong">{iss.message}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              {hiddenIssues > 0 && (
                <p className="mt-2 text-[12px] text-muted-faint">+{hiddenIssues.toLocaleString()}…</p>
              )}
            </div>
          )}

          {/* import action */}
          <div className="mt-5 border-t border-subtle pt-4">
            {importable ? (
              <button
                type="button"
                onClick={run}
                disabled={running || (job?.status === "running")}
                className="rounded-[12px] bg-primary px-4 py-2 text-[13px] font-extrabold text-white transition-opacity hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
              >
                {running || job?.status === "running"
                  ? t("importing")
                  : t("importBtn", { count: v.summary.validRows })}
              </button>
            ) : (
              <p className="text-[13px] font-bold text-amber-600">{t("fixErrorsHint")}</p>
            )}
          </div>
        </div>
      )}

      {/* job progress / result */}
      {job && (
        <div aria-busy={job.status === "running"} className="rounded-[18px] border border-default bg-card p-5 shadow-card">
          {job.status === "failed" ? (
            <>
              <div className="font-heading text-base font-bold text-red-600">{t("importFailed")}</div>
              {job.errors && job.errors.length > 0 && (
                <p className="mt-1 text-[13px] text-muted-strong">{job.errors.join("; ")}</p>
              )}
            </>
          ) : (
            <>
              <div className="font-heading text-base font-bold text-ink">
                {job.status === "done" ? t("importDoneTitle") : t("importing")}
              </div>
              {job.status === "running" && (
                <div className="mt-3">
                  <div
                    role="progressbar"
                    aria-label={t("importProgressLabel")}
                    aria-valuemin={0}
                    aria-valuemax={job.progress.total}
                    aria-valuenow={job.progress.done}
                    className="h-2 w-full overflow-hidden rounded-full bg-surface"
                  >
                    <div
                      className="h-full rounded-full bg-primary transition-[width] duration-300 motion-reduce:transition-none"
                      style={{
                        width:
                          job.progress.total > 0
                            ? `${Math.min(100, (job.progress.done / job.progress.total) * 100)}%`
                            : "0%",
                      }}
                    />
                  </div>
                  <p className="mt-1.5 text-[12.5px] font-bold text-muted-strong">
                    {t("importProgress", { done: job.progress.done, total: job.progress.total })}
                  </p>
                </div>
              )}
              <div className="mt-3 grid gap-3.5 sm:grid-cols-3">
                <ResultStat label={t("created")} value={job.progress.created} tone="text-emerald-600" />
                <ResultStat label={t("updated")} value={job.progress.updated} tone="text-sky-600" />
                <ResultStat label={t("skipped")} value={job.progress.skipped} tone="text-muted-strong" />
              </div>
            </>
          )}
          <button
            type="button"
            onClick={startOver}
            className="mt-4 rounded-[12px] border border-default bg-card px-4 py-2 text-[13px] font-extrabold text-muted-strong transition-colors hover:border-primary/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
          >
            {t("startOver")}
          </button>
        </div>
      )}
    </div>
  );
}

function ResultStat({ label, value, tone }: { label: string; value: number; tone: string }) {
  return (
    <div className="rounded-[14px] border border-subtle bg-surface p-3.5">
      <div className="text-xs font-extrabold text-muted">{label}</div>
      <div className={cn("mt-0.5 font-heading text-[22px] font-bold", tone)}>{value.toLocaleString()}</div>
    </div>
  );
}
