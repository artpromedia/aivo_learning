"use client";

/**
 * BrainGovernanceNotice — §5 governance strip + disclosure card (doc 06 §13).
 *
 * The component owns NO copy of its own: every string is a verbatim const from
 * `lib/brain-clone/language` (doc 11 §governance). Synthesis ≠ approval — this is where the
 * boundary is stated.
 */

import * as React from "react";
import { ShieldCheck } from "lucide-react";
import {
  DISCLOSURE,
  GOV_AUDITED,
  GOV_PERSONALIZE_ONLY,
  GOV_REVIEW_REQUIRED,
  PRIVACY_NOTE,
} from "@/lib/brain-clone";

export interface BrainGovernanceNoticeProps {
  variant?: "full" | "compact";
  showAudit?: boolean;
}

export function BrainGovernanceNotice({ variant = "full", showAudit = true }: BrainGovernanceNoticeProps) {
  if (variant === "compact") {
    return (
      <p className="rounded-[10px] bg-primary/5 px-3 py-2 text-[12.5px] text-muted-strong">
        {GOV_PERSONALIZE_ONLY} {GOV_REVIEW_REQUIRED}
      </p>
    );
  }
  return (
    <section
      aria-labelledby="bc-governance-heading"
      className="rounded-[14px] border border-primary/20 bg-primary/5 px-4 py-3.5"
    >
      <div className="flex items-center gap-2">
        <ShieldCheck className="size-5 text-primary" aria-hidden />
        <h2 id="bc-governance-heading" className="font-heading text-[14px] font-bold text-ink">
          Profile governance
        </h2>
      </div>
      <ul className="mt-2 flex flex-col gap-1.5 text-[12.5px] leading-relaxed text-muted-strong">
        <li>{GOV_PERSONALIZE_ONLY}</li>
        <li>{GOV_REVIEW_REQUIRED}</li>
        <li>{DISCLOSURE}</li>
        <li>{PRIVACY_NOTE}</li>
        {showAudit && <li>{GOV_AUDITED}</li>}
      </ul>
    </section>
  );
}

export default BrainGovernanceNotice;
