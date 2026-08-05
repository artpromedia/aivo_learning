"use client";

import { useMemo, useState } from "react";
import { Badge, Card } from "@/components/primitives";
import { cn } from "@/lib/cn";
import type { IntegrationRow } from "@/lib/platform-api/types";

/**
 * Fleet integrations table (Classroom Sync A1). Aggregated per provider:
 * connection count, worst status, most recent sync. Redaction contract: rows
 * carry provider/kind/status/lastSync only — the admin-svc read is already
 * content-free, and this island adds nothing beyond it. Row identifiers for
 * support live inside the "details" disclosure, never in the primary table.
 */

type FleetRow = {
  provider: string;
  kind: IntegrationRow["kind"];
  connections: number;
  status: IntegrationRow["status"];
  lastSync: string | null;
  raw: IntegrationRow[];
};

const STATUS_META: Record<IntegrationRow["status"], { label: string; glyph: string; tone: "ok" | "neutral" | "danger" }> = {
  connected: { label: "Connected", glyph: "✓", tone: "ok" },
  disconnected: { label: "Not connected", glyph: "○", tone: "neutral" },
  error: { label: "Error", glyph: "⚠", tone: "danger" },
};

const KINDS = ["all", "lms", "rostering", "sis", "sso"] as const;

export function IntegrationsClient({ integrations }: { integrations: IntegrationRow[] }) {
  const [kind, setKind] = useState<(typeof KINDS)[number]>("all");

  const rows = useMemo<FleetRow[]>(() => {
    const byProvider = new Map<string, FleetRow>();
    for (const row of integrations) {
      if (kind !== "all" && row.kind !== kind) continue;
      const existing = byProvider.get(row.provider);
      if (!existing) {
        byProvider.set(row.provider, {
          provider: row.provider, kind: row.kind, connections: 1,
          status: row.status, lastSync: row.lastSync, raw: [row],
        });
        continue;
      }
      existing.connections += 1;
      existing.raw.push(row);
      // Worst status wins the roll-up (error > disconnected > connected).
      const rank = { error: 2, disconnected: 1, connected: 0 } as const;
      if (rank[row.status] > rank[existing.status]) existing.status = row.status;
      if (row.lastSync && (!existing.lastSync || row.lastSync > existing.lastSync)) existing.lastSync = row.lastSync;
    }
    return [...byProvider.values()].sort((a, b) => a.provider.localeCompare(b.provider));
  }, [integrations, kind]);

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
                <th className="px-4 py-3 font-bold">Status</th>
                <th className="px-4 py-3 font-bold">Last sync</th>
                <th className="px-4 py-3 font-bold"><span className="sr-only">Details</span></th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => {
                const meta = STATUS_META[row.status];
                return (
                  <tr key={row.provider} className="border-t border-plane-100 align-top">
                    <td className="px-5 py-3 font-semibold text-ink">{row.provider}</td>
                    <td className="px-4 py-3 uppercase text-slate-400">{row.kind}</td>
                    <td className="px-4 py-3 text-ink">{row.connections}</td>
                    <td className="px-4 py-3">
                      {/* Symbol + word — never color alone. */}
                      <Badge tone={meta.tone}>
                        <span aria-hidden>{meta.glyph}</span> {meta.label}
                      </Badge>
                    </td>
                    <td className="px-4 py-3 text-slate-400">{row.lastSync ?? "—"}</td>
                    <td className="px-4 py-3">
                      {/* Correlation-grade identifiers stay behind the disclosure. */}
                      <details>
                        <summary className="cursor-pointer text-[12px] font-bold text-slate-400 hover:text-ink">details</summary>
                        <ul className="mt-1.5 space-y-1">
                          {row.raw.map((r, i) => (
                            <li key={i} className="font-mono text-[11px] text-slate-400">
                              {r.kind} · {r.status} · {r.lastSync ?? "never"}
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
        Integrations console.
      </p>
    </div>
  );
}
