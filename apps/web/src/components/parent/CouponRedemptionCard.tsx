"use client";

import * as React from "react";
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

const INVALID_MESSAGES: Record<string, string> = {
  not_found: "That code doesn't match any active coupon. Check the spelling and try again.",
  inactive: "This code has been deactivated. Contact the organization that gave it to you.",
  expired: "This code has expired.",
  exhausted: "This code has already been fully used.",
  not_active_yet: "This code isn't active yet — check the start date on your invitation.",
  too_many_requests: "Too many attempts. Please wait a minute and try again.",
  missing_code: "Enter a code first.",
};

const REDEEM_MESSAGES: Record<string, string> = {
  coupon_not_assigned_to_user:
    "This code is reserved for a different account. Sign in with the email address the code was sent to.",
  tenant_mismatch: "This code can't be redeemed for this account.",
  per_user_limit_reached: "You've already redeemed this code the maximum number of times.",
  customer_restricted:
    "This code is reserved for a different account. Sign in with the email address the code was sent to.",
  exhausted: "This code was just fully used. Contact the organization that gave it to you.",
  expired: "This code has expired.",
  not_active_yet: "This code isn't active yet — check the start date on your invitation.",
  inactive: "This code has been deactivated.",
  too_many_requests: "Too many attempts. Please wait a minute and try again.",
  not_found: "That code doesn't match any active coupon.",
};

function grantSummary(info: api.CouponValidationInfo): string {
  if (info.couponType === "DISCOUNT") return `${info.discountPct ?? 0}% off your subscription at checkout`;
  const days = info.grantsDurationDays ? `${info.grantsDurationDays} days of access` : "platform access";
  if (info.couponType === "PROVISIONING") {
    const seats = info.grantsSeatLimit != null ? `, up to ${info.grantsSeatLimit} learner seats` : "";
    return `Full platform pilot access — ${days}${seats}`;
  }
  return `Subscription grant — ${days}`;
}

export function CouponRedemptionCard({ tenantId }: { tenantId: string }) {
  const [code, setCode] = React.useState("");
  const [phase, setPhase] = React.useState<Phase>({ step: "idle" });

  async function applyCode() {
    const trimmed = code.trim();
    if (!trimmed) {
      setPhase({ step: "invalid", reason: INVALID_MESSAGES.missing_code });
      return;
    }
    setPhase({ step: "validating" });
    const res = await api.validateCoupon(trimmed);
    if (res.status !== "success" || !res.data) {
      const details = res.status === "error" ? (res.error?.details as Record<string, unknown> | undefined) : undefined;
      const reasonKey = typeof details?.reason === "string" ? details.reason : undefined;
      setPhase({
        step: "invalid",
        reason:
          (reasonKey && INVALID_MESSAGES[reasonKey]) ??
          (res.status === "error" ? res.error?.message : undefined) ??
          "We couldn't check that code right now. Please try again.",
      });
      return;
    }
    if (!res.data.valid) {
      setPhase({
        step: "invalid",
        reason: INVALID_MESSAGES[res.data.reason ?? ""] ?? "This code can't be used right now.",
      });
      return;
    }
    setPhase({ step: "valid", info: res.data });
  }

  async function redeem(info: api.CouponValidationInfo) {
    setPhase({ step: "redeeming", info });
    const res = await api.redeemCoupon(tenantId, code.trim());
    if (res.status === "success" && res.data?.ok) {
      setPhase({ step: "redeemed", result: res.data });
      return;
    }
    const details = res.status === "error" ? (res.error?.details as Record<string, unknown> | undefined) : undefined;
    const key =
      (typeof details?.reason === "string" && details.reason) ||
      (typeof details?.error === "string" && details.error) ||
      "";
    setPhase({
      step: "redeem_failed",
      info,
      message:
        REDEEM_MESSAGES[key] ??
        (res.status === "error" ? res.error?.message : undefined) ??
        "The code couldn't be redeemed. Please try again or contact support.",
    });
  }

  if (phase.step === "redeemed") {
    const r = phase.result;
    const until = r.expiresAt ? new Date(r.expiresAt).toLocaleDateString() : null;
    return (
      <Card padding="lg">
        <div className="mb-1 font-heading text-base font-bold text-ink">
          {r.couponType === "DISCOUNT" ? "Discount reserved" : "Pilot access active"}
        </div>
        <p className="text-sm text-muted" role="status">
          {r.couponType === "DISCOUNT"
            ? `Your ${r.discountPct ?? 0}% discount is ${r.alreadyReserved ? "already " : ""}reserved${
                r.reservationExpiresAt ? ` until ${new Date(r.reservationExpiresAt).toLocaleString()}` : ""
              }. It's applied to your price at checkout and only counts once your payment is confirmed — nothing has been charged yet.`
            : r.alreadyRedeemed
              ? "This code was already redeemed for your account — your access is unchanged."
              : `Your access is now active${until ? ` until ${until}` : ""}.${
                  r.grantsSeatLimit != null ? ` Includes up to ${r.grantsSeatLimit} learner seats.` : ""
                } You can add learners and start learning right away.`}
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
      <div className="mb-1 font-heading text-base font-bold text-ink">Have a pilot or promo code?</div>
      <p className="mb-3 text-sm text-muted">
        Pilot codes from your school, district, or program unlock full platform access. Promo codes
        apply a discount at checkout.
      </p>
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
          aria-label="Coupon or pilot code"
          className="min-w-[220px] flex-1 rounded-xl border border-default bg-card px-3.5 py-2.5 font-mono text-sm text-ink outline-none focus:border-primary"
        />
        {validInfo ? (
          <Button onClick={() => redeem(validInfo)} disabled={busy}>
            {phase.step === "redeeming" ? "Redeeming…" : "Redeem code"}
          </Button>
        ) : (
          <Button onClick={applyCode} disabled={busy} variant="secondary">
            {phase.step === "validating" ? "Checking…" : "Apply"}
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
          <span className="font-bold text-ink">Code accepted. </span>
          {grantSummary(validInfo)}
          {validInfo.expiresAt
            ? ` · valid until ${new Date(validInfo.expiresAt).toLocaleDateString()}`
            : ""}
          {validInfo.emailBound
            ? " · reserved for a specific email address — redeem with the account it was sent to"
            : ""}
          {validInfo.description ? ` · ${validInfo.description}` : ""}
        </div>
      )}
    </Card>
  );
}
