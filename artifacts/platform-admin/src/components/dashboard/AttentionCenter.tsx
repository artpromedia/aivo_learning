import Link from "next/link";
import { Check } from "lucide-react";
import { cn } from "@/lib/cn";
import { useLocale, useTranslations } from "next-intl";
import { utcTime } from "@/lib/dashboard/provenance";
import type { AttentionItem, AttentionSeverity, SnapshotView } from "@/lib/dashboard/types";
import { DashboardSection } from "./DashboardSection";

/**
 * Needs Attention (command-center spec §7.2): exceptions BEFORE healthy
 * signals. Items are pre-sorted critical → high → medium → info by the
 * registry; severity is triple-encoded (word + glyph + color); every row is
 * one real destination link; unreadable critical sources arrive here as items
 * rather than rendering zeros. Zero exceptions collapse to one compact
 * all-clear row — a statement, not a wall of healthy zeros.
 */
const SEVERITY_CHROME: Record<AttentionSeverity, { key: string; glyph: string; fg: string; chip: string; bar: string }> = {
  critical: { key: "severityCritical", glyph: "▲", fg: "text-red-700", chip: "bg-red-50", bar: "before:bg-red-600" },
  high: { key: "severityWarning", glyph: "◆", fg: "text-amber-800", chip: "bg-amber-50", bar: "before:bg-amber-500" },
  medium: { key: "severityWatch", glyph: "●", fg: "text-slate-700", chip: "bg-ws-surface", bar: "before:bg-slate-400" },
  info: { key: "severityInfo", glyph: "○", fg: "text-slate-600", chip: "bg-ws-surface", bar: "before:bg-slate-300" },
};

function AttentionRow({ item }: { item: AttentionItem }) {
  const t = useTranslations("platformOverview");
  const locale = useLocale();
  const chrome = SEVERITY_CHROME[item.severity];
  const severity = t(chrome.key);
  return (
    <li data-e2e="attention-item">
      <Link
        href={item.href}
        className={cn(
          "relative flex min-h-[44px] flex-wrap items-center gap-x-4 gap-y-1.5 overflow-hidden rounded-card bg-white py-3.5 pe-4 ps-5 transition motion-reduce:transition-none",
          "before:absolute before:inset-y-0 before:start-0 before:w-1",
          "hover:shadow-[0_2px_10px_rgba(27,26,34,0.07)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-aivo-primary",
          chrome.bar,
        )}
        aria-label={t("attentionLink", {
          severity,
          title: item.title,
          countLabel: item.count == null ? "" : `, ${new Intl.NumberFormat(locale).format(item.count)}`,
          console: item.consoleLabel,
        })}
      >
        <span className={cn("inline-flex min-w-[92px] shrink-0 items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-extrabold tracking-[0.04em]", chrome.fg, chrome.chip)}>
          <span aria-hidden>{chrome.glyph}</span>
          {severity}
        </span>
        <span className="min-w-0 flex-1 basis-52">
          <span className="block text-sm font-extrabold text-ink">
            {item.title}
            {item.count != null ? <span className="ms-1.5 tabular-nums">· {new Intl.NumberFormat(locale).format(item.count)}</span> : null}
          </span>
          <span className="mt-0.5 block text-xs text-slate-600">{item.detail}</span>
        </span>
        <span className="ms-auto shrink-0 text-end">
          <span className="block text-xs font-extrabold text-slate-700">{item.consoleLabel}</span>
          <span data-e2e="age" className="mt-0.5 block text-xs font-semibold text-slate-500">
            {item.source}
            {item.age ? ` · ${item.age}` : ""}
          </span>
        </span>
        <span aria-hidden className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-ws-surface text-xs font-extrabold text-slate-600 rtl:-scale-x-100">→</span>
      </Link>
    </li>
  );
}

export function AttentionCenter({
  items,
  allClear,
  snapshot,
}: {
  items: AttentionItem[];
  allClear: boolean;
  snapshot: SnapshotView;
}) {
  const t = useTranslations("platformOverview");
  const locale = useLocale();
  const numberFormat = new Intl.NumberFormat(locale);
  return (
    <DashboardSection
      title={t("attentionTitle")}
      context={allClear ? undefined : t("attentionContext", { count: items.length })}
    >
      {allClear ? (
        <div className="flex flex-wrap items-center gap-2.5 rounded-panel border border-emerald-200 bg-emerald-50 px-5 py-4">
          <Check className="h-4 w-4 text-emerald-700" aria-hidden="true" />
          <span className="text-sm font-extrabold text-emerald-700">
            {t("allClear", { reporting: numberFormat.format(snapshot.reporting) })}
          </span>
          <span data-e2e="read-at" className="font-mono text-xs font-semibold text-slate-600 tabular-nums">
            {t("allClearRead", { time: utcTime(snapshot.readAt) })}
          </span>
        </div>
      ) : (
        <ul className="flex flex-col gap-2 rounded-panel bg-ws-surface p-2 sm:p-3">
          {items.map((item) => (
            <AttentionRow key={item.id} item={item} />
          ))}
        </ul>
      )}
    </DashboardSection>
  );
}
