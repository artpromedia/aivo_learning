import * as React from "react";
import { getTranslations } from "next-intl/server";
import type { AssuranceStatus } from "@/lib/marketing/flags";

/**
 * The ONLY component permitted to render an assurance or evidence status.
 *
 * Centralising it is the mechanism that keeps the Trust Center honest: the
 * chip cannot print a completed "SOC 2 ✓" badge because no variant for it
 * exists short of `independently_verified`, and that value only reaches this
 * component from a flag whose flip requires recorded legal sign-off
 * (see LEGAL_SIGNOFF_REQUIRED in lib/marketing/flags.ts).
 *
 * Statuses and their colour triples: PIXEL-SPEC §5, sourced from
 * apps/web/src/content/legal/trust.md §labels.
 */

const ASSURANCE_CLASSES: Record<AssuranceStatus, string> = {
  independently_verified: "text-emerald-700 bg-emerald-50 border-emerald-200",
  internally_tested: "text-cyan-700 bg-cyan-50 border-cyan-200",
  contractual: "text-violet-800 bg-violet-50 border-violet-200",
  self_assessed: "text-slate-600 bg-card border-default",
  in_progress: "text-amber-700 bg-amber-50 border-amber-200",
  // slate-600: slate-500 on slate-100 is 4.34 — under the 4.5 AA floor.
  planned: "text-slate-600 bg-slate-100 border-default",
  not_disclosed: "text-slate-600 bg-card border-dashed border-slate-300",
};

const CHIP =
  "inline-flex max-w-full items-center rounded-pill border px-[11px] py-1 text-[10.5px] font-body font-extrabold sm:shrink-0 sm:whitespace-nowrap";

export async function AssuranceChip({
  status,
  detail,
}: {
  status: AssuranceStatus;
  /** Optional qualifier, e.g. an expected quarter. Approved copy only. */
  detail?: string;
}) {
  const t = await getTranslations("marketing.trust.status");
  return (
    <span className={`${CHIP} ${ASSURANCE_CLASSES[status]}`}>
      {t(status)}
      {/* No opacity here: 0.9 blends amber-700 below the 4.5 AA contrast floor. */}
      {detail ? <span className="ms-1 font-bold">· {detail}</span> : null}
    </span>
  );
}

/**
 * Evidence level. The five substantive levels are never blurred: an item may
 * only claim the level its underlying evidence actually supports, and a causal
 * claim requires an independent evaluation to exist. `not_measured` is the
 * honest sixth value for an area we have NOT measured — it renders the
 * "Not yet measured" label and carries no evidentiary colour, so an unmeasured
 * outcome can never wear a capability (or any other) badge.
 */
export type EvidenceLevel =
  | "capability"
  | "customer_observation"
  | "pilot_finding"
  | "independent_evaluation"
  | "causal_result"
  | "not_measured";

const EVIDENCE_CLASSES: Record<EvidenceLevel, string> = {
  capability: "text-emerald-700 bg-emerald-50 border-emerald-200",
  customer_observation: "text-cyan-700 bg-cyan-50 border-cyan-200",
  pilot_finding: "text-amber-700 bg-amber-50 border-amber-200",
  independent_evaluation: "text-violet-800 bg-violet-50 border-violet-200",
  causal_result: "text-slate-600 bg-slate-100 border-default",
  not_measured: "text-slate-600 bg-slate-100 border-dashed border-slate-300",
};

export async function EvidenceChip({ level }: { level: EvidenceLevel }) {
  const t = await getTranslations("marketing.evidence.level");
  return <span className={`${CHIP} ${EVIDENCE_CLASSES[level]}`}>{t(level)}</span>;
}

/**
 * Marks a fabricated example. Required on every screenshot, chart, or card that
 * shows data which is not a real capture — a hard-failure item in the handoff.
 */
export async function SyntheticBadge({ compact = false }: { compact?: boolean }) {
  const t = await getTranslations("marketing.common");
  return (
    <span className="absolute end-3 top-3 inline-flex items-center whitespace-nowrap rounded-pill border border-amber-200 bg-amber-50 px-2 py-0.5 text-[9px] font-body font-extrabold text-amber-700">
      {compact ? t("syntheticShort") : t("synthetic")}
    </span>
  );
}

/**
 * A metric that has no measurement yet. Renders the honest label — never a
 * zero-width bar, never "0%".
 */
export async function NotYetMeasured() {
  const t = await getTranslations("marketing.common");
  return (
    <span className="inline-flex items-center whitespace-nowrap rounded-pill bg-slate-100 px-2 py-0.5 text-[10px] font-body font-extrabold text-slate-600">
      {t("notYetMeasured")}
    </span>
  );
}
