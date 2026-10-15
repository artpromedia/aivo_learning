"use client";

/**
 * WS8 Admin 2 — contract & cache conformance over a window (tenant-scoped,
 * aggregate only). Read from learning-svc's conformance read model; every
 * number is a count of persisted facts, and the two things learning-svc
 * cannot observe (web-local prepare uses, cross-tenant cache reads) say so.
 */
import * as React from "react";
import { useResult } from "@/lib/api/useResult";
import { getAdaptiveConformance } from "@/lib/api/adaptive-learning";
import { HonestState } from "@/components/brain/state-kit";

function Row({ label, value, note }: { label: string; value: React.ReactNode; note?: string }) {
  return (
    <div className="flex items-baseline justify-between gap-3 border-b border-[#F0EEF6] py-1.5 text-[12.5px]">
      <span className="text-[#34313F]">{label}{note ? <span className="block text-[11px] text-[#5E5A6E]">{note}</span> : null}</span>
      <span className="font-mono font-bold tabular-nums text-[#1B1A22]">{value}</span>
    </div>
  );
}

export function ConformancePanel({ days = 7 }: { days?: number }) {
  const r = useResult(() => getAdaptiveConformance(days), [days]);
  return (
    <section aria-labelledby="conformance-heading" className="rounded-[22px] border border-[#E8E6F1] bg-white p-5 shadow-sm">
      <h2 id="conformance-heading" className="font-heading text-[16px] font-bold text-[#1B1A22]">Contract &amp; cache conformance · last {days} days</h2>
      <p className="text-[12px] text-[#5E5A6E]">The operator&rsquo;s proof that no silent path exists. Counts of persisted serve facts; never a claim beyond what learning-svc stored.</p>
      {r.status === "loading" ? (
        <div className="mt-3 h-32 animate-pulse rounded-xl bg-slate-100" aria-hidden />
      ) : r.status === "error" || !r.data ? (
        <div className="mt-3"><HonestState kind="unavailable" onRetry={r.reload} /></div>
      ) : (
        <div className="mt-3">
          <Row label="Lesson sessions served" value={r.data.counts.sessionsServed} />
          <Row label="…bound to a LessonInstructionContract" value={`${r.data.counts.contractBound}${r.data.counts.sessionsServed ? ` · ${Math.round((100 * r.data.counts.contractBound) / r.data.counts.sessionsServed)}%` : ""}`} />
          <Row label="Served as the target" value={r.data.counts.servedRoleTarget} />
          <Row label="Served as a bridge (never credited to the target)" value={r.data.counts.servedRoleBridge} />
          <Row label="Served unbound (band selection only, visibly)" value={r.data.counts.servedRoleUnbound} />
          <Row label="Fully verified against the contract" value={r.data.counts.fullyVerified} />
          <Row label="Hard conformance failures (served under record mode)" value={r.data.counts.hardFailures} />
          <Row label="Cache hits with the original receipt verified" value={r.data.counts.cacheHitsWithOriginalReceipt} />
          <Row label="Relabel attempts refused (cached_inputs_mismatch on served sessions)" value={r.data.counts.byFallbackReason.cached_inputs_mismatch ?? 0} note="llm_required refusals create no session and are not counted here" />
          <Row label="Cross-tenant cache reads" value={r.data.counts.crossTenantCacheReads.byConstruction} note={r.data.counts.crossTenantCacheReads.note} />
          <Row label="Web-local prepare path used" value="not observable" note={r.data.counts.webLocalPrepareUses.note} />
          <div className="mt-2 text-[11px] text-[#5E5A6E]">
            By source: {Object.entries(r.data.counts.bySource).map(([k, v]) => `${k} ${v}`).join(" · ") || "—"} · generated {r.data.generatedAt} · scope {r.data.tenantScope}
          </div>
        </div>
      )}
    </section>
  );
}
