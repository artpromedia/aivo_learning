import { SponsorVoucher } from "../components/SponsorVoucher";
import { FamilyTrialButton } from "../components/FamilyTrialButton";
import * as React from "react";
import { MobileButton } from "@mobile/components/mobile-foundation";
import { View, StyleSheet, Platform, Linking, AppState, ActivityIndicator } from "react-native";
import { Text } from "../components/ApprovedType";
import { C, FONT } from "@mobile/theme";
import { api } from "@mobile/shared";
import type {
  BillingState, BillingPlan, PlanId, Learner,
  LearnerPlanInfo, LearnerUsageInfo, LearnerSubjectsInfo,
} from "@mobile/shared";
import { useApp, useRouteIntent, useSessionTenantId, useSessionUserId } from "@mobile/AppContext";
import { useData, present } from "@mobile/useData";
import { useLocale, useTranslations } from "@mobile/i18n";
import { useErrorText } from "@mobile/lib/useErrorText";
import { useUnsavedChanges } from "@mobile/components/NavChromeBits";

import { Icon } from "@mobile/icons";
import { getProducts, requestPurchase, restorePurchases, finishTransaction, iapSupported, showManageSubscriptions, type IapProduct } from "@mobile/lib/iap";
import {
  playBillingSupported, getSubscriptionOffers, launchPurchase, queryPurchases,
  launchSubscriptionUpdate, openPlaySubscriptions, defaultOfferFor,
  type PlaySubscriptionProduct, type PlayPurchase, type PlayReplacementMode,
} from "@mobile/lib/googlePlayBilling";
import { getAndroidDistribution, isExternalCheckoutEnabled } from "@mobile/lib/distribution";
import { APPLE_SKU, GOOGLE_SKU, GOOGLE_BASE_PLAN_ID } from "@mobile/lib/storeIdentity";
import { RecoveryCard } from "@mobile/components/RecoveryCard";
import { SubscriptionStatusCard } from "@mobile/components/billing/SubscriptionStatusCard";
import { ProrationExplainer } from "@mobile/components/billing/ProrationExplainer";
import { SubscriptionDisclosure } from "@mobile/components/billing/SubscriptionDisclosure";
import { ParentPressable as Pressable, ParentResultBoundary, ParentResultPanel, StatusPill } from "@mobile/components/mobile-parent";

/**
 * Store-policy gate for external purchase links (Stripe Checkout / Billing
 * Portal opened in the device browser), now distribution-aware (gap G-09):
 *   - iOS: always false — Apple requires the StoreKit "External Purchase
 *     Link" entitlement (com.apple.developer.storekit.external-purchase-link)
 *     before an iOS app may steer users to an outside payment flow
 *     (guideline 3.1.1). Unchanged policy.
 *   - Android: false on the Play-distributed build (Google Play Payments
 *     policy — zero Stripe URLs reachable, AC-14); true only for the
 *     "direct" sideload distribution. The flag comes from
 *     EXPO_PUBLIC_DISTRIBUTION with a policy-safe "play" default.
 *   - web preview: true.
 */
const EXTERNAL_CHECKOUT_ENABLED = isExternalCheckoutEnabled();

/**
 * Parent billing & plans — REAL: current subscription (getBilling), the plan
 * catalog (listPlans), and two honest write paths that mirror the server's
 * actual contract:
 *   • FREE tenant (or no subscription row) → Pro/Premium is a real Stripe
 *     Checkout (startLearnerCheckout → Linking.openURL), confirmed by webhook
 *     and re-read when the app returns to the foreground. billing-svc's
 *     plan-change endpoint 404s for these tenants ("No active subscription to
 *     change. Use POST /api/billing/checkout/session."), so calling changePlan
 *     here would only ever produce a misleading error.
 *   • LIVE Pro⇄Premium subscription → the real plan-change endpoint
 *     (changePlan), plus the Stripe Billing Portal for card/cancel/invoices.
 * Tenant comes from the signed-in user.
 */
/**
 * The day a trial of `days` ends, formatted for the reader's locale.
 *
 * The catalog message is "Trial — ends {date}", so the call site owes it a
 * DATE. It used to pass `{ days }`, which left a literal "{date}" in the
 * checkout box: the argument the message needed was never supplied.
 */
function trialEndsOn(days: number, locale: string): string {
  const end = new Date(Date.now() + days * 24 * 60 * 60 * 1000);
  try {
    return new Intl.DateTimeFormat(locale, { month: "short", day: "numeric" }).format(end);
  } catch {
    return end.toISOString().slice(0, 10);
  }
}

function formatTrialEndsAt(iso: string | null | undefined, locale: string): string | null {
  if (!iso) return null;
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return null;
  try {
    return new Intl.DateTimeFormat(locale, { dateStyle: "long", timeStyle: "short" }).format(date);
  } catch {
    return date.toLocaleString();
  }
}

