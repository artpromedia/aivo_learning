"use client";

/**
 * BrainInputSourcesPanel — §2 "How AIVO built this" / "Built from N sources" (doc 06 §9).
 *
 * Promotes the watch page's SourcePanel to a shared component and adds the H2 tiles layout.
 * Count = COMPLETE sources only (contributor rule). Pending optional contributors read
 * "Invited — adds when it arrives" (dashed border) and never block; excluded evidence is amber
 * with its reason. Contributor display name/date render only when the readiness wire serves them
 * (BC-01) — nothing is invented.
 */

import * as React from "react";
import { Check, AlertTriangle } from "lucide-react";
import { Card } from "@/components/primitives/Card";
import type { ReadinessReport, ReadinessSource } from "@/lib/brain-clone";
import { builtFromSummary } from "@/lib/brain-clone";

export interface BrainInputSourcesPanelProps {
  readiness: ReadinessReport;
  layout?: "list" | "tiles";
}

/** BC-01 extends ReadinessSource with contributor display fields; render them only when present. */
type SourceWithContributor = ReadinessSource & {
  contributorDisplayName?: string;
  completedAt?: string;
};

function tileTone(s: ReadinessSource): string {
  switch (s.status) {
    case "complete":
      return "border-subtle bg-card";
    case "awaiting_review":
      return "border-subtle bg-card";
    case "pending":
      return "border-dashed border-slate-300 bg-surface";
    case "excluded":
      return "border-amber-200 bg-amber-50/60";
    default:
      return "border-dashed border-slate-200 bg-surface opacity-80";
  }
}

function StatusLine({ s }: { s: SourceWithContributor }) {
  if (s.status === "complete") {
    const who = s.contributorDisplayName;
    const when = s.completedAt
      ? new Date(s.completedAt).toLocaleDateString(undefined, { month: "short", day: "numeric" })
      : null;
    return (
      <span className="flex items-center gap-1 text-[11.5px] font-bold text-emerald-700">
        <Check className="size-3.5" aria-hidden /> Complete
        {who ? ` · ${who}` : ""}
        {when ? ` · ${when}` : ""}
      </span>
    );
  }
  if (s.status === "awaiting_review") {
    return (
      <span className="flex items-center gap-1 text-[11.5px] font-bold text-sky-700">
        <Check className="size-3.5" aria-hidden /> Done — review pending
      </span>
    );
  }
  if (s.status === "pending") {
    return <span className="text-[11.5px] font-semibold text-muted">Invited — adds when it arrives</span>;
  }
  if (s.status === "excluded") {
    return (
      <span className="flex items-center gap-1 text-[11.5px] font-bold text-amber-700">
        <AlertTriangle className="size-3.5" aria-hidden /> excluded: {s.excludedReason}
      </span>
    );
  }
  return <span className="text-[11.5px] text-muted-faint">Not submitted</span>;
}

export function BrainInputSourcesPanel({ readiness, layout = "list" }: BrainInputSourcesPanelProps) {
  const summary = builtFromSummary(readiness);

  if (layout === "tiles") {
    return (
      <section aria-labelledby="bc-sources-heading">
        <h2 id="bc-sources-heading" className="font-heading text-[15px] font-bold text-ink">
          How AIVO built this
        </h2>
        <p className="mt-0.5 text-[12.5px] text-muted">Built from {summary.count} sources</p>
        <div className="mt-2.5 grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
          {readiness.sources.map((s) => (
            <div key={s.type} className={`rounded-[12px] border px-3 py-2.5 ${tileTone(s)}`}>
              <div className="text-[13px] font-bold text-ink">{s.label}</div>
              <div className="mt-0.5">
                <StatusLine s={s} />
              </div>
            </div>
          ))}
        </div>
      </section>
    );
  }

  return (
    <Card padding="md">
      <div className="text-[13px] font-extrabold text-ink">Built from {summary.count} sources</div>
      <ul className="mt-2 flex flex-col gap-1 text-[13px]">
        {readiness.sources.map((s) => (
          <li key={s.type} className="flex items-center gap-2">
            <span className="text-ink">{s.label}</span>
            <StatusLine s={s} />
          </li>
        ))}
      </ul>
    </Card>
  );
}

export default BrainInputSourcesPanel;
