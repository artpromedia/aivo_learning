"use client";

/**
 * BrainBuildStatusBadge — the status pill above the hero title (doc 06 §8, doc 11 §canonical).
 *
 * Map: in-flight → "Synthesizing now · step N of 7" (violet), review_required → "Profile ready"
 * (emerald), failed → t("warm.needsAttention") (amber), delayed → t("warm.delayed") (amber).
 * Never red (doc 03 §1) — failed/delayed are amber, honest, calm.
 */

import * as React from "react";
import { useTranslations } from "next-intl";
import type { CloneStatus } from "@/lib/brain-clone";
import { IN_FLIGHT_STATUSES } from "@/lib/brain-clone";

export interface BrainBuildStatusBadgeProps {
  status: CloneStatus;
  stepIndex?: number;
  stepTotal?: number;
  /** True when the build is past its stall observation window (S5). */
  delayed?: boolean;
}

export function BrainBuildStatusBadge({ status, stepIndex, stepTotal = 7, delayed = false }: BrainBuildStatusBadgeProps) {
  const t = useTranslations("parent.learnerProfile.brain.story");
  let label: string;
  let tone: string;

  if (status === "failed") {
    label = "Needs attention";
    tone = "bg-amber-100/90 text-amber-800";
  } else if (delayed) {
    label = "Taking longer than usual";
    tone = "bg-amber-100/90 text-amber-800";
  } else if (status === "review_required") {
    label = t("warm.ready");
    tone = "bg-emerald-100/90 text-emerald-800";
  } else if (status === "approved" || status === "amended") {
    label = t("warm.approved");
    tone = "bg-emerald-100/90 text-emerald-800";
  } else if (IN_FLIGHT_STATUSES.includes(status)) {
    label =
      stepIndex != null
        ? `${t("warm.building")} · ${t("warm.step", { step: stepIndex, total: stepTotal })}`
        : t("warm.building");
    tone = "border border-default bg-action/10 text-action";
  } else {
    label = t("warm.preparing");
    tone = "bg-slate-200/80 text-slate-700";
  }

  return (
    <span className={`inline-block rounded-sm px-3 py-1 text-xs font-extrabold tracking-wide ${tone}`}>
      {label}
    </span>
  );
}

export default BrainBuildStatusBadge;
