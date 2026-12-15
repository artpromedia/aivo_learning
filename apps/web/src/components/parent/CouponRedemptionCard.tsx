"use client";

import * as React from "react";
import { useLocale, useTranslations } from "next-intl";
import * as api from "@/lib/api";
import { Card } from "@/components/primitives/Card";
import { Button } from "@/components/primitives/Button";

/**
 * Parent-facing coupon / pilot-code entry (billing surface).
 *
 * Two-step flow against billing-svc's coupon engine:
 *   1. Apply → public validate. Invalid codes come back HTTP 200 with a
 *      machine reason (not_found / expired / exhausted / not_active_yet /
 *      inactive) that we translate into a precise, human message — never a
 *      generic error card.
 *   2. Redeem → authenticated, tenant-scoped redemption. PROVISIONING codes
 *      grant the full pilot entitlement (tier + seats + duration) and
 *      SUBSCRIPTION codes grant direct subscription time — both take effect
 *      immediately (the durable entitlement is created server-side in the
 *      same transaction as the redemption claim). DISCOUNT codes are only
 *      RESERVED: the price changes when checkout carries the discount, and it
 *      counts as used once the payment provider confirms the paid session. Structured failures (email-bound codes,
 *      per-user caps, races on the last slot) each get their own message.
 *
 * No fake success: every state shown here mirrors a server response.
 */

type Phase =
  | { step: "idle" }
  | { step: "validating" }
  | { step: "invalid"; reason: string }
  | { step: "valid"; info: api.CouponValidationInfo }
  | { step: "redeeming"; info: api.CouponValidationInfo }
  | { step: "redeem_failed"; info: api.CouponValidationInfo; message: string }
  | { step: "redeemed"; result: api.CouponRedemptionInfo };

const INVALID_REASONS = new Set([
  "not_found",
  "inactive",
  "expired",
  "exhausted",
  "not_active_yet",
  "too_many_requests",
  "missing_code",
]);

const REDEEM_REASON_KEYS: Record<string, string> = {
  coupon_not_assigned_to_user: "coupon_not_assigned_to_user",
  customer_restricted: "coupon_not_assigned_to_user",
  tenant_mismatch: "tenant_mismatch",
  per_user_limit_reached: "per_user_limit_reached",
  exhausted: "exhausted",
  expired: "expired",
  not_active_yet: "not_active_yet",
  inactive: "inactive",
  too_many_requests: "too_many_requests",
  not_found: "not_found",
};

type CouponTranslate = (key: string, values?: Record<string, string | number>) => string;

export function invalidMessage(reason: string | null | undefined, t: CouponTranslate): string | null {
  return reason && INVALID_REASONS.has(reason) ? t(`invalid.${reason}`) : null;
}

export function redeemErrorMessage(reason: string, t: CouponTranslate): string | null {
  const key = REDEEM_REASON_KEYS[reason];
  return key ? t(`redeemError.${key}`) : null;
}

export function grantSummary(info: api.CouponValidationInfo, t: CouponTranslate): string {
  if (info.couponType === "DISCOUNT") return t("grant.discount", { pct: info.discountPct ?? 0 });
  const access = info.grantsDurationDays
    ? t("grant.days", { days: info.grantsDurationDays })
    : t("grant.platform");
  if (info.couponType === "PROVISIONING") {
    return info.grantsSeatLimit != null
      ? t("grant.pilotSeats", { access, seats: info.grantsSeatLimit })
      : t("grant.pilot", { access });
  }
  return t("grant.subscription", { access });
}

