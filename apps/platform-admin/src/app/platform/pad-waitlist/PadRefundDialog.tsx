"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { Badge, Button } from "@/components/primitives";
import { Drawer } from "@/components/ui/Drawer";
import { reconcilePadDeposit, refundPadDeposit } from "@/lib/platform-api";
import {
  padRefundConfirmed,
  readPadReservation,
} from "@/lib/platform-api/pad-waitlist";
import type {
  PadWaitlistRow,
  PadWaitlistRowState,
} from "@/lib/platform-api/types";

export function PadStatusChip({ state }: { state: PadWaitlistRowState }) {
  const t = useTranslations("platformB.padWaitlist");
  const tone =
    state === "held" || state === "refunded"
      ? "ok"
      : ["refund_failed", "refund_unverified", "unknown"].includes(state)
        ? "danger"
        : ["payment_pending", "refund_pending", "refund_reconciling"].includes(
              state,
            )
          ? "warn"
          : "neutral";
  return <Badge tone={tone}>{t(`status.${state}`)}</Badge>;
}

export function PadRefundFacts({ row }: { row: PadWaitlistRow }) {
  const t = useTranslations("platformB.padWaitlist");
  const locale = useLocale();
  const date = (value: string) =>
    Number.isNaN(Date.parse(value))
      ? "—"
      : new Intl.DateTimeFormat(locale, {
          dateStyle: "medium",
          timeStyle: "short",
        }).format(new Date(value));
  const refund = row.refund;
  const via = refund?.requestedVia;
  return (
    <div className="min-w-0 break-words text-sm text-slate-600">
      <p className="my-2">{t(`explanation.${row.status}`)}</p>
      <dl className="space-y-1">
        <div>
          <dt className="inline font-semibold">{t("reference")}: </dt>
          <dd className="inline break-all">{row.reservationId ?? row.id}</dd>
        </div>
        {refund && (
          <>
            <div>
              <dt className="inline font-semibold">{t("attempt")}: </dt>
              <dd className="inline">{refund.attempt}</dd>
            </div>
            <div>
              <dt className="inline font-semibold">{t("requestedVia")}: </dt>
              <dd className="inline">
                {t(
                  `via.${via === "parent" || via === "operator" || via === "legacy" ? via : "unknown"}`,
                )}
              </dd>
            </div>
            {refund.failureReason && (
              <div>
                <dt className="inline font-semibold">{t("failureReason")}: </dt>
                <dd className="inline break-all">
                  {refund.failureReason.slice(0, 500)}
                </dd>
              </div>
            )}
            {refund.requestedAt && (
              <div>
                <dt className="inline font-semibold">{t("requestedAt")}: </dt>
                <dd className="inline">{date(refund.requestedAt)}</dd>
              </div>
            )}
            {refund.confirmedAt && (
              <div>
                <dt className="inline font-semibold">{t("confirmedAt")}: </dt>
                <dd className="inline">{date(refund.confirmedAt)}</dd>
              </div>
            )}
          </>
        )}
      </dl>
    </div>
  );
}

type PadRefundDialogProps = {
  reservationId: string;
  operatorId: string;
  canManage: boolean;
  onChange: () => void;
  onClose: () => void;
};

export function PadRefundDialog(props: PadRefundDialogProps) {
  return (
    <RefundOperation
      key={JSON.stringify([
        props.operatorId,
        props.reservationId,
        props.canManage,
      ])}
      {...props}
    />
  );
}

