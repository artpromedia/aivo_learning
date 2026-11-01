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
import { padRefundAnswer, padStatePresentation, type PadTone } from "./padDepositPresentation";

/**
 * AIVO Pad reservation deposits (parent billing tab) — the signed-in
 * guardian's refundable deposits from the public /aivo-pad reserve page.
 * The read is session-scoped to the caller's own email (empty is the common
 * case). Rows render the canonical deposit `state` (B05/D06) with an
 * explanation for every unsettled or uncertain state; the refund is
 * confirm-gated and its answer is reported as confirmed, requested, declined
 * or uncertain, followed by a re-read.
 */

/** Prototype swatches for the AIVO Pad colorways (DeviceBilling.dc.html). */
const SWATCH: Record<string, string> = {
  "aivo-violet": "#8D74D1",
  "aivo-aqua": "#28B5BC",
  "midnight-navy": "#313952",
  "lavender-teal": "#886FC7",
  "orchid-purple": "#8250B4",
};

const TONE_CLASS: Record<PadTone, string> = {
  ok: "bg-emerald-50 text-emerald-600",
  muted: "bg-slate-100 text-slate-600",
  warn: "bg-amber-50 text-amber-700",
  danger: "bg-rose-50 text-rose-600",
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
      // Only a provider-confirmed refund says "refunded"; a pending request,
      // a decline and an uncertain outcome each say what is actually known,
      // and the list is always re-read so the row shows the server's state.
      const answer = padRefundAnswer(r);
      toast(t(answer.message), { tone: answer.tone });
      setConfirming(null);
      if (answer.reload) deposits.reload();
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
                {padStatePresentation(d.state).detail && (
                  <div className="mt-0.5 text-xs text-muted">{t(`detail.${padStatePresentation(d.state).detail}`)}</div>
                )}
              </div>
              <span className="font-heading text-[15px] font-bold text-ink">{fmtAmount(d.amountCents)}</span>
              <span className={cn("rounded-pill px-2.5 py-1 text-[11.5px] font-extrabold", TONE_CLASS[padStatePresentation(d.state).tone])}>
                {t(`status.${padStatePresentation(d.state).label}`)}
              </span>
              {d.refundable && (
                <Button variant="ghost" size="sm" onClick={() => setConfirming(d)}>
                  {d.state === "refund_failed" ? t("retryRefund") : t("refund")}
                </Button>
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
