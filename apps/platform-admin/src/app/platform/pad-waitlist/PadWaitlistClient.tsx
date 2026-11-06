"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { useLocale } from "next-intl";
import { Badge, Button, Card } from "@/components/primitives";
import { AdminDataGrid, type GridColumn, type GridRowAction } from "@/components/ui/AdminDataGrid";
import { SOURCE_IDS } from "@/lib/platform-api/source-ids";
import { useTranslations } from "next-intl";
import { adaptPage } from "@/lib/platform-api/grid";
import { readPadWaitlist } from "@/lib/platform-api/pad-waitlist";
import { PadRefundDialog, PadStatusChip } from "./PadRefundDialog";
import type { PadWaitlistRow, PadColorMixEntry } from "@/lib/platform-api/types";

/**
 * Client island for the Aivo Pad waitlist console on the server-cursor grid:
 * search, tabs, sort and paging round-trip through the BFF; the browser holds
 * one page, never the full sign-up list (D20). Tab keys equal the old
 * DataTable tab labels so existing ?tab=Deposits deep links keep resolving.
 * Emails arrive ALREADY masked from the server — this component never sees a
 * raw address. Refunds are confirm-gated with an audit reason and only offered
 * on live HELD deposits; router.refresh() only reaches the server-rendered
 * stat strip now, so reloadKey re-fetches the grid page after a refund lands.
 */

/** Aivo Pad product variants (id → display name + swatch hex). */
const PAD_VARIANTS: { id: string; key: string; swatch: string }[] = [
  { id: "aivo-violet", key: "aivoViolet", swatch: "#8D74D1" },
  { id: "aivo-aqua", key: "aivoAqua", swatch: "#28B5BC" },
  { id: "midnight-navy", key: "midnightNavy", swatch: "#313952" },
  { id: "lavender-teal", key: "lavenderTeal", swatch: "#886FC7" },
  { id: "orchid-purple", key: "orchidPurple", swatch: "#8250B4" },
];
const variantOf = (id: string) => PAD_VARIANTS.find((v) => v.id === id) ?? null;

const money = (cents: number) => `$${(cents / 100).toLocaleString()}`;
const fmtDate = (iso: string, locale: string) => {
  const d = new Date(iso);
  return Number.isNaN(d.getTime())
    ? "—"
    : d.toLocaleDateString(locale, { month: "short", day: "numeric" });
};