export function Billing({ tablet }: { tablet?: boolean }) {
  const { setScreen } = useApp();
  const { locale } = useLocale();
  const t = useTranslations("mobile.pages.billing");
  const tf = useTranslations("billing.familyTrial");
  const td = useTranslations("billing.household.downgrade");
  const th = useTranslations("billing.household.cancelModal");
  const foundation = useTranslations("mobileFoundation");
  const tErrors = useTranslations("errors");
  const errorText = useErrorText();
  const tr = useTranslations("mobile.components.recovery");
  // Billing is a tenant-scoped surface: a real tenant and user are REQUIRED.
  // No synthetic `"family"` tenant or empty-string user — an unauthenticated /
  // tenant-less session fails closed via the ErrorBoundary (RS-P1-04).
  const tid = useSessionTenantId();
  const parentId = useSessionUserId();
  const plansR = useData<BillingPlan[]>(() => api.listPlans(), [], []);
  const subR = useData<BillingState | undefined>(() => api.getBilling(tid), [tid], undefined as never);
  // Checkout maps the subscription to a learner (per-learner plan model, same
  // contract web's LearnerPlanManager fulfils), so the free→paid path reads the
  // parent's REAL learner roster — the same read every other parent surface
  // uses. Never a hardcoded id.
  const learnersR = useData<Learner[]>(() => api.listLearnersForParent(parentId), [parentId], []);

  // Deep-link context (web /parent/billing/upgrade?learnerId=…&plan=… parity,
  // ADR 0021): the intent's query preselects the learner whose plan is being
  // managed AND the target plan — the exact context the email/CTA carried.
  const intent = useRouteIntent("billing");
  const intentLearnerId = intent?.query.learnerId ?? intent?.learnerContext ?? null;
  const intentPlan: PlanId | null =
    intent?.query.plan === "pro" || intent?.query.plan === "premium" ? (intent.query.plan as PlanId) : null;

  const [selected, setSelected] = React.useState<PlanId | null>(intentPlan);
  React.useEffect(() => {
    if (intentPlan) {
      setSelected(intentPlan);
    }
  }, [intentPlan, intentLearnerId]);
  const [switching, setSwitching] = React.useState(false);
  const [banner, setBanner] = React.useState<string | null>(null);
  const bannerTimer = React.useRef<ReturnType<typeof setTimeout> | null>(null);
  const flash = (t: string) => {
    setBanner(t);
    if (bannerTimer.current) clearTimeout(bannerTimer.current);
    bannerTimer.current = setTimeout(() => setBanner(null), 2600);
  };
  React.useEffect(() => () => { if (bannerTimer.current) clearTimeout(bannerTimer.current); }, []);

  const plans = plansR.data ?? [];
const activePlan = subR.data?.plan ?? null;
const subscriptionKnown = subR.status === "success";
  const chosen = selected ?? activePlan;
  const planName = (id?: PlanId | null) => plans.find((p) => p.id === id)?.name ?? id ?? "—";

  // Mirrors the web's honest plan actions (SettingsView): a LIVE subscription
  // switches Pro⇄Premium via the real plan-change endpoint, which requires the
  // parent's EXPLICIT price consent (termsAccepted) — the confirm step below.
  // Enterprise moves (and cancelling to Free) stay web/contact-sales flows.
  const [confirming, setConfirming] = React.useState(false);
  const switchable = (id: PlanId | null | undefined): id is "pro" | "premium" =>
    id === "pro" || id === "premium";

  // ---- free → paid: the REAL Stripe Checkout path ----
  // A tenant on Free (or with no subscription at all) has nothing for the
  // plan-change endpoint to act on; the only truthful route to Pro/Premium is
  // POST /api/billing/checkout/session via the shared startLearnerCheckout —
  // exactly what the web upgrade page does.
const needsCheckout = subscriptionKnown && (!activePlan || activePlan === "free");
  // (needsCheckout ⇒ activePlan is free/null, and switchable ⇒ chosen is
  // pro/premium, so a checkout target can never equal the active plan.)
  const checkoutFlow = needsCheckout && switchable(chosen);

  // Consent is REAL state from the checkbox row below — never implied by a
  // button tap and never hardcoded: billing-svc rejects checkout outright
  // without termsAccepted (mirrors the web's per-plan consent checkbox).
  const [termsAgreed, setTermsAgreed] = React.useState(false);
  const [checkoutLearnerId, setCheckoutLearnerId] = React.useState<string | null>(intentLearnerId);
  const [startingCheckout, setStartingCheckout] = React.useState(false);
  // True from the moment the browser hand-off happens until the re-read
  // subscription is no longer free. Entitlements are webhook-confirmed
  // server-side — this screen NEVER claims "paid" on its own.
  const [awaitingPayment, setAwaitingPayment] = React.useState(false);
  const [actionError, setActionError] = React.useState<string | null>(null);
  const [portalBusy, setPortalBusy] = React.useState(false);

  const learners = learnersR.data ?? [];
  // A sole learner auto-selects; multiple learners require an explicit pick.
  const checkoutLearner = checkoutLearnerId ?? (learners.length === 1 ? learners[0].id : null);
  const chosenDef = plans.find((p) => p.id === chosen) ?? null;
  // Consent copy mirrors the web checkbox: catalog price + trial terms straight
  // from the plan catalog (priceLabel / trialDays) — never a re-derived amount.
  // A catalog row missing its priceLabel can't honestly state a price, so it
  // gets the plain consent line rather than feeding undefined into the ICU
  // {price} argument (a render throw in dev, recovery copy in prod).
  const consentPrice =
    chosenDef && typeof chosenDef.priceLabel === "string" && chosenDef.priceLabel.trim().length > 0
      ? chosenDef.priceLabel
      : null;
  const consentCopy =
    chosenDef && consentPrice
      ? typeof chosenDef.trialDays === "number" && chosenDef.trialDays > 0
        ? t("consentTrial", { price: consentPrice, days: chosenDef.trialDays })
        : t("consentNoTrial", { price: consentPrice })
      : t("consentDefault");
  const checkoutReady = termsAgreed && !!checkoutLearner;

  const startCheckout = async (plan: "pro" | "premium") => {
    if (startingCheckout) return;
    // iOS builds render the web-fallback card instead of this CTA; the guard is
    // defense in depth — an un-entitled build must never deep-link Stripe.
    if (!EXTERNAL_CHECKOUT_ENABLED) return;
    if (!termsAgreed) { setActionError(t("agreeTermsFirst")); return; }
    if (!checkoutLearner) {
      setActionError(
        learners.length > 1
          ? t("chooseLearner")
          : t("addLearnerFirst"),
      );
      return;
    }
    setActionError(null);
    setStartingCheckout(true);
    // termsAccepted is the parent's actual checkbox state (see the consent row
    // below), passed through verbatim. Pro subject picks happen on the plan
    // page after activation, so checkout starts with none selected.
    const res = await api.startLearnerCheckout(tid, {
      planId: plan,
      learnerId: checkoutLearner,
      termsAccepted: termsAgreed,
    });
    setStartingCheckout(false);
    if (res.status !== "success" || !res.data?.checkoutUrl) {
      // Fail LOUD with the server's reason; the CTA stays live as the retry.
      setActionError(
        errorText(res.error, t("checkoutUnavailable")),
      );
      return;
    }
    try {
      // Same device-browser hand-off as SSO (sso.ts): Stripe Checkout completes
      // in the browser; the entitlement lands via webhook, never a client claim.
      await Linking.openURL(res.data.checkoutUrl);
      setAwaitingPayment(true);
    } catch {
      setActionError(t("checkoutOpenFailed"));
    }
  };

  // While a checkout is in flight in the device browser, returning to the app
  // re-reads the subscription + catalog so webhook-confirmed state (not a local
  // guess) decides when the paid plan appears.
  React.useEffect(() => {
    if (!awaitingPayment) return;
    const sub = AppState.addEventListener("change", (next) => {
      if (next === "active") { subR.reload(); plansR.reload(); }
    });
    return () => sub.remove();
  }, [awaitingPayment, subR.reload, plansR.reload]);

  // Exit the waiting state the moment the reloaded subscription is no longer
  // free — the ONLY thing that ends the wait is real server-side plan state.
  const livePlan = subR.data?.plan ?? null;
  React.useEffect(() => {
    if (!awaitingPayment || !livePlan || livePlan === "free") return;
    setAwaitingPayment(false);
    setSelected(null);
    setTermsAgreed(false);
    flash(t("planActive", { plan: planName(livePlan) }));
    // flash/planName are recreated per render but only read on this one-shot
    // transition; re-running on their identity would loop the effect.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [awaitingPayment, livePlan]);

  // ---- iOS: the REAL StoreKit in-app purchase rail ----
  // On iOS the plan starts through StoreKit (App Review guideline 3.1.1: no
  // external purchase link without the entitlement). The signed transaction is
  // verified SERVER-SIDE (billing-svc /api/billing/apple/verify) before any
  // entitlement — "purchased" in this UI always means the server confirmed it.
  const isIos = Platform.OS === "ios";
  const iapOk = isIos && iapSupported();
  const [iapProducts, setIapProducts] = React.useState<IapProduct[]>([]);
  const [iapBusy, setIapBusy] = React.useState(false);
  const [restoring, setRestoring] = React.useState(false);
  // Store-rail init failure (StoreKit product load / Play Billing connect) —
  // surfaced as the store-unavailable recovery card (board 1j), retryable.
  const [storeInitFailed, setStoreInitFailed] = React.useState<string | null>(null);
  const [storeGen, setStoreGen] = React.useState(0);

  // Load localized StoreKit prices whenever the iOS store rail is available —
  // store prices are the ONLY prices shown on a store rail (board 1f).
  React.useEffect(() => {
    if (!iapOk) return;
    let alive = true;
    (async () => {
      const res = await getProducts([APPLE_SKU.pro, APPLE_SKU.premium]);
      if (!alive) return;
      if (res.ok) { setIapProducts(res.value); setStoreInitFailed(null); }
      else setStoreInitFailed(res.error);
    })();
    return () => { alive = false; };
  }, [iapOk, storeGen]);

  const applePriceFor = (plan: "pro" | "premium"): string | null =>
    iapProducts.find((p) => p.sku === APPLE_SKU[plan])?.localizedPrice ?? null;

  const purchaseWithStoreKit = async (plan: "pro" | "premium", opts?: { planChange?: boolean }) => {
    if (iapBusy) return;
    // For a live-subscription plan change (design F6) the ProrationExplainer
    // confirm + the App Store's own sheet are the explicit consent; the
    // checkout consent block is not rendered in that flow.
    if (!opts?.planChange) {
      if (!termsAgreed) { setActionError(t("agreeTermsFirst")); return; }
      if (!checkoutLearner) {
        setActionError(
          learners.length > 1
            ? t("chooseLearner")
            : t("addLearnerFirst"),
        );
        return;
      }
    }
    setActionError(null);
    setIapBusy(true);
    const purchase = await requestPurchase(APPLE_SKU[plan]);
    if (!purchase.ok) {
      setIapBusy(false);
      // A user-cancelled purchase is not an error to surface loudly.
      if (purchase.code !== "IAP_CANCELLED") setActionError(purchase.error);
      return;
    }
    // Server verification is authoritative — the entitlement is written only
    // after billing-svc verifies the JWS against Apple's cert chain. On a
    // plan change the existing learner attribution is kept server-side.
    const verify = await api.verifyApplePurchase(tid, plan, purchase.value.signedTransaction, checkoutLearner ?? undefined);
    setIapBusy(false);
    if (verify.status !== "success") {
      // Do NOT finish the transaction on a server rejection — StoreKit will
      // re-surface it so a transient failure can be retried/verified later.
      setActionError(
        errorText(verify.error, t("verifyFailed")),
      );
      return;
    }
    // Server confirmed: acknowledge exactly this native transaction. A failed
    // acknowledgement is surfaced and remains restorable; entitlement is
    // already durable server-side and is re-read below.
    const acknowledgement = await finishTransaction(purchase.value);
    if (!acknowledgement.ok) {
      setActionError(acknowledgement.error);
      subR.reload();
      return;
    }
    setSelected(null);
    setTermsAgreed(false);
    setProrating(false);
    flash(t("planActive", { plan: planName(plan) }));
    subR.reload();
  };

  const restoreWithStoreKit = async () => {
    if (restoring) return;
    setActionError(null);
    setRestoring(true);
    const restored = await restorePurchases();
    if (!restored.ok) {
      setRestoring(false);
      setActionError(restored.error);
      return;
    }
    if (restored.value.length === 0) {
      setRestoring(false);
      flash(t("noPreviousPurchases"));
      return;
    }
    const res = await api.restoreApplePurchases(tid, restored.value.map((p) => p.signedTransaction));
    setRestoring(false);
    if (res.status !== "success") {
      setActionError(
        errorText(res.error, t("restoreFailed")),
      );
      return;
    }
    const verifiedIds = new Set(res.data?.verifiedTransactionIds ?? []);
    const acknowledgements = await Promise.all(
      restored.value
        .filter((purchase) => verifiedIds.has(purchase.transactionId))
        .map((purchase) => finishTransaction(purchase)),
    );
    const acknowledgementFailure = acknowledgements.find((result) => !result.ok);
    if (acknowledgementFailure && !acknowledgementFailure.ok) {
      setActionError(acknowledgementFailure.error);
      subR.reload();
      return;
    }
    if ((res.data?.restored ?? 0) > 0) {
      flash(t("restoreSuccess"));
      subR.reload();
    } else {
      flash(t("nothingToRestore"));
    }
  };

  // ---- Android: the REAL Google Play Billing rail (design F5, gap G-09) ----
  // On the Play-distributed Android build the plan starts through Play
  // Billing. The purchaseToken is verified SERVER-SIDE (billing-svc
  // /api/billing/google/verify) before any entitlement; the server also
  // acknowledges — this client NEVER acknowledges a Play purchase.
  const isAndroid = Platform.OS === "android";
  const playRail = isAndroid && getAndroidDistribution() === "play";
  const playOk = playRail && playBillingSupported();
  const [playProducts, setPlayProducts] = React.useState<PlaySubscriptionProduct[]>([]);
  const [playBusy, setPlayBusy] = React.useState(false);
  const [switchBusy, setSwitchBusy] = React.useState(false);
  // "Confirming with AIVO…" — between store PURCHASED and the server's verify
  // envelope. Over 10s → the verify-delay recovery card (interactions 1f/1g).
  const [verifying, setVerifying] = React.useState(false);
  const [verifyDelayed, setVerifyDelayed] = React.useState(false);
  // A locally observed PENDING purchase (cash/carrier methods) — shown
  // immediately; the server's pendingPurchase projection takes over via RTDN.
  const [localPending, setLocalPending] = React.useState<{ productId: string } | null>(null);
  const [restoreEmpty, setRestoreEmpty] = React.useState(false);
  // Pre-sheet proration interstitial for store-origin plan changes (F6).
  const [prorating, setProrating] = React.useState(false);

  // Load Play offers (store-localized prices + intro offers) while the rail
  // is available — store prices are the ONLY prices shown on a store rail.
  React.useEffect(() => {
    if (!playOk) return;
    let alive = true;
    (async () => {
      const res = await getSubscriptionOffers([GOOGLE_SKU.pro, GOOGLE_SKU.premium]);
      if (!alive) return;
      if (res.ok) { setPlayProducts(res.value); setStoreInitFailed(null); }
      else setStoreInitFailed(res.error);
    })();
    return () => { alive = false; };
  }, [playOk, storeGen]);

  const playProductFor = (plan: "pro" | "premium"): PlaySubscriptionProduct | null =>
    playProducts.find((p) => p.sku === GOOGLE_SKU[plan]) ?? null;
  const playPriceFor = (plan: "pro" | "premium"): string | null =>
    playProductFor(plan)?.localizedPrice || null;
  const playOfferFor = (plan: "pro" | "premium") => {
    const product = playProductFor(plan);
    return product ? defaultOfferFor(product, GOOGLE_BASE_PLAN_ID) : null;
  };

  // Manual re-check shared by the pending / reconciliation / verify-delay
  // cards — 2s debounce (interactions board 1j).
  const lastCheckRef = React.useRef(0);
  const checkAgain = () => {
    const now = Date.now();
    if (now - lastCheckRef.current < 2000) return;
    lastCheckRef.current = now;
    subR.reload();
    plansR.reload();
  };

  /**
   * Server verification for a Play purchase. Success is claimed ONLY from the
   * server's success envelope, then the subscription is re-read — a Play
   * receipt alone never renders "active". On failure the purchaseToken is
   * retained (module-local + at Google) so verification can be retried and
   * the server can reconcile.
   */
  const verifyPlayPurchase = async (
    plan: "pro" | "premium",
    purchase: PlayPurchase,
    termsAccepted: boolean,
  ): Promise<void> => {
    setVerifying(true);
    setVerifyDelayed(false);
    const delayTimer = setTimeout(() => setVerifyDelayed(true), 10_000);
    const verify = await api.verifyGooglePurchase(
      tid, plan, purchase.purchaseToken, purchase.productId,
      checkoutLearner ?? undefined, termsAccepted,
    );
    clearTimeout(delayTimer);
    setVerifying(false);
    setVerifyDelayed(false);
    if (verify.status !== "success" || !verify.data?.verified) {
      // Fail LOUD, token kept — never a locally fabricated entitlement.
      setActionError(
        errorText(verify.error, t("verifyFailedTokenKept")),
      );
      subR.reload();
      return;
    }
    if (verify.data.pending) {
      // Play accepted the order but payment hasn't settled — honest pending
      // card; RTDN + the server's pendingPurchase projection finish it.
      setLocalPending({ productId: purchase.productId });
      subR.reload();
      return;
    }
    setSelected(null);
    setTermsAgreed(false);
    setProrating(false);
    flash(t("planActive", { plan: planName(verify.data.plan ?? plan) }));
    subR.reload();
  };

  const purchaseWithGooglePlay = async (plan: "pro" | "premium") => {
    if (playBusy || verifying) return;
    if (!termsAgreed) { setActionError(t("agreeTermsFirst")); return; }
    if (!checkoutLearner) {
      setActionError(
        learners.length > 1
          ? t("chooseLearner")
          : t("addLearnerFirst"),
      );
      return;
    }
    setActionError(null);
    setRestoreEmpty(false);
    setPlayBusy(true);
    const offer = playOfferFor(plan);
    const purchase = await launchPurchase(GOOGLE_SKU[plan], offer?.offerToken);
    if (!purchase.ok) {
      setPlayBusy(false);
      if (purchase.code === "IAP_PENDING") {
        setLocalPending({ productId: GOOGLE_SKU[plan] });
        subR.reload();
        return;
      }
      // A user-cancelled purchase is a silent return (selection preserved).
      if (purchase.code !== "IAP_CANCELLED") setActionError(purchase.error);
      return;
    }
    await verifyPlayPurchase(plan, purchase.value, termsAgreed);
    setPlayBusy(false);
  };

  // Restore on Android: current Play purchases → server restore → re-read.
  // An EMPTY result is neutral (restore-empty card), never an error (AC-23).
  const restoreWithGooglePlay = async () => {
    if (restoring) return;
    setActionError(null);
    setRestoreEmpty(false);
    setRestoring(true);
    const owned = await queryPurchases();
    if (!owned.ok) {
      setRestoring(false);
      setActionError(owned.error);
      return;
    }
    if (owned.value.length === 0) {
      setRestoring(false);
      setRestoreEmpty(true);
      return;
    }
    const res = await api.restoreGooglePurchases(
      tid,
      owned.value.map((p) => p.purchaseToken).slice(0, 25),
    );
    setRestoring(false);
    if (res.status !== "success") {
      setActionError(
        errorText(res.error, t("restoreFailed")),
      );
      return;
    }
    if ((res.data?.restored ?? 0) > 0) {
      flash(t("restoreSuccess"));
      subR.reload();
    } else {
      setRestoreEmpty(true);
    }
  };

  /**
   * Play-origin plan change (design F6): subscription update on the SAME
   * rail, proration stated up front by the ProrationExplainer —
   * "charge-prorated-price" for the upgrade, "deferred" for the downgrade.
   * The replacement purchase is verified server-side like any purchase
   * (linkedPurchaseToken is resolved by the server).
   */
  const switchWithGooglePlay = async () => {
    if (switchBusy || verifying || !switchable(chosen) || !switchable(activePlan)) return;
    setSwitchBusy(true);
    setActionError(null);
    // The old purchase token comes from Play itself — server responses only
    // ever carry masked tokens.
    const owned = await queryPurchases();
    const oldPurchase = owned.ok
      ? owned.value.find((p) => p.productId === GOOGLE_SKU[activePlan]) ?? null
      : null;
    if (!oldPurchase) {
      setSwitchBusy(false);
      setActionError(owned.ok ? t("playSwitchNoSub") : owned.error);
      return;
    }
    const offer = playOfferFor(chosen);
    if (!offer) {
      setSwitchBusy(false);
      setActionError(t("playOffersUnavailable"));
      return;
    }
    const mode: PlayReplacementMode =
      chosen === "premium" ? "charge-prorated-price" : "deferred";
    const updated = await launchSubscriptionUpdate({
      sku: GOOGLE_SKU[chosen],
      offerToken: offer.offerToken,
      oldSku: GOOGLE_SKU[activePlan],
      oldPurchaseToken: oldPurchase.purchaseToken,
      mode,
    });
    if (!updated.ok) {
      setSwitchBusy(false);
      if (updated.code === "IAP_PENDING") {
        setLocalPending({ productId: GOOGLE_SKU[chosen] });
        setProrating(false);
        subR.reload();
        return;
      }
      if (updated.code !== "IAP_CANCELLED") setActionError(updated.error);
      return;
    }
    // termsAccepted: the parent confirmed the proration interstitial AND the
    // Play sheet (mirrors the changePlan(tid, chosen, true) confirm step).
    await verifyPlayPurchase(chosen, updated.value, true);
    setSwitchBusy(false);
  };

  // "Manage billing" → the REAL Stripe Billing Portal (update card / cancel /
  // invoices) for tenants with a live subscription. External link, so the same
  // store-policy gate applies as checkout.
  const openPortal = async () => {
    if (portalBusy) return;
    setPortalBusy(true);
    setActionError(null);
    const res = await api.openBillingPortal(tid);
    setPortalBusy(false);
    if (res.status !== "success" || !res.data?.portalUrl) {
      setActionError(
        errorText(res.error, t("portalUnavailable")),
      );
      return;
    }
    try {
      await Linking.openURL(res.data.portalUrl);
    } catch {
      setActionError(t("portalOpenFailed"));
    }
  };

  // Purchase origin (design F6/F7): a subscription may only be changed or
  // managed on the rail it was purchased on. Older backends don't send
  // `origin`; a Stripe-managed row is the honest legacy inference.
  const origin = subR.data?.origin
    ?? (subR.data && subR.data.plan !== "free" && subR.data.stripeManaged ? "stripe" as const : undefined);
  const liveSwitchTarget =
    !needsCheckout && switchable(activePlan) && switchable(chosen) && chosen !== activePlan;
  const googleSwitchFlow = liveSwitchTarget && origin === "google" && playOk;
  const appleSwitchFlow = liveSwitchTarget && origin === "apple" && isIos && iapOk;

  const apply = async () => {
    if (!subscriptionKnown || !chosen || switching || startingCheckout || playBusy || switchBusy || iapBusy || verifying) return;
    if (chosen === activePlan) { flash(t("alreadyOnPlan", { plan: planName(chosen) })); return; }
    if (!switchable(chosen)) {
      flash(t("manageFreeEnterprise"));
      return;
    }
    // FREE (or no-subscription) tenants have nothing to "change": the only
    // honest path to Pro/Premium is a real purchase. On iOS that's StoreKit,
    // on Play-distributed Android it's Google Play Billing (both
    // server-verified); elsewhere it's Stripe Checkout. changePlan is never
    // reached here — billing-svc 404s it, and the parent used to see a
    // misleading "couldn't switch" error.
    if (needsCheckout) {
      if (isIos && iapOk) { await purchaseWithStoreKit(chosen); return; }
      if (playOk) { await purchaseWithGooglePlay(chosen); return; }
      await startCheckout(chosen);
      return;
    }
    // A LIVE subscription changes plans on ITS OWN purchase rail (F6):
    // store-origin subs get the proration interstitial then the store sheet;
    // only a stripe-origin (web-purchased) sub uses the changePlan endpoint —
    // and only where external checkout is allowed at all.
    if (origin === "google") {
      if (playOk) { setProrating(true); return; }
      setActionError(t("googleOriginElsewhere"));
      return;
    }
    if (origin === "apple") {
      if (isIos && iapOk) { setProrating(true); return; }
      setActionError(t("appleOriginElsewhere"));
      return;
    }
    if (!EXTERNAL_CHECKOUT_ENABLED) {
      // Play build + web-purchased sub: name the surface, never a Stripe URL;
      // on iOS keep wording neutral without directing users to an external website.
      setActionError(isIos ? t("manageExistingExternalIos") : t("manageOnWebNamed"));
      return;
    }
    if (!confirming) { setConfirming(true); return; }
    setSwitching(true);
    // termsAccepted: the parent tapped the explicit price-consent confirm step.
    const res = await api.changePlan(tid, chosen, true);
    setSwitching(false);
    setConfirming(false);
    if (res.status === "error") { flash(t("switchFailed")); return; }
    flash(t("switchedToPlan", { plan: planName(chosen) }));
    subR.reload();
  };

  // Manage subscription (design F7, gap G-12): routed by purchase origin —
  // stripe → Billing Portal (only when external checkout is allowed; a Play
  // build names aivolearning.com instead, and iOS stays neutral), apple → the StoreKit
  // manage-subscriptions sheet, google → the Play subscription center.
  const manageSubscription = async () => {
    if (origin === "apple") {
      if (isIos && iapOk) {
        const res = await showManageSubscriptions();
        if (!res.ok) setActionError(res.error);
      } else {
        setActionError(t("appleOriginElsewhere"));
      }
      return;
    }
    if (origin === "google") {
      if (isAndroid) {
        const res = await openPlaySubscriptions(
          switchable(activePlan) ? GOOGLE_SKU[activePlan] : undefined,
        );
        if (!res.ok) setActionError(res.error);
      } else {
        setActionError(t("googleOriginElsewhere"));
      }
      return;
    }
    if (EXTERNAL_CHECKOUT_ENABLED) { await openPortal(); return; }
    setActionError(isIos ? t("manageExistingExternalIos") : t("manageOnWebNamed"));
  };

  // The CTA hides while we wait on payment/verification, and on store-policy
  // builds the checkout CTA only shows when a REAL purchase path exists:
  // external Stripe checkout (direct/web builds), the iOS StoreKit rail, or
  // the Android Play Billing rail. A store build whose rail is unavailable
  // renders the honest web-fallback / store-unavailable card instead — never
  // a dead CTA, never a hidden Stripe URL.
  const iosPurchaseFlow = checkoutFlow && isIos && iapOk;
  const androidPlayFlow = checkoutFlow && playOk;
  const isStorePurchaseRail = iosPurchaseFlow || androidPlayFlow;
  const chosenStorePrice = switchable(chosen)
    ? iosPurchaseFlow || appleSwitchFlow
      ? applePriceFor(chosen)
      : androidPlayFlow || googleSwitchFlow
        ? playPriceFor(chosen)
        : null
    : null;
  const effectiveConsentCopy = isStorePurchaseRail
    ? chosenDef && chosenStorePrice
      ? typeof chosenDef.trialDays === "number" && chosenDef.trialDays > 0
        ? t("consentStoreTrialWithPrice", { price: chosenStorePrice, days: chosenDef.trialDays })
        : t("consentStoreWithPrice", { price: chosenStorePrice })
      : t("consentStoreDefault")
    : consentCopy;
  const prorationOpen = prorating && (googleSwitchFlow || appleSwitchFlow);
  const showCta =
    !awaitingPayment && !verifying && !prorationOpen &&
    (EXTERNAL_CHECKOUT_ENABLED || iosPurchaseFlow || androidPlayFlow || !checkoutFlow);

  // Server-tracked pending purchase (survives restarts — the projection is
  // fed by RTDN). Older than 5 minutes → the reconciliation-delayed card.
  const serverPending = subR.data?.pendingPurchase ?? null;
  const pendingCreatedAt = serverPending?.createdAt ? Date.parse(serverPending.createdAt) : NaN;
  const reconciliationDelayed =
    !!serverPending && Number.isFinite(pendingCreatedAt) && Date.now() - pendingCreatedAt > 5 * 60_000;

  // Once the server tracks the pending purchase (or resolved it into a live
  // plan), the locally observed pending flag has served its purpose.
  React.useEffect(() => {
    if (!localPending) return;
    const st = subR.data;
    if (!st) return;
    if (st.pendingPurchase) { setLocalPending(null); return; }
    if (st.plan && st.plan !== "free" && (st.lifecycleStatus ?? "active") === "active") {
      setLocalPending(null);
    }
  }, [subR.data, localPending]);

  // Server-tracked recovery states auto-refresh on app foreground (board 1j)
  // — reuses the same AppState pattern as the checkout wait above.
  React.useEffect(() => {
    if (!serverPending && !localPending) return;
    const sub = AppState.addEventListener("change", (next) => {
      if (next === "active") { subR.reload(); plansR.reload(); }
    });
    return () => sub.remove();
  }, [!!serverPending, !!localPending, subR.reload, plansR.reload]);

  // ---- Per-learner plan management (web /parent/billing/upgrade parity) ----
  // The web page receives the learner from the deep-link URL; the phone has no
  // URL routing, so the section carries its own learner picker (the same
  // structural picker every guardian screen uses — see ALLOW_API_DIVERGENCE).
  // parentId comes from the fail-closed session hook above (line ~62) and
  // learnersR is the same read the plan cards use — no second fetch, no
  // persona-literal fallback.
  const learnerList = learnersR.data ?? [];
  // Seeded from the deep link's ?learnerId so the upgrade CTA lands on the
  // EXACT learner it named; the in-screen picker still lets the parent switch.
  const [learnerSel, setLearnerSel] = React.useState<string | null>(intentLearnerId);
  const learner = learnerList.find((l) => l.id === learnerSel) ?? learnerList[0];

  const learnerPlanR = useData<LearnerPlanInfo | undefined>(
    () => (learner ? api.getLearnerPlan(learner.id) : present<LearnerPlanInfo | undefined>(undefined)),
    [learner?.id],
    undefined as never,
  );
  const usageR = useData<LearnerUsageInfo | undefined>(
    () => (learner ? api.getLearnerUsage(learner.id) : present<LearnerUsageInfo | undefined>(undefined)),
    [learner?.id],
    undefined as never,
  );
  const subjectsR = useData<LearnerSubjectsInfo | undefined>(
    () => (learner ? api.getLearnerSubjects(learner.id) : present<LearnerSubjectsInfo | undefined>(undefined)),
    [learner?.id],
    undefined as never,
  );

  // Server-confirmed subject save, held HERE (not in the picker) so the
  // confirmation survives the picker's unmount/remount while subjectsR
  // reloads after a save. Keyed by learner id; cleared when the selection is
  // touched again or another learner is picked.
  const [subjectsSavedFor, setSubjectsSavedFor] = React.useState<string | null>(null);

  const tv = useTranslations("familyVoucher");
  const lp = learnerPlanR.status === "success" ? learnerPlanR.data : undefined;
  const usage = usageR.status === "success" ? usageR.data : undefined;
  const limitMins = usage?.weeklyLimitSeconds != null ? Math.round(usage.weeklyLimitSeconds / 60) : null;
  const usedMins = usage?.usedSeconds != null ? Math.round(usage.usedSeconds / 60) : null;
  const usageValuesAvailable = usedMins != null && limitMins != null;
  const usagePct = usageValuesAvailable
    ? limitMins > 0
      ? Math.min(100, Math.round((usedMins / limitMins) * 100))
      : 0
    : null;
  const periodEnd = lp?.currentPeriodEnd ? new Date(lp.currentPeriodEnd).toDateString() : null;

  return (
    <View testID="billing-root">
      <Pressable onPress={() => setScreen("settings")} style={s.back} accessibilityRole="button">
        <View style={{ transform: [{ rotate: "180deg" }] }}><Icon name="chevron" size={15} color={C.muted} /></View>
        <Text style={s.backText}>{t("settings")}</Text>
      </Pressable>

      <Text style={s.title}>{t("title")}</Text>
      <Text style={s.sub}>{t("sub")}</Text>

      {banner ? <View style={s.banner} accessibilityLiveRegion="polite"><Text style={s.bannerText}>✓ {banner}</Text></View> : null}

      {/* Lifecycle status card (boards 1f/1g, gap G-10): switches ONLY on the
          canonical lifecycle enum + purchase origin — grace/retry/hold/
          cancelled/expired/revoked/refunded each render their honest truth,
          and the fix-payment CTA routes to the subscription's OWN rail. */}
      {subR.status === "error" ? (
        <ParentResultPanel
          kind="unavailable"
          title={foundation("unavailableTitle")}
          reason={errorText(subR.error, foundation("unavailableBody"))}
          onRetry={subR.reload}
        />
      ) : (
        <ParentResultBoundary<BillingState | undefined> result={subR} isEmpty={(d) => !d}>
          {(state) => (
            <SubscriptionStatusCard
              state={state!}
              planName={planName(state!.plan)}
              onFixPayment={manageSubscription}
              onResubscribe={manageSubscription}
              onManage={manageSubscription}
            />
          )}
        </ParentResultBoundary>
      )}

      {/* Persistent pending-purchase card (F5): fed by the SERVER's
          pendingPurchase projection so it survives restarts; the locally
          observed PENDING result shows it immediately. NO retry button —
          Play/RTDN completes the payment; Check again just re-reads. Older
          than 5 minutes → the reconciliation-delayed card. */}
      {serverPending || localPending ? (
        <View style={{ marginTop: 12 }}>
          <RecoveryCard
            kind={reconciliationDelayed ? "reconciliation-delayed" : "purchase-pending"}
            title={reconciliationDelayed ? tr("reconciliationTitle") : tr("purchasePendingTitle")}
            body={reconciliationDelayed ? tr("reconciliationBody") : tr("purchasePendingBody")}
            detailLine={serverPending?.orderRef ?? serverPending?.productId ?? localPending?.productId ?? null}
            actions={[{ label: tr("checkAgain"), onPress: checkAgain }]}
          />
        </View>
      ) : null}

      {/* Manage subscription (F7, G-12) — routed by purchase origin: stripe →
          Billing Portal (external-checkout builds only), apple → StoreKit
          manage sheet, google → Play subscription center. A Play build with a
          web-purchased sub names aivolearning.com — never a Stripe URL. */}
      {switchable(activePlan) ? <Text style={s.webHint}>{th("records")}</Text> : null}
      {switchable(activePlan) ? (
        origin === "apple" || origin === "google" || EXTERNAL_CHECKOUT_ENABLED ? (
          <View style={{ marginTop: 10 }}>
            <MobileButton variant="outline"
              label={
                portalBusy
                  ? t("openingPortal")
                  : origin === "apple"
                    ? t("manageOnAppStore")
                    : origin === "google"
                      ? t("manageOnGooglePlay")
                      : t("manageBilling")
              }
              onPress={manageSubscription}
            />
          </View>
        ) : (
          <Text style={s.webHint}>{isIos ? t("manageExistingExternalIos") : t("manageOnWebNamed")}</Text>
        )
      ) : null}

      <Text style={s.section}>{t("choosePlan")}</Text>
      <ParentResultBoundary<BillingPlan[]> result={plansR} isEmpty={(d) => !d || d.length === 0}>
        {(list) => (
          <View style={[s.plans, tablet && { flexDirection: "row" }]}>
            {list.map((p) => {
              const isChosen = chosen === p.id;
              const storePlan = p.id === "pro" || p.id === "premium";
              // On a store rail the STORE's localized price is the only price
              // shown (board 1f/1g) — the catalog number is never rendered
              // there; a not-yet-loaded price says so instead of substituting.
              const storeRail = storePlan && ((isIos && iapOk) || playOk);
              const storePrice = storePlan
                ? playOk
                  ? playPriceFor(p.id as "pro" | "premium")
                  : applePriceFor(p.id as "pro" | "premium")
                : null;
              const offer = playOk && storePlan ? playOfferFor(p.id as "pro" | "premium") : null;
              return (
                <BillingPlanCard
                  key={p.id}
                  testID={`billing-plan-${p.id}`}
                  name={p.name}
                  selected={subscriptionKnown && isChosen}
                  // Selecting a different plan resets BOTH consent affordances:
                  // the two-tap confirm (live switch) and the checkout checkbox
                  // (consent is per plan, exactly like the web) — plus the
                  // proration interstitial and transient recovery states.
                  onPress={() => { setSelected(p.id); setConfirming(false); setTermsAgreed(false); setActionError(null); setProrating(false); setRestoreEmpty(false); }}
                  features={p.features}
                  currentLabel={subscriptionKnown && p.id === activePlan ? t("currentPlan") : null}
                  storeRail={storeRail}
                  storePrice={storePrice}
                  // "Loading…" is only true while the query is in flight; once
                  // it FAILED (no merchant products yet, store outage) the card
                  // says so — the retry lives on the store-unavailable card.
                  storePriceLoadingLabel={storeInitFailed ? t("storePriceUnavailable") : t("storePriceLoading")}
                  offerChip={offer?.isIntroOffer ? t("introOffer", { price: offer.localizedPrice }) : null}
                  catalogPrice={`$${p.pricePerMonth}`}
                  perMonthLabel={p.pricePerMonth > 0 ? t("perMonth") : ""}
                  tablet={tablet}
                />
              );
            })}
          </View>
        )}
      </ParentResultBoundary>

      {/* Store-origin plan change (F6): the proration interstitial states the
          mode and date BEFORE the store sheet opens. Confirm launches the
          store flow on the subscription's own rail; Cancel returns. */}
      {prorationOpen && switchable(chosen) && switchable(activePlan) ? (
        <ProrationExplainer
          origin={googleSwitchFlow ? "google" : "apple"}
          mode={chosen === "premium" ? "upgrade" : "downgrade"}
          newPlanName={planName(chosen)}
          oldPlanName={planName(activePlan)}
          renewalDate={subR.data?.renewsAt ? new Date(subR.data.renewsAt).toDateString() : null}
          busy={switchBusy || iapBusy || verifying}
          onConfirm={() => {
            if (googleSwitchFlow) { void switchWithGooglePlay(); return; }
            void purchaseWithStoreKit(chosen as "pro" | "premium", { planChange: true });
          }}
          onCancel={() => setProrating(false)}
        />
      ) : null}

      {/* Store rail init failure (board 1j): honest store-unavailable card
          with a real retry — never a dead CTA, never a silent Stripe URL. */}
      {storeInitFailed && (playRail || (isIos && iapOk)) ? (
        <View style={{ marginTop: 14 }}>
          <RecoveryCard
            kind="store-unavailable"
            title={tr("storeUnavailableTitle")}
            body={tr("storeUnavailableBody")}
            detailLine={storeInitFailed}
            actions={[
              { label: tr("tryAgain"), onPress: () => { setStoreInitFailed(null); setStoreGen((g) => g + 1); } },
            ]}
          />
        </View>
      ) : null}

      {/* Neutral restore result (AC-23): nothing to restore is NOT an error. */}
      {restoreEmpty ? (
        <View style={{ marginTop: 14 }}>
          <RecoveryCard
            kind="restore-empty"
            title={tr("restoreEmptyTitle")}
            body={tr("restoreEmptyBody")}
            actions={[{ label: t("backToPlans"), onPress: () => setRestoreEmpty(false) }]}
          />
        </View>
      ) : null}

      {/* Free → paid: browser checkout is in flight. Foregrounding the app
          auto-reloads (AppState effect above); this card is the visible state
          plus a manual re-check. "Back to plans" is the honest exit for a
          cancelled/abandoned checkout — the CTA returns, nothing is claimed. */}
      {awaitingPayment ? (
        <View style={s.waitCard} accessibilityLiveRegion="polite">
          <Text style={s.waitTitle}>{t("waitingPayment")}</Text>
          <Text style={s.waitBody}>
            {t("waitingBody")}
          </Text>
          <View style={{ flexDirection: "row", gap: 10, marginTop: 12 }}>
            <MobileButton variant="outline" label={t("checkAgain")} onPress={() => { subR.reload(); plansR.reload(); }} />
            <MobileButton variant="outline" label={t("backToPlans")} onPress={() => setAwaitingPayment(false)} />
          </View>
        </View>
      ) : null}

      {!isIos && needsCheckout && checkoutLearner && chosenDef?.trialDays === 0 && (chosen === "pro" || chosen === "premium") ? (
        <FamilyTrialButton
          key={checkoutLearner + chosen}
          learnerId={checkoutLearner}
          planId={chosen}
          canManagePlan={learnerPlanR.data?.canManagePlan !== false}
          hasSeparateCoverage={learnerPlanR.data?.sponsorshipType === "enterprise"}
          onContinue={() => setScreen("settings")}
        />
      ) : null}

      {/* Free → paid consent block (all purchase rails). The checkbox is a
          REAL affordance — the CTA stays disabled until it's checked, mirroring
          the web's per-plan consent checkbox semantics. */}
      {checkoutFlow && (EXTERNAL_CHECKOUT_ENABLED || iosPurchaseFlow || androidPlayFlow) && !awaitingPayment ? (
        <View style={s.checkoutBox}>
          {chosenDef && chosenDef.trialDays > 0 ? (
            <Text style={s.trialNote}>
              {t("trialNote", { date: trialEndsOn(chosenDef.trialDays, locale) })}
            </Text>
          ) : null}
          {learnersR.status === "error" ? (
            <Pressable onPress={learnersR.reload} style={s.learnerRetry} accessibilityRole="button">
              <Icon name="refresh" size={13} color={C.dangerInk} />
              <Text style={s.learnerRetryText}>{t("learnersLoadFailed")}</Text>
            </Pressable>
          ) : learnersR.status === "success" && learners.length === 0 ? (
            <Text style={s.learnerHint}>{t("addLearnerFirst")}</Text>
          ) : learners.length > 1 ? (
            <View>
              <Text style={s.learnerLabel}>{t("planFor")}</Text>
              <View style={s.learnerChips}>
                {learners.map((l) => {
                  const on = checkoutLearner === l.id;
                  return (
                    <Pressable key={l.id} onPress={() => setCheckoutLearnerId(l.id)} accessibilityRole="button" style={[s.chip, on && s.chipOn]}>
                      <Text style={[s.chipText, on && s.chipTextOn]}>{l.firstName}</Text>
                    </Pressable>
                  );
                })}
              </View>
            </View>
          ) : null}
          <Pressable
            onPress={() => setTermsAgreed((v) => !v)}
            accessibilityRole="checkbox"
            accessibilityState={{ checked: termsAgreed }}
            style={s.consentRow}
          >
            <View style={[s.checkbox, termsAgreed && s.checkboxOn]}>
              {termsAgreed ? <Icon name="check" size={12} color="#fff" strokeWidth={2.8} /> : null}
            </View>
            <Text style={s.consentText}>{effectiveConsentCopy}</Text>
          </Pressable>
        </View>
      ) : null}

      {/* iOS StoreKit price hint — the App Store handles payment; the purchase
          is verified server-side before access is granted. */}
      {iosPurchaseFlow && switchable(chosen) ? (
        <View style={s.webFallback}>
          <Icon name="lock" size={15} color={C.muted} />
          <Text style={s.webFallbackText}>
            {applePriceFor(chosen)
              ? t("appStorePurchaseWithPrice", { price: applePriceFor(chosen)! })
              : t("appStorePurchase")}
          </Text>
        </View>
      ) : null}

      {/* Android Play price hint — Google Play handles payment; the purchase
          token is verified server-side before access is granted. */}
      {androidPlayFlow && switchable(chosen) ? (
        <View style={s.webFallback}>
          <Icon name="lock" size={15} color={C.muted} />
          <Text style={s.webFallbackText}>
            {playPriceFor(chosen)
              ? t("googlePlayPurchaseWithPrice", { price: playPriceFor(chosen)! })
              : t("googlePlayPurchase")}
          </Text>
        </View>
      ) : null}

      {/* Store-policy fallback: neither a store rail nor the external-link
          entitlement is available in this build — the honest truth, never a
          fake purchase UI. */}
      {checkoutFlow && !EXTERNAL_CHECKOUT_ENABLED && !iapOk && !playOk && !awaitingPayment ? (
        <View style={s.webFallback}>
          <Icon name="lock" size={15} color={C.muted} />
          <Text style={s.webFallbackText}>
            {t("startPlanWeb")}
          </Text>
        </View>
      ) : null}

      {/* Between store PURCHASED and the server's verify envelope: honest
          in-progress row; all plan interaction is locked (CTA hidden). Over
          10 seconds → the verify-delay recovery card below. */}
      {verifying ? (
        <View style={s.verifyingRow} accessibilityLiveRegion="polite">
          <ActivityIndicator color={C.actionBg} />
          <Text style={s.verifyingText}>{t("confirmingAivo")}</Text>
        </View>
      ) : null}
      {verifying && verifyDelayed ? (
        <View style={{ marginTop: 12 }}>
          <RecoveryCard
            kind="verify-delay"
            title={tr("verifyDelayTitle")}
            body={tr("verifyDelayBody")}
            actions={[{ label: tr("checkAgain"), onPress: checkAgain }]}
          />
        </View>
      ) : null}

      {actionError ? (
        <View style={s.errBanner} accessibilityLiveRegion="polite">
          <Text style={s.errText}>{actionError}</Text>
        </View>
      ) : null}

      {showCta ? (
        // billing-cta carries the CHOSEN plan id as its record value — the
        // ?plan assertion is id + state, immune to catalog renames like the
        // staging "AIVO " prefix (§04.5).
        <View style={{ marginTop: 18 }} testID="billing-cta" accessibilityValue={{ text: chosen ?? "" }}>
          {(iosPurchaseFlow || androidPlayFlow || appleSwitchFlow || googleSwitchFlow) && switchable(chosen) ? (
            <SubscriptionDisclosure
              store={iosPurchaseFlow || appleSwitchFlow ? "apple" : "google"}
              planName={planName(chosen)}
              storePrice={chosenStorePrice}
              billingPeriod={chosenDef?.interval === "year" ? "year" : "month"}
              trialDays={chosenDef?.trialDays ?? 0}
              testID="billing-subscription-disclosure"
            />
          ) : null}
          <View style={[{ marginTop: 12 }, ((checkoutFlow && !checkoutReady) || iapBusy || playBusy || switchBusy) ? { opacity: 0.55 } : undefined]}>
            <MobileButton
              label={
                !subscriptionKnown
                  ? foundation("unavailableTitle")
                  : switching
                  ? t("switching")
                  : iapBusy
                    ? t("confirmingAppStore")
                    : playBusy || switchBusy
                      ? t("confirmingGooglePlay")
                      : startingCheckout
                        ? t("openingCheckout")
                        : iosPurchaseFlow
                          ? `${t("startPlan", { plan: planName(chosen) })}${applePriceFor(chosen as "pro" | "premium") ? ` · ${applePriceFor(chosen as "pro" | "premium")}` : ""}`
                          : androidPlayFlow
                            ? `${t("startPlan", { plan: planName(chosen) })}${playPriceFor(chosen as "pro" | "premium") ? ` · ${playPriceFor(chosen as "pro" | "premium")}` : ""}`
                            : checkoutFlow
                              ? t("startPlanCheckout", { plan: planName(chosen) })
                              : confirming && chosen && switchable(chosen)
                                ? t("confirmPrice", { plan: planName(chosen) })
                                : chosen && chosen !== activePlan
                                  ? t("switchTo", { plan: planName(chosen) })
                                  : t("keepPlan", { plan: planName(activePlan) })
              }
              onPress={apply}
              disabled={!subscriptionKnown}
            />
          </View>
          {/* Restore previously purchased subscriptions (store requirement on
              BOTH store rails — StoreKit and Google Play). */}
          {iapOk || playOk ? (
            <Pressable
              onPress={iapOk ? restoreWithStoreKit : restoreWithGooglePlay}
              accessibilityRole="button"
              accessibilityLabel={t("restorePreviousA11y")}
              style={s.restoreRow}
              disabled={restoring}
            >
              <Text style={s.restoreText}>{restoring ? t("restoring") : t("restorePurchases")}</Text>
            </Pressable>
          ) : null}
        </View>
      ) : null}
      {/* ---- Manage learning plan (per learner) — web upgrade-page parity ---- */}
      <Text style={s.section}>{t("managePlan")}</Text>
      <Text style={s.sectionSub}>{t("managePlanSub")}</Text>

      {learnerList.length > 1 ? (
        <View style={s.planLearnerChips}>
          {learnerList.map((l) => {
            const on = learner?.id === l.id;
            return (
              <Pressable
                key={l.id}
                onPress={() => setLearnerSel(l.id)}
                accessibilityRole="button"
                accessibilityState={{ selected: on }}
                testID={`billing-learner-${l.id}`}
                style={[s.learnerChip, on && s.learnerChipOn]}
              >
                <Text style={[s.learnerChipText, on && s.learnerChipTextOn]}>{l.firstName}</Text>
              </Pressable>
            );
          })}
        </View>
      ) : null}

      {learnerPlanR.status === "error" ? (
        <ParentResultPanel
          kind="error"
          title={t("learnerPlanLoadFailed")}
          reason={errorText(learnerPlanR.error, tErrors("unavailable"))}
          onRetry={learnerPlanR.reload}
        />
      ) : <ParentResultBoundary<LearnerPlanInfo | undefined> result={learnerPlanR} isEmpty={(d) => !d}>
        {(p) => (
          <View style={s.learnerCard}>
            <View style={s.learnerCardHead}>
              <View style={{ flex: 1 }}>
                <Text style={s.learnerCardKicker}>{learner ? t("learnerPlanKicker", { name: learner.firstName }) : t("currentPlan")}</Text>
                <Text style={s.learnerCardName}>{p!.displayName}</Text>
                <Text style={s.learnerCardPrice}>{p!.isFamilyTrial ? tf("freeDuringTrial") : p!.priceLabel}</Text>
              </View>
              <StatusPill
                label={p!.status === "trialing" ? t("trial") : p!.status.replace(/_/g, " ")}
                tone={p!.status === "active" || p!.status === "trialing" ? "ok" : "neutral"}
              />
            </View>
            {p!.status === "trialing" ? (
              <Text style={s.planTrialNote}>
                {p!.isFamilyTrial
                  ? tf("activeNotice", {
                      plan: p!.displayName,
                      endsAt: formatTrialEndsAt(p!.currentPeriodEnd, locale) ?? periodEnd ?? t("trialEndFallback"),
                    })
                  : t("trialNote", { date: periodEnd ?? t("trialEndFallback") })}
              </Text>
            ) : null}
            {p!.cancelAtPeriodEnd ? (
              <Text style={s.cancelNote}>{t("cancelNote", { date: periodEnd ?? t("currentPeriodFallback") })}</Text>
            ) : null}
            {learner && p!.planId === "premium" && p!.sponsorshipType === "consumer" &&
              p!.canManagePlan && !p!.isFamilyTrial && !p!.cancelAtPeriodEnd && (
                <View style={{ marginTop: 12 }}>
                  <Text style={s.webHint}>{td("impact")}</Text>
                  {EXTERNAL_CHECKOUT_ENABLED ? <MobileButton variant="outline" label={td("review")}
                    disabled={portalBusy} onPress={async () => {
                      setPortalBusy(true);
                      try {
                        const result = await api.reviewLearnerDowngrade(learner.id);
                        if (result.status !== "success" || !result.data?.portalUrl) setActionError(td("unavailable"));
                        else await Linking.openURL(result.data.portalUrl);
                      } catch { setActionError(td("unavailable")); }
                      finally { setPortalBusy(false); }
                    }} /> : <Text style={s.webHint}>{isIos ? t("manageExistingExternalIos") : t("manageOnWebNamed")}</Text>}
                </View>
              )}
            {p!.sponsorshipType === "enterprise" ? (
              <View testID="sponsor-coverage-summary"><Text style={s.orgNote}>{tv("coverage", { name: p!.sponsor?.name ?? tv("organization"), tier: p!.sponsor?.tierDisplayName ?? p!.displayName })}</Text>
                <Text>{tv("privacyTitle")}</Text><Text>{p!.sponsor?.whatSponsorSees === "consented_summary" ? tv("consented", { name: p!.sponsor.name }) : tv("privacy")}</Text></View>
            ) : null}
          </View>
        )}
      </ParentResultBoundary>}

      {!isIos && learner && lp && lp.canManagePlan !== false && lp.sponsorshipType !== "enterprise" && <SponsorVoucher key={learner.id} learnerId={learner.id} refresh={learnerPlanR.reload} />}

      {/* Free-plan weekly learning-time meter — rendered only when the server
          says usage is metered (web TutorTimeCard parity). */}
      {usage?.usageLimited ? (
        <View style={s.usageCard}>
          <View style={s.usageRow}>
            <Text style={s.usageTitle}>{t("weeklyTime")}</Text>
            {usageValuesAvailable ? (
              <Text style={s.usageCount}>{t("weeklyUsed", { used: usedMins, limit: limitMins })}</Text>
            ) : null}
          </View>
          {usageValuesAvailable && usagePct != null ? (
            <View style={s.usageTrack}>
              <View style={[s.usageFill, { width: `${usagePct}%` }]} />
            </View>
          ) : (
            <ParentResultPanel
              kind="unavailable"
              reason={foundation("unavailableBody")}
              onRetry={usageR.reload}
            />
          )}
          {usage.resetsAt ? <Text style={s.usageResets}>{t("resets", { date: new Date(usage.resetsAt).toLocaleDateString() })}</Text> : null}
        </View>
      ) : null}
      {/* Weekly usage metering lives in billing-svc; without it the rest of this
          surface still renders real plan state — say so instead of erroring. */}
      {usageR.status === "error" ? (
        <ParentResultPanel kind="unavailable" onRetry={usageR.reload} />
      ) : null}

      {/* Pro additional-subject picker. Rendered exactly when the server says the
          learner is on Pro — the same gate the web page applies. */}
      {lp?.planId === "pro" && subjectsR.status === "success" && subjectsR.data && learner ? (
        <ProSubjectPicker
          learnerId={learner.id}
          data={subjectsR.data}
          onDirty={() => setSubjectsSavedFor(null)}
          onSaved={() => { setSubjectsSavedFor(learner.id); subjectsR.reload(); }}
        />
      ) : null}
      {lp?.planId === "pro" && subjectsR.status === "error" && learner ? (
        <ParentResultPanel kind="unavailable" onRetry={subjectsR.reload} />
      ) : null}
      {/* Server-confirmed save banner — only rendered after setLearnerSubjects
          returned the server's success envelope for THIS learner. */}
      {lp?.planId === "pro" && learner && subjectsSavedFor === learner.id ? (
        <View style={s.savedRow} accessibilityLiveRegion="polite">
          <Icon name="check" size={13} color={C.teal} strokeWidth={2.6} />
          <Text style={s.savedText}>{t("subjectsSaved")}</Text>
        </View>
      ) : null}


      <View style={s.note}>
        <Icon name="lock" size={13} color={C.muted} />
        <Text style={s.noteText}>{t("secureNote")}</Text>
      </View>
    </View>
  );
}

function BillingPlanCard({
  name,
  selected,
  onPress,
  features,
  currentLabel,
  storeRail,
  storePrice,
  storePriceLoadingLabel,
  offerChip,
  catalogPrice,
  perMonthLabel,
  tablet,
  testID,
}: {
  name: string;
  selected: boolean;
  onPress: () => void;
  features: string[];
  currentLabel: string | null;
  storeRail: boolean;
  storePrice: string | null;
  storePriceLoadingLabel: string;
  offerChip: string | null;
  catalogPrice: string;
  perMonthLabel: string;
  tablet?: boolean;
  testID?: string;
}) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityState={{ selected }}
      testID={testID}
      style={({ pressed }) => [planCard.card, tablet && { flex: 1 }, selected && planCard.selected, pressed && { opacity: 0.8 }]}
    >
      <View style={planCard.head}>
        <Text style={planCard.name}>{name}</Text>
        <View style={[planCard.radio, selected && planCard.radioSelected]}>
          {selected ? <Icon name="check" size={12} color={C.actionFg} strokeWidth={2.8} /> : null}
        </View>
      </View>
      {storeRail ? (
        storePrice ? (
          <View style={planCard.priceRow}>
            <Text style={planCard.price}>{storePrice}</Text>
            <Text style={planCard.cadence}>{perMonthLabel}</Text>
          </View>
        ) : (
          <Text style={planCard.loading}>{storePriceLoadingLabel}</Text>
        )
      ) : (
        <View style={planCard.priceRow}>
          <Text style={planCard.price}>{catalogPrice}</Text>
          <Text style={planCard.cadence}>{perMonthLabel}</Text>
        </View>
      )}
      {offerChip ? (
        <View style={planCard.offer}>
          <Text style={planCard.offerText}>{offerChip}</Text>
        </View>
      ) : null}
      {currentLabel ? <View style={planCard.current}><StatusPill label={currentLabel} tone="ok" /></View> : null}
      <View style={planCard.features}>
        {features.map((feature) => (
          <View key={feature} style={planCard.feature}>
            <Icon name="check" size={13} color={C.actionBg} strokeWidth={2.6} />
            <Text style={planCard.featureText}>{feature}</Text>
          </View>
        ))}
      </View>
    </Pressable>
  );
}

