"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ArrowLeft, CircleAlert, RefreshCw } from "lucide-react";
import {
  ConfirmDialog,
  type ConfirmConfig,
  type ConfirmOutcome,
} from "@/components/ui/ConfirmDialog";
import {
  cancelCorrectionIncident,
  closeCorrectionIncident,
  getCorrectionDetail,
  getCorrectionJob,
  getCorrectionReceipts,
  getImpactRecords,
  previewCorrectionImpact,
  quarantineCorrectionIncident,
  recordCorrectionAdjudications,
  runCorrectionJob,
  startCorrectionJob,
  type CorrectionDetail,
  type CorrectionJob,
  type CorrectionReceipt,
  type ImpactClassification,
  type ImpactRecord,
  type ReceiptOutcome,
  type SavedWorkPolicy,
} from "@/lib/platform-api/corrections";
import { availableIncidentActions, type IncidentAction } from "../actions";
import { StatusLabel } from "../CorrectionsClient";
import { AdjudicationForm } from "./AdjudicationForm";
import { ContainmentForm } from "./ContainmentForm";
import { ImpactPanel } from "./ImpactPanel";
import { ImpactRecordsTable } from "./ImpactRecordsTable";
import { JobPanel } from "./JobPanel";
import { ReceiptsPanel } from "./ReceiptsPanel";
import { ResolvePanel } from "./ResolvePanel";

type ReadState = "loading" | "ready" | "unavailable" | "forbidden" | "missing";

function apiErrorState(error: string): ReadState {
  if (error === "HTTP_403" || error.toLowerCase().includes("forbidden"))
    return "forbidden";
  if (error === "HTTP_404") return "missing";
  return "unavailable";
}

