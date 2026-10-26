import { cn } from "@/lib/cn";
import { useLocale, useTranslations } from "next-intl";
import type { SnapshotView } from "@/lib/dashboard/types";

/**
 * Overall snapshot chip — worst-of across every source this dashboard
 * requested. `partial` names the unreadable sources in its tooltip.
 */
const CHROME: Record<SnapshotView["state"], { key: string; glyph: string; cls: string }> = {
  live: { key: "snapshotLive", glyph: "●", cls: "border-emerald-200 bg-emerald-50 text-emerald-700" },
  partial: { key: "snapshotPartial", glyph: "◆", cls: "border-amber-200 bg-amber-50 text-amber-700" },
  stale: { key: "snapshotStale", glyph: "◔", cls: "border-amber-200 bg-amber-50 text-amber-700" },
  unavailable: { key: "snapshotUnavailable", glyph: "○", cls: "border-red-200 bg-red-50 text-red-700" },
};

export function SnapshotStatus({ snapshot }: { snapshot: SnapshotView }) {
  const t = useTranslations("platformOverview");
  const locale = useLocale();
  const numberFormat = new Intl.NumberFormat(locale);
  const c = CHROME[snapshot.state];
  const detail =
    snapshot.state === "live"
      ? t("snapshotReporting", { reporting: numberFormat.format(snapshot.reporting), total: numberFormat.format(snapshot.total) })
      : snapshot.missing.length > 0
        ? t("snapshotUnreadable", { sources: snapshot.missing.join(", ") })
        : t("snapshotReporting", { reporting: numberFormat.format(snapshot.reporting), total: numberFormat.format(snapshot.total) });
  return (
    <span
      role="status"
      title={detail}
      className={cn("inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-[12px] font-extrabold", c.cls)}
    >
      <span aria-hidden>{c.glyph}</span>
      {t(c.key)}
      <span className="font-semibold opacity-80">
        · {t("snapshotReporting", { reporting: numberFormat.format(snapshot.reporting), total: numberFormat.format(snapshot.total) })}
      </span>
    </span>
  );
}
