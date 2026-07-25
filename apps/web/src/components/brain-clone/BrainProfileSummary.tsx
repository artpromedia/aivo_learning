"use client";

/**
 * BrainProfileSummary — RE1 re-entry embed on the brain-profile tab (doc 06 §10, board RE1).
 *
 * A static/low-motion mini two-brain composition, honest status chips (Approved · vN · Updated),
 * the top 3–4 insights with text confidence, and two CTAs: "See all insights" and
 * "▶ Replay how this was built" — the replay is labeled an explanation, not recomputation.
 * Delayed/error contexts fall back to a status line (the parent page owns retry).
 */

import * as React from "react";
import { Play } from "lucide-react";
import { Button } from "@/components/primitives/Button";
import type { CloneStatus, Decision, VisualSignature } from "@/lib/brain-clone";
import { groupLabelFor } from "@/lib/brain-clone";
import { CATEGORY_COLOR } from "./brain-visual";
import { BrainInsightChip, CONFIDENCE_LABEL } from "./BrainInsightChip";
import { BrainVisualizationFallback } from "./BrainVisualizationFallback";

export interface BrainProfileSummaryProps {
  learnerFirstName: string;
  learnerLabel: string;
  status: CloneStatus;
  revision?: number;
  updatedAt?: string;
  visualSignature: VisualSignature;
  topInsights: Decision[];
  onSeeAll: () => void;
  onReplay: () => void;
}

export function BrainProfileSummary({
  learnerFirstName,
  learnerLabel,
  status,
  revision,
  updatedAt,
  visualSignature,
  topInsights,
  onSeeAll,
  onReplay,
}: BrainProfileSummaryProps) {
  const insights = topInsights.slice(0, 4);
  const approved = status === "approved" || status === "amended";
  const statusChip = approved
    ? { label: "Approved", tone: "bg-emerald-50 text-emerald-700" }
    : status === "review_required"
      ? { label: "Waiting for your review", tone: "bg-amber-50 text-amber-700" }
      : { label: "In progress", tone: "bg-violet-50 text-violet-700" };
  const regions = [...new Set(insights.map((d) => d.category))];

  return (
    <section
      aria-labelledby="bc-summary-heading"
      className="rounded-[18px] border border-subtle bg-card p-4 sm:p-5"
    >
      <div className="flex flex-wrap items-start gap-4">
        <div className="w-full max-w-[320px] shrink-0 sm:w-[300px]">
          <BrainVisualizationFallback
            learnerFirstName={learnerFirstName}
            visualSignature={visualSignature}
            revealedRegions={regions}
            revealRatio={approved || status === "review_required" ? 1 : 0.5}
          />
        </div>
        <div className="min-w-[240px] flex-1">
          <h2 id="bc-summary-heading" className="font-heading text-[16px] font-bold text-ink">
            {learnerLabel}
          </h2>
          <div className="mt-1.5 flex flex-wrap gap-1.5">
            <span className={`rounded-full px-2.5 py-1 text-[11px] font-extrabold ${statusChip.tone}`}>
              {statusChip.label}
            </span>
            {revision != null && (
              <span className="rounded-full bg-slate-100 px-2.5 py-1 text-[11px] font-extrabold text-slate-600">
                v{revision}
              </span>
            )}
            {updatedAt && (
              <span className="rounded-full bg-slate-100 px-2.5 py-1 text-[11px] font-extrabold text-slate-600">
                Updated {new Date(updatedAt).toLocaleDateString(undefined, { month: "short", day: "numeric" })}
              </span>
            )}
          </div>

          {insights.length > 0 && (
            <ul className="mt-3 flex flex-col gap-1.5">
              {insights.map((d) => (
                <li key={d.id} className="flex flex-wrap items-center gap-2 text-[12.5px]">
                  <span
                    aria-hidden
                    className="inline-block size-2.5 rounded-full"
                    style={{ background: CATEGORY_COLOR[d.category] }}
                  />
                  <span className="font-semibold text-ink">{d.title}</span>
                  <span className="text-[11px] uppercase tracking-wide text-muted-faint">{groupLabelFor(d)}</span>
                  <span className="text-[11.5px] text-muted">{CONFIDENCE_LABEL[d.provenance.confidence]}</span>
                  {d.provenance.isInference && <BrainInsightChip kind="source" sourceType="system_inference" />}
                </li>
              ))}
            </ul>
          )}

          <div className="mt-3.5 flex flex-wrap gap-2">
            <Button size="sm" shape="rounded" onClick={onSeeAll}>
              See all insights
            </Button>
            <Button size="sm" shape="rounded" variant="ghost" onClick={onReplay}>
              <Play className="size-4" aria-hidden /> <span className="ml-1">Replay how this was built</span>
            </Button>
          </div>
        </div>
      </div>
    </section>
  );
}

export default BrainProfileSummary;
