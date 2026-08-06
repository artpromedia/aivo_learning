"use client";

import * as React from "react";
import Link from "next/link";
import { useFormatter, useTranslations } from "next-intl";
import { Circle, CircleCheck, OctagonAlert, TriangleAlert } from "lucide-react";
import { cn } from "@/lib/cn";

/**
 * The Needs-Attention section (SPEC §10, closes P1-5) — exceptions first,
 * before any KPI:
 *  - severity is word + shape, never colour alone: Critical ▸ octagon,
 *    Warning ▸ triangle, Notice ▸ circle;
 *  - every item drills down to the console that owns the work;
 *  - quick actions render ONLY when a real, authorized backing exists
 *    (callers pass them; nothing here fabricates one);
 *  - all-clear is ONE compact row — never a wall of zero-count cards.
 */
export type AttentionSeverity = "critical" | "warning" | "notice";

export interface AttentionItem {
  id: string;
  severity: AttentionSeverity;
  title: string;
  detail?: string;
  count?: number;
  /** Drill-down to the owning console — always present on real items. */
  href: string;
  hrefLabel: string;
  /** Optional REAL quick action (SPEC §9 render column only). */
  action?: React.ReactNode;
}

const SEVERITY_RANK: Record<AttentionSeverity, number> = { critical: 0, warning: 1, notice: 2 };

const SEVERITY_GLYPH: Record<
  AttentionSeverity,
  { icon: typeof OctagonAlert; chip: string }
> = {
  critical: { icon: OctagonAlert, chip: "bg-red-50 text-red-800" },
  warning: { icon: TriangleAlert, chip: "bg-amber-50 text-amber-800" },
  notice: { icon: Circle, chip: "bg-surface text-muted-strong" },
};

export function AttentionSection({
  items,
  sourcesTotal,
  readAt,
}: {
  items: AttentionItem[];
  /** How many sources back this page — named in the all-clear row. */
  sourcesTotal: number;
  /** ISO read time of the snapshot; null when unknown. */
  readAt: string | null;
}) {
  const t = useTranslations("admin.dashboard.attention");
  const format = useFormatter();
  const sorted = [...items].sort(
    (a, b) =>
      SEVERITY_RANK[a.severity] - SEVERITY_RANK[b.severity]
      || (b.count ?? 0) - (a.count ?? 0),
  );

  if (sorted.length === 0) {
    return (
      <section aria-label={t("title")} className="mb-5">
        <div className="flex items-center gap-2.5 rounded-[14px] border border-subtle bg-card px-4 py-3">
          <CircleCheck className="size-4 shrink-0 text-emerald-700" aria-hidden />
          <p className="text-[13.5px] font-bold text-muted-strong">
            {readAt
              ? t("allClearAt", {
                  count: sourcesTotal,
                  time: format.dateTime(new Date(readAt), { hour: "numeric", minute: "numeric" }),
                })
              : t("allClear", { count: sourcesTotal })}
          </p>
        </div>
      </section>
    );
  }

  return (
    <section aria-label={t("title")} className="mb-5">
      <h2 className="mb-2 font-heading text-base font-bold text-ink">{t("title")}</h2>
      <ul className="space-y-2">
        {sorted.map((item) => {
          const glyph = SEVERITY_GLYPH[item.severity];
          const Icon = glyph.icon;
          return (
            <li
              key={item.id}
              className="flex flex-wrap items-center gap-x-3 gap-y-2 rounded-[14px] border border-default bg-card px-4 py-3"
            >
              <span
                className={cn(
                  "inline-flex shrink-0 items-center gap-1 rounded-pill px-2 py-0.5 text-[12px] font-extrabold",
                  glyph.chip,
                )}
              >
                <Icon className="size-3.5 shrink-0" aria-hidden />
                {t(`severity.${item.severity}`)}
              </span>
              <div className="min-w-0 flex-1">
                <p className="text-[13.5px] font-extrabold text-ink">
                  {item.title}
                  {typeof item.count === "number" ? (
                    <span className="ms-1.5 tabular-nums text-muted-strong">({item.count.toLocaleString()})</span>
                  ) : null}
                </p>
                {item.detail ? <p className="text-[12.5px] text-muted-faint">{item.detail}</p> : null}
              </div>
              {item.action}
              <Link
                href={item.href}
                className="shrink-0 text-[13px] font-extrabold text-primary hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
              >
                {item.hrefLabel} →
              </Link>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
