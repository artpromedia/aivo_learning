"use client";

/**
 * FocusEntitlementCard — the Focus Center entitlement card (design board 1b,
 * doc 02). Renders the learner's entitlement DISPLAY state (derived from the
 * server resolution via lib/focus/entitlement — all 20 states covered),
 * origin-routed manage links, the web purchase CTA, and the checkout return
 * states.
 *
 * Truth rules baked in:
 *  - the price is the server's canonical catalog string (getAddOnDisplayPrice)
 *    — never typed here;
 *  - the purchase CTA hides whenever Focus is granted via ANY origin
 *    ("managed on <origin>" renders instead);
 *  - Aivo-Pad-included NEVER shows Restore Purchase or any charge;
 *  - after checkout the card RE-READS the server entitlement and says
 *    "confirming your purchase…" until the projection reports active —
 *    the redirect itself never claims activation;
 *  - grace/retry say "Focus stays on" — a billing hiccup never reads as a
 *    punishment.
 */
import * as React from "react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { useErrorText } from "@/lib/errors/useErrorText";
import { BadgeCheck, CreditCard, ExternalLink, Info, RefreshCw, Sparkles, TabletSmartphone } from "lucide-react";
import * as api from "@/lib/api";
import { useResult } from "@/lib/api/useResult";
import type { FocusEntitlementWire } from "@/lib/api/wire/billing";
import { capabilityLabelKey } from "@aivo/focus-contract";
import { Card } from "@/components/primitives/Card";
import { Button } from "@/components/primitives/Button";
import { Loading } from "@/components/states/Loading";
import { ErrorState } from "@/components/states/ErrorState";
import { cn } from "@/lib/cn";
import { formatDate } from "@/lib/time";
import { deriveFocusDisplayState, canOfferWebPurchase } from "@/lib/focus/entitlement";
import { useFocusRollout } from "./FocusRolloutContext";

const CONFIRM_POLL_MS = 3_000;
const CONFIRM_POLL_MAX = 10;

const STATE_TONE: Record<string, string> = {
  active: "bg-emerald-50 text-emerald-700",
  included_on_aivo_pad: "bg-emerald-50 text-emerald-700",
  purchased_web: "bg-emerald-50 text-emerald-700",
  purchased_apple: "bg-emerald-50 text-emerald-700",
  purchased_google: "bg-emerald-50 text-emerald-700",
  grace_period: "bg-amber-50 text-[#92400E]",
  billing_retry: "bg-amber-50 text-[#92400E]",
  play_account_hold: "bg-amber-50 text-[#92400E]",
  canceling_at_period_end: "bg-amber-50 text-[#92400E]",
  pending_purchase: "bg-sky-50 text-sky-700",
  restoring: "bg-sky-50 text-sky-700",
  reconciliation_delayed: "bg-sky-50 text-sky-700",
  managed_by_another_origin: "bg-sky-50 text-sky-700",
};

