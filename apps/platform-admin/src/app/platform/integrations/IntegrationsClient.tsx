"use client";

import { useMemo, useState } from "react";
import { CrossServiceRead } from "@/components/platform-admin-b/CrossServiceRead";
import { useTranslations } from "next-intl";
import { Badge, Card } from "@/components/primitives";
import { ReadFailure } from "@/components/platform-admin-b/CrossServiceRead";
import { cn } from "@/lib/cn";
import type { FleetHealth, FleetProviderRow, OverviewSourceResult } from "@/lib/platform-api/types";

/**
 * Fleet health table (D01/CC-01, fixes R10). Canonical connection data
 * only: `connections` is the TRUE row count (12 shows 12), status roll-ups
 * come from exact enums server-side (disconnected never reads connected,
 * unmappable = ◌ Unknown, unhealthy), "last sync" is the last SUCCESSFUL
 * sync, and a failed read renders the outage explicitly — never an empty
 * fleet pretending to be healthy. Redaction contract unchanged: provider-
 * level aggregates only; per-status counts live behind the details
 * disclosure.
 */

const HEALTH_META: Record<FleetHealth, { label: string; tone: "ok" | "neutral" | "danger" | "warn" }> = {
  connected: { label: "health.connected", tone: "ok" },
  degraded: { label: "health.degraded", tone: "warn" },
  stale: { label: "health.stale", tone: "warn" },
  disconnected: { label: "health.disconnected", tone: "neutral" },
  error: { label: "health.error", tone: "danger" },
  unknown: { label: "health.unknown", tone: "warn" },
};

const KINDS = ["all", "lms", "rostering", "sis", "sso"] as const;

export function IntegrationsClient({ fleet }: { fleet: OverviewSourceResult<FleetProviderRow[]> }) {
  const t = useTranslations("platformB.integrations");
  const [kind, setKind] = useState<(typeof KINDS)[number]>("all");

  const rows = useMemo<FleetProviderRow[]>(
    () => (fleet.data ?? []).filter((row) => kind === "all" || row.kind === kind),
    [fleet.data, kind],
  );

  if (fleet.state !== "ok" && fleet.state !== "empty") {
    // A service outage is an OUTAGE view — not an empty healthy fleet.
    return (
      <ReadFailure
        title={t("failure.title")}
        reason={t(`failure.${fleet.state}`)}
        retryHref="/platform/integrations"
      />
    );
  }

  return (
    <div>
      <div className="mb-4 flex flex-wrap gap-1" role="group" aria-label={t("filterLabel")}>
        {KINDS.map((k) => (
          <button key={k} type="button" aria-pressed={kind === k} onClick={() => setKind(k)}
            className={cn(
              "rounded-md border px-3 py-1.5 text-xs font-bold capitalize transition focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-action",
              kind === k ? "border-aivo-primary text-aivo-primary" : "border-plane-200 text-slate-500 hover:text-ink",
            )}>
            {t(`kinds.${k}`)}
          </button>
        ))}
      </div>

      {rows.length === 0 ? (
        <Card>
          <p className="py-6 text-center text-sm text-slate-500">
            {t("empty")}
          </p>
        </Card>
      ) : (
        <Card className="!p-0">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="text-xs text-slate-500">
                <th className="px-5 py-3 font-bold">{t("columns.provider")}</th>
                <th className="px-4 py-3 font-bold">{t("columns.kind")}</th>
                <th className="px-4 py-3 font-bold">{t("columns.connections")}</th>
                <th className="px-4 py-3 font-bold">{t("columns.health")}</th>
                <th className="px-4 py-3 font-bold">{t("columns.freshness")}</th>
                <th className="px-4 py-3 font-bold">{t("columns.lastSync")}</th>
                <th className="px-4 py-3 font-bold"><span className="sr-only">{t("details")}</span></th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => {
                const meta = HEALTH_META[row.health] ?? HEALTH_META.unknown;
                return (
                  <tr key={row.providerId} className="border-t border-plane-100 align-top">
                    <td className="px-5 py-3 font-semibold text-ink">{row.provider}</td>
                    <td className="px-4 py-3 text-slate-500">{t(`kinds.${row.kind}`)}</td>
                    {/* True count — 12 connections show 12. */}
                    <td className="px-4 py-3 text-ink">{row.connections}</td>
                    <td className="px-4 py-3">
                      {/* Symbol + word — never color alone. */}
                      <Badge tone={meta.tone === "warn" ? "neutral" : meta.tone}>
                        {t(meta.label)}
                      </Badge>
                    </td>
                    <td className="px-4 py-3 text-xs">
                      {/* B16: per-connection truth — one fresh peer never
                          hides stale or never-synced siblings. */}
                      <span className="space-x-1.5">
                          {row.freshCount == null ? (
                            <span className="text-slate-500">{t("freshCountUnavailable")}</span>
                          ) : (
                            <span className="text-emerald-700">{t("freshCount", { count: row.freshCount })}</span>
                          )}
                          {row.staleCount == null ? (
                            <span className="text-slate-500">{t("staleCountUnavailable")}</span>
                          ) : row.staleCount > 0 ? (
                            <span className="text-amber-700">{t("staleCount", { count: row.staleCount })}</span>
                          ) : null}
                          {row.neverSyncedCount == null ? (
                            <span className="text-slate-500">{t("neverSyncedUnavailable")}</span>
                          ) : row.neverSyncedCount > 0 ? (
                            <span className="text-amber-700">{t("neverSyncedCount", { count: row.neverSyncedCount })}</span>
                          ) : null}
                          {row.instructional && row.instructional.enabledConnections > 0 && (
                            <span className="block text-xs text-slate-500">
                              {t("classworkCounts", {
                                fresh: row.instructional.freshCount,
                                stale: row.instructional.staleCount,
                                neverSynced: row.instructional.neverSyncedCount,
                              })}
                            </span>
                          )}
                        </span>
                    </td>
                    <td className="px-4 py-3 text-slate-500">{row.lastSuccessfulSync ?? t("never")}</td>
                    <td className="px-4 py-3">
                      {/* Correlation-grade breakdown stays behind the disclosure. */}
                      <details>
                        <summary className="cursor-pointer text-xs font-bold text-slate-500 hover:text-ink">{t("details")}</summary>
                        <ul className="mt-1.5 space-y-1">
                          {Object.entries(row.statusCounts).map(([status, count]) => (
                            <li key={status} className="font-mono text-xs text-slate-500">
                              {status}: {count}
                            </li>
                          ))}
                        </ul>
                        <CrossServiceRead kind="provider" id={row.providerId} />
                      </details>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </Card>
      )}
      <p className="mt-3 text-xs text-slate-500">
        {t("footer")}
      </p>
    </div>
  );
}
