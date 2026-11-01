"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { Badge, Button, Card } from "@/components/primitives";
import { AdminDataGrid, type GridColumn, type GridRowAction } from "@/components/ui/AdminDataGrid";
import { ConfirmDialog, outcomeFromResult, type ConfirmConfig } from "@/components/ui/ConfirmDialog";
import { useTranslations } from "next-intl";
import { cursorFetcher } from "@/lib/platform-api/grid";
import { reconcilePadDeposit, refundPadDeposit } from "@/lib/platform-api";
import { padActionOutcome, padRefund, padRefundDetail, padRowState } from "@/lib/platform-api/pad-waitlist";
import { PAD_DEPOSIT_STATE_LABEL } from "@aivo/admin-contracts/pad-deposit";
import type { PadWaitlistRow, PadColorMixEntry } from "@/lib/platform-api/types";

/**
 * Client island for the AIVO Pad waitlist console on the server-cursor grid:
 * search, tabs, sort and paging round-trip through the BFF; the browser holds
 * one page, never the full sign-up list (D20). Tab keys equal the old
 * DataTable tab labels so existing ?tab=Deposits deep links keep resolving.
 * Emails arrive ALREADY masked from the server — this component never sees a
 * raw address. Refunds are confirm-gated with an audit reason and only offered
 * on live HELD deposits; router.refresh() only reaches the server-rendered
 * stat strip now, so reloadKey re-fetches the grid page after a refund lands.
 */

/** AIVO Pad product variants (id → display name + swatch hex). */
const PAD_VARIANTS: { id: string; name: string; swatch: string }[] = [
  { id: "aivo-violet", name: "AIVO Violet", swatch: "#8D74D1" },
  { id: "aivo-aqua", name: "AIVO Aqua", swatch: "#28B5BC" },
  { id: "midnight-navy", name: "Midnight Navy", swatch: "#313952" },
  { id: "lavender-teal", name: "Lavender + Teal", swatch: "#886FC7" },
  { id: "orchid-purple", name: "Orchid Purple", swatch: "#8250B4" },
];
const variantOf = (id: string) => PAD_VARIANTS.find((v) => v.id === id) ?? null;

const money = (cents: number) => `$${(cents / 100).toLocaleString()}`;
const fmtDate = (iso: string) => {
  const d = new Date(iso);
  return Number.isNaN(d.getTime())
    ? "—"
    : d.toLocaleDateString("en-US", { month: "short", day: "numeric" });
};

/**
 * Canonical deposit states (B05). Refunded is only ever a provider-confirmed
 * refund; in-flight, failed, unverified and unknown each keep their own chip.
 */
function StatusChip({ status }: { status: PadWaitlistRow["status"] }) {
  const label = PAD_DEPOSIT_STATE_LABEL[status] ?? PAD_DEPOSIT_STATE_LABEL.unknown;
  if (status === "held") return <Badge tone="ok">{label}</Badge>;
  if (status === "refunded")
    return (
      <span className="inline-flex items-center rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-semibold text-slate-500 ring-1 ring-inset ring-slate-200">
        {label}
      </span>
    );
  if (status === "refund_failed" || status === "refund_unverified" || status === "unknown")
    return <Badge tone="danger">{label}</Badge>;
  if (status === "payment_pending" || status === "refund_pending" || status === "refund_reconciling")
    return <Badge tone="warn">{label}</Badge>;
  return <Badge tone="neutral">{label}</Badge>;
}

