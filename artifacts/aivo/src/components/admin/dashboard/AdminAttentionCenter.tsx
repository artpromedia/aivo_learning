/**
 * District priorities — BEFORE any KPI (exception-first hierarchy, SPEC
 * §10 + failure-model redesign WS-B). BUSINESS work only: overdue IEPs,
 * rostering gaps, seat risk, genuine setup tasks (◇). Service outages are
 * NEVER here — they belong to the data status banner, and one shared
 * incident never becomes N warning rows.
 *
 * All-clear honesty: the green row renders only when the page is actually
 * current. During an incident with no visible business items the section
 * says the checks are incomplete — it cannot truthfully claim "all clear"
 * while obligation sources are unreadable.
 */
import Link from "next/link";
import {
  AlertTriangle,
  ArrowRight,
  Check,
  CircleAlert,
  CircleDot,
  Settings2,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { getTranslations } from "next-intl/server";
import { relativeAgeParts, type AdminPageHealth } from "@aivo/admin-contracts";
import type { AttentionItemView } from "@/lib/admin-dashboard/types";
import { ft } from "./intl";

const SEVERITY_CHROME: Record<
  AttentionItemView["severity"],
  { Icon: LucideIcon; labelKey: string; className: string }
> = {
  critical: {
    Icon: CircleAlert,
    labelKey: "admin.dashboard.severity.critical",
    className: "border-red-200 bg-red-50 text-red-800",
  },
  warning: {
    Icon: AlertTriangle,
    labelKey: "admin.dashboard.severity.warning",
    className: "border-amber-200 bg-amber-50 text-amber-800",
  },
  notice: {
    Icon: CircleDot,
    labelKey: "admin.dashboard.severity.notice",
    className: "border-sky-200 bg-sky-50 text-sky-800",
  },
};

const SETUP_CHROME = {
  Icon: Settings2,
  labelKey: "admin.dashboard.severity.setup",
  className: "border-violet-200 bg-violet-50 text-violet-800",
};

export async function AdminAttentionCenter({
  items,
  allClear,
  pageHealth,
}: {
  items: AttentionItemView[];
  allClear: boolean;
  pageHealth: AdminPageHealth;
}) {
  const t = await getTranslations();
  if (allClear) {
    if (pageHealth === "current" || pageHealth === "stale_data") {
      return (
        <section aria-label={t("admin.dashboard.attention.sectionLabel")}>
          <div className="flex flex-wrap items-center gap-2 rounded-ws-row border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">
            <Check className="size-4" aria-hidden="true" />
            <span className="font-semibold">{t("admin.dashboard.attention.allClear")}</span>
            {pageHealth === "stale_data" ? (
              <span className="text-emerald-700">
                {t("admin.dashboard.attention.allClearStaleNote")}
              </span>
            ) : null}
          </div>
        </section>
      );
    }
    // Incomplete checks: unreadable obligation sources mean "nothing found"
    // is not the same fact as "nothing exists" — say so, quietly.
    return (
      <section aria-label={t("admin.dashboard.attention.sectionLabel")}>
        <div className="rounded-ws-row border border-dashed border-default bg-card px-4 py-3 text-sm text-muted">
          {t("admin.dashboard.attention.checksPaused")}
        </div>
      </section>
    );
  }
  return (
    <section aria-label={t("admin.dashboard.attention.sectionLabel")}>
      <h2 className="mb-2 font-heading text-lg font-bold text-ink">
        {t("admin.dashboard.attention.heading")}
      </h2>
      <ul className="space-y-2">
        {items.map((item) => (
          <AdminAttentionItem key={item.id} item={item} />
        ))}
      </ul>
      {pageHealth === "degraded" || pageHealth === "unavailable" ? (
        <p className="mt-2 text-xs text-muted">
          {t("admin.dashboard.attention.partialChecksNote")}
        </p>
      ) : null}
    </section>
  );
}

export async function AdminAttentionItem({ item }: { item: AttentionItemView }) {
  const t = await getTranslations();
  const chrome = item.kind === "setup" ? SETUP_CHROME : SEVERITY_CHROME[item.severity];
  const severityWord = t(chrome.labelKey);
  const age = relativeAgeParts(item.sourceAsOf, item.readAt);
  return (
    <li data-testid="admin-attention-row" data-severity={item.severity}>
      <Link
        href={item.href}
        aria-label={`${severityWord}: ${ft(t, item.title)} — ${ft(t, item.consoleLabel)}`}
        className={`flex min-h-[44px] flex-wrap items-center gap-x-3 gap-y-1 rounded-ws-row border px-4 py-3 transition hover:shadow-card ${chrome.className}`}
      >
        <span className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide">
          <chrome.Icon className="size-3.5" aria-hidden="true" />
          {severityWord}
        </span>
        <span className="font-semibold text-ink">{ft(t, item.title)}</span>
        <span className="text-sm">{ft(t, item.impact)}</span>
        <span className="ms-auto flex items-center gap-2 text-xs">
          <span className="rounded-full border border-current/30 px-2 py-0.5">{ft(t, item.scope)}</span>
          {age ? (
            <span>
              {t("admin.dashboard.freshness.sourceAge", {
                age: t(`admin.dashboard.freshness.unit.${age.unit}`, { value: age.value }),
              })}
            </span>
          ) : null}
          <span className="font-semibold">
            {ft(t, item.consoleLabel)} <ArrowRight className="size-3.5" aria-hidden="true" />
          </span>
        </span>
      </Link>
    </li>
  );
}