export function CorrectionDetailClient({
  incidentId,
  canManage,
}: {
  incidentId: string;
  canManage: boolean;
}) {
  const [state, setState] = useState<ReadState>("loading");
  const [detail, setDetail] = useState<CorrectionDetail | null>(null);
  const [records, setRecords] = useState<ImpactRecord[]>([]);
  const [receipts, setReceipts] = useState<CorrectionReceipt[]>([]);
  const [failedReceipts, setFailedReceipts] = useState<CorrectionReceipt[]>([]);
  const [receiptTotal, setReceiptTotal] = useState(0);
  const [reviewRequired, setReviewRequired] = useState<number | null>(null);
  const [classification, setClassification] = useState<
    ImpactClassification | "all"
  >("all");
  const [outcome, setOutcome] = useState<ReceiptOutcome | "all">("all");
  const [job, setJob] = useState<CorrectionJob | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState<{ code: string; text: string } | null>(
    null,
  );
  const [quarantinePolicy, setQuarantinePolicy] =
    useState<SavedWorkPolicy>("keep_saved_work");
  const [replacementRef, setReplacementRef] = useState("{}");
  const [confirm, setConfirm] = useState<ConfirmConfig | null>(null);
  const pendingFocus = useRef<HTMLElement | null>(null);

  const reload = useCallback(async () => {
    setState("loading");
    const [
      incidentResult,
      recordResult,
      receiptResult,
      reviewResult,
      failedResult,
    ] = await Promise.all([
      getCorrectionDetail(incidentId),
      getImpactRecords(
        incidentId,
        classification === "all" ? undefined : classification,
      ),
      getCorrectionReceipts(
        incidentId,
        outcome === "all" ? undefined : outcome,
      ),
      getCorrectionReceipts(incidentId, "review_required"),
      getCorrectionReceipts(incidentId, "failed"),
    ]);
    if (incidentResult.status === "success") {
      setDetail(incidentResult.data);
      setJob(
        incidentResult.data.jobs.find(
          (item) => item.status === "running" || item.status === "pending",
        ) ??
          incidentResult.data.jobs.at(-1) ??
          null,
      );
      setState("ready");
    } else if (incidentResult.status === "error") {
      setState(apiErrorState(incidentResult.error));
    } else {
      setState("missing");
    }
    if (recordResult.status === "success")
      setRecords(recordResult.data.records);
    else if (recordResult.status === "empty") setRecords([]);
    if (receiptResult.status === "success") {
      setReceipts(receiptResult.data.receipts);
      setReceiptTotal(receiptResult.data.total);
    } else if (receiptResult.status === "empty") {
      setReceipts([]);
      setReceiptTotal(0);
    }
    if (reviewResult.status === "success")
      setReviewRequired(reviewResult.data.total);
    else if (reviewResult.status === "empty") setReviewRequired(0);
    if (failedResult.status === "success")
      setFailedReceipts(failedResult.data.receipts);
    else if (failedResult.status === "empty") setFailedReceipts([]);
  }, [incidentId, classification, outcome]);

  useEffect(() => {
    void reload();
  }, [reload]);

  useEffect(() => {
    if (!job || !["pending", "running"].includes(job.status)) return;
    const timer = window.setInterval(async () => {
      const result = await getCorrectionJob(job.id);
      if (result.status === "success") {
        setJob(result.data.job);
        if (
          ["completed", "failed", "dead_letter"].includes(
            result.data.job.status,
          )
        ) {
          const refreshed = await getCorrectionDetail(incidentId);
          if (refreshed.status === "success") setDetail(refreshed.data);
        }
      }
    }, 2500);
    return () => window.clearInterval(timer);
  }, [incidentId, job]);

  useEffect(() => {
    if (confirm) return;
    pendingFocus.current?.focus();
    pendingFocus.current = null;
  }, [confirm]);

  const actions = useMemo(
    () => (detail ? availableIncidentActions(detail.incident.status) : []),
    [detail],
  );
  const incident = detail?.incident;
  const jobs = detail?.jobs ?? [];

  async function execute(
    label: string,
    request: Promise<
      | { status: "success"; data: any }
      | { status: "empty" }
      | { status: "error"; error: string; code?: string }
    >,
  ): Promise<ConfirmOutcome> {
    setBusy(true);
    setError(null);
    const result = await request;
    setBusy(false);
    if (result.status === "success") {
      if (result.data.incident) {
        setDetail((current) =>
          current ? { ...current, incident: result.data.incident } : current,
        );
      }
      if (result.data.job) setJob(result.data.job);
      setMessage(
        `${label} accepted. The server now reports version ${result.data.incident?.version ?? incident?.version ?? "updated"}.`,
      );
      await reload();
      return { status: "succeeded" };
    }
    const code =
      result.status === "error" ? (result.code ?? result.error) : "EMPTY";
    const lower =
      `${code} ${result.status === "error" ? result.error : ""}`.toLowerCase();
    const failureMessage =
      lower.includes("stale_version")
        ? "This incident changed after it was loaded. Reload the latest server version before taking another action."
        : lower.includes("illegal_transition")
          ? "The server rejected this transition. Reload the incident and review its current status."
          : lower.includes("incident_closed") ||
              lower.includes("incident_not_found")
            ? "This incident is closed or no longer available."
            : lower.includes("review_pending")
              ? "Human review is still pending. Record the required acknowledgement or complete review before continuing."
              : lower.includes("jobs_incomplete")
                ? "One or more jobs are incomplete. Resume or complete them before closing or reconciling."
                : lower.includes("stale_preview")
                  ? "The impact preview is out of date. Run a new preview before continuing."
                  : lower.includes("http_403") || lower.includes("forbidden")
                    ? "You are not authorized to perform this action."
                    : result.status === "error"
                      ? result.error
                      : "The server returned no result.";
    setError({
      code,
      text: failureMessage,
    });
    return { status: "failed", message: failureMessage };
  }

  function askToConfirm(
    event: React.MouseEvent<HTMLElement>,
    config: ConfirmConfig,
  ) {
    pendingFocus.current = event.currentTarget;
    setConfirm(config);
  }

  async function runJob() {
    if (!job) return;
    await execute(
      "Job run",
      runCorrectionJob(
        job.id,
        job.status === "dead_letter" || job.status === "failed",
      ),
    );
  }

  if (state === "loading") {
    return (
      <p
        role="status"
        className="rounded-2xl border border-plane-200 bg-white p-6 text-sm text-slate-600"
      >
        Loading incident…
      </p>
    );
  }
  if (state === "forbidden") {
    return (
      <div
        role="alert"
        className="rounded-2xl border border-amber-200 bg-amber-50 p-6 text-sm text-amber-950"
      >
        <strong>Access denied</strong>
        <p className="mt-1">
          You do not have access to this correction incident.
        </p>
      </div>
    );
  }
  if (state === "missing") {
    return (
      <div
        role="alert"
        className="rounded-2xl border border-plane-200 bg-white p-6 text-sm text-slate-600"
      >
        <strong>Incident not found</strong>
        <p className="mt-1">
          This incident may have been removed or its identifier is incorrect.
        </p>
        <Link
          className="mt-3 inline-block font-bold text-aivo-primary underline"
          href="/platform/corrections"
        >
          Back to corrections
        </Link>
      </div>
    );
  }
  if (state === "unavailable" || !detail || !incident) {
    return (
      <div
        role="alert"
        className="rounded-2xl border border-amber-200 bg-amber-50 p-6 text-sm text-amber-950"
      >
        <strong>Corrections are unavailable</strong>
        <p className="mt-1">
          learning-svc could not return the incident. No status is assumed.
        </p>
        <button
          onClick={() => void reload()}
          className="mt-3 inline-flex items-center gap-2 font-bold underline"
        >
          <RefreshCw className="h-4 w-4" aria-hidden />
          Retry
        </button>
      </div>
    );
  }

  const has = (action: IncidentAction) => canManage && actions.includes(action);
  const stepStatuses = [
    "identified",
    "impact_previewed",
    "quarantined",
    "correcting",
    "recomputing",
    "reconciling",
    "closed",
  ];
  const currentStep = stepStatuses.indexOf(incident.status);

  return (
    <div className="space-y-5">
      <Link
        href="/platform/corrections"
        className="inline-flex items-center gap-2 text-sm font-bold text-aivo-primary underline-offset-2 hover:underline"
      >
        <ArrowLeft className="h-4 w-4" aria-hidden />
        All incidents
      </Link>
      <div className="rounded-2xl border border-plane-200 bg-white p-5 shadow-sm">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <p className="font-mono text-xs text-slate-400">{incident.id}</p>
            <h2 className="mt-1 break-all font-heading text-xl font-semibold text-ink">
              {incident.incidentKey}
            </h2>
            <p className="mt-2 text-sm text-slate-600">{incident.reason}</p>
          </div>
          <StatusLabel status={incident.status} />
        </div>
        <dl className="mt-4 grid gap-3 text-sm sm:grid-cols-3">
          <div>
            <dt className="text-xs font-bold uppercase text-slate-400">Type</dt>
            <dd>{incident.kind.replaceAll("_", " ")}</dd>
          </div>
          <div>
            <dt className="text-xs font-bold uppercase text-slate-400">
              Version
            </dt>
            <dd className="tabular-nums">{incident.version}</dd>
          </div>
          <div>
            <dt className="text-xs font-bold uppercase text-slate-400">
              Serving window
            </dt>
            <dd>
              {new Date(incident.servingWindow.start).toLocaleString()} –{" "}
              {incident.servingWindow.end
                ? new Date(incident.servingWindow.end).toLocaleString()
                : "open"}
            </dd>
          </div>
        </dl>
        <ol
          aria-label="Incident lifecycle"
          className="mt-5 flex flex-wrap gap-2"
        >
          {stepStatuses.map((step, index) => (
            <li
              key={step}
              className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-bold ${
                index <= currentStep
                  ? "border-aivo-primary/40 bg-aivo-primary/5 text-aivo-primary"
                  : "border-plane-200 text-slate-400"
              }`}
            >
              <span aria-hidden>
                {index < currentStep ? "✓" : index === currentStep ? "●" : "○"}
              </span>
              {step.replaceAll("_", " ")}
            </li>
          ))}
        </ol>
      </div>

      {error ? (
        <div
          role="alert"
          className="flex flex-col gap-2 rounded-2xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-950 sm:flex-row sm:items-center sm:justify-between"
        >
          <div>
            <strong>{error.code}</strong>
            <p className="mt-1">{error.text}</p>
          </div>
          {error.code.toLowerCase().includes("stale_version") ||
          error.text.includes("changed after it was loaded") ? (
            <button
              type="button"
              onClick={() => void reload()}
              className="inline-flex shrink-0 items-center gap-2 rounded-lg border border-amber-700 px-3 py-2 font-bold"
            >
              <RefreshCw className="h-4 w-4" aria-hidden />
              Reload latest
            </button>
          ) : null}
        </div>
      ) : null}
      <div aria-live="polite" className="sr-only">
        {message}
      </div>
      {message ? (
        <section
          aria-label="Operation receipt"
          data-testid="operation-receipt"
          className="rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-950"
        >
          <strong>Operation receipt</strong>
          <p className="mt-1">{message}</p>
          <p className="mt-1 font-mono text-xs">
            Incident {incident.id} · server version {incident.version} ·
            learning-svc
          </p>
        </section>
      ) : null}

      <ImpactPanel
        impact={detail.impact}
        canPreview={has("preview")}
        busy={busy}
        onPreview={() =>
          void execute(
            "Impact preview",
            previewCorrectionImpact(incidentId, incident.version),
          )
        }
      />
      <ImpactRecordsTable
        records={records}
        classification={classification}
        onClassificationChange={setClassification}
      />
      {has("quarantine") ? (
        <ContainmentForm
          savedWorkPolicy={quarantinePolicy}
          onSavedWorkPolicyChange={setQuarantinePolicy}
          replacementRef={replacementRef}
          onReplacementRefChange={setReplacementRef}
          busy={busy}
          onSubmit={(trigger, replacement) => {
            pendingFocus.current = trigger;
            setConfirm({
              operationKey: `correction.quarantine:${incidentId}`,
              title: "Quarantine affected learning content?",
              body: "New serving may be blocked for this scope. Existing saved work follows the selected policy; affected clients may need to revalidate. This cannot be undone by the browser.",
              confirmLabel: "Apply quarantine",
              needReason: true,
              onConfirm: async (reason) => {
                return execute(
                  "Quarantine",
                  quarantineCorrectionIncident(incidentId, {
                    expectedVersion: incident.version,
                    reason,
                    savedWorkPolicy: quarantinePolicy,
                    replacementRef: replacement,
                  }),
                );
              },
            });
          }}
        />
      ) : null}
      {has("adjudicate") ? (
        <AdjudicationForm
          total={detail.adjudications.total}
          delivered={detail.adjudications.delivered}
          authoritativeRefs={incident.authoritativeRefs ?? {}}
          busy={busy}
          onSubmit={(event) => {
            event.preventDefault();
            const form = new FormData(event.currentTarget);
            let refs: Record<string, unknown>;
            try {
              const parsed: unknown = JSON.parse(
                String(form.get("authoritativeRefs") || "{}"),
              );
              if (
                parsed === null ||
                typeof parsed !== "object" ||
                Array.isArray(parsed)
              ) {
                throw new Error("invalid object");
              }
              refs = parsed as Record<string, unknown>;
            } catch {
              setError({
                code: "invalid-request",
                text: "Authoritative references must be valid JSON.",
              });
              return;
            }
            if (
              !Object.keys(refs).length &&
              !Object.keys(incident.authoritativeRefs).length
            ) {
              setError({
                code: "AUTHORITATIVE_REFS_REQUIRED",
                text: "Record authoritative correction references before adjudicating evidence.",
              });
              return;
            }
            void execute(
              "Adjudication",
              recordCorrectionAdjudications(incidentId, {
                expectedVersion: incident.version,
                authoritativeRefs: refs,
                adjudications: [
                  {
                    learnerId: String(form.get("learnerId")),
                    evidenceKind: String(
                      form.get("evidenceKind"),
                    ) as "mastery_observation",
                    evidenceRef: String(form.get("evidenceRef")),
                    adjudication: String(form.get("adjudication")) as "retract",
                    corrected: {
                      correct:
                        form.get("correct") === "true"
                          ? true
                          : form.get("correct") === "false"
                            ? false
                            : null,
                    },
                    reason: String(form.get("reason")),
                  },
                ],
              }),
            );
          }}
        />
      ) : null}
      <JobPanel
        job={job}
        jobs={jobs}
        failedReceipts={failedReceipts}
        canRecompute={has("recompute")}
        canReconcile={has("reconcile")}
        canManage={canManage}
        busy={busy}
        onStart={(kind) =>
          void execute(
            kind === "recompute" ? "Recompute job" : "Reconciliation job",
            startCorrectionJob(incidentId, kind, incident.version),
          )
        }
        onRun={() => void runJob()}
      />
      <ReceiptsPanel
        receipts={receipts}
        total={receiptTotal}
        outcome={outcome}
        onOutcomeChange={setOutcome}
      />
      <ResolvePanel
        reviewRequired={reviewRequired}
        canClose={has("close")}
        canCancel={has("cancel")}
        busy={busy}
        onClose={(event) => {
          event.preventDefault();
          const form = new FormData(event.currentTarget);
          const acknowledge =
            reviewRequired !== null &&
            reviewRequired > 0 &&
            form.get("acknowledgeReviewRequired") === "on";
          void execute(
            "Close incident",
            closeCorrectionIncident(incidentId, {
              expectedVersion: incident.version,
              closureReason: String(form.get("closureReason")),
              ...(acknowledge ? { acknowledgeReviewRequired: true } : {}),
            }),
          );
        }}
        onCancel={(event) =>
          askToConfirm(event, {
            operationKey: `correction.cancel:${incidentId}`,
            title: "Cancel this correction incident?",
            body: "Cancellation lifts active quarantines and leaves the record in a terminal cancelled state.",
            confirmLabel: "Cancel incident",
            needReason: true,
            onConfirm: async (reason) => {
              return execute(
                "Cancel incident",
                cancelCorrectionIncident(incidentId, {
                  expectedVersion: incident.version,
                  reason,
                }),
              );
            },
          })
        }
      />

      {busy ? (
        <p
          role="status"
          className="flex items-center gap-2 text-sm text-slate-500"
        >
          <RefreshCw className="h-4 w-4 animate-spin" aria-hidden />
          Working; repeat actions are disabled.
        </p>
      ) : null}
      <ConfirmDialog config={confirm} onClose={() => setConfirm(null)} />
      {error && error.code.toLowerCase().includes("review_pending") ? (
        <p className="inline-flex items-start gap-2 text-sm text-amber-900">
          <CircleAlert className="mt-0.5 h-4 w-4" aria-hidden />
          Review is required before this transition.
        </p>
      ) : null}
    </div>
  );
}