export function CouponRedemptionCard({
  tenantId,
  onDiscountReserved,
}: {
  tenantId: string;
  onDiscountReserved?: (code: string, result: api.CouponRedemptionInfo) => void;
}) {
  const t = useTranslations("billing.coupon");
  const locale = useLocale();
  const [code, setCode] = React.useState("");
  const [phase, setPhase] = React.useState<Phase>({ step: "idle" });
  const fmtDate = (iso: string) => new Date(iso).toLocaleDateString(locale);

  async function applyCode() {
    const trimmed = code.trim();
    if (!trimmed) {
      setPhase({ step: "invalid", reason: t("invalid.missing_code") });
      return;
    }
    setPhase({ step: "validating" });
    const res = await api.validateCoupon(trimmed);
    if (res.status !== "success" || !res.data) {
      const details = res.status === "error" ? (res.error?.details as Record<string, unknown> | undefined) : undefined;
      const reasonKey = typeof details?.reason === "string" ? details.reason : undefined;
      setPhase({ step: "invalid", reason: invalidMessage(reasonKey, t) ?? t("checkFailed") });
      return;
    }
    if (!res.data.valid) {
      setPhase({ step: "invalid", reason: invalidMessage(res.data.reason, t) ?? t("invalidFallback") });
      return;
    }
    setPhase({ step: "valid", info: res.data });
  }

  async function redeem(info: api.CouponValidationInfo) {
    setPhase({ step: "redeeming", info });
    const res = await api.redeemCoupon(tenantId, code.trim());
    if (res.status === "success" && res.data?.ok) {
      setPhase({ step: "redeemed", result: res.data });
      if (res.data.couponType === "DISCOUNT") {
        // billing-svc answers a reservation without the code, so the typed code is the one reserved.
        onDiscountReserved?.(code.trim(), res.data);
      }
      return;
    }
    const details = res.status === "error" ? (res.error?.details as Record<string, unknown> | undefined) : undefined;
    const key =
      (typeof details?.reason === "string" && details.reason) ||
      (typeof details?.error === "string" && details.error) ||
      "";
    setPhase({ step: "redeem_failed", info, message: redeemErrorMessage(key, t) ?? t("redeemFallback") });
  }

  if (phase.step === "redeemed") {
    const r = phase.result;
    let message: string;
    if (r.couponType === "DISCOUNT") {
      const pct = r.discountPct ?? 0;
      message = [
        r.alreadyReserved ? t("redeemed.discountAlreadyReserved", { pct }) : t("redeemed.discountReserved", { pct }),
        r.reservationExpiresAt
          ? t("redeemed.reservedUntil", { date: new Date(r.reservationExpiresAt).toLocaleString(locale) })
          : null,
        t("redeemed.discountNote"),
      ]
        .filter(Boolean)
        .join(" ");
    } else if (r.alreadyRedeemed) {
      message = t("redeemed.alreadyRedeemed");
    } else {
      message = [
        r.expiresAt ? t("redeemed.accessActiveUntil", { date: fmtDate(r.expiresAt) }) : t("redeemed.accessActive"),
        r.grantsSeatLimit != null ? t("redeemed.seats", { seats: r.grantsSeatLimit }) : null,
        t("redeemed.startNow"),
      ]
        .filter(Boolean)
        .join(" ");
    }
    return (
      <Card padding="lg">
        <div className="mb-1 font-heading text-base font-bold text-ink">
          {r.couponType === "DISCOUNT" ? t("redeemed.discountTitle") : t("redeemed.pilotTitle")}
        </div>
        <p className="text-sm text-muted" role="status">
          {message}
        </p>
      </Card>
    );
  }

  const busy = phase.step === "validating" || phase.step === "redeeming";
  const validInfo =
    phase.step === "valid" || phase.step === "redeeming" || phase.step === "redeem_failed"
      ? phase.info
      : null;

  return (
    <Card padding="lg">
      <div className="mb-1 font-heading text-base font-bold text-ink">{t("title")}</div>
      <p className="mb-3 text-sm text-muted">{t("intro")}</p>
      <div className="flex flex-wrap gap-2">
        <input
          value={code}
          onChange={(e) => {
            setCode(e.target.value.toUpperCase());
            if (phase.step !== "idle") setPhase({ step: "idle" });
          }}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !busy) void applyCode();
          }}
          placeholder="PILOT-XXXXXXXXXX"
          aria-label={t("inputLabel")}
          className="min-w-[220px] flex-1 rounded-xl border border-default bg-card px-3.5 py-2.5 font-mono text-sm text-ink outline-none focus:border-action"
        />
        {validInfo ? (
          <Button onClick={() => redeem(validInfo)} disabled={busy}>
            {phase.step === "redeeming" ? t("redeeming") : t("redeem")}
          </Button>
        ) : (
          <Button onClick={applyCode} disabled={busy} variant="secondary">
            {phase.step === "validating" ? t("checking") : t("apply")}
          </Button>
        )}
      </div>
      {phase.step === "invalid" && (
        <p role="alert" className="mt-3 text-sm font-semibold text-error">
          {phase.reason}
        </p>
      )}
      {phase.step === "redeem_failed" && (
        <p role="alert" className="mt-3 text-sm font-semibold text-error">
          {phase.message}
        </p>
      )}
      {validInfo && phase.step !== "redeem_failed" && (
        <div className="mt-3 rounded-xl bg-surface px-3.5 py-2.5 text-sm text-muted-strong" role="status">
          <span className="font-bold text-ink">{t("accepted")} </span>
          {[
            grantSummary(validInfo, t),
            validInfo.expiresAt ? t("validUntil", { date: fmtDate(validInfo.expiresAt) }) : null,
            validInfo.emailBound ? t("emailBound") : null,
            validInfo.description || null,
          ]
            .filter(Boolean)
            .join(" · ")}
        </div>
      )}
    </Card>
  );
}
