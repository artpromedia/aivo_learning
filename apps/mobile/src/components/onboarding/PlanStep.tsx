import * as React from "react";
import { View, Pressable, ActivityIndicator, StyleSheet, Platform, Linking, AppState } from "react-native";
import { FamilyTrialButton } from "../FamilyTrialButton";
import { Text } from "../ApprovedType";
import { C, FONT, RADIUS, TARGET, shadow } from "@mobile/theme";
import { Icon } from "@mobile/icons";
import { useTranslations, useLocale } from "@mobile/i18n";
import { useErrorText, useSupportRefText } from "@mobile/lib/useErrorText";
import { api } from "@mobile/shared";
import type { BillingPlan, LearnerPlanInfo } from "@mobile/shared";
import { isLivePaidCoverage } from "@aivo/billing-entitlements";
import { subscriptionActiveVerdict } from "@/lib/api/wire/free-activation";
import { useSessionTenantId } from "@mobile/AppContext";
import { useData } from "@mobile/useData";
import { DataState } from "@mobile/components/StateKit";
import { GradientButton, OutlineButton } from "@mobile/components/ui";
import { getProducts, requestPurchase, restorePurchases, finishTransaction, iapSupported, type IapProduct } from "@mobile/lib/iap";
import {
  playBillingSupported, getSubscriptionOffers, launchPurchase, queryPurchases, defaultOfferFor,
  type PlaySubscriptionProduct,
} from "@mobile/lib/googlePlayBilling";
import { getAndroidDistribution, isExternalCheckoutEnabled } from "@mobile/lib/distribution";
import { APPLE_SKU, GOOGLE_SKU, GOOGLE_BASE_PLAN_ID } from "@mobile/lib/storeIdentity";
import { SubscriptionDisclosure } from "@mobile/components/billing/SubscriptionDisclosure";

/**
 * Onboarding "Choose your plan" station (web PlanStep parity). Product rules
 * enforced here, identical to the web step:
 *   - NO silent default: the parent must explicitly pick a plan.
 *   - Free path: api.activateFreePlan → server-confirmed → "what Free
 *     includes" panel → continue. The freeChosen choice is reported to the
 *     caller so resume can distinguish "chose Free" from "never chose".
 *   - Paid path, iOS: the SAME StoreKit rail Billing.tsx uses — requestPurchase
 *     → api.verifyApplePurchase (server-authoritative) → finishTransaction
 *     ONLY on server success. A rejected verification never finishes the
 *     native transaction, so StoreKit re-surfaces it for retry.
 *   - Paid path, Play-distributed Android: the SAME Google Play rail
 *     Billing.tsx uses — launchPurchase → api.verifyGooglePurchase
 *     (server-authoritative; the SERVER acknowledges, never this client).
 *     PENDING resolves via RTDN; completion is still the re-read plan.
 *   - Paid path elsewhere: api.startLearnerCheckout → Linking.openURL →
 *     "Activating your plan…" pending card. Returning to the foreground
 *     re-reads api.getLearnerPlan; ONLY a server-visible non-free plan
 *     completes the step (webhook-confirmed — never a client claim).
 *   - The whole step completes ONLY when the server shows the plan, or Free
 *     was explicitly activated.
 */

/**
 * Store-policy gate for external purchase links (same distribution-aware
 * module as Billing.tsx, gap G-09): iOS never deep-links Stripe (guideline
 * 3.1.1) and the Play-distributed Android build never does either (Play
 * Payments policy, AC-14) — those builds run their native store rail or
 * render the honest "start on the web" card. Only direct-distribution
 * Android and the web preview may open Stripe Checkout.
 */
const EXTERNAL_CHECKOUT_ENABLED = isExternalCheckoutEnabled();

type SelfServeId = "free" | "pro" | "premium";

