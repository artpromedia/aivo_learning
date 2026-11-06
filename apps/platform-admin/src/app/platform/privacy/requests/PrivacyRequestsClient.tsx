"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Badge, Card } from "@/components/primitives";
import { bffGet } from "@/lib/platform-api/client";
import { ReadFailure } from "@/components/platform-admin-b/ReadFailure";
import { useTranslations } from "next-intl";

/**
 * D06/R14 — the DSAR/erasure request queue. Statuses are the service's own
 * vocabulary (glyph + word, never color alone). Fulfilled is scoped unless
 * explicit full-request evidence says otherwise. A failed read is an outage view.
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

const STATUS_META: Record<string, { glyph: string; labelKey: string; tone: "ok" | "neutral" | "danger" }> = {
  intake: { glyph: "○", labelKey: "intake", tone: "neutral" },
  identity_verification: { glyph: "◐", labelKey: "verifyingIdentity", tone: "neutral" },
  assigned: { glyph: "◐", labelKey: "assigned", tone: "neutral" },
  approved: { glyph: "●", labelKey: "approved", tone: "neutral" },
  fulfilling: { glyph: "◐", labelKey: "fulfilling", tone: "neutral" },
  fulfilled: { glyph: "✓", labelKey: "fulfilledScoped", tone: "neutral" },
  rejected: { glyph: "⊘", labelKey: "rejected", tone: "danger" },
};

export function statusMeta(status: string) {
  return STATUS_META[status] ?? { glyph: "◌", labelKey: "unknown", tone: "neutral" as const };
}

/** The DsarType vocabulary (data-governance-svc dsar-store). */
const TYPE_LABEL_KEYS: Record<string, string> = {
  access: "access",
  erasure: "erasure",
  portability: "portability",
  rectification: "rectification",
  restriction: "restriction",
  objection: "objection",
};

const listRequests = () =>
  bffGet<DsarRow[] | null>("governance/dsar", () => null, (w: any) =>
    Array.isArray(w?.requests) ? w.requests : null,
  );

export function PrivacyRequestsClient() {
  const t = useTranslations("platformB.common");
  const copy = useTranslations("platformB.privacyRequests");
  const [retryKey, setRetryKey] = useState(0);
  const [state, setState] = useState<{ kind: "loading" } | { kind: "error" } | { kind: "ready"; rows: DsarRow[] }>({
    kind: "loading",
  });

  useEffect(() => {
    void (async () => {
      const result = await listRequests();
      if (result.status === "success" && Array.isArray(result.data)) setState({ kind: "ready", rows: result.data });
      else if (result.status === "empty") setState({ kind: "ready", rows: [] });
      else setState({ kind: "error" });
    })();
  }, [retryKey]);

  if (state.kind === "loading") {
    return <Card><p className="py-6 text-center text-sm text-slate-500">{copy("loading")}</p></Card>;
  }
  if (state.kind === "error") {
    return (
      <ReadFailure
        reason={t("readUnavailable")}
        onRetry={() => {
          setState({ kind: "loading" });
          setRetryKey((key) => key + 1);
        }}
      />
    );
  }
  if (state.rows.length === 0) {
    return <Card><p className="py-6 text-center text-sm text-slate-500">{copy("empty")}</p></Card>;
  }

  return (
    <Card className="!p-0">
      <table className="w-full text-left text-sm">
        <thead>
          <tr className="text-xs text-slate-500">
            <th className="px-5 py-3 font-bold">{copy("request")}</th>
            <th className="px-4 py-3 font-bold">{copy("type")}</th>
            <th className="px-4 py-3 font-bold">{copy("status")}</th>
            <th className="px-4 py-3 font-bold">{copy("due")}</th>
            <th className="px-4 py-3 font-bold"><span className="sr-only">{copy("open")}</span></th>
          </tr>
        </thead>
        <tbody>
          {state.rows.map((row) => {
            const meta = statusMeta(row.status);
            return (
              <tr key={row.id} className="border-t border-plane-100">
                <td className="px-5 py-3 font-mono text-xs text-slate-500">{row.id.slice(0, 8)}</td>
                <td className="px-4 py-3 text-ink">{copy(`types.${TYPE_LABEL_KEYS[row.type] ?? "unknown"}`)}</td>
                <td className="px-4 py-3">
                  <Badge tone={meta.tone}>
                    <span aria-hidden>{meta.glyph}</span> {copy(`statuses.${meta.labelKey}`)}
                  </Badge>
                </td>
                <td className="px-4 py-3 text-slate-500">{row.fulfillmentDueAt?.slice(0, 10) ?? "—"}</td>
                <td className="px-4 py-3">
                  <Link
                    href={`/platform/privacy/requests/${row.id}`}
                    className="text-xs font-bold text-aivo-primary hover:underline"
                  >
                    {copy("open")}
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
