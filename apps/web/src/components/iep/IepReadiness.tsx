"use client";

import * as React from "react";
import Link from "next/link";
import { ChevronLeft, RefreshCw, AlertTriangle, Sparkles } from "lucide-react";
import * as api from "@/lib/api";
import type { IepReadinessReport, IepReadinessRequirement, IepGenerationAttempt } from "@/lib/api";
import { useResult } from "@/lib/api/useResult";
import { cn } from "@/lib/cn";
import { useToast } from "@/components/primitives/Toast";
import { Modal } from "@/components/primitives/Modal";
import { Loading } from "@/components/states/Loading";
import { ErrorState } from "@/components/states/ErrorState";
import { LifecyclePill, humanizeKey } from "./lifecycle";

const REQ_STATUS_CHIP: Record<IepReadinessRequirement["status"], { glyph: string; label: string; cls: string }> = {
  complete: { glyph: "✓", label: "Complete", cls: "bg-[#ECFDF5] text-emerald-700" },
  in_progress: { glyph: "◐", label: "In progress", cls: "bg-[#E0F2FE] text-[#075985]" },
  pending: { glyph: "○", label: "Pending", cls: "bg-[#FEF7E6] text-[#B45309]" },
  stale: { glyph: "⏳", label: "Stale", cls: "bg-[#FEF7E6] text-[#B45309]" },
  waived: { glyph: "–", label: "Waived", cls: "bg-slate-100 text-slate-500" },
  not_applicable: { glyph: "–", label: "Not applicable", cls: "bg-slate-100 text-slate-500" },
};

const GEN_STATUS_CHIP: Record<IepGenerationAttempt["status"], { glyph: string; label: string; cls: string }> = {
  queued: { glyph: "○", label: "Queued", cls: "bg-slate-100 text-slate-500" },
  running: { glyph: "◐", label: "Running", cls: "bg-[#E0F2FE] text-[#075985]" },
  succeeded: { glyph: "✓", label: "Succeeded", cls: "bg-[#ECFDF5] text-emerald-700" },
  failed: { glyph: "⚠", label: "Failed", cls: "bg-[#FEECEB] text-[#B91C1C]" },
  dead_letter: { glyph: "⚠", label: "Escalated to human review", cls: "bg-[#FEECEB] text-[#B91C1C]" },
};

/**
 * Readiness → generation surface (AivoIEPGeneration.dc.html, ADR 0010 §3):
 * the evidence checklist with waive/revoke, the % ring over REQUIRED inputs
 * (server-computed — never fabricated), and the real generation-attempt
 * pipeline with GEN-XXXX-XX failure refs + retry. Async updates announce via
 * aria-live.
 */