const planCard = StyleSheet.create({
  card: { backgroundColor: C.card, borderWidth: 1, borderColor: C.border, borderRadius: 8, padding: 16 },
  selected: { borderColor: C.actionBg },
  head: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  name: { fontFamily: FONT.headingMd, fontSize: 16, color: C.ink },
  radio: { width: 22, height: 22, borderRadius: 11, borderWidth: 2, borderColor: C.border, alignItems: "center", justifyContent: "center" },
  radioSelected: { backgroundColor: C.actionBg, borderColor: C.actionBg },
  priceRow: { flexDirection: "row", alignItems: "flex-end", gap: 2, marginTop: 4 },
  price: { fontFamily: FONT.heading, fontSize: 28, color: C.ink },
  cadence: { fontFamily: FONT.bodyBold, fontSize: 14, color: C.muted, marginBottom: 5 },
  loading: { marginTop: 8, fontFamily: FONT.bodyBold, fontSize: 14, color: C.muted },
  offer: { alignSelf: "flex-start", backgroundColor: C.successWash, borderWidth: 1, borderColor: C.successBorder, borderRadius: 6, paddingHorizontal: 10, paddingVertical: 3, marginTop: 8 },
  offerText: { fontFamily: FONT.bodyBold, fontSize: 12, color: C.successInkDeepest },
  current: { marginTop: 6, alignSelf: "flex-start" },
  features: { marginTop: 10, gap: 6 },
  feature: { flexDirection: "row", alignItems: "flex-start", gap: 8 },
  featureText: { flex: 1, fontFamily: FONT.bodyMd, fontSize: 14, color: C.ink2 },
});

