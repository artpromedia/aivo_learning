"use client";

import { useMemo, useState } from "react";
import { Badge, Card } from "@/components/primitives";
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

const HEALTH_META: Record<FleetHealth, { label: string; glyph: string; tone: "ok" | "neutral" | "danger" | "warn" }> = {
  connected: { label: "Connected", glyph: "✓", tone: "ok" },
  degraded: { label: "Partially connected", glyph: "◐", tone: "warn" },
  stale: { label: "Stale", glyph: "◐", tone: "warn" },
  disconnected: { label: "Not connected", glyph: "○", tone: "neutral" },
  error: { label: "Error", glyph: "⚠", tone: "danger" },
  unknown: { label: "Unknown", glyph: "◌", tone: "warn" },
};

const KINDS = ["all", "lms", "rostering", "sis", "sso"] as const;

export function IntegrationsClient({ fleet }: { fleet: OverviewSourceResult<FleetProviderRow[]> }) {
  const [kind, setKind] = useState<(typeof KINDS)[number]>("all");

  const rows = useMemo<FleetProviderRow[]>(
    () => (fleet.data ?? []).filter((row) => kind === "all" || row.kind === kind),
    [fleet.data, kind],
  );

  if (fleet.state !== "ok" && fleet.state !== "empty") {
    // A service outage is an OUTAGE view — not an empty healthy fleet.
    return (
      <Card>
        <div className="grid place-items-center gap-1 py-8 text-center">
          <p className="text-sm font-bold text-ink">◌ Fleet health couldn&apos;t be read</p>
          <p className="text-[12.5px] text-slate-500">
            {fleet.state === "not_configured"
              ? "The admin service is not configured in this environment."
              : fleet.state === "permission_limited"
                ? "Your role does not include access to integrations."
                : "The connection data source is unreachable — connection states are unknown right now, not healthy."}
          </p>
          <p className="font-mono text-[11px] text-slate-400">
            {fleet.source} · {fleet.reasonCode ?? "unavailable"} · read {fleet.readAt}
          </p>
        </div>
      </Card>
    );
  }

  return (
    <div>
      <div className="mb-4 flex flex-wrap gap-1" role="group" aria-label="Filter by kind">
        {KINDS.map((k) => (
          <button key={k} type="button" aria-pressed={kind === k} onClick={() => setKind(k)}
            className={cn(
              "rounded-full border px-3 py-1.5 text-[12px] font-bold capitalize transition",
              kind === k ? "border-aivo-primary text-aivo-primary" : "border-plane-200 text-slate-400 hover:text-ink",
            )}>
            {k}
          </button>
        ))}
      </div>

      {rows.length === 0 ? (
        <Card>
          <p className="py-6 text-center text-sm text-slate-400">
            No integrations reported for this filter yet.
          </p>
        </Card>
      ) : (
        <Card className="!p-0">
          <table className="w-full text-left text-[13px]">
            <thead>
              <tr className="text-[11px] uppercase tracking-wide text-slate-400">
                <th className="px-5 py-3 font-bold">Provider</th>
                <th className="px-4 py-3 font-bold">Kind</th>
                <th className="px-4 py-3 font-bold">Connections</th>
                <th className="px-4 py-3 font-bold">Health</th>
                <th className="px-4 py-3 font-bold">Freshness</th>
                <th className="px-4 py-3 font-bold">Last successful sync</th>
                <th className="px-4 py-3 font-bold"><span className="sr-only">Details</span></th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => {
                const meta = HEALTH_META[row.health] ?? HEALTH_META.unknown;
                return (
                  <tr key={row.providerId} className="border-t border-plane-100 align-top">
                    <td className="px-5 py-3 font-semibold text-ink">{row.provider}</td>
                    <td className="px-4 py-3 uppercase text-slate-400">{row.kind}</td>
                    {/* True count — 12 connections show 12. */}
                    <td className="px-4 py-3 text-ink">{row.connections}</td>
                    <td className="px-4 py-3">
                      {/* Symbol + word — never color alone. */}
                      <Badge tone={meta.tone === "warn" ? "neutral" : meta.tone}>
                        <span aria-hidden>{meta.glyph}</span> {meta.label}
                      </Badge>
                    </td>
                    <td className="px-4 py-3 text-[12px]">
                      {/* B16: per-connection truth — one fresh peer never
                          hides stale or never-synced siblings. */}
                      {row.freshCount == null && row.staleCount == null && row.neverSyncedCount == null ? (
                        <span className="text-slate-400">—</span>
                      ) : (
                        <span className="space-x-1.5">
                          <span className="text-emerald-700">✓ {row.freshCount ?? 0} fresh</span>
                          {(row.staleCount ?? 0) > 0 && <span className="text-amber-700">◐ {row.staleCount} stale</span>}
                          {(row.neverSyncedCount ?? 0) > 0 && (
                            <span className="text-amber-700">○ {row.neverSyncedCount} never synced</span>
                          )}
                          {row.instructional && row.instructional.enabledConnections > 0 && (
                            <span className="block text-[11px] text-slate-500">
                              classwork: {row.instructional.freshCount} fresh · {row.instructional.staleCount} stale ·{" "}
                              {row.instructional.neverSyncedCount} never synced
                            </span>
                          )}
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-3 text-slate-400">{row.lastSuccessfulSync ?? "never"}</td>
                    <td className="px-4 py-3">
                      {/* Correlation-grade breakdown stays behind the disclosure. */}
                      <details>
                        <summary className="cursor-pointer text-[12px] font-bold text-slate-400 hover:text-ink">details</summary>
                        <ul className="mt-1.5 space-y-1">
                          {Object.entries(row.statusCounts).map(([status, count]) => (
                            <li key={status} className="font-mono text-[11px] text-slate-400">
                              {status}: {count}
                            </li>
                          ))}
                        </ul>
                      </details>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </Card>
      )}
      <p className="mt-3 text-[11.5px] text-slate-400">
        Content-free view: tenant-scoped course, learner and mapping detail lives in each district&apos;s own
        Integrations console. Adapters are installed by engineering — publishing a name or URL never installs a vendor.
      </p>
    </div>
  );
}
