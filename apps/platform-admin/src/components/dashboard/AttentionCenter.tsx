import Link from "next/link";
import { cn } from "@/lib/cn";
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
const SEVERITY_CHROME: Record<AttentionSeverity, { word: string; glyph: string; fg: string; chip: string; bar: string }> = {
  critical: { word: "Critical", glyph: "▲", fg: "text-red-700", chip: "bg-red-50", bar: "before:bg-red-600" },
  high: { word: "Warning", glyph: "◆", fg: "text-amber-800", chip: "bg-amber-50", bar: "before:bg-amber-500" },
  medium: { word: "Watch", glyph: "●", fg: "text-slate-700", chip: "bg-ws-surface", bar: "before:bg-slate-400" },
  info: { word: "Info", glyph: "○", fg: "text-slate-600", chip: "bg-ws-surface", bar: "before:bg-slate-300" },
};

function AttentionRow({ item }: { item: AttentionItem }) {
  const chrome = SEVERITY_CHROME[item.severity];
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
        aria-label={`${chrome.word}: ${item.title}${item.count != null ? `, ${item.count}` : ""} — open ${item.consoleLabel}`}
      >
        <span className={cn("inline-flex min-w-[92px] shrink-0 items-center gap-1.5 rounded-full px-2.5 py-1 text-[11.5px] font-extrabold tracking-[0.04em]", chrome.fg, chrome.chip)}>
          <span aria-hidden>{chrome.glyph}</span>
          {chrome.word}
        </span>
        <span className="min-w-0 flex-1 basis-52">
          <span className="block text-[14px] font-extrabold text-ink">
            {item.title}
            {item.count != null ? <span className="ml-1.5 tabular-nums">· {item.count.toLocaleString("en-US")}</span> : null}
          </span>
          <span className="mt-0.5 block text-[12.5px] text-slate-600">{item.detail}</span>
        </span>
        <span className="ms-auto shrink-0 text-end">
          <span className="block text-[12px] font-extrabold text-slate-700">{item.consoleLabel}</span>
          <span data-e2e="age" className="mt-0.5 block text-[11px] font-semibold text-slate-500">
            {item.source}
            {item.age ? ` · ${item.age}` : ""}
          </span>
        </span>
        <span aria-hidden className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-ws-surface text-[12.5px] font-extrabold text-slate-600 rtl:-scale-x-100">→</span>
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
  return (
    <DashboardSection
      title="Needs attention"
      context={allClear ? undefined : `${items.length} item${items.length === 1 ? "" : "s"}, most severe first`}
    >
      {allClear ? (
        <div className="flex flex-wrap items-center gap-2.5 rounded-panel border border-emerald-200 bg-emerald-50 px-5 py-4">
          <span aria-hidden className="text-[15px] text-emerald-700">✓</span>
          <span className="text-[13.5px] font-extrabold text-emerald-700">
            All clear — {snapshot.reporting} source{snapshot.reporting === 1 ? "" : "s"} reporting
          </span>
          <span data-e2e="read-at" className="text-[12.5px] font-semibold text-slate-600">
            read {utcTime(snapshot.readAt)} UTC · no exceptions across your granted scopes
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
