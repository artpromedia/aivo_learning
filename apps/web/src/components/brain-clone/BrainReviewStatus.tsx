"use client";

/**
 * BrainReviewStatus — S2 review-pending banner + reviewers row (doc 06 §12, doc 03 §8.4).
 *
 * Synthesis ≠ approval: the banner ALWAYS states that lessons keep using the previous approved
 * profile until the parent approves the new revision (or, for a first profile, that lessons don't
 * change until approval). Reviewer rows come from the BC-03 approvals read; until that wire is
 * served, an honest parent-only row renders (the parent IS the required reviewer today).
 */

import * as React from "react";
import { Check, ShieldCheck } from "lucide-react";
import { Button } from "@/components/primitives/Button";

export interface BrainReviewerRow {
  role: string;
  displayName?: string;
  required: boolean;
  completedAt?: string;
}

export interface BrainReviewStatusProps {
  learnerLabel: string;
  /** Current draft revision number (from the clone state), when known. */
  revision?: number;
  /** Highest previously-approved revision, when one exists. */
  previousApprovedRevision?: number;
  /** When the draft was created — rendered only when real. */
  createdAt?: string;
  /** BC-03 reviewers; defaults to the honest parent-only row until the wire is served. */
  reviewers?: BrainReviewerRow[];
  onReview: () => void | Promise<void>;
  reviewPending?: boolean;
  reviewLabel?: string;
}

export function BrainReviewStatus({
  learnerLabel,
  revision,
  previousApprovedRevision,
  createdAt,
  reviewers,
  onReview,
  reviewPending = false,
  reviewLabel = "Review the profile",
}: BrainReviewStatusProps) {
  const rows: BrainReviewerRow[] = reviewers ?? [{ role: "Parent / guardian", required: true }];
  const vNext = revision != null ? `v${revision}` : "the new profile";
  // The "(vN-1)" claim needs the BC-03 approvals read; until then the honest generic line renders.
  const lessonsLine =
    previousApprovedRevision != null
      ? `Lessons keep using the previous approved profile (v${previousApprovedRevision}) until you approve ${vNext}.`
      : revision != null && revision > 1
        ? `Lessons keep using your previously approved profile until you approve ${vNext}.`
        : `Lessons don't change until you approve ${revision != null ? `v${revision}` : "this profile"}.`;

  return (
    <section
      aria-labelledby="bc-review-heading"
      className="rounded-[14px] border border-amber-200 bg-amber-50/70 px-4 py-3.5"
    >
      <div className="flex items-center gap-2">
        <ShieldCheck className="size-5 text-amber-700" aria-hidden />
        <h2 id="bc-review-heading" className="font-heading text-[14px] font-bold text-ink">
          {learnerLabel} is built — waiting for your review
          {createdAt
            ? ` · created ${new Date(createdAt).toLocaleDateString(undefined, { month: "short", day: "numeric" })}`
            : ""}
        </h2>
      </div>
      <p className="mt-1 text-[13px] font-semibold text-amber-900/90">{lessonsLine}</p>
      <ul className="mt-2 flex flex-col gap-1 text-[12.5px] text-muted-strong">
        {rows.map((r, i) => (
          <li key={i} className="flex items-center gap-2">
            {r.completedAt ? (
              <Check className="size-3.5 text-emerald-600" aria-hidden />
            ) : (
              <span aria-hidden className="inline-block size-3 rounded-full border border-amber-400" />
            )}
            <span>
              {r.displayName ?? r.role}
              {r.required ? " (required)" : " (optional)"}
              {r.completedAt ? " — reviewed" : " — waiting"}
            </span>
          </li>
        ))}
      </ul>
      <p className="mt-2 text-[12px] text-muted-strong">
        Approving turns these insights on for lessons. IEP changes are separate and only happen
        through the Living IEP review process.
      </p>
      <div className="mt-2.5">
        <Button disabled={reviewPending} onClick={() => void onReview()}>
          {reviewLabel}
        </Button>
      </div>
    </section>
  );
}

export default BrainReviewStatus;
