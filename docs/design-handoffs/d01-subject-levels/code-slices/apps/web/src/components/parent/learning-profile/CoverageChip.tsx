"use client";
import { useTranslations } from "next-intl";
import type { CoverageState } from "@/lib/api/family-learning-profile.v2";
import { CHIP } from "./area-meta";

const TONE: Record<CoverageState | "stale", string> = {
  not_started: "bg-slate-100 text-slate-600",
  assessing: "bg-violet-50 text-violet-700",
  sufficient: "bg-emerald-50 text-emerald-700",
  provisional: "bg-amber-50 text-amber-700",
  insufficient: "bg-amber-50 text-amber-700",
  inaccessible: "bg-orange-50 text-orange-700",
  unsupported: "bg-orange-50 text-orange-700",
  deferred: "bg-orange-50 text-orange-700",
  stale: "bg-amber-50 text-amber-700",
};

/** Coverage/evidence-quality chip. `label` lets a parent pass a server-authored two-part label ("Reading sufficient · writing provisional"). */
export function CoverageChip({ state, stale = false, label }: { state: CoverageState; stale?: boolean; label?: string }) {
  const t = useTranslations("parent.learningProfile.fourAreas.coverage");
  const key = stale ? "stale" : state;
  return (
    <span className={`${CHIP} ${TONE[key]}`} data-coverage={key}>
      {label ?? t(key)}
    </span>
  );
}