/** RFC 4180-style CSV field escaping for the client-side export. */
const csvEscape = (v: string | number) => {
  const s = String(v);
  return /[",\n]/.test(s) ? `"${s.replaceAll('"', '""')}"` : s;
};

export function PadWaitlistClient({
  colorMix,
  canManage,
  operatorId,
}: {
  colorMix: PadColorMixEntry[];
  canManage: boolean;
  operatorId: string;
}) {
  const t = useTranslations("platformB.padWaitlist");
  const locale = useLocale();
  const router = useRouter();
  const params = useSearchParams();
  const [selected, setSelected] = useState<string | null>(params?.get("reservation") ?? null);
  useEffect(() => { setSelected(params?.get("reservation") ?? null); }, [params]);
  const select = (id: string | null) => {
    setSelected(id);
    const url = new URL(window.location.href);
    if (id) url.searchParams.set("reservation", id);
    else url.searchParams.delete("reservation");
    window.history.replaceState(window.history.state, "", url);
  };
  const [err, setErr] = useState<string | null>(null);
  const [reload, setReload] = useState(0);

  const fetcher = useMemo(() => async () => adaptPage(await readPadWaitlist(), (row) => row as PadWaitlistRow), []);

  const columns: GridColumn<PadWaitlistRow>[] = [
    {
      key: "member", label: t("columns.member"), sortable: true, cardRole: "title",
      cell: (r) => (
        <div className="min-w-0">
          <div className="flex items-center gap-1.5">
            <span className="truncate font-bold text-ink">{r.maskedEmail}</span>
            {r.live ? (
              <span className="shrink-0 rounded-md bg-emerald-50 px-1.5 py-px text-xs font-extrabold text-emerald-800 ring-1 ring-inset ring-emerald-200">
                {t("columns.live")}
              </span>
            ) : null}
          </div>
          <div className="truncate text-xs text-slate-500">{r.country} · {r.relationship}</div>
        </div>
      ),
    },
    {
      key: "plan", label: t("columns.plan"), sortable: true, cardRole: "badge",
      cell: (r) =>
        r.plan === "deposit" ? (
          <span className="inline-flex items-center whitespace-nowrap rounded-full bg-aivo-primary/10 px-2.5 py-0.5 text-xs font-semibold text-aivo-primary-dark ring-1 ring-inset ring-aivo-primary/25">
            {t("columns.deposit")} · {money(r.depositCents)}
          </span>
        ) : (
          <Badge tone="neutral">{t("columns.free")}</Badge>
        ),
    },
    {
      key: "color", label: t("columns.color"), sortable: true,
      cell: (r) => {
        const v = variantOf(r.color);
        return (
          <span className="inline-flex items-center gap-2 text-slate-600">
            <span
              className="h-3 w-3 shrink-0 rounded-full ring-1 ring-inset ring-black/10"
              style={{ background: v?.swatch ?? "#CBD5E1" }}
            />
            {v ? t(`variants.${v.key}`) : t("variants.unknown")}
          </span>
        );
      },
    },
    { key: "date", label: t("columns.date"), sortable: true, cell: (r) => <span className="text-slate-500">{fmtDate(r.createdAt, locale)}</span> },
    { key: "status", label: t("columns.status"), sortable: true, cardRole: "badge", cell: (r) => <PadStatusChip state={r.status} /> },
  ];

  const rowActions = (r: PadWaitlistRow): GridRowAction<PadWaitlistRow>[] =>
    r.reservationId ? [{
      label: t("detailTitle"),
      onSelect: () => select(r.reservationId),
    }] : [];

  // The export reads the list at click time — the component no longer holds the
  // sign-up array (D20). The endpoint returns the full list today; the moment
  // it gains the cursor envelope this export must move to the ExportWizard.
  async function exportCsv() {
    setErr(null);
    let rows: PadWaitlistRow[];
    try {
      rows = await readPadWaitlist();
    } catch {
      setErr(t("exportFailed"));
      return;
    }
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
          variantOf(r.color) ? t(`variants.${variantOf(r.color)!.key}`) : r.colorName,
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
        <div className="mb-3 rounded-xl bg-internal-soft px-3 py-2 text-sm font-semibold text-internal">{err}</div>
      ) : null}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <div className="lg:col-span-2">
          <div className="mb-3 flex justify-end">
            <Button variant="secondary" onClick={exportCsv}>{t("exportCsv")}</Button>
          </div>
          <p role="note" className="mb-3 text-sm text-slate-600">{t("filterUnavailable")}</p>
          <AdminDataGrid
            sourceId={SOURCE_IDS.padWaitlist}
            heading={t("columns.signups")}
            columns={columns}
            fetcher={fetcher}
            rowName={(r) => r.maskedEmail}
            canManage={canManage}
            rowActions={rowActions}
            onRowClick={(row) => { if (row.reservationId) select(row.reservationId); }}
            reloadKey={reload}
            queryControls={false}
            emptyTitle={t("emptyTitle")}
            emptyBody={t("emptyBody")}
          />
        </div>

        <div className="flex flex-col gap-4">
          <Card>
            <h2 className="font-heading text-base font-semibold text-ink">{t("colorMixTitle")}</h2>
            <p className="mt-0.5 text-xs text-slate-500">{t("colorMixSubtitle")}</p>
            <div className="mt-4 flex flex-col gap-3">
              {PAD_VARIANTS.map((v) => {
                const count = colorMix.find((c) => c.color === v.id)?.count ?? 0;
                const share = mixTotal > 0 ? Math.round((count / mixTotal) * 100) : 0;
                return (
                  <div key={v.id} className="flex items-center gap-2.5">
                    <span className="h-3 w-3 shrink-0 rounded-full ring-1 ring-inset ring-black/10" style={{ background: v.swatch }} />
                    <span className="w-[104px] shrink-0 truncate text-xs font-semibold text-slate-600">{t(`variants.${v.key}`)}</span>
                    <span className="h-2 min-w-0 flex-1 overflow-hidden rounded-full bg-plane-100">
                      <span className="block h-full rounded-full" style={{ width: `${share}%`, background: v.swatch }} />
                    </span>
                    <span className="w-6 shrink-0 text-right text-xs font-bold tabular-nums text-ink">{count}</span>
                  </div>
                );
              })}
            </div>
          </Card>

          <Card>
            <h2 className="font-heading text-base font-semibold text-ink">{t("connectedSurfaces")}</h2>
            <div className="mt-3 flex flex-col gap-1.5">
              <a
                href="https://aivolearning.com/aivo-pad"
                target="_blank"
                rel="noreferrer"
                className="rounded-xl border border-plane-100 px-3.5 py-2.5 text-sm font-semibold text-aivo-primary-dark transition hover:bg-aivo-primary/5"
              >
                {t("productPage")}
              </a>
              <a
                href="https://aivolearning.com/aivo-pad/reserve"
                target="_blank"
                rel="noreferrer"
                className="rounded-xl border border-plane-100 px-3.5 py-2.5 text-sm font-semibold text-aivo-primary-dark transition hover:bg-aivo-primary/5"
              >
                {t("reservationFlow")}
              </a>
            </div>
            <p className="mt-3 text-xs text-slate-500">{t("refundableUntilShipment")}</p>
          </Card>
        </div>
      </div>
      {selected && <PadRefundDialog key={JSON.stringify([operatorId, canManage, selected])}
        operatorId={operatorId} reservationId={selected} canManage={canManage}
        onClose={() => select(null)} onChange={() => { setReload((n) => n + 1); router.refresh(); }} />}
    </>
  );
}