const s = StyleSheet.create({
  back: { flexDirection: "row", alignItems: "center", gap: 4, marginBottom: 12 },
  backText: { fontFamily: FONT.adultExtraBold, fontSize: 14, color: C.muted },
  title: { fontFamily: FONT.heading,  fontSize: 22, color: C.ink },
  sub: { fontSize: 14, color: C.muted, marginTop: 2, marginBottom: 16, fontFamily: FONT.adultRegular },
  banner: { backgroundColor: C.successWash, borderWidth: 1, borderColor: C.successBorder, borderRadius: 8, paddingHorizontal: 14, paddingVertical: 11, marginBottom: 14 },
  bannerText: { color: C.teal, fontFamily: FONT.adultExtraBold, fontSize: 14 },
  // (current-plan + plan-card styles moved into components/billing/
  // SubscriptionStatusCard and PlanStoreCard with the wave-2 extraction.)
  section: { fontFamily: FONT.headingMd,  fontSize: 16, color: C.ink, marginTop: 20, marginBottom: 10 },
  plans: { gap: 12 },
  note: { flexDirection: "row", alignItems: "center", gap: 8, marginTop: 14, justifyContent: "center" },
  noteText: { fontSize: 12, color: C.muted, fontFamily: FONT.adultBold },
  // free → paid checkout consent block
  checkoutBox: { backgroundColor: C.card, borderWidth: 1.5, borderColor: C.border, borderRadius: 8, padding: 16, marginTop: 14, gap: 12 },
  trialNote: { fontSize: 12, color: C.ink2, fontFamily: FONT.adultBold },
  learnerLabel: { fontSize: 12, fontFamily: FONT.adultExtraBold, color: C.muted, marginBottom: 8 },
  learnerChips: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  chip: { borderWidth: 1.5, borderColor: C.border, borderRadius: 8, paddingHorizontal: 14, paddingVertical: 7, backgroundColor: C.card },
  chipOn: { borderColor: C.actionBg, backgroundColor: C.actionBg },
  chipText: { fontFamily: FONT.adultBold, fontSize: 12, color: C.ink2 },
  chipTextOn: { color: C.actionFg },
  learnerHint: { fontSize: 12, color: C.muted, fontFamily: FONT.adultBold },
  learnerRetry: { flexDirection: "row", alignItems: "center", gap: 6 },
  learnerRetryText: { color: C.dangerInk, fontFamily: FONT.adultBold, fontSize: 12 },
  consentRow: { flexDirection: "row", alignItems: "flex-start", gap: 10 },
  checkbox: { width: 22, height: 22, borderRadius: 6, borderWidth: 2, borderColor: C.border, alignItems: "center", justifyContent: "center", marginTop: 1, backgroundColor: C.card },
  checkboxOn: { backgroundColor: C.actionBg, borderColor: C.actionBg },
  consentText: { flex: 1, fontSize: 12, color: C.ink2, fontFamily: FONT.adultBold, lineHeight: 18 },
  // waiting-for-payment state
  waitCard: { backgroundColor: C.warnWash, borderWidth: 1, borderColor: C.warnBorderGoldSoft, borderRadius: 8, padding: 16, marginTop: 14 },
  waitTitle: { fontFamily: FONT.headingMd,  fontSize: 16, color: C.warnInk },
  waitBody: { fontSize: 12, color: C.warnInkBronze, fontFamily: FONT.adultBold, marginTop: 4, lineHeight: 18 },
  // iOS store-policy fallback + web hints
  webFallback: { flexDirection: "row", alignItems: "center", gap: 10, backgroundColor: C.primaryWash2, borderWidth: 1, borderColor: C.borderSoft, borderRadius: 8, padding: 16, marginTop: 14 },
  webFallbackText: { flex: 1, fontSize: 12, color: C.ink2, fontFamily: FONT.adultBold, lineHeight: 18 },
  restoreRow: { alignItems: "center", paddingVertical: 12, marginTop: 4 },
  restoreText: { fontSize: 14, fontFamily: FONT.adultExtraBold, color: C.actionBg },
  webHint: { fontSize: 12, color: C.muted, fontFamily: FONT.adultBold, marginTop: 10 },
  // "Confirming with AIVO…" — store purchase accepted, server verify in flight
  verifyingRow: { flexDirection: "row", alignItems: "center", gap: 10, backgroundColor: C.primaryWash2, borderWidth: 1, borderColor: C.borderSoft, borderRadius: 8, padding: 16, marginTop: 14 },
  verifyingText: { flex: 1, fontSize: 14, color: C.ink2, fontFamily: FONT.adultBold },
  // honest action errors (checkout / portal) — retry is the CTA itself
  errBanner: { backgroundColor: C.dangerWash, borderWidth: 1, borderColor: C.dangerBorder, borderRadius: 8, paddingHorizontal: 14, paddingVertical: 11, marginTop: 14 },
  errText: { color: C.dangerInk, fontFamily: FONT.adultBold, fontSize: 12 },

  // ---- per-learner plan management ----
  sectionSub: { fontSize: 12, color: C.muted, marginTop: -6, marginBottom: 12, fontFamily: FONT.adultRegular },
  planLearnerChips: { flexDirection: "row", flexWrap: "wrap", gap: 8, marginBottom: 12 },
  learnerChip: { borderWidth: 1.5, borderColor: C.border, backgroundColor: C.card, borderRadius: 8, paddingHorizontal: 14, paddingVertical: 7 },
  learnerChipOn: { borderColor: C.actionBg, backgroundColor: C.actionBg },
  learnerChipText: { fontFamily: FONT.adultExtraBold, fontSize: 12, color: C.ink2 },
  learnerChipTextOn: { color: C.actionFg },
  learnerCard: { backgroundColor: C.card, borderWidth: 1, borderColor: C.border, borderRadius: 8, padding: 16 },
  learnerCardHead: { flexDirection: "row", alignItems: "center", gap: 10 },
  learnerCardKicker: { fontSize: 12, fontFamily: FONT.adultExtraBold, color: C.muted },
  learnerCardName: { fontFamily: FONT.headingMd,  fontSize: 18, color: C.ink, marginTop: 2 },
  learnerCardPrice: { fontSize: 12, color: C.muted, marginTop: 2, fontFamily: FONT.adultBold },
  planTrialNote: { marginTop: 10, fontSize: 12, fontFamily: FONT.adultBold, color: C.infoInkOcean },
  cancelNote: { marginTop: 10, fontSize: 12, fontFamily: FONT.adultBold, color: C.warnInk },
  orgNote: { marginTop: 10, fontSize: 12, color: C.muted, fontFamily: FONT.adultBold, lineHeight: 18 },
  usageCard: { backgroundColor: C.card, borderWidth: 1, borderColor: C.border, borderRadius: 8, padding: 16, marginTop: 12 },
  usageRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginBottom: 8 },
  usageTitle: { fontFamily: FONT.adultExtraBold, fontSize: 14, color: C.ink },
  usageCount: { fontSize: 12, color: C.muted, fontFamily: FONT.adultBold },
  usageTrack: { height: 10, borderRadius: 8, backgroundColor: C.primaryWash2, overflow: "hidden" },
  usageFill: { height: "100%", borderRadius: 8, backgroundColor: C.actionBg },
  usageResets: { marginTop: 8, fontSize: 12, color: C.muted, fontFamily: FONT.adultBold },
  usageUnavailable: { fontSize: 12, color: C.muted, fontFamily: FONT.adultBold, lineHeight: 18 },

  // ---- Pro subject picker ----
  subjectsCard: { backgroundColor: C.card, borderWidth: 1, borderColor: C.border, borderRadius: 8, padding: 16, marginTop: 12 },
  subjectsHead: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginBottom: 2 },
  subjectsTitle: { fontFamily: FONT.headingMd,  fontSize: 16, color: C.ink },
  subjectsCount: { fontSize: 12, fontFamily: FONT.adultExtraBold, color: C.muted },
  subjectsSub: { fontSize: 12, color: C.muted, marginBottom: 12, lineHeight: 18, fontFamily: FONT.adultRegular },
  subjectChips: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  subjectChip: { borderWidth: 1.5, borderColor: C.border, backgroundColor: C.card, borderRadius: 8, paddingHorizontal: 13, paddingVertical: 7 },
  subjectChipOn: { borderColor: C.actionBg, backgroundColor: C.actionBg },
  subjectChipDim: { opacity: 0.55, backgroundColor: C.slateBorderSoft },
  subjectChipText: { fontFamily: FONT.adultExtraBold, fontSize: 12, color: C.ink2 },
  subjectChipTextOn: { color: C.actionFg },
  subjectChipTextDim: { color: C.muted },
  subjectsActions: { flexDirection: "row", alignItems: "center", gap: 12, marginTop: 14 },
  saveBtn: { backgroundColor: C.actionBg, borderRadius: 8, paddingHorizontal: 18, paddingVertical: 11 },
  saveBtnDim: { opacity: 0.45 },
  saveBtnText: { color: C.actionFg, fontFamily: FONT.adultExtraBold, fontSize: 14 },
  unsavedHint: { fontSize: 12, color: C.muted, fontFamily: FONT.adultBold },
  savedRow: { flexDirection: "row", alignItems: "center", gap: 7, marginTop: 10, backgroundColor: C.successWash, borderWidth: 1, borderColor: C.successBorder, borderRadius: 8, paddingHorizontal: 14, paddingVertical: 10 },
  savedText: { color: C.teal, fontFamily: FONT.adultExtraBold, fontSize: 12, flex: 1 },
  saveError: { marginTop: 12, color: C.dangerInk, fontFamily: FONT.adultExtraBold, fontSize: 12 },
});

