"use client";

/**
 * ProgressBar — inventory #7.
 *
 * ONE source: the `progress` field of the single server-derived checklist.
 * The component has no counting logic of its own by design; handing it two
 * numbers is the whole contract, and the numbers arrive from
 * buildSetupChecklist so the bar, the stepper and the groups cannot disagree.
 *
 * Announced as "3 of 8 setup tasks complete" (Station 1 a11y spec).
 */
import * as React from "react";
import { useTranslations } from "next-intl";
import { cn } from "@/lib/cn";

export function JourneyProgressBar({
  complete,
  total,
  className,
}: {
  complete: number;
  total: number;
  className?: string;
}) {
  const t = useTranslations("parent.journey");
  const safeTotal = Math.max(0, total);
  const safeComplete = Math.min(Math.max(0, complete), safeTotal);
  const pct = safeTotal === 0 ? 0 : Math.round((safeComplete / safeTotal) * 100);

  return (
    <div className={cn("flex flex-col gap-1.5", className)}>
      <div
        role="progressbar"
        aria-valuenow={safeComplete}
        aria-valuemin={0}
        aria-valuemax={safeTotal}
        aria-label={t("progress.aria", { complete: safeComplete, total: safeTotal })}
        className="h-2 w-full overflow-hidden rounded-pill bg-journey-halo"
      >
        <div
          className="h-full rounded-pill bg-gradient-primary transition-[width] duration-base ease-out motion-reduce:transition-none"
          style={{ width: `${pct}%` }}
        />
      </div>
      <p className="text-xs font-extrabold text-muted">{t("progress.label", { complete: safeComplete, total: safeTotal })}</p>
    </div>
  );
}
