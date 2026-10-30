"use client";

import * as React from "react";
import { Download, GitCompare } from "lucide-react";
import * as api from "@/lib/api";
import type { IepVersionSummary } from "@/lib/api";
import { useResult } from "@/lib/api/useResult";
import { apiUrl } from "@/lib/api/wire/base";
import { cn } from "@/lib/cn";
import { useToast } from "@/components/primitives/Toast";
import { Loading } from "@/components/states/Loading";
import { ErrorState } from "@/components/states/ErrorState";
import { diffContent, hasDiff, DiffSection, type VersionContentish, type ContentDiff } from "./diff";

const VERSION_STATUS_CHIP: Record<string, string> = {
  draft: "bg-[#FEF7E6] text-[#B45309]",
  active: "bg-brand-wash text-primary",
  superseded: "bg-slate-100 text-slate-500",
  void: "bg-[#FEECEB] text-[#B91C1C]",
};
const SOURCE_LABEL: Record<string, string> = {
  ai_draft: "AI draft",
  human_edit: "Human edit",
  amendment: "Amendment",
  ingestion: "Imported",
};

/**
 * Immutable version timeline (ADR 0010): v0 is the untouched AI draft forever;
 * every human change is a new hash-addressed version. Signed activation
 * artifacts download from the artifact route; Compare diffs any two versions
 * field-by-field with <ins>/<del> semantics.
 */