/**
 * Pro additional-subject picker (web ProSubjectPicker parity). The chip states
 * are UX hints only — `selectableSubjectLimit` and `eligibleSubjects` come from
 * the server, and the save is claimed ONLY after api.setLearnerSubjects
 * confirms the write (onSaved is invoked exclusively on the server's success
 * envelope; the caller renders the confirmation). A rejection (limit, non-Pro
 * plan, invalid subject) renders the server's own message.
 */
function ProSubjectPicker({
  learnerId,
  data,
  onDirty,
  onSaved,
}: {
  learnerId: string;
  data: LearnerSubjectsInfo;
  /** The pending selection was touched — any previous saved confirmation is stale. */
  onDirty: () => void;
  /** The server confirmed the write — the caller reloads + confirms. */
  onSaved: () => void;
}) {
  const t = useTranslations("mobile.pages.billing");
  const errorText = useErrorText();
  const initial = data.selectedSubjects.map((sub) => sub.id);
  const initialKey = initial.slice().sort().join(",");
  const [pending, setPending] = React.useState<string[]>(initial);
  const [saving, setSaving] = React.useState(false);
  const [saveError, setSaveError] = React.useState<string | null>(null);
  React.useEffect(() => {
    // re-init when the saved selection (or the learner) changes
    setPending(data.selectedSubjects.map((sub) => sub.id));
    setSaveError(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialKey, learnerId]);

  const limit = data.selectableSubjectLimit; // server-authoritative
  const chosen = new Set(pending);
  const changed = [...chosen].sort().join(",") !== initialKey;
  // Back (including Android hardware back) now asks before dropping a subject
  // selection the parent has changed but not saved.
  useUnsavedChanges(`billing-subjects:${learnerId}`, changed && !saving, t("unsavedGuard"));

  function toggle(id: string) {
    onDirty();
    setPending((prev) => {
      const cur = new Set(prev);
      if (cur.has(id)) cur.delete(id);
      else if (cur.size < limit) cur.add(id); // UX hint only — the server re-checks on save
      return [...cur];
    });
  }

  async function save() {
    if (saving || !changed) return;
    setSaving(true);
    setSaveError(null);
    const res = await api.setLearnerSubjects(learnerId, pending);
    setSaving(false);
    if (res.status === "success") {
      // Only claim saved once the server confirmed the write.
      onSaved();
      return;
    }
    // Fail LOUD: surface the server's rejection (400/403/409/503) instead of
    // silently reloading as if the selection had been applied.
    setSaveError(errorText(res.error, t("saveFailed")));
  }

  return (
    <View style={s.subjectsCard}>
      <View style={s.subjectsHead}>
        <Text style={s.subjectsTitle}>{t("additionalSubjects")}</Text>
        <Text style={s.subjectsCount}>{t("subjectsChosen", { chosen: chosen.size, limit })}</Text>
      </View>
      <Text style={s.subjectsSub}>{t("subjectsSub", { limit })}</Text>
      <View style={s.subjectChips}>
        {data.eligibleSubjects.map((sub) => {
          const on = chosen.has(sub.id);
          const atLimit = !on && chosen.size >= limit;
          return (
            <Pressable
              key={sub.id}
              onPress={() => toggle(sub.id)}
              disabled={atLimit}
              accessibilityRole="button"
              accessibilityState={{ selected: on, disabled: atLimit }}
              style={[s.subjectChip, on && s.subjectChipOn, atLimit && s.subjectChipDim]}
            >
              <Text style={[s.subjectChipText, on && s.subjectChipTextOn, atLimit && s.subjectChipTextDim]}>{sub.name}</Text>
            </Pressable>
          );
        })}
      </View>
      <View style={s.subjectsActions}>
        <Pressable
          onPress={save}
          disabled={!changed || saving}
          accessibilityRole="button"
          accessibilityState={{ disabled: !changed || saving }}
          style={[s.saveBtn, (!changed || saving) && s.saveBtnDim]}
        >
          <Text style={s.saveBtnText}>{saving ? t("saving") : t("saveSubjects")}</Text>
        </Pressable>
        {changed ? <Text style={s.unsavedHint}>{t("unsavedChanges")}</Text> : null}
      </View>
      {saveError ? (
        <Text style={s.saveError} accessibilityLiveRegion="polite" accessibilityRole="alert">{saveError}</Text>
      ) : null}
    </View>
  );
}
