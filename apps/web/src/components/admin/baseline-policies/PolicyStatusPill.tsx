"use client";

/** Baseline-policy lifecycle pill — renders only the known status enums. */
import * as React from "react";
import { useTranslations } from "next-intl";
import { cn } from "@/lib/cn";

const STATUS_TONE: Record<string, string> = {
  draft: "bg-amber-50 text-amber-700",
  active: "bg-emerald-50 text-emerald-700",
  superseded: "bg-surface text-muted",
  archived: "bg-surface text-muted",
};

export function PolicyStatusPill({ status }: { status: string }) {
  const t = useTranslations("admin.baselinePolicies");
  const known = status === "draft" || status === "active" || status === "superseded" || status === "archived";
  return (
    <span className={cn("rounded-pill px-2.5 py-1 text-[11.5px] font-extrabold", STATUS_TONE[status] ?? "bg-surface text-muted")}>
      {known ? t(`status.${status}`) : status}
    </span>
  );
}
