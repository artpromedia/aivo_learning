"use client";

/**
 * RequirementChip (design doc 05) — 🔒 system | ★ parent | 🏛 district/school/
 * programme, with an optional second line (due date / waived). Rendered
 * IDENTICALLY in the Care-Team hub, Hub B's TeamView and the Readiness Center
 * so the surfaces can never disagree about what a requirement is.
 *
 * Never color-only (icon + text); no directional CSS (flex + gap only).
 */
import * as React from "react";
import { useTranslations, useFormatter } from "next-intl";
import { Lock, Star, Landmark } from "lucide-react";
import type { BaselineReadinessEntry } from "@/lib/api";
import { sourceKindFor } from "@/lib/readiness/model";
import { cn } from "@/lib/cn";

type Tr = (key: string, values?: Record<string, string | number | Date>) => string;

export function orgLabelFor(t: Tr, source: string): string {
  if (source === "school") return t("banner.orgSchool");
  if (source === "programme") return t("banner.orgProgramme");
  return t("banner.orgDistrict");
}

export function RequirementChip({
  entry,
  required,
  className,
}: {
  entry: Pick<BaselineReadinessEntry, "source" | "dueAt" | "completionStatus">;
  required: boolean;
  className?: string;
}) {
  const t = useTranslations("parent.readiness");
  const format = useFormatter();
  const kind = sourceKindFor(entry.source);
  const waived = entry.completionStatus === "waived";

  const label = waived
    ? t("chip.waived")
    : !required
      ? t("chip.optional")
      : kind === "parent"
        ? t("chip.requiredParent")
        : kind === "org"
          ? t("chip.requiredOrg", { org: orgLabelFor(t, entry.source) })
          : t("chip.requiredSystem");

  const Icon = kind === "parent" ? Star : kind === "org" ? Landmark : Lock;
  const tint = waived
    ? "border-default bg-surface text-muted"
    : !required
      ? "border-default bg-surface text-muted-strong"
      : kind === "parent"
        ? "border-violet-200 bg-violet-50 text-violet-700"
        : kind === "org"
          ? "border-rose-200 bg-rose-50 text-rose-700"
          : "border-slate-200 bg-slate-50 text-slate-700";

  return (
    <span className={cn("inline-flex flex-col items-start gap-0.5", className)}>
      <span className={cn("inline-flex items-center gap-1.5 rounded-pill border px-2.5 py-1 text-[11.5px] font-extrabold", tint)}>
        <Icon className="size-3.5 shrink-0" aria-hidden />
        {label}
      </span>
      {entry.dueAt && !waived && (
        <span className="text-[11px] font-semibold text-muted-faint">
          {t("gates.dueBy", { date: format.dateTime(new Date(entry.dueAt), { dateStyle: "medium" }) })}
        </span>
      )}
    </span>
  );
}
