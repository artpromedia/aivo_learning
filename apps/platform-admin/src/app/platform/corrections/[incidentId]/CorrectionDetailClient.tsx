"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AlertTriangle, ArrowLeft, CircleAlert, RefreshCw } from "lucide-react";
import { ConfirmDialog, type ConfirmConfig } from "@/components/ui/ConfirmDialog";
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
} from "@/lib/platform-api/corrections";
import { availableIncidentActions, type IncidentAction } from "../actions";
import { StatusLabel } from "../CorrectionsClient";

type ReadState = "loading" | "ready" | "unavailable" | "forbidden" | "missing";
const CLASSIFICATIONS: ImpactClassification[] = ["known_affected", "uncertain_lineage", "already_corrected", "unaffected"];
const OUTCOMES: ReceiptOutcome[] = ["recomputed", "retracted", "review_required", "preserved_newer", "skipped_unaffected", "already_corrected", "quarantined", "superseded", "failed"];

function apiErrorState(error: string) {
  if (error === "HTTP_403" || error.toLowerCase().includes("forbidden")) return "forbidden";
  if (error === "HTTP_404") return "missing";
  return "unavailable";
}

export function CorrectionDetailClient({ incidentId, canManage }: { incidentId: string; canManage: boolean }) {
  const [state, setState] = useState<ReadState>("loading");
  const [detail, setDetail] = useState<CorrectionDetail | null>(null);
  const [records, setRecords] = useState<ImpactRecord[]>([]);
  const [receipts, setReceipts] = useState<CorrectionReceipt[]>([]);
  const [failedReceipts, setFailedReceipts] = useState<CorrectionReceipt[]>([]);
  const [receiptTotal, setReceiptTotal] = useState(0);
  const [reviewRequired, setReviewRequired] = useState<number | null>(null);
  const [classification, setClassification] = useState<ImpactClassification | "all">("all");
  const [outcome, setOutcome] = useState<ReceiptOutcome | "all">("all");
  const [job, setJob] = useState<CorrectionJob | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState<{ code: string; text: string } | null>(null);
  const [quarantinePolicy, setQuarantinePolicy] = useState("keep_saved_work");
  const [replacementRef, setReplacementRef] = useState("{}");
  const [confirm, setConfirm] = useState<ConfirmConfig | null>(null);
  const pendingFocus = useRef<HTMLElement | null>(null);

  const reload = useCallback(async () => {
    setState("loading");
    const [incidentResult, recordResult, receiptResult, reviewResult, failedResult] = await Promise.all([
      getCorrectionDetail(incidentId),
      getImpactRecords(incidentId, classification === "all" ? undefined : classification),
      getCorrectionReceipts(incidentId, outcome === "all" ? undefined : outcome),
      getCorrectionReceipts(incidentId, "review_required"),
      getCorrectionReceipts(incidentId, "failed"),
    ]);
    if (incidentResult.status === "success") {
      setDetail(incidentResult.data);
      setJob(incidentResult.data.jobs.find((item) => item.status === "running" || item.status === "pending") ?? incidentResult.data.jobs.at(-1) ?? null);
      setState("ready");
    } else if (incidentResult.status === "error") {
      setState(apiErrorState(incidentResult.error));
    } else {
      setState("missing");
    }
    if (recordResult.status === "success") setRecords(recordResult.data.records);
    else if (recordResult.status === "empty") setRecords([]);
    if (receiptResult.status === "success") {
      setReceipts(receiptResult.data.receipts);
      setReceiptTotal(receiptResult.data.total);
    } else if (receiptResult.status === "empty") {
      setReceipts([]);
      setReceiptTotal(0);
    }
    if (reviewResult.status === "success") setReviewRequired(reviewResult.data.total);
    else if (reviewResult.status === "empty") setReviewRequired(0);
    if (failedResult.status === "success") setFailedReceipts(failedResult.data.receipts);
    else if (failedResult.status === "empty") setFailedReceipts([]);
  }, [incidentId, classification, outcome]);

  useEffect(() => { void reload(); }, [reload]);

  useEffect(() => {
    if (!job || !["pending", "running"].includes(job.status)) return;
    const timer = window.setInterval(async () => {
      const result = await getCorrectionJob(job.id);
      if (result.status === "success") {
        setJob(result.data.job);
        if (["completed", "failed", "dead_letter"].includes(result.data.job.status)) {
          const refreshed = await getCorrectionDetail(incidentId);
          if (refreshed.status === "success") setDetail(refreshed.data);
        }
      }
    }, 2500);
    return () => window.clearInterval(timer);
  }, [incidentId, job]);

  useEffect(() => {
    if (!confirm) {
      pendingFocus.current?.focus();
      pendingFocus.current = null;
    }
  }, [confirm]);

  const actions = useMemo(() => detail ? availableIncidentActions(detail.incident.status) : [], [detail]);
  const incident = detail?.incident;
  const runningJobs = detail?.jobs ?? [];

  async function execute(label: string, request: Promise<{ status: "success"; data: any } | { status: "empty" } | { status: "error"; error: string; code?: string }>) {
    setBusy(true);
    setError(null);
    const result = await request;
    setBusy(false);
    if (result.status === "success") {
      if (result.data.incident) setDetail((current) => current ? { ...current, incident: result.data.incident } : current);
      if (result.data.job) setJob(result.data.job);
      setMessage(`${label} accepted. The server now reports version ${result.data.incident?.version ?? incident?.version ?? "updated"}.`);
      await reload();
      return true;
    }
    const code = result.status === "error" ? result.code ?? result.error : "EMPTY";
    const lower = `${code} ${result.status === "error" ? result.error : ""}`.toLowerCase();
    setError({
      code,
      text: lower.includes("stale_version") ? "This incident changed after it was loaded. Reload the latest server version before taking another action."
        : lower.includes("illegal_transition") ? "The server rejected this transition. Reload the incident and review its current status."
          : lower.includes("incident_closed") || lower.includes("incident_not_found") ? "This incident is closed or no longer available."
            : lower.includes("review_pending") ? "Human review is still pending. Record the required acknowledgement or complete review before continuing."
          : lower.includes("jobs_incomplete") ? "One or more jobs are incomplete. Resume or complete them before closing or reconciling."
                : lower.includes("stale_preview") ? "The impact preview is out of date. Run a new preview before continuing."
                  : lower.includes("http_403") || lower.includes("forbidden") ? "You are not authorized to perform this action."
                    : result.status === "error" ? result.error : "The server returned no result.",
    });
    return false;
  }

  function askToConfirm(event: React.MouseEvent<HTMLElement>, config: ConfirmConfig) {
    pendingFocus.current = event.currentTarget;
    setConfirm(config);
  }

  async function runJob() {
    if (!job) return;
    await execute("Job run", runCorrectionJob(job.id, job.status === "dead_letter" || job.status === "failed"));
  }

  if (state === "loading") return <p role="status" className="rounded-2xl border border-plane-200 bg-white p-6 text-sm text-slate-600">Loading incident…</p>;
  if (state === "forbidden") return <div role="alert" className="rounded-2xl border border-amber-200 bg-amber-50 p-6 text-sm text-amber-950"><strong>Access denied</strong><p className="mt-1">You do not have access to this correction incident.</p></div>;
  if (state === "missing") return <div role="alert" className="rounded-2xl border border-plane-200 bg-white p-6 text-sm text-slate-600"><strong>Incident not found</strong><p className="mt-1">This incident may have been removed or its identifier is incorrect.</p><Link className="mt-3 inline-block font-bold text-aivo-primary underline" href="/platform/corrections">Back to corrections</Link></div>;
  if (state === "unavailable" || !detail || !incident) return <div role="alert" className="rounded-2xl border border-amber-200 bg-amber-50 p-6 text-sm text-amber-950"><strong>Corrections are unavailable</strong><p className="mt-1">learning-svc could not return the incident. No status is assumed.</p><button onClick={() => void reload()} className="mt-3 inline-flex items-center gap-2 font-bold underline"><RefreshCw className="h-4 w-4" aria-hidden />Retry</button></div>;

  const has = (action: IncidentAction) => canManage && actions.includes(action);
  const reviewCount = reviewRequired ?? 0;
  const jobFailed = job && (job.status === "failed" || job.status === "dead_letter" || Number(job.totals.failed ?? 0) > 0);
  const stepStatuses = ["identified", "impact_previewed", "quarantined", "correcting", "recomputing", "reconciling", "closed"];
  const currentStep = stepStatuses.indexOf(incident.status);

  return (
    <div className="space-y-5">
      <Link href="/platform/corrections" className="inline-flex items-center gap-2 text-sm font-bold text-aivo-primary underline-offset-2 hover:underline"><ArrowLeft className="h-4 w-4" aria-hidden />All incidents</Link>
      <div className="rounded-2xl border border-plane-200 bg-white p-5 shadow-sm">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div><p className="font-mono text-xs text-slate-400">{incident.id}</p><h2 className="mt-1 break-all font-heading text-xl font-semibold text-ink">{incident.incidentKey}</h2><p className="mt-2 text-sm text-slate-600">{incident.reason}</p></div>
          <StatusLabel status={incident.status} />
        </div>
        <dl className="mt-4 grid gap-3 text-sm sm:grid-cols-3"><div><dt className="text-xs font-bold uppercase text-slate-400">Type</dt><dd>{incident.kind.replaceAll("_", " ")}</dd></div><div><dt className="text-xs font-bold uppercase text-slate-400">Version</dt><dd className="tabular-nums">{incident.version}</dd></div><div><dt className="text-xs font-bold uppercase text-slate-400">Serving window</dt><dd>{new Date(incident.servingWindow.start).toLocaleString()} – {incident.servingWindow.end ? new Date(incident.servingWindow.end).toLocaleString() : "open"}</dd></div></dl>
        <ol aria-label="Incident lifecycle" className="mt-5 flex flex-wrap gap-2">{stepStatuses.map((step, index) => <li key={step} className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-bold ${index <= currentStep ? "border-aivo-primary/40 bg-aivo-primary/5 text-aivo-primary" : "border-plane-200 text-slate-400"}`}><span aria-hidden>{index < currentStep ? "✓" : index === currentStep ? "●" : "○"}</span>{step.replaceAll("_", " ")}</li>)}</ol>
      </div>

      {error ? <div role="alert" className="flex flex-col gap-2 rounded-2xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-950 sm:flex-row sm:items-center sm:justify-between"><div><strong>{error.code}</strong><p className="mt-1">{error.text}</p></div>{error.code.toLowerCase().includes("stale_version") || error.text.includes("changed after it was loaded") ? <button type="button" onClick={() => void reload()} className="inline-flex shrink-0 items-center gap-2 rounded-lg border border-amber-700 px-3 py-2 font-bold"><RefreshCw className="h-4 w-4" aria-hidden />Reload latest</button> : null}</div> : null}
      <div aria-live="polite" className="sr-only">{message}</div>
      {message ? <section aria-label="Operation receipt" data-testid="operation-receipt" className="rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-950"><strong>Operation receipt</strong><p className="mt-1">{message}</p><p className="mt-1 font-mono text-xs">Incident {incident.id} · server version {incident.version} · learning-svc</p></section> : null}

      <section className="rounded-2xl border border-plane-200 bg-white p-5 shadow-sm">
        <div className="flex flex-wrap items-start justify-between gap-3"><div><h3 className="font-heading text-lg font-semibold text-ink">Impact preview</h3><p className="mt-1 text-xs text-slate-500">As of {detail.impact?.asOf ? new Date(detail.impact.asOf).toLocaleString() : "not reported by the server"}</p></div>{has("preview") ? <button disabled={busy} onClick={() => void execute("Impact preview", previewCorrectionImpact(incidentId, incident.version))} className="rounded-lg border border-plane-300 px-3 py-2 text-sm font-bold disabled:opacity-50">Run preview</button> : null}</div>
        {!detail.impact ? <p className="mt-4 text-sm text-slate-500">No impact preview is available yet.</p> : <>
          {detail.impact.coverage === "partial" ? <p role="alert" className="mt-3 flex items-start gap-2 rounded-lg border border-amber-300 bg-amber-50 p-3 text-sm text-amber-950"><AlertTriangle className="h-4 w-4 shrink-0" aria-hidden />Coverage is partial. Some records may not be represented in this preview.</p> : null}
          <dl className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">{(["knownAffected", "uncertainLineage", "alreadyCorrected", "unaffected"] as const).map((key) => <div key={key} className="rounded-xl border border-plane-200 p-3"><dt className="text-xs font-semibold text-slate-500">{key.replace(/[A-Z]/g, (x) => ` ${x.toLowerCase()}`)}</dt><dd className="mt-1 text-xl font-bold tabular-nums text-ink">{detail.impact!.counts[key]}</dd></div>)}</dl>
          <p className="mt-3 text-xs text-slate-500">Report {detail.impact.reportId} · run {detail.impact.runNo} · {detail.impact.coverage} coverage</p>
        </>}
      </section>

      <section className="rounded-2xl border border-plane-200 bg-white shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-plane-100 p-4"><div><h3 className="font-heading text-lg font-semibold text-ink">Impact records</h3><p className="text-xs text-slate-500">{records.length} shown</p></div><label className="text-sm font-semibold text-slate-600">Classification <select value={classification} onChange={(e) => setClassification(e.target.value as typeof classification)} className="ml-2 rounded-lg border border-plane-300 px-2 py-1.5"><option value="all">All</option>{CLASSIFICATIONS.map((x) => <option key={x} value={x}>{x.replaceAll("_", " ")}</option>)}</select></label></div>
        {records.length === 0 ? <p className="p-5 text-sm text-slate-500">No impact records for this classification.</p> : <div className="overflow-x-auto"><table className="w-full text-left text-sm"><thead className="bg-plane-50 text-xs uppercase text-slate-500"><tr><th className="px-4 py-2">Record</th><th className="px-4 py-2">Learner</th><th className="px-4 py-2">Classification</th><th className="px-4 py-2">Lineage</th></tr></thead><tbody className="divide-y divide-plane-100">{records.map((r) => <tr key={`${r.recordKind}:${r.recordId}`}><td className="px-4 py-3"><span className="block">{r.recordKind}</span><code className="text-xs text-slate-500">{r.recordId}</code></td><td className="px-4 py-3 font-mono text-xs">{r.learnerId ?? "—"}</td><td className="px-4 py-3">{r.classification.replaceAll("_", " ")}</td><td className="px-4 py-3"><code className="text-xs">{JSON.stringify(r.lineage)}</code></td></tr>)}</tbody></table></div>}
      </section>

      {has("quarantine") ? <section className="rounded-2xl border border-plane-200 bg-white p-5 shadow-sm"><h3 className="font-heading text-lg font-semibold text-ink">Containment</h3><p className="mt-1 text-sm text-slate-500">Quarantine stops new serving for the affected reference and may require clients to revalidate.</p><div className="mt-3 grid gap-3 sm:grid-cols-2"><label className="grid gap-1 text-sm font-semibold">Saved-work policy<select value={quarantinePolicy} onChange={(e) => setQuarantinePolicy(e.target.value)} className="rounded-lg border border-plane-300 px-3 py-2 font-normal"><option value="keep_saved_work">Keep saved work</option><option value="resubmit_against_replacement">Resubmit against replacement</option><option value="review_required">Route for human review</option></select></label><label className="grid gap-1 text-sm font-semibold">Replacement reference (JSON)<textarea value={replacementRef} onChange={(e) => setReplacementRef(e.target.value)} rows={2} className="rounded-lg border border-plane-300 px-3 py-2 font-mono text-xs font-normal" /></label></div><button type="button" disabled={busy} onClick={(event) => askToConfirm(event, { title: "Quarantine affected learning content?", body: "New serving may be blocked for this scope. Existing saved work follows the selected policy; affected clients may need to revalidate. This cannot be undone by the browser.", confirmLabel: "Apply quarantine", needReason: true, onConfirm: async (reason) => { let replacement: Record<string, unknown>; try { replacement = JSON.parse(replacementRef); } catch { setError({ code: "invalid-request", text: "Replacement reference must be valid JSON." }); return; } await execute("Quarantine", quarantineCorrectionIncident(incidentId, { expectedVersion: incident.version, reason, savedWorkPolicy: quarantinePolicy as any, replacementRef: replacement })); } })} className="mt-4 rounded-lg bg-aivo-primary px-4 py-2.5 text-sm font-bold text-white disabled:opacity-50">Quarantine</button></section> : null}

      {has("adjudicate") ? <section className="rounded-2xl border border-plane-200 bg-white p-5 shadow-sm"><h3 className="font-heading text-lg font-semibold text-ink">Evidence adjudications</h3><p className="mt-1 text-sm text-slate-500">{detail.adjudications.total} recorded · {detail.adjudications.delivered} delivered. Authoritative references remain server-validated.</p><form className="mt-4 grid gap-3 sm:grid-cols-2" onSubmit={(event) => { event.preventDefault(); const form = new FormData(event.currentTarget); let refs: Record<string, unknown>; try { refs = JSON.parse(String(form.get("authoritativeRefs") || "{}")); } catch { setError({ code: "invalid-request", text: "Authoritative references must be valid JSON." }); return; } if (!Object.keys(refs).length && !Object.keys(incident.authoritativeRefs).length) { setError({ code: "AUTHORITATIVE_REFS_REQUIRED", text: "Record authoritative correction references before adjudicating evidence." }); return; } void execute("Adjudication", recordCorrectionAdjudications(incidentId, { expectedVersion: incident.version, authoritativeRefs: refs, adjudications: [{ learnerId: String(form.get("learnerId")), evidenceKind: String(form.get("evidenceKind")) as "mastery_observation", evidenceRef: String(form.get("evidenceRef")), adjudication: String(form.get("adjudication")) as "retract", corrected: { correct: form.get("correct") === "true" ? true : form.get("correct") === "false" ? false : null }, reason: String(form.get("reason")) }] })); }}><label className="grid gap-1 text-sm font-semibold">Learner ID<input required name="learnerId" className="rounded-lg border border-plane-300 px-3 py-2 font-mono text-xs font-normal" /></label><label className="grid gap-1 text-sm font-semibold">Evidence kind<select name="evidenceKind" className="rounded-lg border border-plane-300 px-3 py-2 font-normal"><option>mastery_observation</option><option>intake_batch</option><option>lesson_session_item</option></select></label><label className="grid gap-1 text-sm font-semibold">Evidence reference<input required name="evidenceRef" className="rounded-lg border border-plane-300 px-3 py-2 font-normal" /></label><label className="grid gap-1 text-sm font-semibold">Decision<select name="adjudication" className="rounded-lg border border-plane-300 px-3 py-2 font-normal"><option>retract</option><option>correct</option><option>annotate</option><option>uphold</option></select></label><label className="grid gap-1 text-sm font-semibold">Corrected score (for correct)<select name="correct" className="rounded-lg border border-plane-300 px-3 py-2 font-normal"><option value="">Not set</option><option value="true">Correct</option><option value="false">Incorrect</option></select></label><label className="grid gap-1 text-sm font-semibold sm:col-span-2">Authoritative references (JSON)<textarea name="authoritativeRefs" defaultValue={JSON.stringify(incident.authoritativeRefs ?? {})} rows={2} className="rounded-lg border border-plane-300 px-3 py-2 font-mono text-xs font-normal" /></label><label className="grid gap-1 text-sm font-semibold sm:col-span-2">Reason<input required name="reason" className="rounded-lg border border-plane-300 px-3 py-2 font-normal" /></label><button disabled={busy} className="min-h-10 rounded-lg bg-aivo-primary px-4 text-sm font-bold text-white disabled:opacity-50 sm:col-span-2">Record adjudication</button></form></section> : null}

      <section className="rounded-2xl border border-plane-200 bg-white p-5 shadow-sm"><div className="flex flex-wrap items-center justify-between gap-3"><div><h3 className="font-heading text-lg font-semibold text-ink">Recompute and reconcile</h3><p className="mt-1 text-sm text-slate-500">Jobs are resumable and report progress from learning-svc.</p></div><div className="flex gap-2">{has("recompute") ? <button disabled={busy} onClick={() => void execute("Recompute job", startCorrectionJob(incidentId, "recompute", incident.version))} className="rounded-lg border border-plane-300 px-3 py-2 text-sm font-bold disabled:opacity-50">Start recompute</button> : null}{has("reconcile") ? <button disabled={busy} onClick={() => void execute("Reconciliation job", startCorrectionJob(incidentId, "reconcile", incident.version))} className="rounded-lg border border-plane-300 px-3 py-2 text-sm font-bold disabled:opacity-50">Start reconcile</button> : null}</div></div>
        {job ? <div className="mt-4 rounded-xl border border-plane-200 bg-plane-50 p-4" aria-busy={job.status === "running"}><div className="flex flex-wrap justify-between gap-2"><strong>{job.kind} · {job.status}</strong><span className="font-mono text-xs text-slate-500">Job {job.id}</span></div><p className="mt-2 text-sm text-slate-600">Processed {job.totals.processed ?? 0} · recomputed {job.totals.recomputed ?? 0} · failed {job.totals.failed ?? 0} · attempt {job.attempts}/{job.maxAttempts}</p>{job.status === "running" ? <div className="mt-3 h-2 overflow-hidden rounded-full bg-plane-200"><div className="h-full w-2/3 animate-pulse rounded-full bg-aivo-primary" aria-label="Job running" /></div> : null}{jobFailed ? <div className="mt-3 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-900" role="alert"><strong>Partial failure — review dead-lettered records</strong><p className="mt-1">{job.lastError ?? `${job.totals.failed ?? 0} item(s) failed during processing.`}</p><ul className="mt-2 list-disc pl-5">{Object.entries(job.totals).filter(([, n]) => Number(n) > 0).map(([key, n]) => <li key={key}>{key}: {n}</li>)}</ul><h4 className="mt-3 font-bold">Dead-letter records</h4>{failedReceipts.length ? <ul aria-label="Dead-letter records" className="mt-1 list-disc pl-5">{failedReceipts.map((receipt) => <li key={receipt.id}>{receipt.recordKind}: <code>{receipt.recordId}</code></li>)}</ul> : <p className="mt-1 text-xs">No failed-record receipts were returned.</p>}</div> : null}{canManage && ["pending", "failed", "dead_letter"].includes(job.status) ? <button type="button" disabled={busy} onClick={() => void runJob()} className="mt-3 rounded-lg border border-plane-300 bg-white px-3 py-2 text-sm font-bold disabled:opacity-50">{job.status === "dead_letter" || job.status === "failed" ? "Resume failed records" : "Run one pass"}</button> : null}</div> : null}
        <ul className="mt-4 space-y-2 text-sm">{runningJobs.map((item) => <li key={item.id} className="flex flex-wrap justify-between gap-2 border-t border-plane-100 pt-2"><span>{item.kind} · {item.status} · run {item.runNo}</span><span className="font-mono text-xs text-slate-500">{item.id}</span></li>)}</ul>
      </section>

      <section className="rounded-2xl border border-plane-200 bg-white shadow-sm"><div className="flex flex-wrap items-center justify-between gap-3 border-b border-plane-100 p-4"><div><h3 className="font-heading text-lg font-semibold text-ink">Outcome receipts</h3><p className="text-xs text-slate-500">{receiptTotal} receipts returned</p></div><label className="text-sm font-semibold text-slate-600">Outcome <select value={outcome} onChange={(e) => setOutcome(e.target.value as typeof outcome)} className="ml-2 rounded-lg border border-plane-300 px-2 py-1.5"><option value="all">All</option>{OUTCOMES.map((x) => <option key={x} value={x}>{x.replaceAll("_", " ")}</option>)}</select></label></div>{receipts.length === 0 ? <p className="p-5 text-sm text-slate-500">No receipts match this outcome.</p> : <div className="overflow-x-auto"><table className="w-full text-left text-sm"><thead className="bg-plane-50 text-xs uppercase text-slate-500"><tr><th className="px-4 py-2">Record</th><th className="px-4 py-2">Learner</th><th className="px-4 py-2">Outcome</th><th className="px-4 py-2">Details</th></tr></thead><tbody className="divide-y divide-plane-100">{receipts.map((r) => <tr key={`${r.recordKind}:${r.recordId}`}><td className="px-4 py-3"><span>{r.recordKind}</span><code className="block text-xs text-slate-500">{r.recordId}</code></td><td className="px-4 py-3 font-mono text-xs">{r.learnerId ?? "—"}</td><td className="px-4 py-3">{r.outcome.replaceAll("_", " ")}</td><td className="px-4 py-3"><code className="text-xs">{JSON.stringify(r.detail)}</code></td></tr>)}</tbody></table></div>}</section>

      {has("close") || has("cancel") ? <section className="rounded-2xl border border-plane-200 bg-white p-5 shadow-sm"><h3 className="font-heading text-lg font-semibold text-ink">Resolve incident</h3><p className="mt-1 text-sm text-slate-500">Closing requires all jobs to complete. The server remains authoritative.</p>{has("close") ? <form className="mt-3 flex flex-col gap-3 sm:flex-row sm:items-end" onSubmit={(event) => { event.preventDefault(); const reason = String(new FormData(event.currentTarget).get("closureReason")); const acknowledge = reviewCount > 0 && (new FormData(event.currentTarget).get("acknowledgeReviewRequired") === "on"); void execute("Close incident", closeCorrectionIncident(incidentId, { expectedVersion: incident.version, closureReason: reason, ...(acknowledge ? { acknowledgeReviewRequired: true } : {}) })); }}><label className="grid flex-1 gap-1 text-sm font-semibold">Closure reason<input required name="closureReason" className="rounded-lg border border-plane-300 px-3 py-2 font-normal" /></label>{reviewCount > 0 ? <label className="flex items-center gap-2 text-sm font-semibold"><input type="checkbox" name="acknowledgeReviewRequired" />Acknowledge {reviewCount} review-required receipt(s)</label> : null}<button disabled={busy || reviewRequired === null} className="min-h-10 rounded-lg bg-aivo-primary px-4 text-sm font-bold text-white disabled:opacity-50">Close incident</button></form> : null}{has("cancel") ? <button type="button" disabled={busy} onClick={(event) => askToConfirm(event, { title: "Cancel this correction incident?", body: "Cancellation lifts active quarantines and leaves the record in a terminal cancelled state.", confirmLabel: "Cancel incident", needReason: true, onConfirm: async (reason) => { await execute("Cancel incident", cancelCorrectionIncident(incidentId, { expectedVersion: incident.version, reason })); } })} className="mt-4 rounded-lg border border-red-300 px-4 py-2 text-sm font-bold text-red-800 disabled:opacity-50">Cancel incident</button> : null}</section> : null}

      {busy ? <p role="status" className="flex items-center gap-2 text-sm text-slate-500"><RefreshCw className="h-4 w-4 animate-spin" aria-hidden />Working; repeat actions are disabled.</p> : null}
      <ConfirmDialog config={confirm} onClose={() => setConfirm(null)} />
      {error && error.code.toLowerCase().includes("review_pending") ? <p className="inline-flex items-start gap-2 text-sm text-amber-900"><CircleAlert className="mt-0.5 h-4 w-4" aria-hidden />Review is required before this transition.</p> : null}
    </div>
  );
}
