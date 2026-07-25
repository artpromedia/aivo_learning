"use client";

/**
 * BrainInsightChip — source / confidence / conflict chips (doc 06 §5, doc 11 §chips).
 *
 * Rules (CI-enforced):
 *   • Source labels come verbatim from `SOURCE_LABELS` — never relabeled.
 *   • The "AIVO inference" chip is slate-styled and can NEVER look like a human source.
 *   • Confidence is ALWAYS a text label ("High confidence" … "Needs more evidence"), never a
 *     number, meter, or percentage.
 */

import * as React from "react";
import type { ConfidenceLevel, SourceType } from "@/lib/brain-clone";
import { SOURCE_LABELS } from "@/lib/brain-clone";

export const CONFIDENCE_LABEL: Record<ConfidenceLevel, string> = {
  high: "High confidence",
  medium: "Medium confidence",
  low: "Early signal",
  needs_more_evidence: "Needs more evidence",
};

const CONFIDENCE_TONE: Record<ConfidenceLevel, string> = {
  high: "bg-emerald-50 text-emerald-700",
  medium: "bg-sky-50 text-sky-700",
  low: "bg-sky-50 text-sky-700",
  needs_more_evidence: "bg-amber-50 text-amber-700",
};

/** Conflict chip copy (doc 03 §3). */
export const CONFLICT_CHIP_LABEL = "Different sources — safer option chosen";

export type BrainInsightChipProps =
  | { kind: "source"; sourceType: SourceType; detail?: string }
  | { kind: "confidence"; confidence: ConfidenceLevel }
  | { kind: "conflict" };

export function BrainInsightChip(props: BrainInsightChipProps) {
  if (props.kind === "source") {
    const label = SOURCE_LABELS[props.sourceType];
    const isInference = props.sourceType === "system_inference";
    return (
      <span
        className={`rounded-full px-2 py-0.5 text-[11px] font-bold ${
          isInference ? "bg-slate-100 text-slate-600" : "bg-primary/10 text-primary-dark"
        }`}
      >
        {label}
        {props.detail ? ` · ${props.detail}` : ""}
      </span>
    );
  }
  if (props.kind === "confidence") {
    return (
      <span className={`rounded-full px-2 py-0.5 text-[11px] font-bold ${CONFIDENCE_TONE[props.confidence]}`}>
        {CONFIDENCE_LABEL[props.confidence]}
      </span>
    );
  }
  return (
    <span className="rounded-full bg-amber-50 px-2 py-0.5 text-[11px] font-bold text-amber-700">
      {CONFLICT_CHIP_LABEL}
    </span>
  );
}

export default BrainInsightChip;
