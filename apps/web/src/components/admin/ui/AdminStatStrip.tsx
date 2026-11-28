"use client";

import { useLocale, useTranslations } from "next-intl";
import { FreshnessBadge } from "@/components/admin/PermissionStates";
import { useAdminSectionSource } from "@/components/admin/ui/AdminSectionState";
import { worstFreshness, type AdminFreshness } from "@/lib/admin-dashboard/section-state";
import { cn } from "@/lib/cn";

export type AdminStatTone = "neutral" | "ok" | "warn" | "danger" | "info";

const DOT: Record<AdminStatTone, string> = {
  neutral: "bg-muted",
  ok: "bg-emerald-600",
  warn: "bg-amber-600",
  danger: "bg-red-600",
  info: "bg-sky-600",
};

export interface AdminStatItem {
  /** Stable key (labels are localized, so they are not keys). */
  id: string;
  label: string;
  /** Pre-formatted figure. null = not known → renders "Unavailable", never 0. */
  value: string | null;
  /** Context line under the figure (period, denominator). Hidden while unavailable. */
  foot?: string;
  tone?: AdminStatTone;
}

export interface AdminStatProvenance {
  /** Freshness of THIS strip's read, as the server reported it. */
  freshness: AdminFreshness;
  /** Human source label ("District learners"). Also the default section key. */
  source: string;
  /** When the browser/server read the source (ISO). */
  readAt: string;
  /** When the source itself was last updated (ISO), when the API says so. */
  sourceAsOf?: string;
  /** What is missing for `partial` (localized). */
  missing?: string;
}

/**
 * StatStrip — the KPI row above a console's table (R4, ported from the R5
 * control-plane pattern in the warm customer system).
 *
 * Coupling (F12): the strip reports into the page state under `sourceId`
 * (default `provenance.source`). If any read with the SAME id fails — the
 * strip's own summary or the grid beneath it — every figure renders
 * "Unavailable" instead of a number. A failure on a different source leaves
 * the figures alone but the freshness line shows the page's worst state.
 * Without provenance and id the strip is page-level: any failure blanks it.
 *
 * Freshness is per source: the line names the source, its read time and (if
 * the API returned one) the source's own as-of time. No provenance = no line;
 * the strip never invents a "Live" claim.
 */
export function AdminStatStrip({
  items,
  provenance,
  sourceId,
  label,
  className,
}: {
  items: readonly AdminStatItem[];
  provenance?: AdminStatProvenance;
  /** Section-state key; overrides `provenance.source`. */
  sourceId?: string;
  /** Accessible name of the strip ("Learner summary"). */
  label?: string;
  className?: string;
}) {
  const t = useTranslations("admin.statStrip");
  const tf = useTranslations("admin.freshness");
  const locale = useLocale();
  const own = provenance?.freshness ?? null;
  const key = sourceId ?? provenance?.source;
  const section = useAdminSectionSource(
    key,
    own ? { kind: "summary", status: own === "unavailable" ? "failed" : "ready", freshness: own } : null,
  );
  const kpisAvailable = (section?.kpisAvailable ?? true) && own !== "unavailable";
  const shown = own ? (worstFreshness([own, ...(section?.freshness ? [section.freshness] : [])]) ?? own) : null;
  const time = (iso: string) =>
    new Intl.DateTimeFormat(locale, { dateStyle: "medium", timeStyle: "short" }).format(new Date(iso));

  return (
    <section aria-label={label ?? t("label")} data-e2e="admin-stat-strip" className={cn("flex flex-col gap-1.5", className)}>
      <dl className="grid grid-cols-2 gap-2.5 min-[834px]:grid-cols-[repeat(auto-fit,minmax(170px,1fr))]">
        {items.map((item) => {
          const value = kpisAvailable ? item.value : null;
          return (
            <div key={item.id} className="rounded-md border border-default bg-card px-3.5 py-3">
              <dt className="flex items-center gap-1.5 text-xs font-bold text-ink-2">
                <span
                  aria-hidden
                  className={cn(
                    "inline-block size-2 shrink-0 rounded-full",
                    value == null ? "border border-muted bg-transparent" : DOT[item.tone ?? "neutral"],
                  )}
                />
                {item.label}
              </dt>
              {value == null ? (
                <dd
                  data-state-id="data.unavailable"
                  title={tf("unavailableHint")}
                  className="mt-2 font-heading text-sm font-bold text-ink"
                >
                  {tf("unavailable")}
                  <span className="sr-only"> — {tf("unavailableHint")}</span>
                </dd>
              ) : (
                <dd className="mt-1 font-heading text-xl font-bold tabular-nums text-ink">{value}</dd>
              )}
              {item.foot && value != null ? <dd className="mt-0.5 text-xs text-muted">{item.foot}</dd> : null}
            </div>
          );
        })}
      </dl>
      {provenance && shown ? (
        <p data-e2e="admin-stat-provenance" className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-muted">
          <FreshnessBadge
            freshness={shown}
            asOf={provenance.sourceAsOf ? time(provenance.sourceAsOf) : undefined}
            missing={provenance.missing}
          />
          <span>{tf("source", { service: provenance.source })}</span>
          <span aria-hidden>·</span>
          <span suppressHydrationWarning>{t("readAt", { time: time(provenance.readAt) })}</span>
        </p>
      ) : null}
    </section>
  );
}