/** RFC 4180-style CSV field escaping for the client-side export. */
const csvEscape = (v: string | number) => {
  const s = String(v);
  return /[",\n]/.test(s) ? `"${s.replaceAll('"', '""')}"` : s;
};

const PAD_WAITLIST_PATH = "admin/api/admin-svc/pad-waitlist";

// Client-safe mirror of the server getter's row adapter (server.ts
// getPadWaitlist): same field fallbacks, same status/plan normalisation, no
// server-only imports.
const str = (v: unknown, d = ""): string => (v == null ? d : String(v));
const iso8601 = (v: unknown): string => (typeof v === "string" ? v : v ? String(v) : "");

const adaptPadRow = (wire: unknown): PadWaitlistRow => {
  const r = wire as Record<string, unknown>;
  return {
    id: str(r?.id),
    maskedEmail: str(r?.maskedEmail, "—"),
    live: Boolean(r?.live),
    country: str(r?.country, "—"),
    relationship: str(r?.relationship, "—"),
    plan: (r?.plan === "deposit" ? "deposit" : "free") as PadWaitlistRow["plan"],
    depositCents: Number(r?.depositCents ?? 0),
    color: str(r?.color),
    colorName: str(r?.colorName, str(r?.color, "—")),
    createdAt: iso8601(r?.createdAt),
    status: padRowState(r?.status),
    refundable: r?.refundable === true,
    refund: padRefund(r?.refund),
    reservationId: r?.reservationId ? str(r.reservationId) : null,
  };
};

export function PadWaitlistClient({
  colorMix,
  canManage,
}: {
  colorMix: PadColorMixEntry[];
  canManage: boolean;
}) {
  const t = useTranslations("confirmDialog");
  const router = useRouter();
  const [confirm, setConfirm] = useState<ConfirmConfig | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [reload, setReload] = useState(0);

  /** Every refund/check outcome re-reads the grid and the server-rendered strip. */
  const settle = (outcome: ReturnType<typeof padActionOutcome>) => {
    if (outcome.tone === "error") {
      setErr(outcome.text);
      setNotice(null);
    } else {
      setNotice(outcome.text);
      setErr(null);
    }
    setReload((n) => n + 1);
    router.refresh();
  };

  const fetcher = useMemo(() => cursorFetcher(PAD_WAITLIST_PATH, adaptPadRow), []);

  const columns: GridColumn<PadWaitlistRow>[] = [
    {
      key: "member", label: "Member", sortable: true, cardRole: "title",
      cell: (r) => (
        <div className="min-w-0">
          <div className="flex items-center gap-1.5">
            <span className="truncate font-bold text-ink">{r.maskedEmail}</span>
            {r.live ? (
              <span className="shrink-0 rounded-full bg-emerald-50 px-1.5 py-px text-[9.5px] font-extrabold uppercase tracking-[0.07em] text-emerald-600 ring-1 ring-inset ring-emerald-200">
                Live
              </span>
            ) : null}
          </div>
          <div className="truncate text-[12px] text-slate-400">{r.country} · {r.relationship}</div>
        </div>
      ),
    },
    {
      key: "plan", label: "Plan", sortable: true, cardRole: "badge",
      cell: (r) =>
        r.plan === "deposit" ? (
          <span className="inline-flex items-center whitespace-nowrap rounded-full bg-aivo-primary/10 px-2.5 py-0.5 text-xs font-semibold text-aivo-primary-dark ring-1 ring-inset ring-aivo-primary/25">
            Deposit · {money(r.depositCents)}
          </span>
        ) : (
          <Badge tone="neutral">Free</Badge>
        ),
    },
    {
      key: "color", label: "Color", sortable: true,
      cell: (r) => {
        const v = variantOf(r.color);
        return (
          <span className="inline-flex items-center gap-2 text-slate-600">
            <span
              className="h-3 w-3 shrink-0 rounded-full ring-1 ring-inset ring-black/10"
              style={{ background: v?.swatch ?? "#CBD5E1" }}
            />
            {v?.name ?? r.colorName}
          </span>
        );
      },
    },
    { key: "date", label: "Date", sortable: true, cell: (r) => <span className="text-slate-400">{fmtDate(r.createdAt)}</span> },
    {
      key: "status", label: "Status", sortable: true, cardRole: "badge",
      cell: (r) => {
        const detail = padRefundDetail(r.refund);
        return (
          <div className="min-w-0">
            <StatusChip status={r.status} />
            {detail ? <div className="mt-0.5 truncate text-[11.5px] text-slate-400">{detail}</div> : null}
          </div>
        );
      },
    },
  ];

  // Refund is only offered on LIVE deposits admin-svc says are refundable
  // (held, or held after a failed refund attempt); a refund waiting on the
  // provider offers reconciliation instead. Fixtures never grow a mutation.
  const rowActions = (r: PadWaitlistRow): GridRowAction<PadWaitlistRow>[] =>
    r.live && r.reservationId && (r.status === "refund_pending" || r.status === "refund_reconciling")
      ? [
          {
            label: "Check refund status", manage: true,
            onSelect: () =>
              setConfirm({
                operationKey: `pad.reconcile:${r.reservationId}`,
                title: `Check the refund for ${r.maskedEmail} with the payment provider?`,
                body: "Reads the provider's record for this refund and records it. It never sends a second refund.",
                confirmLabel: "Check status", tone: "neutral", needReason: false,
                onConfirm: async (reason) => {
                  setErr(null);
                  const res = await reconcilePadDeposit(r.reservationId!, reason ?? "");
                  settle(padActionOutcome("reconcile", res));
                  return outcomeFromResult(res, t("failedFallback"), (requestId) => t("supportReference", { requestId }));
                },
              }),
          },
        ]
      : r.live && r.refundable && r.reservationId
      ? [
          {
            label: r.status === "refund_failed" ? "Retry refund" : "Refund deposit", manage: true, danger: true,
            onSelect: () =>
              setConfirm({
                operationKey: `pad.refund:${r.reservationId}`,
                title: `Refund the ${money(r.depositCents)} deposit for ${r.maskedEmail}?`,
                body: "Asks the payment provider to refund the deposit. The row shows Refunded only after the provider confirms; until then it shows Refund pending. The waitlist sign-up itself is kept.",
                confirmLabel: "Refund deposit", tone: "danger", needReason: true,
                reasonPlaceholder: "e.g. Ticket SUP-0000 — customer requested refund",
                onConfirm: async (reason) => {
                  setErr(null);
                  const res = await refundPadDeposit(r.reservationId!, reason ?? "");
                  // 200 refunded, 202 pending/reconciling, 502 declined, 504 unknown:
                  // each says what is actually known and re-reads the row.
                  settle(padActionOutcome("refund", res));
                  return outcomeFromResult(res, t("failedFallback"), (requestId) => t("supportReference", { requestId }));
                },
              }),
          },
        ]
      : [];

  // The export reads the list at click time — the component no longer holds the
  // sign-up array (D20). The endpoint returns the full list today; the moment
  // it gains the cursor envelope this export must move to the ExportWizard.
  async function exportCsv() {
    setErr(null);
    let rows: PadWaitlistRow[];
    try {
      const res = await fetch(`/api/bff/${PAD_WAITLIST_PATH}`, {
        headers: { accept: "application/json" },
        cache: "no-store",
      });
      if (!res.ok) throw new Error(`HTTP_${res.status}`);
      const wire = (await res.json()) as { rows?: unknown[] };
      rows = (Array.isArray(wire?.rows) ? wire.rows : []).map(adaptPadRow);
    } catch {
      setErr("Export failed — could not load sign-ups. Please retry.");
      return;
    }
    const header = ["member", "country", "relationship", "plan", "deposit_usd", "color", "status", "refund_detail", "created_at"];
    const csv = [
      header.join(","),
      ...rows.map((r) =>
        [
          r.maskedEmail,
          r.country,
          r.relationship,
          r.plan,
          (r.depositCents / 100).toFixed(2),
          variantOf(r.color)?.name ?? r.colorName,
          r.status,
          padRefundDetail(r.refund) ?? "",
          r.createdAt,
        ]
          .map(csvEscape)
          .join(","),
      ),
    ].join("\n");
    const blob = new Blob([csv + "\n"], { type: "text/csv" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = "aivo-pad-waitlist.csv";
    a.click();
    URL.revokeObjectURL(a.href);
  }

  const mixTotal = colorMix.reduce((sum, c) => sum + c.count, 0);

  return (
    <>
      {err ? (
        <div role="alert" className="mb-3 rounded-xl bg-internal-soft px-3 py-2 text-[13px] font-semibold text-internal">{err}</div>
      ) : null}
      {notice ? (
        <div role="status" className="mb-3 rounded-xl bg-sky-50 px-3 py-2 text-[13px] font-semibold text-sky-700">{notice}</div>
      ) : null}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <div className="lg:col-span-2">
          <div className="mb-3 flex justify-end">
            <Button variant="secondary" onClick={exportCsv}>Export CSV</Button>
          </div>
          <AdminDataGrid
            heading="Sign-ups"
            columns={columns}
            fetcher={fetcher}
            rowName={(r) => r.maskedEmail}
            canManage={canManage}
            rowActions={rowActions}
            reloadKey={reload}
            tabs={[
              { key: "Deposits", label: "Deposits" },
              { key: "Free", label: "Free" },
            ]}
            emptyTitle="No waitlist sign-ups yet"
            emptyBody="Sign-ups from the public AIVO Pad marketing flow appear here as they land."
          />
        </div>

        <div className="flex flex-col gap-4">
          <Card>
            <h2 className="font-heading text-[15.5px] font-semibold text-ink">Color preference mix</h2>
            <p className="mt-0.5 text-[12.5px] text-slate-400">Preferred variant across sign-ups.</p>
            <div className="mt-4 flex flex-col gap-3">
              {PAD_VARIANTS.map((v) => {
                const count = colorMix.find((c) => c.color === v.id)?.count ?? 0;
                const share = mixTotal > 0 ? Math.round((count / mixTotal) * 100) : 0;
                return (
                  <div key={v.id} className="flex items-center gap-2.5">
                    <span className="h-3 w-3 shrink-0 rounded-full ring-1 ring-inset ring-black/10" style={{ background: v.swatch }} />
                    <span className="w-[104px] shrink-0 truncate text-[12.5px] font-semibold text-slate-600">{v.name}</span>
                    <span className="h-2 min-w-0 flex-1 overflow-hidden rounded-full bg-plane-100">
                      <span className="block h-full rounded-full" style={{ width: `${share}%`, background: v.swatch }} />
                    </span>
                    <span className="w-6 shrink-0 text-right text-[12.5px] font-bold tabular-nums text-ink">{count}</span>
                  </div>
                );
              })}
            </div>
          </Card>

          <Card>
            <h2 className="font-heading text-[15.5px] font-semibold text-ink">Connected surfaces</h2>
            <div className="mt-3 flex flex-col gap-1.5">
              <a
                href="https://aivolearning.com/aivo-pad"
                target="_blank"
                rel="noreferrer"
                className="rounded-xl border border-plane-100 px-3.5 py-2.5 text-[13px] font-semibold text-aivo-primary-dark transition hover:bg-aivo-primary/5"
              >
                AIVO Pad product page →
              </a>
              <a
                href="https://aivolearning.com/aivo-pad/reserve"
                target="_blank"
                rel="noreferrer"
                className="rounded-xl border border-plane-100 px-3.5 py-2.5 text-[13px] font-semibold text-aivo-primary-dark transition hover:bg-aivo-primary/5"
              >
                Waitlist &amp; reservation flow →
              </a>
            </div>
            <p className="mt-3 text-[12.5px] text-slate-400">Deposits are refundable until shipment.</p>
          </Card>
        </div>
      </div>
      <ConfirmDialog config={confirm} onClose={() => setConfirm(null)} />
    </>
  );
}
