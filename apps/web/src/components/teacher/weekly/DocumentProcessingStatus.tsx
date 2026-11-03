"use client";

/**
 * D07 — one weekly-plan status chip: always symbol + word, never color
 * alone. active/scheduled/expired are SERVER-computed from the week window
 * (an expired plan can never read as current), and needs-correction names
 * only what is actually missing.
 */
import * as React from "react";
import { AlertTriangle, Circle, CircleCheck, LoaderCircle } from "lucide-react";
import { useTranslations } from "next-intl";
import { cn } from "@/lib/cn";
import type { WeeklyPlanStatus } from "@/lib/api/weekly-plans";

const STATUS_ICON = {
  processing: LoaderCircle,
  needs_correction: AlertTriangle,
  ready: CircleCheck,
  active: CircleCheck,
  scheduled: Circle,
  expired: Circle,
  conflict: AlertTriangle,
  superseded: Circle,
  withdrawn: Circle,
};

const TONE: Record<WeeklyPlanStatus, string> = {
  processing: "border-sky-200 bg-sky-50 text-sky-800",
  needs_correction: "border-amber-200 bg-amber-50 text-amber-800",
  ready: "border-emerald-200 bg-emerald-50 text-emerald-700",
  active: "border-emerald-200 bg-emerald-50 text-emerald-700",
  scheduled: "border-default bg-card text-muted-strong",
  expired: "border-transparent bg-slate-100 text-muted-faint",
  conflict: "border-amber-200 bg-amber-50 text-amber-800",
  superseded: "border-transparent bg-slate-100 text-muted-faint",
  withdrawn: "border-transparent bg-slate-100 text-muted-faint",
};

export function DocumentProcessingStatus({ status }: { status: WeeklyPlanStatus }) {
  const t = useTranslations("teacher.weekly.status");
  const Icon = STATUS_ICON[status] ?? LoaderCircle;
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 rounded-pill border px-2 py-0.5 text-xs font-extrabold",
        TONE[status] ?? TONE.processing,
      )}
    >
      <Icon className="size-3.5" aria-hidden /> {t(status)}
    </span>
  );
}
