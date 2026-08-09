"use client";

/**
 * BrainProfileStateLine — the parent lens' brain-profile state line.
 *
 * Design (Adult & Admin Console, parent lens):
 *
 *     Approved · revision 4 · approved by you Jul 12 · 1 correction under review
 *
 * Every segment is REAL or absent. The revision renders only when a revision is
 * known, "approved by you {date}" only when the approval ledger recorded that
 * this parent approved it (a different approver drops the "by you"), and the
 * corrections segment only when corrections are actually waiting on review.
 * Nothing here is derived from a hopeful default — an unknown segment is
 * omitted rather than guessed.
 */

import * as React from "react";
import type { CloneStatus } from "@/lib/brain-clone";

/** Copy for each segment. Callers pass already-formatted strings (i18n happens there). */
export interface BrainProfileStateLineCopy {
  approved: string;
  awaitingReview: string;
  inProgress: string;
  /** e.g. "revision 4" */
  revision: string;
  /** e.g. "approved by you Jul 12" */
  approvedByYou: string;
  /** e.g. "approved Jul 12" — an approval this parent did not make. */
  approvedOn: string;
  /** e.g. "1 correction under review" */
  corrections: string;
}

export interface BrainProfileStateLineApproval {
  approvedByYou: boolean;
  approvedAt: string;
}

export interface BrainProfileStateLineInput {
  status: CloneStatus;
  /** Profile revision from the store that owns it; omitted when unknown. */
  revision?: number;
  /** The recorded approval, when one exists. */
  approval?: BrainProfileStateLineApproval | null;
  /** Count of corrections still waiting on review. */
  correctionsUnderReview: number;
}

/** "Jul 12" — the design's short approval date. */
export function formatStateDate(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return d.toLocaleDateString(undefined, { month: "short", day: "numeric" });
}

function defaultCopy(input: BrainProfileStateLineInput): BrainProfileStateLineCopy {
  const n = input.correctionsUnderReview;
  const date = input.approval ? formatStateDate(input.approval.approvedAt) : "";
  return {
    approved: "Approved",
    awaitingReview: "Waiting for your review",
    inProgress: "Building",
    revision: `revision ${input.revision ?? ""}`.trim(),
    approvedByYou: `approved by you ${date}`.trim(),
    approvedOn: `approved ${date}`.trim(),
    corrections: n === 1 ? "1 correction under review" : `${n} corrections under review`,
  };
}

/**
 * The ordered, present-only segments of the state line. Pure — the honesty
 * rules live here so they are unit-testable without a DOM.
 */
export function stateLineSegments(
  input: BrainProfileStateLineInput,
  copy?: Partial<BrainProfileStateLineCopy>,
): string[] {
  const c = { ...defaultCopy(input), ...copy };
  const approved = input.status === "approved" || input.status === "amended";
  const segments: string[] = [
    approved ? c.approved : input.status === "review_required" ? c.awaitingReview : c.inProgress,
  ];
  if (typeof input.revision === "number" && Number.isFinite(input.revision)) {
    segments.push(c.revision);
  }
  // An approval segment needs a recorded approval AND a usable date — a status
  // flag alone never earns "approved by you".
  if (input.approval && formatStateDate(input.approval.approvedAt)) {
    segments.push(input.approval.approvedByYou ? c.approvedByYou : c.approvedOn);
  }
  if (input.correctionsUnderReview > 0) {
    segments.push(c.corrections);
  }
  return segments.filter((s) => s.length > 0);
}

export interface BrainProfileStateLineProps extends BrainProfileStateLineInput {
  copy?: Partial<BrainProfileStateLineCopy>;
  className?: string;
}

export function BrainProfileStateLine({ copy, className, ...input }: BrainProfileStateLineProps) {
  const segments = stateLineSegments(input, copy);
  return (
    <p
      data-testid="brain-profile-state-line"
      className={`text-[12.5px] font-bold text-muted-strong ${className ?? ""}`}
    >
      {segments.join(" · ")}
    </p>
  );
}

export default BrainProfileStateLine;
