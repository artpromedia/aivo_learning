"use client";

/**
 * CoverageChip — one Discovery area's (or one skill row's) evidence state
 * (D01 03 "Per-area coverage states"). The chip names server facts only:
 * the served coverage state, or a derived qualifier of evidence that exists
 * (stale, sources differ) — decided by the model's `coverageChipFor`, never
 * here. ELA carries its two subdomain states as a two-part label, never one
 * averaged word.
 *
 * Accessibility (24): the state is visible text, never colour alone, and the
 * chip exposes its meaning as `aria-description`. Red is reserved for service
 * failure, so no coverage state uses it.
 */
import { useTranslations } from "next-intl";
import type { CoverageState, ElaSubdomainKey } from "@aivo/aivo-intelligence-contracts";
import { cn } from "@/lib/cn";
import {
  coverageChipFor,
  type CoverageChipLabelKey,
  type CoverageTone,
} from "@/lib/family/learning-profile-model";
import { CHIP } from "./area-meta";

const TONE: Record<CoverageTone, string> = {
  neutral: "bg-slate-100 text-slate-600",
  active: "bg-violet-50 text-violet-700",
  good: "bg-emerald-50 text-emerald-700",
  caution: "bg-amber-50 text-amber-700",
  attention: "bg-orange-50 text-orange-700",
};

export function CoverageChip({
  state,
  subdomains,
  stale,
  sourcesDiffer,
  className,
}: {
  /** The served coverage state. */
  state: CoverageState;
  /** ELA: the served subdomain states (the two-part label). */
  subdomains?: readonly { key: ElaSubdomainKey; state: CoverageState }[] | null;
  /** The server's `evidence.stale` flag for this area's evidence. */
  stale?: boolean;
  /** A served conflict touches this row (per skill, not per area). */
  sourcesDiffer?: boolean;
  className?: string;
}) {
  const t = useTranslations("parent.learningProfile.fourAreas");
  const chip = coverageChipFor({ state, subdomains }, { stale, sourcesDiffer });
  const labelKey: CoverageChipLabelKey = chip.labelKey;
  let label = t(`coverage.${labelKey}`);
  if (chip.parts) {
    const readingKey: CoverageChipLabelKey = chip.parts.reading;
    const writingKey: CoverageChipLabelKey = chip.parts.writing;
    label = t("coverageElaParts", {
      reading: t(`coverage.${readingKey}`),
      writing: t(`coverage.${writingKey}`),
    });
  }
  return (
    <span
      data-coverage={chip.kind}
      aria-description={t(`coverageMeaning.${labelKey}`)}
      className={cn(CHIP, TONE[chip.tone], className)}
    >
      {label}
    </span>
  );
}