export function VersionsTab({ learnerId }: { learnerId: string }) {
  const { toast } = useToast();
  const r = useResult(() => api.listIepVersions(learnerId), [learnerId]);
  const [pickA, setPickA] = React.useState<string>("");
  const [pickB, setPickB] = React.useState<string>("");
  const [comparing, setComparing] = React.useState(false);
  const [compared, setCompared] = React.useState<{ aLabel: string; bLabel: string; diff: ContentDiff } | null>(null);

  if (r.status === "loading") return <Loading label="Loading versions…" />;
  if (r.status === "error") return <ErrorState title="Versions could not be loaded" onRetry={r.reload} retryLabel="Try again" />;
  const versions = r.data ?? [];
  if (versions.length === 0) {
    return (
      <div className="rounded-[16px] border border-[#EEF0F4] bg-white p-5 text-[13px] text-slate-500 shadow-[0_4px_14px_rgba(15,23,42,0.03)]">
        No versions yet — versions appear when the AI draft is generated or a draft is authored.
      </div>
    );
  }
  const byNumber = [...versions].sort((a, b) => b.versionNumber - a.versionNumber);
  const labelOf = (v: IepVersionSummary) => `v${v.versionNumber}`;
  const a = pickA || (byNumber[1]?.id ?? byNumber[0].id);
  const b = pickB || byNumber[0].id;

  const compare = async () => {
    if (a === b) { toast("Pick two different versions to compare.", { tone: "error" }); return; }
    setComparing(true);
    const [ra, rb] = await Promise.all([api.getIepVersion(learnerId, a), api.getIepVersion(learnerId, b)]);
    setComparing(false);
    if (ra.status !== "success" || rb.status !== "success" || !ra.data || !rb.data) {
      toast(ra.error?.message ?? rb.error?.message ?? "Compare failed.", { tone: "error" });
      return;
    }
    setCompared({
      aLabel: labelOf(ra.data),
      bLabel: labelOf(rb.data),
      diff: diffContent(ra.data.content as VersionContentish, rb.data.content as VersionContentish),
    });
  };

  return (
    <div className="grid items-start gap-[18px] lg:grid-cols-[minmax(0,1fr)_360px]">
      <div className="rounded-[16px] border border-[#EEF0F4] bg-white p-5 shadow-[0_4px_14px_rgba(15,23,42,0.03)]">
        <div className="mb-1 font-heading text-base font-bold text-slate-900">Version history</div>
        <p className="mb-3.5 text-[12.5px] text-slate-400">
          Immutable — every version keeps its evidence snapshot, editors, approvals, and signatures forever.
        </p>
        {byNumber.map((v) => (
          <div key={v.id} className="flex flex-wrap items-start gap-3 border-b border-[#F4F5F8] py-3.5 last:border-0">
            <span className="grid size-9 shrink-0 place-items-center rounded-[10px] bg-brand-wash font-heading text-[13px] font-bold text-primary">v{v.versionNumber}</span>
            <div className="min-w-[200px] flex-1">
              <div className="flex flex-wrap items-center gap-2">
                <span className={cn("rounded-pill px-2 py-[2px] text-[10.5px] font-extrabold", VERSION_STATUS_CHIP[v.status] ?? "bg-[#F1F5F9] text-[#64748B]")}>{v.status}</span>
                <span className="rounded-pill bg-slate-100 px-2 py-[2px] text-[10.5px] font-extrabold text-slate-600">{SOURCE_LABEL[v.source] ?? v.source} · {v.createdByKind}</span>
                {v.versionNumber === 0 && (
                  <span className="rounded-pill border border-dashed border-violet-300 bg-brand-wash px-2 py-[2px] text-[10.5px] font-extrabold text-violet-800">AI draft (never edited)</span>
                )}
              </div>
              <div className="mt-1 text-[13px] leading-relaxed text-slate-800">{v.changeSummary || "—"}</div>
              <div className="mt-0.5 text-[11.5px] text-slate-400">
                {new Date(v.createdAt).toLocaleString()}
                {v.activatedAt && ` · activated ${new Date(v.activatedAt).toLocaleDateString()}`}
                {v.supersededAt && ` · superseded ${new Date(v.supersededAt).toLocaleDateString()}`}
              </div>
            </div>
            {v.hasArtifact && (
              <a href={apiUrl(api.iepArtifactUrl(learnerId, v.id))} target="_blank" rel="noopener"
                className="inline-flex items-center gap-1.5 rounded-[10px] border border-slate-200 bg-white px-3.5 py-2.5 text-[12.5px] font-extrabold text-slate-600 hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2">
                <Download className="size-3.5" aria-hidden /> Signed artifact
              </a>
            )}
          </div>
        ))}
      </div>

      <div className="rounded-[16px] border border-[#EEF0F4] bg-white p-5 shadow-[0_4px_14px_rgba(15,23,42,0.03)]">
        <div className="mb-3 flex items-center gap-2 font-heading text-[15px] font-bold text-slate-900">
          <GitCompare className="size-4 text-primary" aria-hidden /> Compare versions
        </div>
        <div className="mb-3 flex items-center gap-2">
          <select value={a} onChange={(e) => { setPickA(e.target.value); setCompared(null); }} aria-label="Compare from"
            className="h-11 min-w-0 flex-1 rounded-[10px] border border-subtle bg-surface px-3 text-[13px] font-bold text-ink outline-none focus-visible:ring-2 focus-visible:ring-primary">
            {byNumber.map((v) => <option key={v.id} value={v.id}>{labelOf(v)} — {v.status}</option>)}
          </select>
          <span className="text-[12px] font-extrabold text-slate-400" aria-hidden>→</span>
          <select value={b} onChange={(e) => { setPickB(e.target.value); setCompared(null); }} aria-label="Compare to"
            className="h-11 min-w-0 flex-1 rounded-[10px] border border-subtle bg-surface px-3 text-[13px] font-bold text-ink outline-none focus-visible:ring-2 focus-visible:ring-primary">
            {byNumber.map((v) => <option key={v.id} value={v.id}>{labelOf(v)} — {v.status}</option>)}
          </select>
        </div>
        <button type="button" disabled={comparing} onClick={() => void compare()}
          className="mb-3.5 w-full rounded-[10px] bg-gradient-primary px-4 py-2.5 text-[12.5px] font-extrabold text-white shadow-purple disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2">
          {comparing ? "Comparing…" : "Compare"}
        </button>
        <div aria-live="polite">
          {compared && (
            <>
              <div className="mb-2 text-[12px] font-extrabold text-slate-600">{compared.aLabel} → {compared.bLabel}</div>
              {hasDiff(compared.diff) ? (
                <>
                  <DiffSection title="Present levels" items={compared.diff.plaafp} />
                  <DiffSection title="Goals" items={compared.diff.goals} />
                  <DiffSection title="Accommodations" items={compared.diff.accommodations} />
                  <DiffSection title="Services" items={compared.diff.services} />
                </>
              ) : (
                <div className="text-[12.5px] text-slate-400">No differences in present levels, goals, accommodations, or services.</div>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}
