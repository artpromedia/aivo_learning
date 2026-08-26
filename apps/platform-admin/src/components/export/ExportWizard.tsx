"use client";

import { useMemo, useState } from "react";
import { ChevronLeft, ChevronRight, Lock, ShieldCheck, TriangleAlert } from "lucide-react";
import {
  exportPolicyFor, type ExportDatasetId, type ExportPolicy,
} from "@aivo/admin-contracts/export-policy";
import { COPY } from "@/copy";
import { cn } from "@/lib/cn";
import { DialogTrap } from "@aivo/overlay-kit";

/**
 * ExportWizard (admin design doc 10, gap D; board 1d).
 *
 * Ten back-navigable steps with state preserved:
 *   dataset → scope confirm → fields → filters → estimate → reason →
 *   reference → handling ack → fresh step-up → submit.
 *
 * The rules the wizard makes impossible to skip:
 *   · fields the policy strips are LISTED, greyed, with the removing policy
 *     named — absence is explained, not silent;
 *   · the row estimate is a server figure; above the policy threshold the
 *     submit is flagged for review, and the wizard says so before submit;
 *   · a reason is always required; a reference when the policy says so;
 *   · sensitive datasets end in a FRESH `data:export` step-up — an existing
 *     grant for another scope does not carry;
 *   · submit produces a JOB (queued), never a file. Downloads come later,
 *     short-lived and individually audited, from the job card.
 */

export interface ExportField {
  key: string;
  label: string;
}

export interface ExportSubmission {
  dataset: ExportDatasetId;
  fields: readonly string[];
  filters: string;
  reason: string;
  reference: string | null;
}

const STEPS = COPY.export.steps;

