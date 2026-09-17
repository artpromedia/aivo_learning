"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Badge, Card } from "@/components/primitives";
import { bffGet } from "@/lib/platform-api/client";

/**
 * D06/R14 — the DSAR/erasure request queue. Statuses are the service's own
 * vocabulary (glyph + word, never color alone); "fulfilled" is the ONLY
 * state that may read as complete, and the detail screen decides whether
 * hard deletion can honestly be claimed. A failed read is an outage view.
 */

export interface DsarRow {
  id: string;
  type: string;
  status: string;
  subjectType: string;
  tenantId: string | null;
  fulfillmentDueAt: string;
  createdAt: string;
  sla?: { state?: string } | string;
}

const STATUS_META: Record<string, { glyph: string; label: string; tone: "ok" | "neutral" | "danger" }> = {
  intake: { glyph: "○", label: "Intake", tone: "neutral" },
  identity_verification: { glyph: "◐", label: "Verifying identity", tone: "neutral" },
  assigned: { glyph: "◐", label: "Assigned", tone: "neutral" },
  approved: { glyph: "●", label: "Approved", tone: "neutral" },
  fulfilling: { glyph: "◐", label: "Fulfilling", tone: "neutral" },
  fulfilled: { glyph: "✓", label: "Fulfilled", tone: "ok" },
  rejected: { glyph: "⊘", label: "Rejected", tone: "danger" },
};

export function statusMeta(status: string) {
  return STATUS_META[status] ?? { glyph: "◌", label: status, tone: "neutral" as const };
}

const listRequests = () =>
  bffGet<DsarRow[]>("governance/dsar", () => [], (w: any) => w?.requests ?? []);

export function PrivacyRequestsClient() {
  const [state, setState] = useState<{ kind: "loading" } | { kind: "error" } | { kind: "ready"; rows: DsarRow[] }>({
    kind: "loading",
  });

  useEffect(() => {
    void (async () => {
      const result = await listRequests();
      if (result.status === "success") setState({ kind: "ready", rows: result.data });
      else if (result.status === "empty") setState({ kind: "ready", rows: [] });
      else setState({ kind: "error" });
    })();
  }, []);

  if (state.kind === "loading") {
    return <Card><p className="py-6 text-center text-sm text-slate-400">Loading…</p></Card>;
  }
  if (state.kind === "error") {
    return (
      <Card>
        <p className="py-6 text-center text-sm font-bold text-ink">◌ Privacy requests couldn&apos;t be read</p>
        <p className="pb-4 text-center text-[12.5px] text-slate-500">Queue state is unknown right now — not empty.</p>
      </Card>
    );
  }
  if (state.rows.length === 0) {
    return <Card><p className="py-6 text-center text-sm text-slate-400">No privacy requests on file.</p></Card>;
  }

  return (
    <Card className="!p-0">
      <table className="w-full text-left text-[13px]">
        <thead>
          <tr className="text-[11px] uppercase tracking-wide text-slate-400">
            <th className="px-5 py-3 font-bold">Request</th>
            <th className="px-4 py-3 font-bold">Type</th>
            <th className="px-4 py-3 font-bold">Status</th>
            <th className="px-4 py-3 font-bold">Due</th>
            <th className="px-4 py-3 font-bold"><span className="sr-only">Open</span></th>
          </tr>
        </thead>
        <tbody>
          {state.rows.map((row) => {
            const meta = statusMeta(row.status);
            return (
              <tr key={row.id} className="border-t border-plane-100">
                <td className="px-5 py-3 font-mono text-[12px] text-slate-500">{row.id.slice(0, 8)}</td>
                <td className="px-4 py-3 capitalize text-ink">{row.type}</td>
                <td className="px-4 py-3">
                  <Badge tone={meta.tone}>
                    <span aria-hidden>{meta.glyph}</span> {meta.label}
                  </Badge>
                </td>
                <td className="px-4 py-3 text-slate-500">{row.fulfillmentDueAt?.slice(0, 10) ?? "—"}</td>
                <td className="px-4 py-3">
                  <Link
                    href={`/platform/privacy/requests/${row.id}`}
                    className="text-[12px] font-bold text-aivo-primary hover:underline"
                  >
                    open
                  </Link>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </Card>
  );
}