function RefundOperation({
  reservationId,
  operatorId,
  canManage,
  onChange,
  onClose,
}: PadRefundDialogProps) {
  const t = useTranslations("platformB.padWaitlist");
  const [row, setRow] = useState<PadWaitlistRow | null>(null);
  const [reason, setReason] = useState("");
  const [message, setMessage] = useState<string | null>(null);
  const [read, setRead] = useState<
    "loading" | "ready" | "unavailable" | "denied"
  >("loading");
  const [busy, setBusy] = useState(false);
  const [denied, setDenied] = useState(false);
  const mounted = useRef(false);
  const inFlight = useRef(false);
  const generation = useRef(0);
  const draftKey = `aivo.pad-refund:${JSON.stringify([operatorId, reservationId])}`;

  const reload = useCallback(async () => {
    const request = ++generation.current;
    setRead("loading");
    try {
      const next = await readPadReservation(reservationId);
      if (!mounted.current || request !== generation.current) return;
      setRow(next);
      setRead("ready");
      return next;
    } catch (error) {
      if (!mounted.current || request !== generation.current) return;
      setRow(null);
      setRead(
        error instanceof Error && /^HTTP_40[134]$/.test(error.message)
          ? "denied"
          : "unavailable",
      );
    }
  }, [reservationId]);

  useEffect(() => {
    const requests = generation;
    mounted.current = true;
    try {
      setReason(sessionStorage.getItem(draftKey) ?? "");
    } catch {
      /* Storage may be disabled. */
    }
    void reload();
    return () => {
      mounted.current = false;
      ++requests.current;
    };
  }, [reload, draftKey]);

  const allowed =
    canManage && !denied && row?.live === true && read === "ready";
  const refundable = allowed && row.refundable;
  const checking =
    allowed &&
    (row.status === "refund_pending" || row.status === "refund_reconciling");
  const validReason = reason.trim().length >= 3 && reason.trim().length <= 500;

  async function submit() {
    if (
      inFlight.current ||
      !row ||
      (!refundable && !checking) ||
      (refundable && !validReason)
    )
      return;
    const current = row;
    inFlight.current = true;
    setBusy(true);
    setMessage(t("reconciling"));
    let refused = false;
    try {
      const result = checking
        ? await reconcilePadDeposit(reservationId, reason)
        : await refundPadDeposit(reservationId, reason);
      if (!mounted.current) return;
      if (
        result.status === "success" &&
        padRefundConfirmed(result.data.receipt, current) &&
        result.data.status === "refunded"
      ) {
        setMessage(t("refunded"));
        try {
          sessionStorage.removeItem(draftKey);
        } catch {
          /* Storage may be disabled. */
        }
      } else if (
        result.status === "success" &&
        result.data.receipt?.reservationId === reservationId &&
        ["refund_pending", "refund_reconciling"].includes(
          result.data.receipt.state,
        )
      ) {
        setMessage(t("pendingConfirmation"));
      } else if (result.status === "error") {
        refused = result.httpStatus === 502;
        if (result.httpStatus === 401 || result.httpStatus === 403) {
          setDenied(true);
          setMessage(t("denied"));
        } else
          setMessage(
            t(
              result.code === "payment_reference_missing"
                ? "paymentMissing"
                : result.httpStatus === 409
                  ? "conflict"
                  : "reconciling",
            ),
          );
      }
    } catch {
      if (!mounted.current) return;
      setMessage(t("reconciling"));
    } finally {
      if (mounted.current) {
        const latest = await reload();
        if (mounted.current) {
          if (refused && latest?.status === "refund_failed")
            setMessage(t("providerRefused"));
          onChange();
          inFlight.current = false;
          setBusy(false);
        }
      }
    }
  }

  return (
    <Drawer
      open
      label={t("detailTitle")}
      onClose={() => {
        if (!inFlight.current) onClose();
      }}
    >
      <div className="space-y-4 p-6" aria-busy={busy || read === "loading"}>
        <h2 className="font-heading text-xl font-semibold text-ink">
          {t("detailTitle")}
        </h2>
        <p className="break-all text-sm text-slate-600">
          {row?.maskedEmail ?? reservationId}
        </p>
        {read === "loading" && <p role="status">{t("loading")}</p>}
        {(read === "denied" || read === "unavailable") && (
          <p role="alert">{t(read)}</p>
        )}
        {row && (
          <>
            <PadStatusChip state={row.status} />
            <PadRefundFacts row={row} />
          </>
        )}
        <p className="text-sm text-slate-600">{t("confirmBody")}</p>
        {canManage && (
          <label className="block text-sm font-semibold text-slate-600">
            {t("reason")}
            <textarea
              value={reason}
              rows={3}
              maxLength={500}
              disabled={busy || (!refundable && read === "ready")}
              onChange={(event) => {
                const next = event.target.value;
                setReason(next);
                try {
                  sessionStorage.setItem(draftKey, next);
                } catch {
                  /* Storage may be disabled. */
                }
              }}
              className="mt-2 w-full rounded-xl border border-plane-200 p-3 focus-visible:outline focus-visible:outline-2 focus-visible:outline-action"
            />
          </label>
        )}
        {message && (
          <p
            role="status"
            className="rounded-xl border border-plane-200 p-3 text-sm"
          >
            {message}
          </p>
        )}
        <div className="flex flex-wrap gap-2">
          <Button variant="ghost" disabled={busy} onClick={onClose}>
            {t("close")}
          </Button>
          <Button
            variant="secondary"
            disabled={busy || read === "loading"}
            onClick={() => void reload()}
          >
            {t("refresh")}
          </Button>
          {(refundable || checking) && (
            <Button
              variant={refundable ? "danger" : "primary"}
              disabled={busy || (refundable && !validReason)}
              onClick={submit}
            >
              {busy ? t("working") : checking ? t("checkStatus") : t("refund")}
            </Button>
          )}
        </div>
      </div>
    </Drawer>
  );
}
