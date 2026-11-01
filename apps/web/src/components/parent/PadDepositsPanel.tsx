"use client";

import * as React from "react";
import Link from "next/link";
import { useLocale, useTranslations } from "next-intl";
import * as api from "@/lib/api";
import type { PadDeposit } from "@/lib/contracts/types";
import { confirmedPadRefund, padDeposits } from "@/lib/api/pad-deposit";
import { cn } from "@/lib/cn";
import { Loading } from "@/components/states/Loading";
import { Button } from "@/components/primitives/Button";
import { Modal } from "@/components/primitives/Modal";
import { useToast } from "@/components/primitives/Toast";
import styles from "./PadDepositsPanel.module.css";

const SWATCH: Record<string, string> = {
  "aivo-violet": "#8D74D1",
  "aivo-aqua": "#28B5BC",
  "midnight-navy": "#313952",
  "lavender-teal": "#886FC7",
  "orchid-purple": "#8250B4",
};
const STATUS_TONE: Record<PadDeposit["state"], string> = {
  held: "bg-emerald-50 text-emerald-700",
  refunded: "bg-slate-100 text-slate-700",
  payment_pending: "bg-amber-50 text-amber-800",
  canceled: "bg-slate-100 text-slate-700",
  refund_pending: "bg-amber-50 text-amber-800",
  refund_reconciling: "bg-amber-50 text-amber-800",
  refund_failed: "bg-rose-50 text-rose-700",
  refund_unverified: "bg-rose-50 text-rose-700",
  unknown: "bg-rose-50 text-rose-700",
};
type ReadState = "loading" | "ready" | "unavailable" | "denied";

export function PadDepositsPanel({
  actorId,
  tenantId,
}: {
  actorId: string;
  tenantId: string;
}) {
  return <DepositInbox key={JSON.stringify([actorId, tenantId])} />;
}

