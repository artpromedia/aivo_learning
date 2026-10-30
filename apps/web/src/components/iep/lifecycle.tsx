"use client";

import * as React from "react";
import { cn } from "@/lib/cn";

/**
 * ADR 0010 canonical lifecycle vocabulary — status is always color + glyph + text
 * (never color alone). Unknown states render verbatim in neutral styling; they are
 * NEVER coerced to Active.
 */
export const LIFECYCLE_META: Record<string, { glyph: string; label: string; cls: string }> = {
  evidence_collecting: { glyph: "◔", label: "Awaiting assessments", cls: "bg-[#FEF7E6] text-[#B45309]" },
  ready_for_generation: { glyph: "◔", label: "Ready for generation", cls: "bg-[#E0F2FE] text-[#075985]" },
  generating: { glyph: "◐", label: "Generating", cls: "bg-[#E0E7FF] text-[#3730A3]" },
  generation_failed: { glyph: "⚠", label: "Generation failed", cls: "bg-[#FEECEB] text-[#B91C1C]" },
  draft: { glyph: "◑", label: "Draft ready", cls: "bg-[#FEF7E6] text-[#B45309]" },
  team_review: { glyph: "◕", label: "Team review", cls: "bg-[#E0E7FF] text-[#3730A3]" },
  changes_requested: { glyph: "✎", label: "Changes requested", cls: "bg-[#FEF7E6] text-[#B45309]" },
  approval_pending: { glyph: "◕", label: "Approvals", cls: "bg-[#E0E7FF] text-[#3730A3]" },
  signature_pending: { glyph: "✍", label: "Signatures", cls: "bg-[#E0F2FE] text-[#075985]" },
  approved: { glyph: "✓✓", label: "Approved", cls: "bg-[#ECFDF5] text-emerald-700" },
  active: { glyph: "●", label: "Active", cls: "bg-brand-wash text-primary" },
  amendment_proposed: { glyph: "✎", label: "Amendment proposed", cls: "bg-[#E0F2FE] text-[#075985]" },
  amendment_review: { glyph: "◕", label: "Amendment review", cls: "bg-[#E0E7FF] text-[#3730A3]" },
  superseded: { glyph: "▣", label: "Superseded", cls: "bg-slate-100 text-slate-500" },
  archived: { glyph: "▣", label: "Archived", cls: "bg-slate-100 text-slate-500" },
};

/** States before a draft exists — the workspace links to readiness/generation instead. */
export const PRE_DRAFT_STATES = new Set([
  "evidence_collecting", "ready_for_generation", "generating", "generation_failed",
]);

export function LifecyclePill({ state, className }: { state: string; className?: string }) {
  const meta = LIFECYCLE_META[state];
  return (
    <span className={cn("inline-flex items-center gap-1.5 rounded-pill px-2.5 py-[3px] text-[11px] font-extrabold", meta?.cls ?? "bg-slate-100 text-slate-500", className)}>
      <span aria-hidden>{meta?.glyph ?? "○"}</span> {meta?.label ?? state}
    </span>
  );
}

/** Member review-status vocabulary (server-computed reviewStatus values). */
export const REVIEW_STATUS_META: Record<string, { glyph: string; label: string; cls: string }> = {
  not_started: { glyph: "○", label: "Not started", cls: "bg-slate-100 text-slate-500" },
  reviewing: { glyph: "◐", label: "Reviewing", cls: "bg-[#E0F2FE] text-[#075985]" },
  changes_requested: { glyph: "✎", label: "Changes requested", cls: "bg-[#FEF7E6] text-[#B45309]" },
  reviewed: { glyph: "✓", label: "Reviewed", cls: "bg-[#ECFDF5] text-emerald-700" },
  approved: { glyph: "✓✓", label: "Approved", cls: "bg-[#ECFDF5] text-emerald-700" },
  declined: { glyph: "✕", label: "Declined", cls: "bg-[#FEECEB] text-[#B91C1C]" },
  abstained: { glyph: "–", label: "Abstained", cls: "bg-slate-100 text-slate-500" },
};

export function ReviewStatusPill({ status }: { status: string }) {
  const meta = REVIEW_STATUS_META[status];
  return (
    <span className={cn("inline-flex items-center gap-1.5 rounded-pill px-2.5 py-[3px] text-[11px] font-extrabold", meta?.cls ?? "bg-slate-100 text-slate-500")}>
      <span aria-hidden>{meta?.glyph ?? "○"}</span> {meta?.label ?? status}
    </span>
  );
}

/** Pass/fail checklist row (activation gate, approval chain, compliance). */
export function CheckRow({ passed, label, detail }: { passed: boolean; label: string; detail?: string }) {
  return (
    <div className="flex items-start gap-2.5 py-1.5">
      <span className={cn("mt-0.5 grid size-[18px] shrink-0 place-items-center rounded-full text-[10px] font-extrabold", passed ? "bg-[#ECFDF5] text-emerald-600" : "bg-[#FEF7E6] text-[#B45309]")} aria-hidden>
        {passed ? "✓" : "!"}
      </span>
      <div className="min-w-0">
        <div className="text-[12.5px] font-bold text-slate-600">
          {label}
          <span className="sr-only">{passed ? " — passed" : " — not yet"}</span>
        </div>
        {detail && <div className="text-[11.5px] text-slate-400">{detail}</div>}
      </div>
    </div>
  );
}

/** Humanize a snake_case backend key for display ("baseline_assessment" → "Baseline assessment"). */
export function humanizeKey(key: string): string {
  const words = key.replace(/[_-]+/g, " ").trim();
  return words ? words[0].toUpperCase() + words.slice(1) : key;
}