export function ExportWizard({
  datasets,
  availableFields,
  scopeSummary,
  estimateRows,
  requiresStepUp,
  onStepUp,
  onSubmit,
  onClose,
}: {
  /** Datasets this console may offer (already role-filtered by the caller). */
  datasets: readonly ExportDatasetId[];
  /** Exportable fields per dataset (policy-removed ones are derived, not passed). */
  availableFields: (dataset: ExportDatasetId) => readonly ExportField[];
  /** Scope chips ("Production · all tenants", "Lakeview USD"). */
  scopeSummary: string;
  /** Server row estimate for the current selection; null while estimating. */
  estimateRows: (submission: Omit<ExportSubmission, "reason" | "reference">) => Promise<number>;
  requiresStepUp: (dataset: ExportDatasetId) => boolean;
  /** Runs the step-up dialog; resolves the EXACT identity-issued grant on
   *  elevation (round 10), or null when the operator cancels/fails. */
  onStepUp: (operation: "data.export") => Promise<string | null>;
  /** Submits the job; resolves the queued job id. The single-use step-up
   *  grant (when the dataset required one) is passed through explicitly. */
  onSubmit: (submission: ExportSubmission, stepUpToken?: string) => Promise<string>;
  onClose: () => void;
}) {
  const [step, setStep] = useState(0);
  const [dataset, setDataset] = useState<ExportDatasetId | null>(datasets[0] ?? null);
  const [fields, setFields] = useState<Record<string, boolean>>({});
  const [filters, setFilters] = useState("");
  const [estimate, setEstimate] = useState<number | null>(null);
  const [estimateFailed, setEstimateFailed] = useState(false);
  const [reason, setReason] = useState("");
  const [reference, setReference] = useState("");
  const [ack, setAck] = useState(false);
  /** The exact identity-issued step-up grant, held until submit (round 10). */
  const [grant, setGrant] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [jobId, setJobId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const policy: ExportPolicy | null = useMemo(
    () => (dataset ? exportPolicyFor(dataset) : null),
    [dataset],
  );
  const chosenFields = useMemo(
    () => Object.keys(fields).filter((key) => fields[key]),
    [fields],
  );
  const needsReference = policy ? policy.requiresReference !== "none" : false;
  const overThreshold =
    policy?.reviewThreshold != null && estimate != null && estimate > policy.reviewThreshold;

  const canAdvance = (): boolean => {
    switch (step) {
      case 0: return dataset !== null;
      case 2: return chosenFields.length > 0;
      case 4: return estimate !== null || estimateFailed;
      case 5: return reason.trim().length >= 5;
      case 6: return !needsReference || reference.trim().length > 0;
      case 7: return !policy?.retentionNotice || ack;
      case 8: return !policy || !requiresStepUp(policy.dataset) || grant !== null;
      default: return true;
    }
  };

  const advance = async () => {
    setError(null);
    // Entering the estimate step kicks off the server estimate.
    if (step === 3 && dataset) {
      setEstimate(null);
      setEstimateFailed(false);
      estimateRows({ dataset, fields: chosenFields, filters }).then(
        (rows) => setEstimate(rows),
        () => setEstimateFailed(true),
      );
    }
    setStep((s) => Math.min(s + 1, STEPS.length - 1));
  };

  const runStepUp = async () => {
    setError(null);
    // Hold the EXACT identity-issued grant (round 10) — submit passes it
    // through explicitly; nothing is parked on the session.
    const token = await onStepUp("data.export").catch(() => null);
    setGrant(token);
    if (!token) setError(COPY.stepUp.expiredMidFlow);
  };

  const submit = async () => {
    if (!dataset) return;
    setSubmitting(true);
    setError(null);
    try {
      const id = await onSubmit(
        {
          dataset,
          fields: chosenFields,
          filters,
          reason: reason.trim(),
          reference: needsReference ? reference.trim() : null,
        },
        grant ?? undefined,
      );
      setJobId(id);
    } catch {
      // Failure keeps the wizard open with everything preserved (doc 12).
      setError(COPY.lifecycle.failed);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div role="dialog" aria-modal="true" aria-label={COPY.export.title} className="fixed inset-0 z-[120] flex items-center justify-center">
      <DialogTrap onClose={onClose} />
      <div className="absolute inset-0 bg-ink/40" onClick={jobId ? onClose : undefined} />
      <div className="relative m-4 flex max-h-[90vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-plane-200 bg-white shadow-xl">
        <header className="border-b border-plane-100 px-5 py-3.5">
          <h2 className="font-heading text-[16px] font-semibold text-ink">{COPY.export.title}</h2>
          <ol className="mt-2 flex flex-wrap gap-1" aria-label="Steps">
            {STEPS.map((label, i) => (
              <li
                key={label}
                aria-current={i === step ? "step" : undefined}
                className={cn(
                  "rounded-full px-2 py-0.5 text-[10px] font-extrabold",
                  i === step ? "bg-aivo-primary text-white"
                  : i < step ? "bg-aivo-primary/10 text-aivo-primary-dark"
                  : "bg-plane-100 text-slate-400",
                )}
              >
                {i + 1} {label}
              </li>
            ))}
          </ol>
        </header>

        <div className="min-h-0 flex-1 overflow-y-auto px-5 py-4">
          {jobId ? (
            <JobQueuedPanel jobId={jobId} />
          ) : (
            <>
              {step === 0 ? (
                <fieldset>
                  <legend className="sr-only">{COPY.export.steps[0]}</legend>
                  <div className="space-y-2">
                    {datasets.map((id) => (
                      <label key={id} className={cn(
                        "flex cursor-pointer items-center gap-3 rounded-xl border px-3.5 py-2.5",
                        dataset === id ? "border-aivo-primary bg-aivo-primary/5" : "border-plane-200 hover:bg-plane-50",
                      )}>
                        <input
                          type="radio"
                          name="dataset"
                          checked={dataset === id}
                          onChange={() => { setDataset(id); setFields({}); setGrant(null); }}
                          className="h-4 w-4 accent-aivo-primary"
                        />
                        <span className="text-[13px] font-bold text-ink">{id}</span>
                        {exportPolicyFor(id).requiresStepUp ? (
                          <span className="ml-auto inline-flex items-center gap-1 text-[10.5px] font-extrabold text-perm-stepup-fg">
                            <ShieldCheck className="h-3 w-3" aria-hidden /> {COPY.stepUp.required}
                          </span>
                        ) : null}
                      </label>
                    ))}
                  </div>
                </fieldset>
              ) : null}

              {step === 1 ? (
                <div>
                  <p className="text-[13px] text-slate-600">This export is scoped to:</p>
                  <p className="mt-2 inline-flex rounded-full border border-plane-200 bg-plane-50 px-3 py-1 text-[12.5px] font-extrabold text-slate-700">
                    {scopeSummary}
                  </p>
                  <p className="mt-3 text-[12px] text-slate-400">
                    Scope is pinned server-side — rows outside it are never present, whatever the filters say.
                  </p>
                </div>
              ) : null}

              {step === 2 && policy ? (
                <fieldset>
                  <legend className="mb-2 text-[12.5px] font-bold text-slate-600">Choose fields</legend>
                  <div className="space-y-1.5">
                    {availableFields(policy.dataset).map((field) => (
                      <label key={field.key} className="flex items-center gap-2.5 text-[13px] text-slate-700">
                        <input
                          type="checkbox"
                          checked={!!fields[field.key]}
                          onChange={() => setFields((f) => ({ ...f, [field.key]: !f[field.key] }))}
                          className="h-4 w-4 accent-aivo-primary"
                        />
                        {field.label}
                      </label>
                    ))}
                    {/* Policy-removed fields: greyed, named, unmistakably absent. */}
                    {policy.removedFields.map((removed) => (
                      <div key={removed.field} className="flex items-center gap-2.5 text-[13px] text-slate-400">
                        <Lock className="h-4 w-4 shrink-0 text-perm-denied-fg" aria-hidden />
                        <span className="line-through">{removed.field}</span>
                        <span className="rounded-full bg-perm-denied-bg px-2 py-0.5 text-[10.5px] font-extrabold text-perm-denied-fg">
                          {COPY.export.fieldRemoved(removed.policy)}
                        </span>
                      </div>
                    ))}
                  </div>
                </fieldset>
              ) : null}

              {step === 3 ? (
                <div>
                  <label htmlFor="export-filters" className="mb-1.5 block text-[12.5px] font-bold text-slate-600">
                    Filters + date range (optional)
                  </label>
                  <input
                    id="export-filters"
                    value={filters}
                    onChange={(e) => setFilters(e.target.value)}
                    placeholder="status:active 2026-01-01..2026-06-30"
                    className="w-full rounded-xl border border-plane-200 px-3.5 py-2.5 text-[13px] text-ink outline-none focus:border-aivo-primary-light"
                  />
                </div>
              ) : null}

              {step === 4 ? (
                <div aria-live="polite">
                  {estimateFailed ? (
                    <p className="text-[13px] font-bold text-freshness-stale">
                      The server estimate is unavailable. You can continue; the job is still policy-checked at generation.
                    </p>
                  ) : estimate === null ? (
                    <p className="text-[13px] text-slate-500">Estimating…</p>
                  ) : (
                    <>
                      <p className="font-heading text-[22px] font-semibold text-ink">{COPY.export.estimate(estimate)}</p>
                      {overThreshold && policy?.reviewThreshold != null ? (
                        <p className="mt-2 flex items-start gap-2 rounded-xl bg-freshness-partial/10 px-3 py-2 text-[12.5px] font-bold text-freshness-stale">
                          <TriangleAlert className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
                          {COPY.export.estimateOverThreshold(policy.reviewThreshold)}
                        </p>
                      ) : null}
                    </>
                  )}
                </div>
              ) : null}

              {step === 5 ? (
                <div>
                  <label htmlFor="export-reason" className="mb-1.5 block text-[12.5px] font-bold text-slate-600">
                    {COPY.stepUp.reasonLabel}
                  </label>
                  <textarea
                    id="export-reason"
                    value={reason}
                    onChange={(e) => setReason(e.target.value)}
                    rows={3}
                    className="w-full resize-y rounded-xl border border-plane-200 px-3.5 py-2.5 text-[13px] text-ink outline-none focus:border-aivo-primary-light"
                  />
                </div>
              ) : null}

              {step === 6 ? (
                needsReference && policy ? (
                  <div>
                    <label htmlFor="export-ref" className="mb-1.5 block text-[12.5px] font-bold text-slate-600">
                      {policy.requiresReference === "legal" ? "Legal / case reference" : policy.requiresReference === "case" ? "Support case reference" : COPY.stepUp.ticketLabel}
                    </label>
                    <input
                      id="export-ref"
                      value={reference}
                      onChange={(e) => setReference(e.target.value)}
                      className="w-full rounded-xl border border-plane-200 px-3.5 py-2.5 font-mono text-[13px] text-ink outline-none focus:border-aivo-primary-light"
                    />
                  </div>
                ) : (
                  <p className="text-[13px] text-slate-500">No reference is required for this dataset.</p>
                )
              ) : null}

              {step === 7 ? (
                policy?.retentionNotice ? (
                  <label className="flex items-start gap-2.5 text-[13px] text-slate-700">
                    <input type="checkbox" checked={ack} onChange={() => setAck((a) => !a)} className="mt-0.5 h-4 w-4 accent-aivo-primary" />
                    {COPY.export.retentionAck}
                  </label>
                ) : (
                  <p className="text-[13px] text-slate-500">Standard handling applies to this dataset.</p>
                )
              ) : null}

              {step === 8 ? (
                policy && requiresStepUp(policy.dataset) ? (
                  <div className="flex flex-col items-start gap-2.5">
                    <p className="text-[13px] text-slate-600">{COPY.stepUp.dialogBody("data.export")}</p>
                    <button
                      type="button"
                      onClick={runStepUp}
                      className={cn(
                        "inline-flex items-center gap-2 rounded-full px-4 py-2 text-[12.5px] font-bold",
                        grant !== null
                          ? "bg-perm-stepup-bg text-perm-stepup-fg"
                          : "bg-aivo-primary text-white shadow-purple hover:bg-aivo-primary-dark",
                      )}
                    >
                      <ShieldCheck className="h-4 w-4" aria-hidden />
                      {grant !== null ? "Verified" : COPY.stepUp.required}
                    </button>
                  </div>
                ) : (
                  <p className="text-[13px] text-slate-500">This dataset does not require verification.</p>
                )
              ) : null}

              {step === 9 ? (
                <div className="space-y-1.5 text-[13px] text-slate-700">
                  <p><b>{dataset}</b> · {chosenFields.length} fields · {scopeSummary}</p>
                  {filters ? <p className="font-mono text-[12px]">{filters}</p> : null}
                  <p className="text-slate-500">{reason}</p>
                  {overThreshold ? (
                    <p className="font-bold text-freshness-stale">Will be held for review after submit.</p>
                  ) : null}
                  <p className="text-[12px] text-slate-400">{COPY.export.downloadAudited}</p>
                </div>
              ) : null}
            </>
          )}

          {error ? (
            <p role="alert" className="mt-3 rounded-lg bg-danger-wash px-3 py-2 text-[12.5px] font-bold text-audit-failed">{error}</p>
          ) : null}
        </div>

        <footer className="flex items-center gap-2 border-t border-plane-100 px-5 py-3">
          <button
            type="button"
            onClick={onClose}
            className="text-[12.5px] font-bold text-slate-400 underline-offset-2 hover:underline"
          >
            {jobId ? "Close" : COPY.destructive.cancel}
          </button>
          {!jobId ? (
            <div className="ml-auto flex items-center gap-2">
              <button
                type="button"
                disabled={step === 0}
                onClick={() => setStep((s) => Math.max(0, s - 1))}
                className="inline-flex items-center gap-1 rounded-full border border-plane-200 px-3.5 py-1.5 text-[12.5px] font-bold text-slate-600 disabled:opacity-40"
              >
                <ChevronLeft className="h-3.5 w-3.5" aria-hidden /> Back
              </button>
              {step < STEPS.length - 1 ? (
                <button
                  type="button"
                  disabled={!canAdvance()}
                  onClick={advance}
                  className="inline-flex items-center gap-1 rounded-full bg-aivo-primary px-4 py-1.5 text-[12.5px] font-bold text-white shadow-purple disabled:opacity-40"
                >
                  Next <ChevronRight className="h-3.5 w-3.5" aria-hidden />
                </button>
              ) : (
                <button
                  type="button"
                  disabled={!canAdvance() || submitting}
                  onClick={submit}
                  className="rounded-full bg-aivo-primary px-4 py-1.5 text-[12.5px] font-bold text-white shadow-purple disabled:opacity-40"
                >
                  {submitting ? COPY.lifecycle.submitting : "Submit export job"}
                </button>
              )}
            </div>
          ) : null}
        </footer>
      </div>
    </div>
  );
}

function JobQueuedPanel({ jobId }: { jobId: string }) {
  return (
    <div aria-live="polite" className="flex flex-col items-center gap-2 py-6 text-center">
      <p className="font-heading text-[16px] font-semibold text-ink">{COPY.lifecycle.accepted}</p>
      <p className="text-[13px] text-slate-500">{COPY.lifecycle.acceptedHint}</p>
      <p className="rounded-full border border-plane-200 bg-plane-50 px-3 py-1 font-mono text-[12px] font-bold text-slate-600">{jobId}</p>
      <a href="/platform/exports" className="text-[12.5px] font-extrabold text-aivo-primary underline-offset-2 hover:underline">
        Track it in Exports →
      </a>
    </div>
  );
}
