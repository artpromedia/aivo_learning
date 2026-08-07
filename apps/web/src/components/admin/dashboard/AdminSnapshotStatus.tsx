/**
 * Page-level snapshot chip: live / partial / stale / unavailable, with the
 * reporting count and the names of unreadable sources on hover. Severity is
 * word + shape, never color alone.
 */
import { getTranslations } from "next-intl/server";
import { utcTime } from "@aivo/admin-contracts";
import type { AdminSnapshotView } from "@/lib/admin-dashboard/types";

const CHROME: Record<AdminSnapshotView["state"], { glyph: string; className: string }> = {
  live: { glyph: "●", className: "border-emerald-200 bg-emerald-50 text-emerald-700" },
  partial: { glyph: "◆", className: "border-amber-200 bg-amber-50 text-amber-800" },
  stale: { glyph: "◔", className: "border-amber-200 bg-amber-50 text-amber-800" },
  unavailable: { glyph: "○", className: "border-red-200 bg-red-50 text-red-700" },
};

export async function AdminSnapshotStatus({ snapshot }: { snapshot: AdminSnapshotView }) {
  const t = await getTranslations();
  const chrome = CHROME[snapshot.state];
  return (
    <span
      role="status"
      title={
        snapshot.missing.length > 0
          ? t("admin.dashboard.snapshot.missingTitle", { sources: snapshot.missing.join(", ") })
          : undefined
      }
      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-semibold ${chrome.className}`}
    >
      <span aria-hidden="true">{chrome.glyph}</span>
      {t(`admin.dashboard.snapshot.${snapshot.state}`)}
      <span className="font-normal">
        {t("admin.dashboard.snapshot.reporting", {
          reporting: snapshot.reporting,
          total: snapshot.total,
        })}
      </span>
      <span className="font-normal tabular-nums" aria-hidden="true">
        {utcTime(snapshot.readAt)} UTC
      </span>
    </span>
  );
}