export function PlanStep({
  learnerId,
  onDone,
}: {
  learnerId: string;
  /** Fired ONLY on server-confirmed plan state (or explicit Free activation). */
  onDone: (result: { freeChosen: boolean }) => void;
}) {
  const tp = useTranslations("onboarding.plan");
  const errorText = useErrorText();
  const tb = useTranslations("mobile.pages.billing");
  const trc = useTranslations("mobile.components.recovery");
  const { locale } = useLocale();
  // Billing is tenant-scoped: a real tenant is REQUIRED (fail-closed, RS-P1-04).
  const tid = useSessionTenantId();

  const plansR = useData<BillingPlan[]>(() => api.listPlans(), [], []);
  // Server truth for THIS learner's plan — drives resume and paid completion.
  const learnerPlanR = useData<LearnerPlanInfo | undefined>(
    () => api.getLearnerPlan(learnerId),
    [learnerId],
    undefined as never,
  );

  const [selected, setSelected] = React.useState<SelfServeId | null>(null);
  const [consented, setConsented] = React.useState(false);
  const [busy, setBusy] = React.useState(false);
  const [freeDone, setFreeDone] = React.useState(false);
  // Set ONLY after api.verifyApplePurchase returned the server's success
  // envelope — a StoreKit receipt alone never flips this.
  const [verifiedPlan, setVerifiedPlan] = React.useState<"pro" | "premium" | null>(null);
  const [awaitingPayment, setAwaitingPayment] = React.useState(false);
  // billing-svc answered Free activation with SUBSCRIPTION_ACTIVE decided for
  // THIS learner — the plan id the server named. The learner is already
  // covered by a live paid/sponsored plan, so the station renders the
  // plan-active done-state instead of a dead-end conflict banner. Only a
  // verdict naming this learner sets it: a tenant-level verdict says nothing
  // about this child (subscriptions are per learner).
  const [coveredByPlan, setCoveredByPlan] = React.useState<string | null>(null);
  const [actionError, setActionError] = React.useState<string | null>(null);
  // The explicit Free choice failed: offer a server re-read of THIS learner's
  // plan next to the still-available "Continue with Free" retry.
  const [freeRecovery, setFreeRecovery] = React.useState(false);
  // Sanitized support reference of a failed Free choice (outside production
  // builds) — the transport status, so a CI hierarchy dump names the failure
  // (nightly 35815707186 showed only the generic copy).
  const [freeErrorRef, setFreeErrorRef] = React.useState<string | null>(null);
  const supportRefText = useSupportRefText();
  const [iapBusy, setIapBusy] = React.useState(false);
  const [restoring, setRestoring] = React.useState(false);
  const [iapProducts, setIapProducts] = React.useState<IapProduct[]>([]);

  const plans = plansR.data ?? [];
  const selectable = plans.filter((p) => p.id === "free" || p.id === "pro" || p.id === "premium");
  const enterprise = plans.find((p) => p.id === "enterprise") ?? null;
  const freePlan = selectable.find((p) => p.id === "free") ?? null;
  const chosenDef = selectable.find((p) => p.id === selected) ?? null;
  const isPaid = selected === "pro" || selected === "premium";

  const lp = learnerPlanR.status === "success" ? learnerPlanR.data : undefined;
  // Server-confirmed paid plan (webhook-landed checkout, verified StoreKit
  // purchase, or a plan that already existed when the flow resumed). LIVE
  // coverage only — the same predicate billing-svc and the entitlement
  // resolver use: a lapsed Pro/Premium plan is served as Free, so it must not
  // render "your plan is active" (and Free activation accepts it).
  const serverPaidActive = !!lp && isLivePaidCoverage(lp.planId, lp.status);

  const isIos = Platform.OS === "ios";
  const iapOk = isIos && iapSupported();
  // Play-distributed Android runs the Google Play rail (same gate family as
  // Billing.tsx); direct-distribution Android keeps the Stripe checkout.
  const isAndroid = Platform.OS === "android";
  const playRail = isAndroid && getAndroidDistribution() === "play";
  const playOk = playRail && playBillingSupported();
  const [playProducts, setPlayProducts] = React.useState<PlaySubscriptionProduct[]>([]);
  const [playBusy, setPlayBusy] = React.useState(false);
  const [playPending, setPlayPending] = React.useState(false);
  // Neutral (non-error) restore outcome — "nothing to restore" (AC-23).
  const [restoreNotice, setRestoreNotice] = React.useState<string | null>(null);

  // Foregrounding the app re-reads the learner plan: after a browser checkout
  // (or a purchase started on another device) the ONLY thing that completes
  // the paid path is webhook-confirmed server state.
  React.useEffect(() => {
    const sub = AppState.addEventListener("change", (next) => {
      if (next === "active") learnerPlanR.reload();
    });
    return () => sub.remove();
  }, [learnerPlanR.reload]);

  // Load localized StoreKit prices when the iOS purchase rail is available.
  React.useEffect(() => {
    if (!iapOk) return;
    let alive = true;
    (async () => {
      const res = await getProducts([APPLE_SKU.pro, APPLE_SKU.premium]);
      if (alive && res.ok) setIapProducts(res.value);
    })();
    return () => {
      alive = false;
    };
  }, [iapOk]);

  // Load localized Google Play prices when the Play rail is available.
  React.useEffect(() => {
    if (!playOk) return;
    let alive = true;
    (async () => {
      const res = await getSubscriptionOffers([GOOGLE_SKU.pro, GOOGLE_SKU.premium]);
      if (alive && res.ok) setPlayProducts(res.value);
    })();
    return () => {
      alive = false;
    };
  }, [playOk]);

  const applePriceFor = (plan: "pro" | "premium"): string | null =>
    iapProducts.find((p) => p.sku === APPLE_SKU[plan])?.localizedPrice ?? null;

  const playPriceFor = (plan: "pro" | "premium"): string | null =>
    playProducts.find((p) => p.sku === GOOGLE_SKU[plan])?.localizedPrice || null;

  const isStoreRail = (isIos && iapOk) || playOk;
  const storePriceFor = (plan: "pro" | "premium"): string | null =>
    playOk ? playPriceFor(plan) : isIos && iapOk ? applePriceFor(plan) : null;

  const trialDays = chosenDef?.trialDays ?? 0;
  const billingStartLabel = React.useMemo(() => {
    const d = new Date();
    d.setDate(d.getDate() + trialDays);
    try {
      return new Intl.DateTimeFormat(locale, { dateStyle: "long" }).format(d);
    } catch {
      return d.toDateString();
    }
  }, [locale, trialDays]);
  const monthlyPrice = (p: BillingPlan | null): string => {
    if (p && (p.id === "pro" || p.id === "premium") && isStoreRail) {
      return storePriceFor(p.id) ?? tb("storePriceLoading");
    }
    return p?.amountCents != null ? `$${(p.amountCents / 100).toFixed(2)}` : p?.priceLabel ?? "";
  };
  const cardPriceLabel = (p: BillingPlan): string => {
    if ((p.id === "pro" || p.id === "premium") && isStoreRail) {
      const sp = storePriceFor(p.id);
      return sp ? `${sp} ${tb("perMonth")}` : tb("storePriceLoading");
    }
    return p.priceLabel;
  };

  const pick = (id: SelfServeId) => {
    setSelected(id);
    setConsented(false);
    setActionError(null);
    setFreeRecovery(false);
    setFreeErrorRef(null);
  };

  // ---- Free: explicit, server-confirmed activation ----
  const continueFree = async () => {
    if (busy) return;
    setBusy(true);
    setActionError(null);
    setFreeRecovery(false);
    setFreeErrorRef(null);
    // Name the learner: billing-svc decides "already covered?" from THIS
    // child's plan, so a family whose other child is on a paid plan can
    // still start this one on Free ($0, no card). Scheduled run 35815707186
    // (job 107041748555) dead-ended both school onboarding flows here: the
    // tenant-level answer was a bare 409 rendered as "Something changed
    // while you were working".
    const res = await api.activateFreePlan(tid, learnerId);
    setBusy(false);
    if (res.status === "success") {
      setSelected("free");
      setFreeDone(true);
      return;
    }
    const verdict = subscriptionActiveVerdict(res.error);
    if (verdict && verdict.learnerId === learnerId && verdict.plan) {
      // Server-confirmed for THIS learner: a live paid/sponsored plan already
      // covers them. Free is not applied (nothing is downgraded); render the
      // same plan-active done-state a resumed wizard shows and continue.
      setCoveredByPlan(verdict.plan);
      learnerPlanR.reload();
      return;
    }
    if (verdict) {
      // A tenant-level verdict (a billing-svc that predates per-learner
      // coverage) says nothing about this child. Re-read THIS learner's plan
      // — live paid coverage completes the step through serverPaidActive —
      // and otherwise say honestly that Free was not saved.
      learnerPlanR.reload();
    }
    setActionError(errorText(res.error, tp("freeErr")));
    setFreeRecovery(true);
    setFreeErrorRef(process.env.EXPO_PUBLIC_ENV !== "production" ? supportRefText(res.error) : null);
  };

  // ---- Paid, non-iOS: real Stripe Checkout in the device browser ----
  const startCheckout = async (plan: "pro" | "premium") => {
    if (busy) return;
    if (!EXTERNAL_CHECKOUT_ENABLED) return; // defense in depth (store policy)
    if (!consented) {
      setActionError(tb("agreeTermsFirst"));
      return;
    }
    setBusy(true);
    setActionError(null);
    const res = await api.startLearnerCheckout(tid, {
      planId: plan,
      learnerId,
      termsAccepted: consented,
    });
    setBusy(false);
    if (res.status !== "success" || !res.data?.checkoutUrl) {
      setActionError(errorText(res.error, tp("checkoutErr")));
      return;
    }
    try {
      await Linking.openURL(res.data.checkoutUrl);
      setAwaitingPayment(true);
    } catch {
      setActionError(tb("checkoutOpenFailed"));
    }
  };

  // ---- Paid, iOS: StoreKit purchase, server-verified before any entitlement ----
  const purchaseWithStoreKit = async (plan: "pro" | "premium") => {
    if (iapBusy) return;
    if (!consented) {
      setActionError(tb("agreeTermsFirst"));
      return;
    }
    setActionError(null);
    setIapBusy(true);
    const purchase = await requestPurchase(APPLE_SKU[plan]);
    if (!purchase.ok) {
      setIapBusy(false);
      if (purchase.code !== "IAP_CANCELLED") setActionError(purchase.error);
      return;
    }
    // Server verification is authoritative — the entitlement exists only after
    // billing-svc verified the JWS. The onboarding learner is the association.
    const verify = await api.verifyApplePurchase(tid, plan, purchase.value.signedTransaction, learnerId);
    setIapBusy(false);
    if (verify.status !== "success") {
      // Do NOT finish the transaction on rejection — StoreKit re-surfaces it.
      setActionError(errorText(verify.error, tb("verifyFailed")));
      return;
    }
    const acknowledgement = await finishTransaction(purchase.value);
    if (!acknowledgement.ok) {
      // Entitlement is already durable server-side; surface the ack failure.
      setActionError(acknowledgement.error);
    }
    setVerifiedPlan(plan);
    learnerPlanR.reload();
  };

  // Restore previously purchased subscriptions (App Store requirement wherever
  // a purchase UI is shown). Completion still flows through server truth.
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
      setActionError(tb("noPreviousPurchases"));
      return;
    }
    const res = await api.restoreApplePurchases(tid, restored.value.map((p) => p.signedTransaction));
    setRestoring(false);
    if (res.status !== "success") {
      setActionError(errorText(res.error, tb("restoreFailed")));
      return;
    }
    const verifiedIds = new Set(res.data?.verifiedTransactionIds ?? []);
    await Promise.all(
      restored.value.filter((p) => verifiedIds.has(p.transactionId)).map((p) => finishTransaction(p)),
    );
    learnerPlanR.reload();
  };

  // ---- Paid, Play-distributed Android: Google Play Billing, server-verified ----
  // Same honesty rules as Billing.tsx: the entitlement exists only after
  // billing-svc verified the purchaseToken (and the SERVER acknowledges —
  // this client never does). PENDING renders the honest pending card; RTDN
  // and the foreground re-read finish it.
  const purchaseWithGooglePlay = async (plan: "pro" | "premium") => {
    if (playBusy) return;
    if (!consented) {
      setActionError(tb("agreeTermsFirst"));
      return;
    }
    setActionError(null);
    setPlayBusy(true);
    const offersRes = playProducts.find((p) => p.sku === GOOGLE_SKU[plan]) ?? null;
    const offer = offersRes ? defaultOfferFor(offersRes, GOOGLE_BASE_PLAN_ID) : null;
    const purchase = await launchPurchase(GOOGLE_SKU[plan], offer?.offerToken);
    if (!purchase.ok) {
      setPlayBusy(false);
      if (purchase.code === "IAP_PENDING") {
        setPlayPending(true);
        learnerPlanR.reload();
        return;
      }
      if (purchase.code !== "IAP_CANCELLED") setActionError(purchase.error);
      return;
    }
    const verify = await api.verifyGooglePurchase(
      tid, plan, purchase.value.purchaseToken, purchase.value.productId, learnerId, consented,
    );
    setPlayBusy(false);
    if (verify.status !== "success" || !verify.data?.verified) {
      // Token retained (module-local + at Google) — honest error, retryable.
      setActionError(errorText(verify.error, tb("verifyFailedTokenKept")));
      return;
    }
    if (verify.data.pending) {
      setPlayPending(true);
      learnerPlanR.reload();
      return;
    }
    setVerifiedPlan(plan);
    learnerPlanR.reload();
  };

  // Restore parity on the Play rail — an empty result is neutral (AC-23):
  // it renders as a plain notice, never in the error box.
  const restoreWithGooglePlay = async () => {
    if (restoring) return;
    setActionError(null);
    setRestoreNotice(null);
    setRestoring(true);
    const owned = await queryPurchases();
    if (!owned.ok) {
      setRestoring(false);
      setActionError(owned.error);
      return;
    }
    if (owned.value.length === 0) {
      setRestoring(false);
      setRestoreNotice(tb("noPreviousPurchasesGoogle"));
      return;
    }
    const res = await api.restoreGooglePurchases(
      tid,
      owned.value.map((p) => p.purchaseToken).slice(0, 25),
    );
    setRestoring(false);
    if (res.status !== "success") {
      setActionError(errorText(res.error, tb("restoreFailed")));
      return;
    }
    learnerPlanR.reload();
  };

  // ---------------------------------------------------------------- render

  // Server shows a live paid plan for this learner, StoreKit verify confirmed
  // one, or Free activation answered "this learner is already covered": the
  // plan step is complete for this child — say so and continue.
  if (serverPaidActive || verifiedPlan || coveredByPlan) {
    const activeName =
      (serverPaidActive && lp ? lp.displayName : null) ??
      plans.find((p) => p.id === (verifiedPlan ?? coveredByPlan))?.name ??
      verifiedPlan ??
      coveredByPlan ??
      "";
    return (
      <View>
        <View style={s.doneBadge}>
          <Icon name="check" size={16} color={C.teal} strokeWidth={2.8} />
        </View>
        <Text style={s.title}>{tb("planActive", { plan: activeName })}</Text>
        {lp?.priceLabel ? <Text style={s.sub}>{lp.priceLabel}</Text> : null}
        <View style={{ marginTop: 18 }}>
          <GradientButton label={tp("freeDoneCta")} onPress={() => onDone({ freeChosen: false })} testID="onboarding-plan-continue-assessment" />
        </View>
      </View>
    );
  }

  // Free confirmed by the server — show exactly what Free includes, then continue.
  if (freeDone) {
    return (
      <View>
        <View style={s.doneBadge}>
          <Icon name="shield" size={16} color={C.teal} />
        </View>
        <Text style={s.title}>{tp("freeDoneTitle")}</Text>
        <Text style={s.sub}>{tp("freeDoneBody")}</Text>
        <View style={{ marginTop: 12, gap: 8 }}>
          {[
            // Free has no learner cap — each learner you add starts on Free
            // with their own profile (per-learner billing model; web parity).
            tp("learnerUncappedFree"),
            tp("freeTutors"),
            tp("weeklyMinutes", { minutes: freePlan?.weeklyInstructionMinutes ?? 60 }),
            tp("noCardNote"),
          ].map((f) => (
            <View key={f} style={s.featRow}>
              <Icon name="check" size={14} color={C.teal} strokeWidth={2.6} />
              <Text style={s.featText}>{f}</Text>
            </View>
          ))}
        </View>
        <View style={{ marginTop: 18 }}>
          <GradientButton label={tp("freeDoneCta")} onPress={() => onDone({ freeChosen: true })} testID="onboarding-plan-continue-assessment" />
        </View>
      </View>
    );
  }

  // Browser checkout in flight — honest pending state; only the re-read
  // server plan (effect above + serverPaidActive branch) ends the wait.
  if (awaitingPayment) {
    return (
      <View>
        <View style={s.waitCard} accessibilityLiveRegion="polite">
          <ActivityIndicator color={C.warnInk} />
          <Text style={s.waitTitle}>{tb("waitingPayment")}</Text>
          <Text style={s.waitBody}>{tb("waitingBody")}</Text>
        </View>
        <View style={{ flexDirection: "row", gap: 10, marginTop: 12 }}>
          <OutlineButton label={tb("checkAgain")} onPress={() => learnerPlanR.reload()} />
          <OutlineButton label={tb("backToPlans")} tint={C.muted} onPress={() => setAwaitingPayment(false)} />
        </View>
      </View>
    );
  }

  // Play purchase accepted but payment still PENDING (cash/carrier/approval
  // methods) — honest pending card, NO retry button; RTDN completes it
  // server-side and the foreground re-read (effect above) finishes the step.
  if (playPending) {
    return (
      <View>
        <View style={s.waitCard} accessibilityLiveRegion="polite" testID="recovery-purchase-pending">
          <ActivityIndicator color={C.warnInk} />
          <Text style={s.waitTitle}>{trc("purchasePendingTitle")}</Text>
          <Text style={s.waitBody}>{trc("purchasePendingBody")}</Text>
        </View>
        <View style={{ flexDirection: "row", gap: 10, marginTop: 12 }}>
          <OutlineButton label={tb("checkAgain")} onPress={() => learnerPlanR.reload()} />
          <OutlineButton label={tb("backToPlans")} tint={C.muted} onPress={() => setPlayPending(false)} />
        </View>
      </View>
    );
  }

  return (
    <View>
      <Text style={s.eyebrow}>{tp("eyebrow")}</Text>
      <Text style={s.title}>{tp("title")}</Text>
      <Text style={s.sub}>{tp("subtitle")}</Text>

      <DataState<BillingPlan[]> r={plansR} isEmpty={(d) => !d || d.length === 0}>
        {() => (
          <View>
            <View style={{ gap: 10, marginTop: 8 }} accessibilityRole="radiogroup">
              {selectable.map((p) => {
                const on = selected === p.id;
                return (
                  <Pressable
                    key={p.id}
                    onPress={() => pick(p.id as SelfServeId)}
                    accessibilityRole="radio"
                    accessibilityState={{ selected: on, checked: on }}
                    style={[s.plan, on && s.planOn]}
                    testID={`onboarding-plan-${p.id}`}
                  >
                    <View style={s.planHead}>
                      <Text style={s.planName}>{p.name}</Text>
                      <View style={[s.radio, on && s.radioOn]}>
                        {on ? <Icon name="check" size={12} color="#fff" strokeWidth={2.8} /> : null}
                      </View>
                    </View>
                    <Text style={s.planPrice}>{cardPriceLabel(p)}</Text>
                    <View style={{ marginTop: 8, gap: 5 }}>
                      {p.features.slice(0, 4).map((f) => (
                        <View key={f} style={s.featRow}>
                          <Icon name="check" size={13} color={C.teal} strokeWidth={2.6} />
                          <Text style={s.featText}>{f}</Text>
                        </View>
                      ))}
                    </View>
                  </Pressable>
                );
              })}
            </View>

            {enterprise ? (
              <View style={s.enterprise}>
                <Icon name="students" size={15} color={C.slateMuted} />
                <Text style={s.enterpriseText}>
                  <Text style={s.enterpriseName}>{enterprise.name}</Text> — {tp("enterpriseBody")}
                </Text>
              </View>
            ) : null}

            {!selected ? <Text style={s.choosePrompt}>{tp("choosePrompt")}</Text> : null}

            {/* ---- Free ---- */}
            {selected === "free" ? (
              <View style={{ marginTop: 16 }}>
                <GradientButton
                  label={busy ? tp("freeActivating") : tp("freeCta")}
                  onPress={busy ? undefined : continueFree}
                  testID="onboarding-plan-free-continue"
                />
              </View>
            ) : null}

            {/* ---- Paid: trial terms + explicit consent ---- */}
            {isPaid && chosenDef ? (
              <View style={s.trialBox}>
                {!isIos && chosenDef.trialDays === 0 && (selected === "pro" || selected === "premium") ? (
                  <FamilyTrialButton key={learnerId + selected} learnerId={learnerId} planId={selected}
                    onContinue={() => onDone({ freeChosen: false })} />
                ) : chosenDef.trialDays > 0 ? <>
                <Text style={s.trialTitle}>{tp("trialTitle", { plan: chosenDef.name })}</Text>
                <View style={{ marginTop: 8, gap: 6 }}>
                  <Text style={s.trialLine}>{tp("trialLength", { days: chosenDef.trialDays })}</Text>
                  <Text style={s.trialLine}>{tp("trialIncludes", { plan: chosenDef.name })}</Text>
                  {!isStoreRail ? <Text style={[s.trialLine, s.trialStrong]}>{tp("trialCard")}</Text> : null}
                  <Text style={s.trialLine}>{tp("trialBilling", { date: billingStartLabel })}</Text>
                  {!isStoreRail ? <Text style={s.trialLine}>{tp("trialCancel")}</Text> : null}
                </View>

                </> : null}
                <Text style={s.trialTitle}>{tp("subscribeSeparately")}</Text>
                <Pressable
                  onPress={() => setConsented((v) => !v)}
                  accessibilityRole="checkbox"
                  accessibilityState={{ checked: consented }}
                  style={s.consentRow}
                >
                  <View style={[s.checkbox, consented && s.checkboxOn]}>
                    {consented ? <Icon name="check" size={12} color="#fff" strokeWidth={2.8} /> : null}
                  </View>
                  <Text style={s.consentText}>
                    {isStoreRail
                      ? (() => {
                          const sp = storePriceFor(selected);
                          if (!sp) return tb("consentStoreDefault");
                          return chosenDef.trialDays > 0
                            ? tb("consentStoreTrialWithPrice", { price: sp, days: chosenDef.trialDays })
                            : tb("consentStoreWithPrice", { price: sp });
                        })()
                      : chosenDef.trialDays === 0
                        ? tp("paidCheckoutConsent")
                        : tp("consentLabel", { price: monthlyPrice(chosenDef), date: billingStartLabel })}
                  </Text>
                </Pressable>

                {/* iOS StoreKit hint: the App Store handles payment; the server verifies. */}
                {isIos && iapOk ? (
                  <View style={s.storeHint}>
                    <Icon name="lock" size={14} color={C.slateMuted} />
                    <Text style={s.storeHintText}>
                      {applePriceFor(selected)
                        ? tb("appStorePurchaseWithPrice", { price: applePriceFor(selected)! })
                        : tb("appStorePurchase")}
                    </Text>
                  </View>
                ) : null}

                {/* Android Play hint: Google Play handles payment; the server verifies. */}
                {playOk ? (
                  <View style={s.storeHint}>
                    <Icon name="lock" size={14} color={C.slateMuted} />
                    <Text style={s.storeHintText}>
                      {playPriceFor(selected)
                        ? tb("googlePlayPurchaseWithPrice", { price: playPriceFor(selected)! })
                        : tb("googlePlayPurchase")}
                    </Text>
                  </View>
                ) : null}

                {/* A store build with no working store rail and no external-link
                    entitlement: the honest web-fallback — Free remains
                    available to continue. */}
                {(isIos && !iapOk) || (playRail && !playOk) ? (
                  <View style={s.storeHint}>
                    <Icon name="lock" size={14} color={C.slateMuted} />
                    <Text style={s.storeHintText}>{tb("startPlanWeb")}</Text>
                  </View>
                ) : null}

                {isStoreRail && (selected === "pro" || selected === "premium") ? (
                  <SubscriptionDisclosure
                    store={isIos && iapOk ? "apple" : "google"}
                    planName={chosenDef.name}
                    storePrice={storePriceFor(selected)}
                    billingPeriod={chosenDef.interval === "year" ? "year" : "month"}
                    trialDays={chosenDef.trialDays}
                    testID="plan-step-subscription-disclosure"
                  />
                ) : null}

                {(EXTERNAL_CHECKOUT_ENABLED || iapOk || playOk) && (selected === "pro" || selected === "premium") ? (
                  <View style={{ marginTop: 14 }}>
                    <GradientButton
                      label={
                        iapBusy
                          ? tb("confirmingAppStore")
                          : playBusy
                            ? tb("confirmingGooglePlay")
                            : busy
                              ? tp("paidRedirecting")
                              : (isIos && iapOk) || playOk
                                ? tb("startPlan", { plan: chosenDef.name })
                                : tp("paidCta")
                      }
                      onPress={
                        iapBusy || playBusy || busy
                          ? undefined
                          : isIos && iapOk
                            ? () => void purchaseWithStoreKit(selected)
                            : playOk
                              ? () => void purchaseWithGooglePlay(selected)
                              : () => void startCheckout(selected)
                      }
                      style={!consented || iapBusy || playBusy || busy ? { opacity: 0.55 } : undefined}
                    />
                  </View>
                ) : null}

                {iapOk || playOk ? (
                  <Pressable
                    onPress={iapOk ? restoreWithStoreKit : restoreWithGooglePlay}
                    disabled={restoring}
                    accessibilityRole="button"
                    accessibilityLabel={tb("restorePreviousA11y")}
                    style={s.restoreRow}
                  >
                    <Text style={s.restoreText}>{restoring ? tb("restoring") : tb("restorePurchases")}</Text>
                  </Pressable>
                ) : null}

                {/* Neutral restore outcome — not an error (AC-23). */}
                {restoreNotice ? (
                  <View style={s.storeHint} accessibilityLiveRegion="polite">
                    <Icon name="check" size={14} color={C.slateMuted} />
                    <Text style={s.storeHintText}>{restoreNotice}</Text>
                  </View>
                ) : null}
              </View>
            ) : null}

            {actionError ? (
              <View style={s.errBox} accessibilityLiveRegion="polite" testID="onboarding-plan-error">
                <Text style={s.errText}>{actionError}</Text>
                {freeRecovery && freeErrorRef ? (
                  <Text style={s.errRef} testID="onboarding-plan-error-ref">
                    {freeErrorRef}
                  </Text>
                ) : null}
                {/* Checkout trouble is never a dead end: Free stays one tap away
                    (explicit choice — activation is still server-confirmed). */}
                {isPaid ? (
                  <Pressable onPress={busy ? undefined : continueFree} accessibilityRole="button" style={s.freeInstead}>
                    <Text style={s.freeInsteadText}>{tp("continueFreeInstead")}</Text>
                  </Pressable>
                ) : null}
                {/* Nor is a failed Free choice: the $0 choice stays selected
                    with its CTA above for a retry, and this re-reads THIS
                    learner's plan from the server — live coverage completes
                    the step, anything else leaves Free one tap away. */}
                {freeRecovery ? (
                  <Pressable
                    onPress={() => {
                      setActionError(null);
                      setFreeRecovery(false);
                      setFreeErrorRef(null);
                      learnerPlanR.reload();
                    }}
                    accessibilityRole="button"
                    style={s.freeInstead}
                    testID="onboarding-plan-recheck"
                  >
                    <Text style={s.freeInsteadText}>{tb("checkAgain")}</Text>
                  </Pressable>
                ) : null}
                {/* A failed Free save never ends onboarding: the parent keeps
                    going honestly — no plan is claimed, it is chosen later. */}
                {freeRecovery ? (
                  <>
                    <Text style={s.errText}>{tp("freeErrContinueNote")}</Text>
                    <Pressable
                      onPress={() => onDone({ freeChosen: false })}
                      accessibilityRole="button"
                      style={s.freeInstead}
                      testID="onboarding-plan-free-error-continue"
                    >
                      <Text style={s.freeInsteadText}>{tp("continueFreeInstead")}</Text>
                    </Pressable>
                  </>
                ) : null}
              </View>
            ) : null}
          </View>
        )}
      </DataState>
    </View>
  );
}

