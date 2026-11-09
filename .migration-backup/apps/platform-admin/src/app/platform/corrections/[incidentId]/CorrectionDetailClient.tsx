"use client";

import Link from "next/link";
import { useTranslations } from "next-intl";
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
import { useSectionSource } from "@/components/ui/SectionState";
import { WORKFLOW_SOURCE_IDS as SOURCE_IDS } from "@/lib/platform-api/source-ids";
import { WorkflowGap } from "@/components/platform-admin-a/WorkflowGap";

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
  const copy = useTranslations("paA.corrections");
  const boundaryCopy = useTranslations("paA.batchFive");
  const [state, setState] = useState<ReadState>("loading");
  const [stale, setStale] = useState(false);
  const [recordsKnown, setRecordsKnown] = useState(false);
  const [recordsPartial, setRecordsPartial] = useState(false);
  const [receiptsKnown, setReceiptsKnown] = useState(false);
  useSectionSource(SOURCE_IDS.correctionIncident, { kind: "summary", status: state === "loading" ? "loading" : state === "ready" ? "ready" : "failed", freshness: stale ? "stale" : state === "ready" ? "live" : "unavailable" });
  useSectionSource(SOURCE_IDS.correctionImpact, { kind: "list", status: state === "loading" ? "loading" : recordsKnown ? "ready" : "failed", freshness: recordsKnown ? recordsPartial ? "partial" : "live" : "unavailable" });
  useSectionSource(SOURCE_IDS.correctionReceipts, { kind: "list", status: state === "loading" ? "loading" : receiptsKnown ? "ready" : "failed", freshness: receiptsKnown ? "live" : "unavailable" });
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
      setStale(false);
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
    setRecordsKnown(recordResult.status === "empty" || recordResult.status === "success" && Array.isArray(recordResult.data.records));
    setRecordsPartial(recordResult.status === "success" && recordResult.data.coverage !== "complete");
    setReceiptsKnown([receiptResult, reviewResult, failedResult].every((result) => result.status === "empty" || result.status === "success" && Array.isArray(result.data.receipts) && Number.isFinite(result.data.total)));
    if (reviewResult.status === "error") setReviewRequired(null);
    if (recordResult.status === "error") setRecords([]);
    if (receiptResult.status === "error") setReceipts([]);
    if (failedResult.status === "error") setFailedReceipts([]);
    if (recordResult.status === "success" && Array.isArray(recordResult.data.records))
      setRecords(recordResult.data.records);
    else if (recordResult.status === "empty") setRecords([]);
    if (receiptResult.status === "success" && Array.isArray(receiptResult.data.receipts)) {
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
    if (stale) return { status: "failed", message: boundaryCopy("reloadBeforeWrite") };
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
        copy("value0AcceptedTheServerNowReportsVersion", { value0: String(label), value1: String(result.data.incident?.version ?? incident?.version ?? copy("updated")) }),
      );
      await reload();
      return { status: "succeeded" };
    }
    const code =
      result.status === "error" ? (result.code ?? result.error) : "EMPTY";
    const lower =
      `${code} ${result.status === "error" ? result.error : ""}`.toLowerCase();
    if (lower.includes("stale_version") || lower.includes("stale_preview")) {
      setStale(true);
      setConfirm(null);
    }
    const failureMessage =
      lower.includes("stale_version")
        ? copy("thisIncidentChangedAfterItWasLoaded")
        : lower.includes("illegal_transition")
          ? copy("theServerRejectedThisTransitionReloadThe")
          : lower.includes("incident_closed") ||
              lower.includes("incident_not_found")
            ? copy("thisIncidentIsClosedOrNoLonger")
            : lower.includes("review_pending")
              ? copy("humanReviewIsStillPendingRecordThe")
              : lower.includes("jobs_incomplete")
                ? copy("oneOrMoreJobsAreIncompleteResume")
                : lower.includes("stale_preview")
                  ? copy("theImpactPreviewIsOutOfDate")
                  : lower.includes("http_403") || lower.includes("forbidden")
                    ? copy("youAreNotAuthorizedToPerformThis")
                    : result.status === "error"
                      ? result.error
                      : copy("theServerReturnedNoResult");
    setError({
      code,
      text: failureMessage,
    });
    return { status: "failed", message: failureMessage };
  }

  function ask(label: string, operation: () => Parameters<typeof execute>[1]) {
    if (stale || busy || !incident) return;
    setConfirm({
      operationKey: `correction:${incident.id}:${label}`,
      title: label,
      body: boundaryCopy("incidentScope", { resource: incident.id, version: incident.version, key: incident.incidentKey }),
      confirmLabel: label,
      onConfirm: () => execute(label, operation()),
    });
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
    await ask(
      copy("jobRun"),
      () => runCorrectionJob(
        job.id,
        job.status === "dead_letter" || job.status === "failed",
      ),
    );
  }

  if (state === "loading") {
    return (
      <p
        role="status"
        className="rounded-xl border border-plane-200 bg-white p-6 text-sm text-slate-600"
      >
        {" "}{copy("loadingIncident")}{" "}</p>
    );
  }
  if (state === "forbidden") {
    return (
      <div
        role="alert"
        className="rounded-xl border border-amber-200 bg-amber-50 p-6 text-sm text-amber-950"
      >
        <strong>{copy("accessDenied")}</strong>
        <p className="mt-1">
          {" "}{copy("youDoNotHaveAccessToThis")}{" "}</p>
      </div>
    );
  }
  if (state === "missing") {
    return (
      <div
        role="alert"
        className="rounded-xl border border-plane-200 bg-white p-6 text-sm text-slate-600"
      >
        <strong>{copy("incidentNotFound")}</strong>
        <p className="mt-1">
          {" "}{copy("thisIncidentMayHaveBeenRemovedOr")}{" "}</p>
        <Link
          className="mt-3 inline-block font-bold text-aivo-primary underline"
          href="/platform/corrections"
        >
          {" "}{copy("backToCorrections")}{" "}</Link>
      </div>
    );
  }
  if (state === "unavailable" || !detail || !incident) {
    return (
      <div
        role="alert"
        className="rounded-xl border border-amber-200 bg-amber-50 p-6 text-sm text-amber-950"
      >
        <strong>{copy("correctionsAreUnavailable")}</strong>
        <p className="mt-1">
          {" "}{copy("learningSvcCouldNotReturnTheIncident")}{" "}</p>
        <button
          onClick={() => void reload()}
          className="mt-3 inline-flex items-center gap-2 font-bold underline"
        >
          <RefreshCw className="h-4 w-4" aria-hidden />
          {" "}{copy("retry")}{" "}</button>
      </div>
    );
  }

  const has = (action: IncidentAction) => canManage && !stale && actions.includes(action);
  // Operator-authored free text entered when the incident was opened — prose, not a wire code.
  const incidentReason = incident.reason;

  return (
    <div className="space-y-5">
      <Link
        href="/platform/corrections"
        className="inline-flex items-center gap-2 text-sm font-bold text-aivo-primary underline-offset-2 hover:underline"
      >
        <ArrowLeft className="h-4 w-4" aria-hidden />
        {" "}{copy("allIncidents")}{" "}</Link>
      <div className="grid items-start gap-5 xl:grid-cols-2"><div className="rounded-xl border border-plane-200 bg-white p-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <p className="font-mono text-xs text-slate-500">{incident.id}</p>
            <h2 className="mt-1 break-all font-heading text-xl font-semibold text-ink">
              {incident.incidentKey}
            </h2>
            <p className="mt-2 text-sm text-slate-600">{incidentReason}</p>
          </div>
          <StatusLabel status={incident.status} />
        </div>
        <dl className="mt-4 grid gap-3 text-sm sm:grid-cols-3">
          <div>
            <dt className="text-xs font-bold text-slate-500">{copy("type")}</dt>
            <dd>{copy(`enums.${incident.kind}`)}</dd>
          </div>
          <div>
            <dt className="text-xs font-bold text-slate-500">
              {" "}{copy("version")}{" "}</dt>
            <dd className="tabular-nums">{incident.version}</dd>
          </div>
          <div>
            <dt className="text-xs font-bold text-slate-500">
              {" "}{copy("servingWindow")}{" "}</dt>
            <dd>
              {new Date(incident.servingWindow.start).toLocaleString()} –{" "}
              {incident.servingWindow.end
                ? new Date(incident.servingWindow.end).toLocaleString()
                : copy("open")}
            </dd>
          </div>
        </dl>

      </div>

      <ImpactPanel
        impact={detail.impact}
        canPreview={has("preview")}
        busy={busy}
        onPreview={() =>
          void ask(
            copy("impactPreview"),
            () => previewCorrectionImpact(incidentId, incident.version),
          )
        }
      />
      </div>
      {error ? (
        <div
          role="alert"
          className="flex flex-col gap-2 rounded-xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-950 sm:flex-row sm:items-center sm:justify-between"
        >
          <div>
            <strong>{error.code}</strong>
            <p className="mt-1">{error.text}</p>
          </div>
          {error.code.toLowerCase().includes("stale_version") ||
          stale ? (
            <button
              type="button"
              onClick={() => void reload()}
              className="inline-flex shrink-0 items-center gap-2 rounded-lg border border-amber-700 px-3 py-2 font-bold"
            >
              <RefreshCw className="h-4 w-4" aria-hidden />
              {" "}{copy("reloadLatest")}{" "}</button>
          ) : null}
        </div>
      ) : null}
      <div aria-live="polite" className="sr-only">
        {message}
      </div>
      {message ? (
        <section
          aria-label={copy("serverResponse")}
          data-testid="operation-receipt"
          className="rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-950"
        >
          <strong>{copy("serverResponse")}</strong>
          <p className="mt-1">{message}</p>
          <p className="mt-1 font-mono text-xs">
            {" "}{copy("incident")}{" "}{incident.id} {" "}{copy("serverVersion")}{" "}{incident.version} {" "}{"· learning-svc"}{" "}</p>
        </section>
      ) : null}

      {recordsKnown ? <ImpactRecordsTable
        records={records}
        classification={classification}
        onClassificationChange={setClassification}
      /> : <WorkflowGap retry={() => void reload()} />}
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
              title: copy("quarantineAffectedLearningContent"),
              body: `${boundaryCopy("incidentScope", { resource: incident.id, version: incident.version, key: incident.incidentKey })} ${copy("newServingMayBeBlockedForThis")}`,
              confirmLabel: copy("applyQuarantine"),
              needReason: true,
              onConfirm: async (reason) => {
                return execute(
                  copy("quarantine"),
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
                text: copy("authoritativeReferencesMustBeValidJSON"),
              });
              return;
            }
            if (
              !Object.keys(refs).length &&
              !Object.keys(incident.authoritativeRefs).length
            ) {
              setError({
                code: "AUTHORITATIVE_REFS_REQUIRED",
                text: copy("recordAuthoritativeCorrectionReferencesBeforeAdjudicatingEvidence"),
              });
              return;
            }
            void ask(
              copy("adjudication"),
              () => recordCorrectionAdjudications(incidentId, {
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
      {receiptsKnown ? <JobPanel
        job={job}
        jobs={jobs}
        failedReceipts={failedReceipts}
        canRecompute={has("recompute")}
        canReconcile={has("reconcile")}
        canManage={canManage && !stale}
        busy={busy}
        onStart={(kind) =>
          void ask(
            kind === "recompute" ? copy("recomputeJob") : copy("reconciliationJob"),
            () => startCorrectionJob(incidentId, kind, incident.version),
          )
        }
        onRun={() => void runJob()}
      /> : <WorkflowGap retry={() => void reload()} />}
      {receiptsKnown ? <ReceiptsPanel
        receipts={receipts}
        total={receiptTotal}
        outcome={outcome}
        onOutcomeChange={setOutcome}
      /> : <WorkflowGap retry={() => void reload()} />}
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
          void ask(
            copy("closeIncident"),
            () => closeCorrectionIncident(incidentId, {
              expectedVersion: incident.version,
              closureReason: String(form.get("closureReason")),
              ...(acknowledge ? { acknowledgeReviewRequired: true } : {}),
            }),
          );
        }}
        onCancel={(event) =>
          askToConfirm(event, {
            operationKey: `correction.cancel:${incidentId}`,
            title: copy("cancelThisCorrectionIncident"),
            body: `${boundaryCopy("incidentScope", { resource: incident.id, version: incident.version, key: incident.incidentKey })} ${copy("cancellationLiftsActiveQuarantinesAndLeavesThe")}`,
            confirmLabel: copy("cancelIncident"),
            needReason: true,
            onConfirm: async (reason) => {
              return execute(
                copy("cancelIncident"),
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
          {" "}{copy("workingRepeatActionsAreDisabled")}{" "}</p>
      ) : null}
      <ConfirmDialog config={confirm} onClose={() => setConfirm(null)} />
      {error && error.code.toLowerCase().includes("review_pending") ? (
        <p className="inline-flex items-start gap-2 text-sm text-amber-900">
          <CircleAlert className="mt-0.5 h-4 w-4" aria-hidden />
          {" "}{copy("reviewIsRequiredBeforeThisTransition")}{" "}</p>
      ) : null}
    </div>
  );
}
