/**
 * Toolbar health line (WS-I): the page condition in customer words —
 * Current / Some data delayed / Showing earlier data / Temporarily
 * unavailable — plus the honest update time. Never a source census: the
 * "N of M sources" diagnostics stay in telemetry and, section-level, in
 * the incident drawer. Severity is word + glyph, never color alone.
 */
import { getFormatter, getTranslations } from "next-intl/server";
import { Circle, CircleAlert, CircleCheck, Clock3 } from "lucide-react";
import type { LucideIcon } from "lucide-react";
import type { AdminPageHealth } from "@aivo/admin-contracts";

const CHROME: Record<AdminPageHealth, { Icon: LucideIcon; className: string }> = {
  current: { Icon: CircleCheck, className: "border-emerald-200 bg-emerald-50 text-emerald-700" },
  degraded: { Icon: CircleAlert, className: "border-amber-200 bg-amber-50 text-amber-800" },
  stale_data: { Icon: Clock3, className: "border-amber-200 bg-amber-50 text-amber-800" },
  unavailable: { Icon: Circle, className: "border-amber-300 bg-amber-50 text-amber-900" },
};

const LABEL_KEY: Record<AdminPageHealth, string> = {
  current: "admin.dashboard.health.current",
  degraded: "admin.dashboard.health.degraded",
  stale_data: "admin.dashboard.health.staleData",
  unavailable: "admin.dashboard.health.unavailable",
};

export async function AdminPageHealthLine({
  health,
  readAt,
  lastVerifiedAt,
}: {
  health: AdminPageHealth;
  readAt: string;
  /** Newest verified stale timestamp, when earlier data is showing. */
  lastVerifiedAt: string | null;
}) {
  const t = await getTranslations();
  const format = await getFormatter();
  const chrome = CHROME[health];
  const Icon = chrome.Icon;
  const time = (iso: string) => format.dateTime(new Date(iso), { hour: "numeric", minute: "2-digit" });
  return (
    <span
      role="status"
      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-semibold ${chrome.className}`}
    >
      <Icon className="size-3.5" aria-hidden="true" />
      {t(LABEL_KEY[health])}
      <span className="font-normal">
        {health === "stale_data" && lastVerifiedAt
          ? t("admin.dashboard.health.lastVerified", { time: time(lastVerifiedAt) })
          : t("admin.dashboard.health.updated", { time: time(readAt) })}
      </span>
    </span>
  );
}