function DepositInbox() {
  const t = useTranslations("parent.settings.padDeposits");
  const locale = useLocale();
  const { toast } = useToast();
  const [rows, setRows] = React.useState<PadDeposit[]>([]);
  const [read, setRead] = React.useState<ReadState>("loading");
  const [refreshing, setRefreshing] = React.useState(false);
  const [confirming, setConfirming] = React.useState<PadDeposit | null>(null);
  const [busy, setBusy] = React.useState(false);
  const [message, setMessage] = React.useState<string | null>(null);
  const mounted = React.useRef(false);
  const generation = React.useRef(0);
  const inFlight = React.useRef(false);
  const money = (d: PadDeposit) =>
    new Intl.NumberFormat(locale, {
      style: "currency",
      currency: d.currency,
    }).format(d.amountCents / 100);
  const date = (iso: string) =>
    Number.isNaN(Date.parse(iso))
      ? "—"
      : new Intl.DateTimeFormat(locale, { dateStyle: "medium" }).format(
          new Date(iso),
        );

  const reload = React.useCallback(async () => {
    const request = ++generation.current;
    setRefreshing(true);
    try {
      const result = await api.getMyPadDeposits();
      if (!mounted.current || request !== generation.current) return;
      if (result.status !== "success") {
        const denied =
          /^(?:FORBIDDEN|UNAUTHORIZED|NO_EMAIL|SVC_40[134])$/.test(
            result.error?.code ?? "",
          ) || /AIVO-SVC-40[134]/.test(result.error?.ref ?? "");
        setRead(denied ? "denied" : "unavailable");
        setRows([]);
        return;
      }
      setRows(padDeposits(result.data));
      setRead("ready");
    } catch {
      if (!mounted.current || request !== generation.current) return;
      setRows([]);
      setRead("unavailable");
    } finally {
      if (mounted.current && request === generation.current)
        setRefreshing(false);
    }
  }, []);

  React.useEffect(() => {
    const requests = generation;
    mounted.current = true;
    void reload();
    return () => {
      mounted.current = false;
      ++requests.current;
    };
  }, [reload]);

  async function refund() {
    if (!confirming || inFlight.current) return;
    const deposit = confirming;
    inFlight.current = true;
    setBusy(true);
    setMessage(t("reconciling"));
    try {
      const result = await api.refundPadDeposit(deposit.id);
      if (!mounted.current) return;
      if (
        result.status === "success" &&
        result.data?.refunded === true &&
        confirmedPadRefund(result.data.receipt, deposit)
      ) {
        toast(t("refunded"), { tone: "success" });
        setMessage(null);
        setConfirming(null);
      } else if (
        result.status === "success" &&
        result.data?.refunded === false &&
        result.data.receipt?.reservationId === deposit.id &&
        ["refund_pending", "refund_reconciling"].includes(
          result.data.receipt.state,
        )
      ) {
        setMessage(t("pendingConfirmation"));
        setConfirming(null);
      } else {
        const code = result.error?.code;
        setMessage(
          t(
            code === "REFUND_FAILED"
              ? "providerRefused"
              : code === "PAYMENT_REFERENCE_MISSING"
                ? "paymentMissing"
                : code === "NOT_REFUNDABLE"
                  ? "conflict"
                  : code === "NOT_FOUND"
                    ? "denied"
                    : "reconciling",
          ),
        );
      }
    } catch {
      if (!mounted.current) return;
      setMessage(t("reconciling"));
    } finally {
      if (mounted.current) {
        // Every uncertain write must be read back before another attempt is offered.
        await reload();
        if (mounted.current) {
          setBusy(false);
          inFlight.current = false;
        }
      }
    }
  }

  const current = rows.find((d) => d.id === confirming?.id);
  const canRetry =
    current?.refundable === true && read === "ready" && !refreshing;
  const refreshButton = (
    <Button
      variant="ghost"
      size="sm"
      aria-disabled={busy || refreshing}
      onClick={() => {
        if (!busy && !refreshing) void reload();
      }}
    >
      {t("refresh")}
    </Button>
  );

  return (
    <section
      aria-label={t("title")}
      data-testid="pad-deposits"
      aria-busy={busy || refreshing}
      className={cn(
        "rounded-[18px] border border-default bg-card p-5 shadow-card",
        styles.controls,
      )}
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <h2 className="font-heading text-[15px] font-bold text-ink">
          {t("title")}
        </h2>
        <Link
          href="/aivo-pad"
          className="text-[12.5px] font-extrabold text-primary underline"
        >
          {t("openPad")} →
        </Link>
      </div>
      <p className="mt-0.5 text-[13px] text-muted">
        {t("subtitle")} {t("note")}
      </p>
      {refreshButton}
      {message && !confirming && (
        <p role="status" className="my-2 text-sm text-muted">
          {message}
        </p>
      )}
      {read === "loading" && <Loading label={t("loading")} card={false} />}
      {(read === "denied" || read === "unavailable") && (
        <p role="alert" className="my-3 text-sm text-muted">
          {t(read)}
        </p>
      )}
      {read === "ready" && rows.length === 0 && (
        <div className="mt-3 rounded-card border border-dashed border-default p-5">
          <h3 className="font-bold">{t("emptyTitle")}</h3>
          <p className="text-sm text-muted">{t("emptyBody")}</p>
        </div>
      )}
      {read === "ready" &&
        rows.map((d) => (
          <article
            key={d.id}
            data-deposit-state={d.state}
            className="flex flex-wrap items-start gap-3 border-b border-subtle py-3 last:border-0"
          >
            <span
              className="mt-1 size-3.5 shrink-0 rounded-full bg-subtle"
              style={{ background: SWATCH[d.color] }}
              aria-hidden
            />
            <div className="min-w-0 flex-1 basis-40 break-words">
              <h3 className="text-sm font-bold text-ink">
                {d.code} · {d.maskedEmail}
              </h3>
              <p className="text-xs text-muted">
                {d.colorName} · {date(d.createdAt)} · {d.gateway}
              </p>
              <p className="mt-1 text-sm text-muted">
                {t(`explanation.${d.state}`)}
              </p>
              {d.refund && (
                <dl className="mt-2 text-xs text-muted">
                  {d.refund.refundId && (
                    <div>
                      <dt className="inline font-bold">{t("reference")}: </dt>
                      <dd className="inline break-all">{d.refund.refundId}</dd>
                    </div>
                  )}
                  <div>
                    <dt className="inline font-bold">{t("attempt")}: </dt>
                    <dd className="inline">{d.refund.attempt}</dd>
                  </div>
                  {d.refund.requestedAt && (
                    <div>
                      <dt className="inline font-bold">{t("requestedAt")}: </dt>
                      <dd className="inline">{date(d.refund.requestedAt)}</dd>
                    </div>
                  )}
                  {d.refund.confirmedAt && (
                    <div>
                      <dt className="inline font-bold">{t("confirmedAt")}: </dt>
                      <dd className="inline">{date(d.refund.confirmedAt)}</dd>
                    </div>
                  )}
                </dl>
              )}
            </div>
            <span className="font-heading text-[15px] font-bold text-ink">
              {money(d)}
            </span>
            <span
              className={cn(
                "rounded-pill px-2.5 py-1 text-xs font-bold",
                STATUS_TONE[d.state],
              )}
            >
              {t(`status.${d.state}`)}
            </span>
            {d.refundable && (
              <Button
                variant="ghost"
                size="sm"
                disabled={busy || refreshing}
                onClick={() => {
                  setMessage(null);
                  setConfirming(d);
                }}
              >
                {t("refund")}
              </Button>
            )}
          </article>
        ))}
      <Modal
        className={styles.controls}
        open={confirming !== null}
        onClose={() => {
          if (!inFlight.current) setConfirming(null);
        }}
        title={t("confirmTitle")}
        description={
          confirming
            ? t("confirmBody", {
                amount: money(confirming),
                code: confirming.code,
              })
            : undefined
        }
        footer={
          <div className="flex flex-wrap justify-end gap-2">
            <Button
              variant="ghost"
              size="sm"
              disabled={busy}
              onClick={() => setConfirming(null)}
            >
              {t("confirmCancel")}
            </Button>
            <Button
              variant="primary"
              size="sm"
              disabled={busy || !canRetry}
              onClick={refund}
            >
              {busy ? t("working") : t("confirmYes")}
            </Button>
          </div>
        }
      >
        {message && (
          <p role="status" className="text-sm text-muted">
            {message}
          </p>
        )}
        {read === "unavailable" && (
          <p role="alert" className="text-sm text-muted">
            {t("unavailable")}
          </p>
        )}
        {read === "denied" && (
          <p role="alert" className="text-sm text-muted">
            {t("denied")}
          </p>
        )}
        {current && (
          <p className="text-sm text-muted">
            {t(`status.${current.state}`)} · {t(`explanation.${current.state}`)}
          </p>
        )}
        {!busy && !canRetry && refreshButton}
      </Modal>
    </section>
  );
}
