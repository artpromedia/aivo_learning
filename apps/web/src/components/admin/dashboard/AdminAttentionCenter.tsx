/**
 * Needs Attention — BEFORE any KPI (exception-first hierarchy, SPEC §10).
 * All-clear collapses to ONE compact row, never a wall of zero-count cards.
 * Severity is word + non-color glyph; every row is one whole-row link to a
 * real destination; quick actions appear only when real and authorized.
 */
import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { relativeAgeParts, utcTime } from "@aivo/admin-contracts";
import type { AdminSnapshotView, AttentionItemView } from "@/lib/admin-dashboard/types";
import { ft } from "./intl";

const SEVERITY_CHROME: Record<
  AttentionItemView["severity"],
  { glyph: string; labelKey: string; className: string }
> = {
  critical: {
    glyph: "⯃",
    labelKey: "admin.dashboard.severity.critical",
    className: "border-red-200 bg-red-50 text-red-800",
  },
  warning: {
    glyph: "▲",
    labelKey: "admin.dashboard.severity.warning",
    className: "border-amber-200 bg-amber-50 text-amber-800",
  },
  notice: {
    glyph: "●",
    labelKey: "admin.dashboard.severity.notice",
    className: "border-sky-200 bg-sky-50 text-sky-800",
  },
};

export async function AdminAttentionCenter({
  items,
  allClear,
  snapshot,
}: {
  items: AttentionItemView[];
  allClear: boolean;
  snapshot: AdminSnapshotView;
}) {
  const t = await getTranslations();
  if (allClear) {
    return (
      <section aria-label={t("admin.dashboard.attention.sectionLabel")}>
        <div className="flex flex-wrap items-center gap-2 rounded-card border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">
          <span aria-hidden="true">✓</span>
          <span className="font-semibold">{t("admin.dashboard.attention.allClear")}</span>
          <span className="text-emerald-700">
            {t("admin.dashboard.attention.allClearDetail", {
              total: snapshot.total,
              time: utcTime(snapshot.readAt),
            })}
          </span>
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
    </section>
  );
}

export async function AdminAttentionItem({ item }: { item: AttentionItemView }) {
  const t = await getTranslations();
  const chrome = SEVERITY_CHROME[item.severity];
  const severityWord = t(chrome.labelKey);
  const age = relativeAgeParts(item.sourceAsOf, item.readAt);
  return (
    <li>
      <Link
        href={item.href}
        aria-label={`${severityWord}: ${ft(t, item.title)} — ${ft(t, item.consoleLabel)}`}
        className={`flex flex-wrap items-center gap-x-3 gap-y-1 rounded-card border px-4 py-3 transition hover:shadow-card ${chrome.className}`}
      >
        <span className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide">
          <span aria-hidden="true">{chrome.glyph}</span>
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
            {ft(t, item.consoleLabel)} <span aria-hidden="true">→</span>
          </span>
        </span>
      </Link>
    </li>
  );
}