export function FocusEntitlementCard({
  learnerId,
  tenantId,
  learnerName,
  checkoutReturn,
  hasPadDevice,
}: {
  learnerId: string;
  tenantId: string;
  learnerName: string;
  /** From /parent/focus?purchase=success|canceled (the checkout route's params). */
  checkoutReturn?: "success" | "canceled" | null;
  /** A linked verified Aivo Pad exists (device-scoped inclusion note). */
  hasPadDevice?: boolean;
}) {
  const t = useTranslations("parent.focus.entitlement");
  const tFocus = useTranslations("parent.focus");
  const tPolicy = useTranslations("parent.focus.policy");
  const tGlobal = useTranslations();
  const errorText = useErrorText();
  const tc = useTranslations("common");
  const rollout = useFocusRollout();
  const ent = useResult(() => api.getFocusEntitlement(learnerId), [learnerId]);

  // Checkout return: poll the SERVER entitlement until the projection lands.
  const [confirming, setConfirming] = React.useState(checkoutReturn === "success");
  const [confirmTimedOut, setConfirmTimedOut] = React.useState(false);
  const [consent, setConsent] = React.useState(false);
  const [busy, setBusy] = React.useState(false);
  const [purchaseError, setPurchaseError] = React.useState<string | null>(null);
  const attempts = React.useRef(0);
  const granted = ent.status === "success" && !!ent.data?.resolution.granted;

  React.useEffect(() => {
    if (!confirming || granted) {
      if (granted) setConfirming(false);
      return;
    }
    if (attempts.current >= CONFIRM_POLL_MAX) {
      setConfirming(false);
      setConfirmTimedOut(true);
      return;
    }
    const id = setTimeout(() => {
      attempts.current += 1;
      ent.reload();
    }, CONFIRM_POLL_MS);
    return () => clearTimeout(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [confirming, granted, ent.status, ent.data]);

  if (ent.status === "loading") return <Loading label={tc("states.loading")} />;
  if (ent.status === "error" || !ent.data) {
    return <ErrorState onRetry={ent.reload} retryLabel={tc("actions.tryAgain")} helpLabel={tc("actions.getHelp")} />;
  }
  const wire: FocusEntitlementWire = ent.data;
  const focusRolloutActive = rollout.focusSessions && rollout.focusSessionV2Protocol;
  // This card doubles as the web purchase surface, so a foreign-origin grant
  // honestly reads "managed on <origin>" (cross-origin guard, board 1b).
  const state = deriveFocusDisplayState(wire, { checkoutPending: confirming, purchaseSurface: true });
  const eligibleForPurchase = !confirming && canOfferWebPurchase(wire);
  const canPurchase = eligibleForPurchase && focusRolloutActive && rollout.checkoutConfigured;
  const managedOrigin = wire.manage.origin;
  const validUntil = wire.resolution.validUntil ? formatDate(new Date(wire.resolution.validUntil).toISOString()) : null;
  const originLabel = managedOrigin ? t(`origin.${managedOrigin}`) : null;
  const padIncluded = state === "included_on_aivo_pad";
  const guardOnlyLabel = tGlobal(capabilityLabelKey("in_app_focus_only"));

  const startCheckout = async () => {
    if (!consent || busy || !canPurchase) return;
    setBusy(true);
    setPurchaseError(null);
    const res = await api.startFocusAddonCheckout(tenantId, { learnerId, termsAccepted: consent });
    if (res.status === "success" && res.data?.checkoutUrl) {
      window.location.assign(res.data.checkoutUrl);
      return; // navigating away — keep the button busy
    }
    setBusy(false);
    setPurchaseError(errorText(res.error, t("purchase.failed")));
  };

  return (
    <Card padding="lg">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <Sparkles className="size-[18px] text-action" aria-hidden />
            <h2 className="font-heading text-lg font-bold text-ink">{t("title")}</h2>
          </div>
          <p className="mt-0.5 text-sm text-muted">{t("subtitle", { learner: learnerName })}</p>
        </div>
        <span
          className={cn(
            "inline-flex items-center gap-1.5 rounded-pill px-3 py-1 text-xs font-extrabold",
            STATE_TONE[state] ?? "bg-surface text-muted-strong",
          )}
        >
          {padIncluded ? <TabletSmartphone className="size-3.5" aria-hidden /> : <BadgeCheck className="size-3.5" aria-hidden />}
          {t(`state.${state}`)}
        </span>
      </div>

      {/* Async entitlement status announcements (checkout confirmation etc.). */}
      <p role="status" aria-live="polite" className="sr-only">
        {confirming ? t("confirming") : t(`state.${state}`)}
      </p>

      <p className="mt-3 text-sm leading-relaxed text-muted">
        {t(`stateBody.${state}`, { learner: learnerName, origin: originLabel ?? "", date: validUntil ?? "" })}
      </p>

      {/* Honest enforcement tier availability for this tenant's active Focus flags. */}
      <div
        data-testid="focus-tier-availability"
        className="mt-3 rounded-xl border border-default bg-surface px-4 py-3 text-xs text-muted"
      >
        {!focusRolloutActive ? (
          <p className="font-bold text-muted-strong">{tFocus("reason.rollout")}</p>
        ) : (
          <>
            <p className="font-semibold text-ink">{tPolicy("reduced.honest")}</p>
            <ul className="mt-2 grid gap-1 sm:grid-cols-2">
              <li data-testid="focus-tier-browser">
                <span className="font-bold text-ink">{guardOnlyLabel}:</span>{" "}
                <span>{t("state.active")}</span>
              </li>
              <li data-testid="focus-tier-ios">
                <span className="font-bold text-ink">iPhone / iPad:</span>{" "}
                <span>
                  {rollout.focusIosShields
                    ? tGlobal(capabilityLabelKey("ios_family_controls"))
                    : guardOnlyLabel}
                </span>
              </li>
              <li data-testid="focus-tier-android">
                <span className="font-bold text-ink">Android:</span>{" "}
                <span>
                  {rollout.focusAndroidPinning
                    ? tGlobal(capabilityLabelKey("android_screen_pinning"))
                    : guardOnlyLabel}
                </span>
              </li>
              <li data-testid="focus-tier-managed-android">
                <span className="font-bold text-ink">{tGlobal(capabilityLabelKey("managed_android_lock_task"))}:</span>{" "}
                <span>
                  {rollout.focusManagedAndroid
                    ? tGlobal(capabilityLabelKey("managed_android_lock_task"))
                    : guardOnlyLabel}
                </span>
              </li>
            </ul>
          </>
        )}
      </div>

      {confirming && (
        <div className="mt-3 flex items-center gap-2 rounded-xl border border-sky-200 bg-sky-50 px-4 py-3 text-sm font-bold text-sky-800">
          <RefreshCw className="size-4 animate-spin" aria-hidden />
          {t("confirming")}
        </div>
      )}
      {confirmTimedOut && !granted && !confirming && (
        <div className="mt-3 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-[#92400E]">
          <p className="font-bold">{t("confirmSlow")}</p>
          <Button variant="ghost" size="sm" className="mt-2 min-h-[44px]" onClick={() => { attempts.current = 0; setConfirmTimedOut(false); setConfirming(true); ent.reload(); }}>
            {t("checkAgain")}
          </Button>
        </div>
      )}
      {checkoutReturn === "canceled" && !granted && (
        <div className="mt-3 flex items-start gap-2 rounded-xl border border-default bg-surface px-4 py-3 text-sm text-muted">
          <Info className="mt-0.5 size-4 shrink-0" aria-hidden />
          {t("checkoutCanceled")}
        </div>
      )}

      {/* Renewal / expiry facts, straight from the resolution window. */}
      {granted && validUntil && (
        <p className="mt-2 text-xs text-muted-faint">
          {wire.cancelAtPeriodEnd ? t("endsOn", { date: validUntil }) : t("renewsOn", { date: validUntil })}
        </p>
      )}

      {/* Manage where it is actually managed (origin routing). Pad inclusion
          and contracts have no self-serve manage surface — copy only. */}
      {granted && wire.manage.manageUrl && managedOrigin === "stripe" && (
        <div className="mt-4 flex flex-wrap items-center gap-2.5">
          <Link
            href={wire.manage.manageUrl}
            className="inline-flex min-h-[44px] items-center gap-2 rounded-md border border-default bg-card px-4 text-sm font-extrabold text-action hover:bg-surface-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-action"
          >
            <CreditCard className="size-4" aria-hidden /> {t("manageWeb")}
          </Link>
          <span className="text-xs text-muted-faint">{t("cancelIndependent")}</span>
        </div>
      )}
      {granted && wire.manage.manageUrl && (managedOrigin === "apple" || managedOrigin === "google") && (
        <div className="mt-4 flex flex-wrap items-center gap-2.5">
          <a
            href={wire.manage.manageUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex min-h-[44px] items-center gap-2 rounded-md border border-default bg-card px-4 text-sm font-extrabold text-action hover:bg-surface-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-action"
          >
            <ExternalLink className="size-4" aria-hidden /> {t("manageStore", { origin: originLabel ?? "" })}
          </a>
          <span className="text-xs text-muted-faint">{t("cancelIndependent")}</span>
        </div>
      )}

      {/* Aivo Pad inclusion note: included, never charged, never "restore". */}
      {(padIncluded || (hasPadDevice && !granted)) && (
        <div className="mt-4 flex items-start gap-2.5 rounded-xl border border-emerald-200 bg-emerald-50/70 px-4 py-3 text-sm text-emerald-900">
          <TabletSmartphone className="mt-0.5 size-4 shrink-0" aria-hidden />
          {t("padIncludedNote")}
        </div>
      )}

      {/* Honest unavailable state when Focus checkout price is unconfigured. */}
      {eligibleForPurchase && !padIncluded && focusRolloutActive && !rollout.checkoutConfigured && (
        <div
          role="status"
          data-testid="focus-checkout-unavailable"
          className="mt-4 flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm font-semibold text-[#92400E]"
        >
          <Info className="mt-0.5 size-4 shrink-0" aria-hidden />
          <span>{t("purchase.failed")}</span>
        </div>
      )}

      {/* Web purchase CTA — only when Focus is enabled, checkout is configured, and NO origin holds a live entitlement. */}
      {canPurchase && !padIncluded && (
        <div className="mt-4 rounded-xl border border-default bg-surface p-4">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <div className="font-heading text-base font-bold text-ink">{t("purchase.title")}</div>
            <div className="text-sm font-bold text-ink">{wire.displayPrice}</div>
          </div>
          <ul className="mt-2 list-disc space-y-1 pl-5 text-xs text-muted">
            <li>{t("purchase.bullet1")}</li>
            <li>{t("purchase.bullet2")}</li>
            <li>{t("purchase.bullet3")}</li>
            <li>{t("purchase.bullet4")}</li>
          </ul>
          <label className="mt-3 flex items-start gap-2.5 text-sm font-semibold text-ink">
            <input
              type="checkbox"
              checked={consent}
              onChange={(e) => setConsent(e.target.checked)}
              className="mt-0.5 size-4 shrink-0 accent-action"
            />
            <span>{t("purchase.consent", { price: wire.displayPrice })}</span>
          </label>
          <div className="mt-3">
            <Button onClick={() => void startCheckout()} disabled={!consent || busy} className="min-h-[44px]">
              {busy ? t("purchase.starting") : t("purchase.cta")}
            </Button>
          </div>
          {purchaseError && (
            <p role="alert" className="mt-3 text-sm font-semibold text-error">
              {purchaseError}
            </p>
          )}
        </div>
      )}

      {/* Active on another rail → say where, never a second charge. */}
      {state === "managed_by_another_origin" && originLabel && (
        <p className="mt-3 text-sm font-bold text-sky-800">{t("managedElsewhere", { origin: originLabel })}</p>
      )}
    </Card>
  );
}