const s = StyleSheet.create({
  eyebrow: { fontWeight: "800", fontSize: 11, color: C.slateMutedLight, letterSpacing: 1, marginBottom: 5 },
  title: { fontFamily: FONT.heading, fontWeight: "700", fontSize: 24, color: C.slateInk },
  sub: { fontSize: 14, color: C.slateMuted, marginTop: 4, marginBottom: 8, lineHeight: 20, fontFamily: FONT.adultRegular },
  plan: { backgroundColor: C.card, borderWidth: 1.5, borderColor: C.slateBorder, borderRadius: RADIUS.card, padding: 15, ...shadow(2) },
  planOn: { borderColor: C.primary, backgroundColor: C.primaryWash },
  planHead: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  planName: { fontFamily: FONT.headingMd, fontWeight: "700", fontSize: 16.5, color: C.slateInk },
  planPrice: { fontSize: 13, color: C.slateMuted, fontWeight: "700", marginTop: 3 },
  radio: { width: 22, height: 22, borderRadius: 11, borderWidth: 2, borderColor: C.slateBorder, alignItems: "center", justifyContent: "center" },
  radioOn: { backgroundColor: C.primary, borderColor: C.primary },
  featRow: { flexDirection: "row", alignItems: "flex-start", gap: 7 },
  featText: { flex: 1, fontSize: 12.5, color: C.slateInk2, fontWeight: "600", lineHeight: 17 },
  enterprise: { flexDirection: "row", alignItems: "flex-start", gap: 9, borderWidth: 1, borderColor: C.slateBorder, borderStyle: "dashed", borderRadius: RADIUS.md, padding: 12, marginTop: 10 },
  enterpriseText: { flex: 1, fontSize: 12.5, color: C.slateMuted, lineHeight: 18 },
  enterpriseName: { fontWeight: "800", color: C.slateInk2 },
  choosePrompt: { textAlign: "center", fontSize: 13, fontWeight: "700", color: C.slateMuted, marginTop: 14 },
  trialBox: { borderWidth: 1, borderColor: C.primaryBorderSoft, backgroundColor: C.primaryWash2, borderRadius: RADIUS.card, padding: 15, marginTop: 16 },
  trialTitle: { fontFamily: FONT.headingMd, fontWeight: "600", fontSize: 15.5, color: C.slateInk },
  trialLine: { fontSize: 13, color: C.slateInk2, fontWeight: "600", lineHeight: 18 },
  trialStrong: { fontWeight: "800", color: C.slateInk },
  consentRow: { flexDirection: "row", alignItems: "flex-start", gap: 10, marginTop: 12, backgroundColor: C.card, borderWidth: 1, borderColor: C.slateBorder, borderRadius: RADIUS.md, padding: 12, minHeight: TARGET.min },
  checkbox: { width: 22, height: 22, borderRadius: 6, borderWidth: 2, borderColor: C.slateBorder, alignItems: "center", justifyContent: "center", marginTop: 1, backgroundColor: C.card },
  checkboxOn: { backgroundColor: C.primary, borderColor: C.primary },
  consentText: { flex: 1, fontSize: 12.5, color: C.slateInk2, fontWeight: "600", lineHeight: 18 },
  storeHint: { flexDirection: "row", alignItems: "flex-start", gap: 9, marginTop: 12 },
  storeHintText: { flex: 1, fontSize: 12, color: C.slateMuted, fontWeight: "600", lineHeight: 17 },
  restoreRow: { alignItems: "center", paddingVertical: 12, marginTop: 4, minHeight: TARGET.min, justifyContent: "center" },
  restoreText: { fontSize: 13.5, fontWeight: "800", color: C.primary },
  waitCard: { backgroundColor: C.warnWash, borderWidth: 1, borderColor: C.warnBorderSand, borderRadius: RADIUS.card, padding: 16, alignItems: "flex-start", gap: 8 },
  waitTitle: { fontFamily: FONT.headingMd, fontWeight: "600", fontSize: 15.5, color: C.warnInk },
  waitBody: { fontSize: 13, color: C.warnInk, fontWeight: "600", lineHeight: 18 },
  errBox: { backgroundColor: C.dangerWash, borderWidth: 1, borderColor: C.dangerBorder, borderRadius: RADIUS.md, padding: 13, marginTop: 14 },
  errText: { color: C.dangerInk, fontWeight: "700", fontSize: 13, lineHeight: 18 },
  errRef: { color: C.dangerInk, fontWeight: "600", fontSize: 12, lineHeight: 16, marginTop: 4, fontFamily: FONT.adultRegular },
  freeInstead: { marginTop: 10, minHeight: 44, justifyContent: "center" },
  freeInsteadText: { fontWeight: "800", fontSize: 13, color: C.primary },
  doneBadge: { width: 44, height: 44, borderRadius: RADIUS.md, backgroundColor: C.successWash, borderWidth: 1, borderColor: C.successBorder, alignItems: "center", justifyContent: "center", marginBottom: 12 },
});
