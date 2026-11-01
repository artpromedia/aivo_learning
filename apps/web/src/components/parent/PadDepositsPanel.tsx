"use client";

import * as React from "react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { useErrorText } from "@/lib/errors/useErrorText";
import * as api from "@/lib/api";
import type { PadDeposit } from "@/lib/contracts/types";
import { useResult } from "@/lib/api/useResult";
import { cn } from "@/lib/cn";
import { Loading } from "@/components/states/Loading";
import { ErrorState } from "@/components/states/ErrorState";
import { Button } from "@/components/primitives/Button";
import { Modal } from "@/components/primitives/Modal";
import { useToast } from "@/components/primitives/Toast";

/**
 * AIVO Pad reservation deposits (parent billing tab) — the signed-in
 * guardian's refundable deposits from the public /aivo-pad reserve page.
 * The read is session-scoped to the caller's own email (empty is the common
 * case), and the refund goes through the real gateway refund endpoint —
 * confirm-gated, then reload + toast on a confirmed success only.
 */

/** Prototype swatches for the AIVO Pad colorways (DeviceBilling.dc.html). */
const SWATCH: Record<string, string> = {
  "aivo-violet": "#8D74D1",
  "aivo-aqua": "#28B5BC",
  "midnight-navy": "#313952",
  "lavender-teal": "#886FC7",
  "orchid-purple": "#8250B4",
};

type StatusKey = "held" | "refunded" | "pending" | "canceled";

const STATUS_TONE: Record<StatusKey, string> = {
  held: "bg-emerald-50 text-emerald-600",
  refunded: "bg-slate-100 text-slate-600",
  pending: "bg-amber-50 text-amber-700",
  canceled: "bg-rose-50 text-rose-600",
};

/**
 * Canonical deposit state → the panel's existing labels. "refunded" is shown
 * only for a provider-confirmed refund; every unsettled or uncertain state
 * (payment or refund in flight, reconciling, unverified, unknown) reads as
 * pending, never as refunded or held. A failed refund leaves the money held,
 * so it shows held with the refund action still offered.
 * D06 owns distinct copy for refund_failed / refund_reconciling /
 * refund_unverified / unknown.
 */
const STATUS_KEY: Record<PadDeposit["state"], StatusKey> = {
  payment_pending: "pending",
  held: "held",
  canceled: "canceled",
  refund_pending: "pending",
  refund_reconciling: "pending",
  refund_failed: "held",
  refunded: "refunded",
  refund_unverified: "pending",
  unknown: "pending",
};

const fmtAmount = (cents: number) =>
  cents % 100 === 0 ? `$${cents / 100}` : `$${(cents / 100).toFixed(2)}`;

const fmtDate = (iso: string) =>
  new Date(iso).toLocaleDateString(undefined, { month: "short", day: "numeric" });

export function PadDepositsPanel() {
  const t = useTranslations("parent.settings.padDeposits");
  const errorText = useErrorText();
  const tc = useTranslations("common");
  const { toast } = useToast();
  const deposits = useResult(() => api.getMyPadDeposits(), []);
  const [confirming, setConfirming] = React.useState<PadDeposit | null>(null);
  const [busy, setBusy] = React.useState(false);

  const refund = async () => {
    if (!confirming || busy) return;
    setBusy(true);
    try {
      const r = await api.refundPadDeposit(confirming.id);
      if (r.status === "success") {
        // Only a provider-confirmed refund earns the "refunded" message; a
        // request still waiting on the provider reads as pending.
        if (r.data?.refunded) toast(t("refunded"), { tone: "success" });
        else toast(t("status.pending"));
        setConfirming(null);
        deposits.reload();
      } else {
        toast(errorText(r.error, tc("states.errorToast")), { tone: "error" });
      }
    } finally {
      setBusy(false);
    }
  };

  const rows = deposits.status === "success" ? deposits.data?.deposits ?? [] : [];

  return (
    <div className="rounded-[18px] border border-default bg-card p-5 shadow-card">
      <div className="flex items-start justify-between gap-3">
        <div className="font-heading text-[15px] font-bold text-ink">{t("title")}</div>
        <Link href="/aivo-pad" className="shrink-0 text-[12.5px] font-extrabold text-primary hover:underline">
          {t("openPad")} →
        </Link>
      </div>
      <p className="mt-0.5 text-[13px] text-muted">{t("subtitle")} {t("note")}</p>

      {deposits.status === "loading" && <div className="py-3"><Loading label={tc("states.loading")} card={false} /></div>}
      {deposits.status === "error" && (
        <div className="py-3"><ErrorState onRetry={deposits.reload} retryLabel={tc("actions.tryAgain")} helpLabel={tc("actions.getHelp")} /></div>
      )}

      {deposits.status === "success" && rows.length === 0 && (
        <div className="mt-3.5 rounded-[14px] border-[1.5px] border-dashed border-default px-4 py-7 text-center">
          <div className="text-sm font-extrabold text-ink">{t("emptyTitle")}</div>
          <div className="mt-1 text-[12.5px] text-muted-faint">{t("emptyBody")}</div>
        </div>
      )}

      {deposits.status === "success" && rows.length > 0 && (
        <div className="mt-1.5">
          {rows.map((d, i) => (
            <div key={d.id} className={cn("flex items-center gap-3.5 py-3", i < rows.length - 1 && "border-b border-subtle")}>
              <span
                className="size-3.5 shrink-0 rounded-full"
                style={{ background: SWATCH[d.color] ?? "#CBD5E1" }}
                aria-hidden
              />
              <div className="min-w-0 flex-1">
                <div className="truncate text-[13.5px] font-bold text-ink">{d.maskedEmail}</div>
                <div className="text-xs text-muted-faint">{d.colorName} · {fmtDate(d.createdAt)} · {d.gateway}</div>
              </div>
              <span className="font-heading text-[15px] font-bold text-ink">{fmtAmount(d.amountCents)}</span>
              <span className={cn("rounded-pill px-2.5 py-1 text-[11.5px] font-extrabold", STATUS_TONE[STATUS_KEY[d.state] ?? "pending"])}>
                {t(`status.${STATUS_KEY[d.state] ?? "pending"}`)}
              </span>
              {d.refundable && (
                <Button variant="ghost" size="sm" onClick={() => setConfirming(d)}>{t("refund")}</Button>
              )}
            </div>
          ))}
        </div>
      )}

      {/* refund confirm — the refund only happens after an explicit confirm */}
      <Modal
        open={confirming !== null}
        onClose={() => setConfirming(null)}
        title={t("confirmTitle")}
        description={confirming ? t("confirmBody", { amount: fmtAmount(confirming.amountCents), code: confirming.code }) : undefined}
        footer={
          <div className="flex justify-end gap-2">
            <Button variant="ghost" size="sm" disabled={busy} onClick={() => setConfirming(null)}>{t("confirmCancel")}</Button>
            <Button variant="primary" size="sm" disabled={busy} onClick={refund}>{t("confirmYes")}</Button>
          </div>
        }
      />
    </div>
  );
}