export function IepReadiness({ learnerId, backHref, readOnly }: { learnerId: string; backHref: string; readOnly: boolean }) {
  const { toast } = useToast();
  const r = useResult(() => api.getIepReadiness(learnerId), [learnerId]);
  const gens = useResult(() => api.listIepGenerations(learnerId), [learnerId]);
  // Waive/re-evaluate return the fresh report — rendered immediately over the GET.
  const [override, setOverride] = React.useState<IepReadinessReport | null>(null);
  const [busy, setBusy] = React.useState(false);
  const [waiving, setWaiving] = React.useState<IepReadinessRequirement | null>(null);
  const [reason, setReason] = React.useState("");

  const report = override ?? (r.status === "success" ? r.data : null);

  const reevaluate = async () => {
    setBusy(true);
    const res = await api.evaluateIepReadiness(learnerId);
    setBusy(false);
    if (res.status === "success") {
      if (res.data) setOverride(res.data);
      toast("Readiness re-evaluated.", { tone: "success" });
      gens.reload();
    } else {
      toast(res.error?.message ?? "Re-evaluation failed.", { tone: "error" });
    }
  };

  const waive = async (req: IepReadinessRequirement, revoke: boolean) => {
    if (!reason.trim()) return;
    setBusy(true);
    const res = await api.waiveIepRequirement(learnerId, req.evidenceType, reason.trim(), revoke);
    setBusy(false);
    if (res.status === "success") {
      if (res.data) setOverride(res.data);
      toast(revoke ? "Waiver revoked — the requirement blocks again." : "Requirement waived.", { tone: "success" });
      setWaiving(null); setReason("");
    } else {
      toast(res.error?.message ?? "The waiver could not be recorded.", { tone: "error" });
    }
  };

  const retry = async (generationId?: string) => {
    setBusy(true);
    const res = await api.retryIepGeneration(learnerId, generationId);
    setBusy(false);
    if (res.status === "success") {
      toast(res.data?.error ? `Retry finished: ${res.data.error}` : "Generation retried.", { tone: res.data?.error ? "error" : "success" });
      gens.reload(); r.reload(); setOverride(null);
    } else {
      toast(res.error?.message ?? "Retry failed.", { tone: "error" });
    }
  };

  if (r.status === "loading") return <div className="mx-auto max-w-[1180px] p-7"><Loading label="Loading readiness…" /></div>;
  if (r.status === "error") {
    return <div className="mx-auto max-w-[1180px] p-7"><ErrorState title="Readiness could not be loaded" onRetry={r.reload} retryLabel="Try again" /></div>;
  }

  const attempts = gens.status === "success" ? (gens.data ?? []) : [];
  const latestSuccess = attempts.find((g) => g.status === "succeeded" && g.resultVersionId);
  const failures = attempts.filter((g) => g.status === "failed" || g.status === "dead_letter");

  return (
    <div className="-mx-5 -my-7 min-h-screen bg-[#F7F8FB] sm:-mx-6 sm:-my-8">
      <header className="border-b border-[#ECECF3] bg-white">
        <div className="mx-auto max-w-[1180px] px-7 py-4">
          <Link href={backHref} className="mb-2 inline-flex items-center gap-1.5 text-[13px] font-extrabold text-slate-400 hover:text-slate-600">
            <ChevronLeft className="size-4" aria-hidden /> Living IEP
          </Link>
          <div className="flex flex-wrap items-center gap-3">
            <h1 className="font-heading text-2xl font-bold text-slate-900">Getting ready for the IEP</h1>
            {report && <LifecyclePill state={report.lifecycleState} />}
          </div>
          <p className="mt-0.5 text-[13px] text-slate-400">
            The moment the last required input lands, AIVO gathers the evidence and drafts the IEP automatically — the team gets a task the second it&apos;s ready.
          </p>
        </div>
      </header>

      <main className="mx-auto max-w-[1180px] px-7 pb-16 pt-6" aria-live="polite">
        {!report && (
          <div className="rounded-[16px] border border-[#EEF0F4] bg-white p-6 text-center shadow-[0_4px_14px_rgba(15,23,42,0.03)]">
            <div className="mb-1 font-heading text-[17px] font-bold text-slate-900">No readiness workflow yet</div>
            <p className="mx-auto mb-4 max-w-[460px] text-[13px] leading-relaxed text-slate-500">
              Readiness starts tracking once evidence begins arriving{readOnly ? "." : " — or evaluate now to open the checklist."}
            </p>
            {!readOnly && (
              <button type="button" disabled={busy} onClick={() => void reevaluate()}
                className="inline-flex items-center gap-1.5 rounded-[11px] bg-gradient-primary px-[18px] py-2.5 text-[13px] font-extrabold text-white shadow-purple disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2">
                <RefreshCw className="size-[15px]" aria-hidden /> Evaluate readiness
              </button>
            )}
          </div>
        )}

        {report && (
          <div className="grid items-start gap-[18px] lg:grid-cols-[minmax(0,1fr)_320px]">
            <div className="rounded-[16px] border border-[#EEF0F4] bg-white p-5 shadow-[0_4px_14px_rgba(15,23,42,0.03)]">
              <div className="mb-1 font-heading text-base font-bold text-slate-900">What the Main Brain needs</div>
              <p className="mb-3.5 text-[12.5px] text-slate-400">
                Policy: {report.policy.name} v{report.policy.version}. Each voice adds a different view of the learner.
              </p>
              {report.requirements.map((req) => (
                <RequirementRow key={req.evidenceType} req={req} readOnly={readOnly}
                  onWaive={() => { setReason(""); setWaiving(req); }} />
              ))}
            </div>

            <div className="flex flex-col gap-3.5 lg:sticky lg:top-[90px]">
              <div className="rounded-[16px] border border-[#EEF0F4] bg-white p-5 shadow-[0_4px_14px_rgba(15,23,42,0.03)]">
                <div className="mb-3 font-heading text-[15px] font-bold text-slate-900">Readiness</div>
                <div className="flex items-center gap-3.5">
                  <ReadinessRing pct={report.readinessPct} />
                  <div className="text-[12.5px] leading-relaxed text-slate-500">
                    {report.ready
                      ? "Every required input is in — generation can start."
                      : report.blocking.length > 0
                        ? `Waiting on: ${report.blocking.map(humanizeKey).join(", ")}.`
                        : "Required inputs are still being tracked."}
                  </div>
                </div>
                {!readOnly && (
                  <button type="button" disabled={busy} onClick={() => void reevaluate()}
                    className="mt-3.5 inline-flex w-full items-center justify-center gap-1.5 rounded-[10px] border border-violet-200 bg-white py-2.5 text-[12.5px] font-extrabold text-primary hover:bg-primary/5 disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2">
                    <RefreshCw className="size-3.5" aria-hidden /> Re-evaluate
                  </button>
                )}
              </div>
            </div>

            <div className="lg:col-span-2">
              <div className="rounded-[16px] border border-[#EEF0F4] bg-white p-5 shadow-[0_4px_14px_rgba(15,23,42,0.03)]">
                <div className="mb-1 flex items-center gap-2 font-heading text-base font-bold text-slate-900">
                  <Sparkles className="size-[18px] text-primary" aria-hidden /> Generation
                </div>
                <p className="mb-3.5 text-[12.5px] text-slate-400">
                  AI drafts, humans decide — nothing is final until the team reviews, approves, and signs.
                </p>
                {gens.status === "loading" && <Loading label="Loading generation attempts…" />}
                {gens.status === "error" && <div className="text-[12.5px] text-[#B91C1C]">Generation attempts could not be loaded.</div>}
                {gens.status === "success" && attempts.length === 0 && (
                  <div className="text-[13px] text-slate-500">No generation attempts yet — drafting starts automatically when readiness completes.</div>
                )}
                {attempts.map((g) => <AttemptRow key={g.id} g={g} />)}

                {latestSuccess && (
                  <div className="mt-3.5 flex flex-wrap items-center justify-between gap-3 rounded-[14px] border border-[#C7F0DE] bg-[#ECFDF5] px-[17px] py-3.5">
                    <div className="text-[13px] font-bold text-emerald-700">
                      Draft IEP is ready for the team — every statement links to its evidence.
                    </div>
                    <Link href={backHref} className="rounded-[10px] bg-emerald-600 px-4 py-2.5 text-[12.5px] font-extrabold text-white hover:bg-emerald-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2">
                      Start team review
                    </Link>
                  </div>
                )}

                {failures.map((g) => (
                  <div key={`fail-${g.id}`} className="mt-3.5 rounded-[14px] border border-[#F6C6C2] bg-[#FEF5F4] px-[17px] py-[15px]">
                    <div className="mb-2 flex items-center gap-2 font-heading text-sm font-bold text-[#B91C1C]">
                      <AlertTriangle className="size-[17px]" aria-hidden /> Drafting paused — nothing was lost
                    </div>
                    <dl className="mb-3 grid gap-1.5 text-[12.5px] text-[#7F1D1D] sm:grid-cols-2">
                      <div><dt className="inline font-extrabold">What failed: </dt><dd className="inline">{g.error || "unknown error"}</dd></div>
                      <div><dt className="inline font-extrabold">Attempts: </dt><dd className="inline">{g.attempts} of {g.maxAttempts}</dd></div>
                      <div><dt className="inline font-extrabold">Your data: </dt><dd className="inline">Safe — inputs and the evidence snapshot are kept exactly as they were.</dd></div>
                      <div><dt className="inline font-extrabold">Support reference: </dt><dd className="inline font-mono">{g.correlationRef || "—"}</dd></div>
                    </dl>
                    {!readOnly && (
                      <button type="button" disabled={busy} onClick={() => void retry(g.id)}
                        className="rounded-[10px] bg-gradient-primary px-4 py-2.5 text-[12.5px] font-extrabold text-white shadow-purple disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2">
                        Retry generation
                      </button>
                    )}
                    {g.status === "dead_letter" && (
                      <p className="mt-2 text-[11.5px] text-[#7F1D1D]">
                        Retries were exhausted — this escalated to a human review queue. A specialist checks the inputs, never edits them.
                      </p>
                    )}
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}
      </main>

      <Modal open={waiving !== null} onClose={() => setWaiving(null)}
        title={waiving?.waived ? "Revoke this waiver" : "Waive this requirement"}
        description={waiving ? `${humanizeKey(waiving.evidenceType)} — ${waiving.waived ? "revoking makes it block generation again." : "waiving records who decided and why; it is audited."}` : undefined}
        footer={
          <button type="button" disabled={busy || !reason.trim()} onClick={() => waiving && void waive(waiving, waiving.waived)}
            className="w-full rounded-[11px] bg-gradient-primary px-4 py-2.5 text-[13px] font-extrabold text-white shadow-purple disabled:opacity-60">
            {waiving?.waived ? "Revoke waiver" : "Waive requirement"}
          </button>
        }>
        <label className="block">
          <span className="mb-1 block text-xs font-bold text-muted-faint">Reason (required — kept on the record)</span>
          <textarea rows={3} value={reason} onChange={(e) => setReason(e.target.value)}
            className="w-full resize-y rounded-[10px] border border-subtle bg-surface px-3.5 py-2.5 text-[14px] text-ink outline-none focus-visible:ring-2 focus-visible:ring-primary" />
        </label>
      </Modal>
    </div>
  );
}

function RequirementRow({ req, readOnly, onWaive }: { req: IepReadinessRequirement; readOnly: boolean; onWaive: () => void }) {
  const chip = REQ_STATUS_CHIP[req.status] ?? REQ_STATUS_CHIP.pending;
  const stale = req.expiresAt && new Date(req.expiresAt).getTime() < Date.now();
  return (
    <div className="flex flex-wrap items-start gap-3 border-b border-[#F4F5F8] py-3 last:border-0">
      <div className="min-w-[220px] flex-1">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-[13.5px] font-extrabold text-slate-800">{humanizeKey(req.evidenceType)}</span>
          <span className={cn("rounded-pill px-2 py-[2px] text-[10.5px] font-extrabold", req.required ? "bg-brand-wash text-violet-700" : "bg-slate-100 text-slate-500")}>
            {req.required ? "Required" : "Optional"}
          </span>
        </div>
        <div className="mt-0.5 text-[11.5px] text-slate-400">
          {humanizeKey(req.responsibleRole || "team")}
          {req.submittedAt && ` · submitted ${new Date(req.submittedAt).toLocaleDateString()}${req.submittedVersion ? ` (v${req.submittedVersion})` : ""}`}
          {req.expiresAt && ` · ${stale ? "went stale" : "fresh until"} ${new Date(req.expiresAt).toLocaleDateString()}`}
        </div>
        {req.waived && req.waiverReason && <div className="mt-0.5 text-[11.5px] text-[#8A6A2C]">Waived: {req.waiverReason}</div>}
      </div>
      <span className={cn("inline-flex items-center gap-1.5 self-center rounded-pill px-2.5 py-[3px] text-[11px] font-extrabold", chip.cls)}>
        <span aria-hidden>{chip.glyph}</span> {chip.label}
      </span>
      {!readOnly && req.status !== "not_applicable" && (req.waived || req.status !== "complete") && (
        <button type="button" onClick={onWaive}
          className="self-center rounded-[9px] border border-slate-200 bg-white px-3.5 py-2 text-[12px] font-extrabold text-slate-600 hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2">
          {req.waived ? "Revoke waiver…" : "Waive…"}
        </button>
      )}
    </div>
  );
}

function AttemptRow({ g }: { g: IepGenerationAttempt }) {
  const chip = GEN_STATUS_CHIP[g.status] ?? GEN_STATUS_CHIP.queued;
  return (
    <div className="flex flex-wrap items-center gap-3 border-b border-[#F4F5F8] py-2.5 text-[12.5px] last:border-0">
      <span className={cn("inline-flex items-center gap-1.5 rounded-pill px-2.5 py-[3px] text-[11px] font-extrabold", chip.cls)}>
        <span aria-hidden>{chip.glyph}</span> {chip.label}
      </span>
      <span className="text-slate-500">{new Date(g.createdAt).toLocaleString()}</span>
      <span className="text-slate-400">attempt {g.attempts}/{g.maxAttempts}</span>
      {g.model && <span className="text-slate-400">{g.model} · prompt {g.promptVersion}</span>}
      {g.latencyMs > 0 && <span className="text-slate-400">{(g.latencyMs / 1000).toFixed(1)}s</span>}
      {g.correlationRef && <span className="font-mono text-[11px] text-slate-400">{g.correlationRef}</span>}
    </div>
  );
}

function ReadinessRing({ pct }: { pct: number }) {
  const C = 2 * Math.PI * 24;
  return (
    <div className="relative size-14 shrink-0">
      <svg width="56" height="56" viewBox="0 0 56 56" aria-hidden>
        <circle cx="28" cy="28" r="24" fill="none" stroke="#F1F5F9" strokeWidth="7" />
        <circle cx="28" cy="28" r="24" fill="none" stroke={pct >= 100 ? "#10B981" : "#F59E0B"} strokeWidth="7" strokeLinecap="round"
          strokeDasharray={C} strokeDashoffset={C * (1 - Math.min(pct, 100) / 100)} transform="rotate(-90 28 28)" />
      </svg>
      <div className="absolute inset-0 grid place-items-center font-heading text-[13px] font-bold text-slate-900">{pct}%</div>
      <span className="sr-only">{pct}% of required inputs complete</span>
    </div>
  );
}
