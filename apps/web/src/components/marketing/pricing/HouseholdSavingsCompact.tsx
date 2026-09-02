import * as React from "react";
import type { HouseholdPolicyVM } from "@/lib/marketing/family-pricing-types";

/**
 * Compact household-savings ladder (design board 1a) — the homepage version.
 *
 * Chips are derived ONLY from the served policy tiers: any tier count, one
 * chip per covered position, and one open-ended chip ("5th+") for a tier with
 * no upper bound. It never assumes five cells, never embeds a percentage in a
 * translation string (the percent is an ICU parameter), and returns null when
 * there is no active policy so the card closes up with no gap.
 */

export interface LadderEntry {
  key: string;
  position: number;
  open: boolean;
  percent: number;
}

export function ladderEntries(policy: HouseholdPolicyVM): LadderEntry[] {
  const out: LadderEntry[] = [];
  for (const tier of policy.tiers) {
    if (tier.paidLearnerPositionTo == null) {
      out.push({ key: `p${tier.paidLearnerPositionFrom}plus`, position: tier.paidLearnerPositionFrom, open: true, percent: tier.percentageOff });
    } else {
      for (let p = tier.paidLearnerPositionFrom; p <= tier.paidLearnerPositionTo; p += 1) {
        out.push({ key: `p${p}`, position: p, open: false, percent: tier.percentageOff });
      }
    }
  }
  return out;
}

export interface HouseholdSavingsCompactLabels {
  title: string;
  trustNote: string;
  fullPrice: string;
  /** "save {percent}%" — resolved by the caller through ICU. */
  save: (percent: number) => string;
  /** "{position} learner" — `position` is the localized ordinal, with "+" when open-ended. */
  position: (position: number, open: boolean) => string;
}

export function HouseholdSavingsCompact({
  policy,
  labels,
}: {
  policy: HouseholdPolicyVM | null;
  labels: HouseholdSavingsCompactLabels;
}) {
  if (!policy || policy.tiers.length === 0) return null;
  const entries = ladderEntries(policy);
  return (
    <div
      className="mt-3.5 rounded-2xl border border-emerald-100 bg-emerald-50 p-3.5"
      data-policy-version={policy.version}
      data-testid="household-savings-compact"
    >
      <p className="font-body text-[11px] font-extrabold uppercase tracking-[0.08em] text-emerald-700">{labels.title}</p>
      <ul className="mt-2 flex flex-wrap gap-1.5">
        {entries.map((e) => (
          <li
            key={e.key}
            className="inline-flex items-center gap-1.5 rounded-pill border border-emerald-100 bg-card px-2.5 py-1 font-body text-[11.5px] font-bold text-slate-700"
          >
            <span>{labels.position(e.position, e.open)}</span>
            <span className="font-extrabold text-emerald-700">{e.percent === 0 ? labels.fullPrice : labels.save(e.percent)}</span>
          </li>
        ))}
      </ul>
      <p className="mt-2.5 font-body text-[11.5px] leading-relaxed text-slate-600">{labels.trustNote}</p>
    </div>
  );
}
