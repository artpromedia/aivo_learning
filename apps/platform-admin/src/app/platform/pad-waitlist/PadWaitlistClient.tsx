"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Badge, Button, Card } from "@/components/primitives";
import { DataTable, type Column, type RowAction } from "@/components/ui/DataTable";
import { ConfirmDialog, type ConfirmConfig } from "@/components/ui/ConfirmDialog";
import { refundPadDeposit } from "@/lib/platform-api";
import type { PadWaitlistRow, PadColorMixEntry } from "@/lib/platform-api/types";

/**
 * Client island for the AIVO Pad waitlist console: the sign-ups table (filter
 * tabs, CSV export, refund action) plus the color-preference-mix and
 * connected-surfaces rail. Emails arrive ALREADY masked from the server — this
 * component never sees a raw address. Refunds are confirm-gated with an audit
 * reason and only offered on live HELD deposits.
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

const STATUS_LABEL: Record<PadWaitlistRow["status"], string> = {
  subscribed: "Subscribed",
  held: "Held",
  refunded: "Refunded",
};

function StatusChip({ status }: { status: PadWaitlistRow["status"] }) {
  if (status === "held") return <Badge tone="ok">{STATUS_LABEL.held}</Badge>;
  if (status === "refunded")
    return (
      <span className="inline-flex items-center rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-semibold text-slate-500 ring-1 ring-inset ring-slate-200">
        {STATUS_LABEL.refunded}
      </span>
    );
  return <Badge tone="neutral">{STATUS_LABEL.subscribed}</Badge>;
}

/** RFC 4180-style CSV field escaping for the client-side export. */
const csvEscape = (v: string | number) => {
  const s = String(v);
  return /[",\n]/.test(s) ? `"${s.replaceAll('"', '""')}"` : s;
};

export function PadWaitlistClient({
  rows,
  colorMix,
  canManage,
}: {
  rows: PadWaitlistRow[];
  colorMix: PadColorMixEntry[];
  canManage: boolean;
}) {
  const router = useRouter();
  const [confirm, setConfirm] = useState<ConfirmConfig | null>(null);
  const [err, setErr] = useState<string | null>(null);

  const columns: Column<PadWaitlistRow>[] = [
    {
      key: "member", label: "Member", sortValue: (r) => r.maskedEmail,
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
      key: "plan", label: "Plan", sortValue: (r) => (r.plan === "deposit" ? r.depositCents : -1),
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
      key: "color", label: "Color", sortValue: (r) => r.colorName,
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
    { key: "date", label: "Date", sortValue: (r) => r.createdAt, cell: (r) => <span className="text-slate-400">{fmtDate(r.createdAt)}</span> },
    { key: "status", label: "Status", sortValue: (r) => r.status, cell: (r) => <StatusChip status={r.status} /> },
  ];

  // Refund is only offered on LIVE held deposits — fixtures and already-settled
  // rows never grow a mutation.
  const rowActions = (r: PadWaitlistRow): RowAction<PadWaitlistRow>[] =>
    r.live && r.status === "held" && r.reservationId
      ? [
          {
            label: "Refund deposit", manage: true, danger: true,
            onSelect: () =>
              setConfirm({
                title: `Refund the ${money(r.depositCents)} deposit for ${r.maskedEmail}?`,
                body: "Flips the reservation to refunded and releases their place in the deposit queue. The waitlist sign-up itself is kept.",
                confirmLabel: "Refund deposit", tone: "danger", needReason: true,
                reasonPlaceholder: "e.g. Ticket SUP-0000 — customer requested refund",
                onConfirm: async (reason) => {
                  setErr(null);
                  const res = await refundPadDeposit(r.reservationId!, reason ?? "");
                  if (res.status === "success") router.refresh();
                  else setErr(res.status === "error" && res.error === "NETWORK" ? "Network error — please retry." : `Refund failed (${res.status === "error" ? res.error : "unknown"}).`);
                },
              }),
          },
        ]
      : [];

  function exportCsv() {
    const header = ["member", "country", "relationship", "plan", "deposit_usd", "color", "status", "created_at"];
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
        <div className="mb-3 rounded-xl bg-internal-soft px-3 py-2 text-[13px] font-semibold text-internal">{err}</div>
      ) : null}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <div className="lg:col-span-2">
          <div className="mb-3 flex justify-end">
            <Button variant="secondary" onClick={exportCsv}>Export CSV</Button>
          </div>
          <DataTable
            heading="Sign-ups"
            rows={rows}
            columns={columns}
            canManage={canManage}
            rowActions={rowActions}
            tabs={[
              { label: "Deposits", predicate: (r) => r.plan === "deposit" },
              { label: "Free", predicate: (r) => r.plan === "free" },
            ]}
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
