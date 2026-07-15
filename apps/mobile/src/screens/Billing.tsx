import * as React from "react";
import { View, Text, Pressable, StyleSheet, Platform, Linking, AppState } from "react-native";
import { C, FONT, RADIUS, shadow } from "@mobile/theme";
import { api } from "@mobile/shared";
import type {
  BillingState, BillingPlan, PlanId, Learner,
  LearnerPlanInfo, LearnerUsageInfo, LearnerSubjectsInfo,
} from "@mobile/shared";
import { useApp, useSessionTenantId, useSessionUserId } from "@mobile/AppContext";
import { useData, present } from "@mobile/useData";
import { useTranslations } from "@mobile/i18n";
import { DataState } from "@mobile/components/StateKit";
import { GradientButton, OutlineButton } from "@mobile/components/ui";
import { Icon } from "@mobile/icons";
import { getProducts, requestPurchase, restorePurchases, finishTransaction, iapSupported, type IapProduct } from "@mobile/lib/iap";

/**
 * StoreKit product ids for the self-serve plans (must match the server's
 * APPLE_PRODUCT_TO_PLAN registry in billing-svc lib/apple.ts and the App
 * Store Connect configuration). Purchases run through StoreKit on iOS; the
 * signed transaction is verified server-side before any entitlement.
 */
const APPLE_SKU: Record<"pro" | "premium", string> = {
  pro: "aivo.pro.monthly",
  premium: "aivo.premium.monthly",
};

/**
 * Store-policy gate for external purchase links (Stripe Checkout / Billing
 * Portal opened in the device browser). Apple requires the StoreKit
 * "External Purchase Link" entitlement
 * (com.apple.developer.storekit.external-purchase-link) before an iOS app may
 * steer users to an outside payment flow — shipping the deep link without it
 * is an App Review rejection (guideline 3.1.1). Until that entitlement is
 * granted and wired into the iOS build, iOS renders an honest "start on the
 * web" state instead of silently deep-linking Stripe. Android and the web
 * preview have no such restriction.
 */
const EXTERNAL_CHECKOUT_ENABLED = Platform.OS !== "ios";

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
export function Billing({ tablet }: { tablet?: boolean }) {
  const { setScreen } = useApp();
  const t = useTranslations("mobile.pages.billing");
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

  const [selected, setSelected] = React.useState<PlanId | null>(null);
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
  const needsCheckout = !activePlan || activePlan === "free";
  // (needsCheckout ⇒ activePlan is free/null, and switchable ⇒ chosen is
  // pro/premium, so a checkout target can never equal the active plan.)
  const checkoutFlow = needsCheckout && switchable(chosen);

  // Consent is REAL state from the checkbox row below — never implied by a
  // button tap and never hardcoded: billing-svc rejects checkout outright
  // without termsAccepted (mirrors the web's per-plan consent checkbox).
  const [termsAgreed, setTermsAgreed] = React.useState(false);
  const [checkoutLearnerId, setCheckoutLearnerId] = React.useState<string | null>(null);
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
  const consentCopy = chosenDef
    ? chosenDef.trialDays > 0
      ? t("consentTrial", { price: chosenDef.priceLabel, days: chosenDef.trialDays })
      : t("consentNoTrial", { price: chosenDef.priceLabel })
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
        (res.status === "error" && res.error?.message) ||
          t("checkoutUnavailable"),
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

  // Load localized StoreKit prices once the iOS checkout flow is in view.
  React.useEffect(() => {
    if (!iapOk || !checkoutFlow) return;
    let alive = true;
    (async () => {
      const res = await getProducts([APPLE_SKU.pro, APPLE_SKU.premium]);
      if (alive && res.ok) setIapProducts(res.value);
    })();
    return () => { alive = false; };
  }, [iapOk, checkoutFlow]);

  const applePriceFor = (plan: "pro" | "premium"): string | null =>
    iapProducts.find((p) => p.sku === APPLE_SKU[plan])?.localizedPrice ?? null;

  const purchaseWithStoreKit = async (plan: "pro" | "premium") => {
    if (iapBusy) return;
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
    setIapBusy(true);
    const purchase = await requestPurchase(APPLE_SKU[plan]);
    if (!purchase.ok) {
      setIapBusy(false);
      // A user-cancelled purchase is not an error to surface loudly.
      if (purchase.code !== "IAP_CANCELLED") setActionError(purchase.error);
      return;
    }
    // Server verification is authoritative — the entitlement is written only
    // after billing-svc verifies the JWS against Apple's cert chain.
    const verify = await api.verifyApplePurchase(tid, plan, purchase.value.signedTransaction, checkoutLearner);
    setIapBusy(false);
    if (verify.status !== "success") {
      // Do NOT finish the transaction on a server rejection — StoreKit will
      // re-surface it so a transient failure can be retried/verified later.
      setActionError(
        (verify.status === "error" && verify.error?.message) ||
          t("verifyFailed"),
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
        (res.status === "error" && res.error?.message) || t("restoreFailed"),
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
        (res.status === "error" && res.error?.message) ||
          t("portalUnavailable"),
      );
      return;
    }
    try {
      await Linking.openURL(res.data.portalUrl);
    } catch {
      setActionError(t("portalOpenFailed"));
    }
  };

  const apply = async () => {
    if (!chosen || switching || startingCheckout) return;
    if (chosen === activePlan) { flash(t("alreadyOnPlan", { plan: planName(chosen) })); return; }
    if (!switchable(chosen)) {
      flash(t("manageFreeEnterprise"));
      return;
    }
    // FREE (or no-subscription) tenants have nothing to "change": the only
    // honest path to Pro/Premium is a real purchase. On iOS that's StoreKit
    // (server-verified); elsewhere it's Stripe Checkout. changePlan is never
    // reached here — billing-svc 404s it, and the parent used to see a
    // misleading "couldn't switch" error.
    if (needsCheckout) {
      if (isIos && iapOk) { await purchaseWithStoreKit(chosen); return; }
      await startCheckout(chosen);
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

  // The CTA hides while we wait on payment confirmation, and on iOS the
  // checkout CTA is replaced by the honest web-fallback card (store policy).
  // The CTA shows for: any non-iOS flow (Stripe), an in-app iOS StoreKit
  // purchase (iapOk), or a live Pro⇄Premium switch. It is hidden only when an
  // iOS build has NO StoreKit AND no external-checkout entitlement (the honest
  // web-fallback renders instead), or while awaiting a browser checkout.
  const iosPurchaseFlow = checkoutFlow && isIos && iapOk;
  const showCta = !awaitingPayment && (EXTERNAL_CHECKOUT_ENABLED || iosPurchaseFlow || !checkoutFlow);

  // ---- Per-learner plan management (web /parent/billing/upgrade parity) ----
  // The web page receives the learner from the deep-link URL; the phone has no
  // URL routing, so the section carries its own learner picker (the same
  // structural picker every guardian screen uses — see ALLOW_API_DIVERGENCE).
  // parentId comes from the fail-closed session hook above (line ~62) and
  // learnersR is the same read the plan cards use — no second fetch, no
  // persona-literal fallback.
  const learnerList = learnersR.data ?? [];
  const [learnerSel, setLearnerSel] = React.useState<string | null>(null);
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

  const lp = learnerPlanR.status === "success" ? learnerPlanR.data : undefined;
  const usage = usageR.status === "success" ? usageR.data : undefined;
  const limitMins = usage?.weeklyLimitSeconds != null ? Math.round(usage.weeklyLimitSeconds / 60) : null;
  const usedMins = usage ? Math.round(usage.usedSeconds / 60) : 0;
  const usagePct = limitMins ? Math.min(100, Math.round((usedMins / limitMins) * 100)) : 0;
  const periodEnd = lp?.currentPeriodEnd ? new Date(lp.currentPeriodEnd).toDateString() : null;

  return (
    <View>
      <Pressable onPress={() => setScreen("settings")} style={s.back} accessibilityRole="button">
        <View style={{ transform: [{ rotate: "180deg" }] }}><Icon name="chevron" size={15} color={C.muted} /></View>
        <Text style={s.backText}>{t("settings")}</Text>
      </Pressable>

      <Text style={s.title}>{t("title")}</Text>
      <Text style={s.sub}>{t("sub")}</Text>

      {banner ? <View style={s.banner} accessibilityLiveRegion="polite"><Text style={s.bannerText}>✓ {banner}</Text></View> : null}

      <DataState<BillingState | undefined> r={subR} isEmpty={(d) => !d}>
        {(state) => (
          <View style={s.current}>
            <View style={{ flex: 1 }}>
              <View style={s.curRow}>
                <Text style={s.curName}>{t("planLabel", { plan: planName(state!.plan) })}</Text>
                <View style={s.activePill}><Text style={s.activeText}>{state!.status === "active" ? t("active") : state!.status.replace(/_/g, " ")}</Text></View>
              </View>
              <Text style={s.curMeta}>
                {t("renews", { date: new Date(state!.renewsAt).toDateString() })}
                {state!.paymentMethod ? ` · ${state!.paymentMethod.brand} ····${state!.paymentMethod.last4}` : ""}
              </Text>
            </View>
          </View>
        )}
      </DataState>

      {/* Live subscriptions manage card / cancel / invoices in the real Stripe
          Billing Portal. iOS hides the external link (store policy) and says
          where to go instead — never a dead end, never a fake portal. */}
      {switchable(activePlan) ? (
        EXTERNAL_CHECKOUT_ENABLED ? (
          <View style={{ marginTop: 10 }}>
            <OutlineButton label={portalBusy ? t("openingPortal") : t("manageBilling")} onPress={openPortal} />
          </View>
        ) : (
          <Text style={s.webHint}>{t("manageBillingWeb")}</Text>
        )
      ) : null}

      <Text style={s.section}>{t("choosePlan")}</Text>
      <DataState<BillingPlan[]> r={plansR} isEmpty={(d) => !d || d.length === 0}>
        {(list) => (
          <View style={[s.plans, tablet && { flexDirection: "row" }]}>
            {list.map((p) => {
              const isChosen = chosen === p.id;
              return (
                <Pressable
                  key={p.id}
                  // Selecting a different plan resets BOTH consent affordances:
                  // the two-tap confirm (live switch) and the checkout checkbox
                  // (consent is per plan, exactly like the web).
                  onPress={() => { setSelected(p.id); setConfirming(false); setTermsAgreed(false); setActionError(null); }}
                  accessibilityRole="button"
                  style={[s.plan, tablet && { flex: 1 }, isChosen && s.planActive]}
                >
                  <View style={s.planHead}>
                    <Text style={s.planName}>{p.name}</Text>
                    <View style={[s.radio, isChosen && s.radioOn]}>{isChosen ? <Icon name="check" size={12} color="#fff" strokeWidth={2.8} /> : null}</View>
                  </View>
                  <View style={{ flexDirection: "row", alignItems: "flex-end", gap: 2, marginTop: 4 }}>
                    <Text style={s.price}>${p.pricePerMonth}</Text>
                    <Text style={s.cadence}>{p.pricePerMonth > 0 ? t("perMonth") : ""}</Text>
                  </View>
                  {p.current ? <Text style={s.currentTag}>{t("currentPlan")}</Text> : null}
                  <View style={{ marginTop: 10, gap: 6 }}>
                    {p.features.map((f) => (
                      <View key={f} style={s.featRow}><Icon name="check" size={13} color={C.teal} strokeWidth={2.6} /><Text style={s.featText}>{f}</Text></View>
                    ))}
                  </View>
                </Pressable>
              );
            })}
          </View>
        )}
      </DataState>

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
            <OutlineButton label={t("checkAgain")} onPress={() => { subR.reload(); plansR.reload(); }} />
            <OutlineButton label={t("backToPlans")} tint={C.muted} onPress={() => setAwaitingPayment(false)} />
          </View>
        </View>
      ) : null}

      {/* Free → paid consent block (Android / web preview). The checkbox is a
          REAL affordance — the CTA stays disabled until it's checked, mirroring
          the web's per-plan consent checkbox semantics. */}
      {checkoutFlow && (EXTERNAL_CHECKOUT_ENABLED || iosPurchaseFlow) && !awaitingPayment ? (
        <View style={s.checkoutBox}>
          {chosenDef && chosenDef.trialDays > 0 ? (
            <Text style={s.trialNote}>
              {t("trialNote", { days: chosenDef.trialDays })}
            </Text>
          ) : null}
          {learnersR.status === "error" ? (
            <Pressable onPress={learnersR.reload} style={s.learnerRetry} accessibilityRole="button">
              <Icon name="refresh" size={13} color="#DC2626" />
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
            <Text style={s.consentText}>{consentCopy}</Text>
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

      {/* iOS store-policy fallback: no StoreKit available in this build AND no
          external-purchase-link entitlement — the honest truth, never a fake
          purchase UI. */}
      {checkoutFlow && !EXTERNAL_CHECKOUT_ENABLED && !iapOk && !awaitingPayment ? (
        <View style={s.webFallback}>
          <Icon name="lock" size={15} color={C.muted} />
          <Text style={s.webFallbackText}>
            {t("startPlanWeb")}
          </Text>
        </View>
      ) : null}

      {actionError ? (
        <View style={s.errBanner} accessibilityLiveRegion="polite">
          <Text style={s.errText}>{actionError}</Text>
        </View>
      ) : null}

      {showCta ? (
        <View style={{ marginTop: 18 }}>
          <GradientButton
            label={
              switching
                ? t("switching")
                : iapBusy
                  ? t("confirmingAppStore")
                  : startingCheckout
                    ? t("openingCheckout")
                    : iosPurchaseFlow
                      ? `${t("startPlan", { plan: planName(chosen) })}${applePriceFor(chosen as "pro" | "premium") ? ` · ${applePriceFor(chosen as "pro" | "premium")}` : ""}`
                      : checkoutFlow
                        ? t("startPlanCheckout", { plan: planName(chosen) })
                        : confirming && chosen && switchable(chosen)
                          ? t("confirmPrice", { plan: planName(chosen) })
                          : chosen && chosen !== activePlan
                            ? t("switchTo", { plan: planName(chosen) })
                            : t("keepPlan", { plan: planName(activePlan) })
            }
            onPress={apply}
            // Checkout stays visually disabled until the consent box is checked
            // (and a learner is resolved); apply() re-checks and explains why.
            style={(checkoutFlow && !checkoutReady) || iapBusy ? { opacity: 0.55 } : undefined}
          />
          {/* Restore previously purchased subscriptions (App Store requirement). */}
          {iapOk ? (
            <Pressable
              onPress={restoreWithStoreKit}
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
      <Text style={s.section}>Manage learning plan</Text>
      <Text style={s.sectionSub}>Review each learner's plan, included subjects, and weekly time.</Text>

      {learnerList.length > 1 ? (
        <View style={s.learnerChips}>
          {learnerList.map((l) => {
            const on = learner?.id === l.id;
            return (
              <Pressable
                key={l.id}
                onPress={() => setLearnerSel(l.id)}
                accessibilityRole="button"
                accessibilityState={{ selected: on }}
                style={[s.learnerChip, on && s.learnerChipOn]}
              >
                <Text style={[s.learnerChipText, on && s.learnerChipTextOn]}>{l.firstName}</Text>
              </Pressable>
            );
          })}
        </View>
      ) : null}

      <DataState<LearnerPlanInfo | undefined> r={learnerPlanR} isEmpty={(d) => !d}>
        {(p) => (
          <View style={s.learnerCard}>
            <View style={s.learnerCardHead}>
              <View style={{ flex: 1 }}>
                <Text style={s.learnerCardKicker}>{learner ? `${learner.firstName}'s plan` : "Current plan"}</Text>
                <Text style={s.learnerCardName}>{p!.displayName}</Text>
                <Text style={s.learnerCardPrice}>{p!.priceLabel}</Text>
              </View>
              <View style={s.statusPill}>
                <Text style={s.statusPillText}>{p!.status === "trialing" ? "Trial" : p!.status.replace(/_/g, " ")}</Text>
              </View>
            </View>
            {p!.status === "trialing" ? (
              <Text style={s.trialNote}>Trial — ends {periodEnd ?? "at the end of the trial period"}. You won't be charged before then.</Text>
            ) : null}
            {p!.cancelAtPeriodEnd ? (
              <Text style={s.cancelNote}>Won't renew after {periodEnd ?? "the current period"}.</Text>
            ) : null}
            {p!.sponsorshipType === "enterprise" ? (
              <Text style={s.orgNote}>This learner is sponsored by an organization. Contact your school or district administrator to change access.</Text>
            ) : null}
          </View>
        )}
      </DataState>

      {/* Free-plan weekly learning-time meter — rendered only when the server
          says usage is metered (web TutorTimeCard parity). */}
      {usage?.usageLimited && limitMins != null ? (
        <View style={s.usageCard}>
          <View style={s.usageRow}>
            <Text style={s.usageTitle}>This week's learning time</Text>
            <Text style={s.usageCount}>{usedMins} / {limitMins} min</Text>
          </View>
          <View style={s.usageTrack}>
            <View style={[s.usageFill, { width: `${usagePct}%` }]} />
          </View>
          {usage.resetsAt ? <Text style={s.usageResets}>Resets {new Date(usage.resetsAt).toLocaleDateString()}</Text> : null}
        </View>
      ) : null}
      {/* Weekly usage metering lives in billing-svc; without it the rest of this
          surface still renders real plan state — say so instead of erroring. */}
      {usageR.status === "error" ? (
        <View style={s.usageCard}>
          <Text style={s.usageUnavailable}>Weekly usage tracking isn't available right now. The plan and subjects here are up to date.</Text>
        </View>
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
      {/* Server-confirmed save banner — only rendered after setLearnerSubjects
          returned the server's success envelope for THIS learner. */}
      {lp?.planId === "pro" && learner && subjectsSavedFor === learner.id ? (
        <View style={s.savedRow} accessibilityLiveRegion="polite">
          <Icon name="check" size={13} color={C.teal} strokeWidth={2.6} />
          <Text style={s.savedText}>Subjects saved — your choices are active.</Text>
        </View>
      ) : null}


      <View style={s.note}>
        <Icon name="lock" size={13} color={C.muted} />
        <Text style={s.noteText}>{t("secureNote")}</Text>
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  back: { flexDirection: "row", alignItems: "center", gap: 4, marginBottom: 12 },
  backText: { fontWeight: "800", fontSize: 14, color: C.muted },
  title: { fontFamily: FONT.heading, fontWeight: "700", fontSize: 23, color: C.ink },
  sub: { fontSize: 13.5, color: C.muted, marginTop: 2, marginBottom: 16, fontFamily: FONT.body },
  banner: { backgroundColor: "#ECFDF5", borderWidth: 1, borderColor: "#C7F0DF", borderRadius: RADIUS.md, paddingHorizontal: 14, paddingVertical: 11, marginBottom: 14 },
  bannerText: { color: C.teal, fontWeight: "800", fontSize: 13.5 },
  current: { flexDirection: "row", alignItems: "center", backgroundColor: C.primary, borderRadius: RADIUS.card, padding: 18, ...shadow(4) },
  curRow: { flexDirection: "row", alignItems: "center", gap: 8 },
  curName: { fontFamily: FONT.headingMd, fontWeight: "700", fontSize: 18, color: "#fff" },
  activePill: { backgroundColor: "rgba(255,255,255,0.22)", borderRadius: RADIUS.pill, paddingHorizontal: 9, paddingVertical: 3 },
  activeText: { color: "#fff", fontWeight: "800", fontSize: 11, textTransform: "capitalize" },
  curMeta: { fontSize: 12.5, color: "rgba(255,255,255,0.85)", marginTop: 4, fontWeight: "600" },
  section: { fontFamily: FONT.headingMd, fontWeight: "600", fontSize: 16, color: C.ink, marginTop: 20, marginBottom: 10 },
  plans: { gap: 12 },
  plan: { backgroundColor: "#fff", borderWidth: 1.5, borderColor: C.border, borderRadius: RADIUS.card, padding: 16, ...shadow(2) },
  planActive: { borderColor: C.primary, backgroundColor: C.primaryWash },
  planHead: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  planName: { fontFamily: FONT.headingMd, fontWeight: "700", fontSize: 17, color: C.ink },
  radio: { width: 22, height: 22, borderRadius: 11, borderWidth: 2, borderColor: C.border, alignItems: "center", justifyContent: "center" },
  radioOn: { backgroundColor: C.primary, borderColor: C.primary },
  price: { fontFamily: FONT.heading, fontWeight: "700", fontSize: 28, color: C.ink },
  cadence: { fontSize: 13, color: C.muted, fontWeight: "700", marginBottom: 5 },
  currentTag: { fontSize: 11.5, fontWeight: "800", color: C.teal, marginTop: 6 },
  featRow: { flexDirection: "row", alignItems: "center", gap: 8 },
  featText: { fontSize: 13, color: C.ink2, fontWeight: "600" },
  note: { flexDirection: "row", alignItems: "center", gap: 8, marginTop: 14, justifyContent: "center" },
  noteText: { fontSize: 12, color: C.muted, fontWeight: "600" },
  // free → paid checkout consent block
  checkoutBox: { backgroundColor: "#fff", borderWidth: 1.5, borderColor: C.border, borderRadius: RADIUS.card, padding: 16, marginTop: 14, gap: 12, ...shadow(2) },
  trialNote: { fontSize: 12.5, color: C.ink2, fontWeight: "600" },
  learnerLabel: { fontSize: 12, fontWeight: "800", color: C.muted, textTransform: "uppercase", letterSpacing: 0.4, marginBottom: 8 },
  learnerChips: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  chip: { borderWidth: 1.5, borderColor: C.border, borderRadius: RADIUS.pill, paddingHorizontal: 14, paddingVertical: 7, backgroundColor: "#fff" },
  chipOn: { borderColor: C.primary, backgroundColor: C.primaryWash },
  chipText: { fontWeight: "700", fontSize: 13, color: C.ink2 },
  chipTextOn: { color: C.primary },
  learnerHint: { fontSize: 13, color: C.muted, fontWeight: "600" },
  learnerRetry: { flexDirection: "row", alignItems: "center", gap: 6 },
  learnerRetryText: { color: "#DC2626", fontWeight: "700", fontSize: 12.5 },
  consentRow: { flexDirection: "row", alignItems: "flex-start", gap: 10 },
  checkbox: { width: 22, height: 22, borderRadius: 6, borderWidth: 2, borderColor: C.border, alignItems: "center", justifyContent: "center", marginTop: 1, backgroundColor: "#fff" },
  checkboxOn: { backgroundColor: C.primary, borderColor: C.primary },
  consentText: { flex: 1, fontSize: 13, color: C.ink2, fontWeight: "600", lineHeight: 18 },
  // waiting-for-payment state
  waitCard: { backgroundColor: "#FEF7E6", borderWidth: 1, borderColor: "#F5E3B8", borderRadius: RADIUS.card, padding: 16, marginTop: 14 },
  waitTitle: { fontFamily: FONT.headingMd, fontWeight: "600", fontSize: 15.5, color: "#B45309" },
  waitBody: { fontSize: 13, color: "#8A6A1F", fontWeight: "600", marginTop: 4, lineHeight: 18 },
  // iOS store-policy fallback + web hints
  webFallback: { flexDirection: "row", alignItems: "center", gap: 10, backgroundColor: C.primaryWash2, borderWidth: 1, borderColor: C.borderSoft, borderRadius: RADIUS.card, padding: 16, marginTop: 14 },
  webFallbackText: { flex: 1, fontSize: 13, color: C.ink2, fontWeight: "700", lineHeight: 18 },
  restoreRow: { alignItems: "center", paddingVertical: 12, marginTop: 4 },
  restoreText: { fontSize: 13.5, fontWeight: "800", color: C.primary },
  webHint: { fontSize: 12.5, color: C.muted, fontWeight: "600", marginTop: 10 },
  // honest action errors (checkout / portal) — retry is the CTA itself
  errBanner: { backgroundColor: "#FEF2F2", borderWidth: 1, borderColor: "#FECACA", borderRadius: RADIUS.md, paddingHorizontal: 14, paddingVertical: 11, marginTop: 14 },
  errText: { color: "#DC2626", fontWeight: "700", fontSize: 13 },

  // ---- per-learner plan management ----
  learnerChips: { flexDirection: "row", flexWrap: "wrap", gap: 8, marginBottom: 12 },
  learnerChip: { borderWidth: 1.5, borderColor: C.border, backgroundColor: "#fff", borderRadius: RADIUS.pill, paddingHorizontal: 14, paddingVertical: 7 },
  learnerChipOn: { borderColor: C.primary, backgroundColor: C.primaryWash },
  learnerChipText: { fontWeight: "800", fontSize: 13, color: C.ink2 },
  learnerChipTextOn: { color: C.primary },
  learnerCard: { backgroundColor: "#fff", borderWidth: 1, borderColor: C.border, borderRadius: RADIUS.card, padding: 16, ...shadow(2) },
  learnerCardHead: { flexDirection: "row", alignItems: "center", gap: 10 },
  learnerCardKicker: { fontSize: 11, fontWeight: "800", color: C.muted, textTransform: "uppercase", letterSpacing: 0.4 },
  learnerCardName: { fontFamily: FONT.headingMd, fontWeight: "700", fontSize: 18, color: C.ink, marginTop: 2 },
  learnerCardPrice: { fontSize: 12.5, color: C.muted, marginTop: 2, fontWeight: "600" },
  statusPill: { backgroundColor: C.primaryWash2, borderRadius: RADIUS.pill, paddingHorizontal: 11, paddingVertical: 4 },
  statusPillText: { color: C.primary, fontWeight: "800", fontSize: 11.5, textTransform: "capitalize" },
  trialNote: { marginTop: 10, fontSize: 12.5, fontWeight: "700", color: "#0369A1" },
  cancelNote: { marginTop: 10, fontSize: 12.5, fontWeight: "700", color: "#B45309" },
  orgNote: { marginTop: 10, fontSize: 12.5, color: C.muted, fontWeight: "600", lineHeight: 18 },
  usageCard: { backgroundColor: "#fff", borderWidth: 1, borderColor: C.border, borderRadius: RADIUS.card, padding: 16, marginTop: 12, ...shadow(2) },
  usageRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginBottom: 8 },
  usageTitle: { fontWeight: "800", fontSize: 13.5, color: C.ink },
  usageCount: { fontSize: 12.5, color: C.muted, fontWeight: "700" },
  usageTrack: { height: 10, borderRadius: RADIUS.pill, backgroundColor: C.primaryWash2, overflow: "hidden" },
  usageFill: { height: "100%", borderRadius: RADIUS.pill, backgroundColor: C.primary },
  usageResets: { marginTop: 8, fontSize: 11.5, color: C.muted, fontWeight: "600" },
  usageUnavailable: { fontSize: 12.5, color: C.muted, fontWeight: "600", lineHeight: 18 },

  // ---- Pro subject picker ----
  subjectsCard: { backgroundColor: "#fff", borderWidth: 1, borderColor: C.border, borderRadius: RADIUS.card, padding: 16, marginTop: 12, ...shadow(2) },
  subjectsHead: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginBottom: 2 },
  subjectsTitle: { fontFamily: FONT.headingMd, fontWeight: "700", fontSize: 15.5, color: C.ink },
  subjectsCount: { fontSize: 12, fontWeight: "800", color: C.muted },
  subjectsSub: { fontSize: 12.5, color: C.muted, marginBottom: 12, lineHeight: 18, fontFamily: FONT.body },
  subjectChips: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  subjectChip: { borderWidth: 1.5, borderColor: C.border, backgroundColor: "#fff", borderRadius: RADIUS.pill, paddingHorizontal: 13, paddingVertical: 7 },
  subjectChipOn: { borderColor: C.primary, backgroundColor: C.primary },
  subjectChipDim: { opacity: 0.55, backgroundColor: C.slateBorderSoft },
  subjectChipText: { fontWeight: "800", fontSize: 12.5, color: C.ink2 },
  subjectChipTextOn: { color: "#fff" },
  subjectChipTextDim: { color: C.muted },
  subjectsActions: { flexDirection: "row", alignItems: "center", gap: 12, marginTop: 14 },
  saveBtn: { backgroundColor: C.primary, borderRadius: RADIUS.md, paddingHorizontal: 18, paddingVertical: 11 },
  saveBtnDim: { opacity: 0.45 },
  saveBtnText: { color: "#fff", fontWeight: "800", fontSize: 13.5 },
  unsavedHint: { fontSize: 12, color: C.muted, fontWeight: "700" },
  savedRow: { flexDirection: "row", alignItems: "center", gap: 7, marginTop: 10, backgroundColor: "#ECFDF5", borderWidth: 1, borderColor: "#C7F0DF", borderRadius: RADIUS.md, paddingHorizontal: 14, paddingVertical: 10 },
  savedText: { color: C.teal, fontWeight: "800", fontSize: 12.5, flex: 1 },
  saveError: { marginTop: 12, color: "#DC2626", fontWeight: "800", fontSize: 12.5 },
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
    setSaveError(res.error?.message ?? "Your subject selection couldn't be saved. Please try again.");
  }

  return (
    <View style={s.subjectsCard}>
      <View style={s.subjectsHead}>
        <Text style={s.subjectsTitle}>Additional subjects (Pro)</Text>
        <Text style={s.subjectsCount}>{chosen.size} / {limit} chosen</Text>
      </View>
      <Text style={s.subjectsSub}>
        Choose up to {limit} subjects for this learner. Speech and Social-Emotional are Premium-only.
      </Text>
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
          <Text style={s.saveBtnText}>{saving ? "Saving…" : "Save subjects"}</Text>
        </Pressable>
        {changed ? <Text style={s.unsavedHint}>Unsaved changes</Text> : null}
      </View>
      {saveError ? (
        <Text style={s.saveError} accessibilityLiveRegion="polite" accessibilityRole="alert">{saveError}</Text>
      ) : null}
    </View>
  );
}

const s = StyleSheet.create({
  back: { flexDirection: "row", alignItems: "center", gap: 4, marginBottom: 12 },
  backText: { fontWeight: "800", fontSize: 14, color: C.muted },
  title: { fontFamily: FONT.heading, fontWeight: "700", fontSize: 23, color: C.ink },
  sub: { fontSize: 13.5, color: C.muted, marginTop: 2, marginBottom: 16, fontFamily: FONT.body },
  banner: { backgroundColor: "#ECFDF5", borderWidth: 1, borderColor: "#C7F0DF", borderRadius: RADIUS.md, paddingHorizontal: 14, paddingVertical: 11, marginBottom: 14 },
  bannerText: { color: C.teal, fontWeight: "800", fontSize: 13.5 },
  current: { flexDirection: "row", alignItems: "center", backgroundColor: C.primary, borderRadius: RADIUS.card, padding: 18, ...shadow(4) },
  curRow: { flexDirection: "row", alignItems: "center", gap: 8 },
  curName: { fontFamily: FONT.headingMd, fontWeight: "700", fontSize: 18, color: "#fff" },
  activePill: { backgroundColor: "rgba(255,255,255,0.22)", borderRadius: RADIUS.pill, paddingHorizontal: 9, paddingVertical: 3 },
  activeText: { color: "#fff", fontWeight: "800", fontSize: 11, textTransform: "capitalize" },
  curMeta: { fontSize: 12.5, color: "rgba(255,255,255,0.85)", marginTop: 4, fontWeight: "600" },
  section: { fontFamily: FONT.headingMd, fontWeight: "600", fontSize: 16, color: C.ink, marginTop: 20, marginBottom: 10 },
  sectionSub: { fontSize: 13, color: C.muted, marginTop: -6, marginBottom: 12, fontFamily: FONT.body },
  plans: { gap: 12 },
  plan: { backgroundColor: "#fff", borderWidth: 1.5, borderColor: C.border, borderRadius: RADIUS.card, padding: 16, ...shadow(2) },
  planActive: { borderColor: C.primary, backgroundColor: C.primaryWash },
  planHead: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  planName: { fontFamily: FONT.headingMd, fontWeight: "700", fontSize: 17, color: C.ink },
  radio: { width: 22, height: 22, borderRadius: 11, borderWidth: 2, borderColor: C.border, alignItems: "center", justifyContent: "center" },
  radioOn: { backgroundColor: C.primary, borderColor: C.primary },
  price: { fontFamily: FONT.heading, fontWeight: "700", fontSize: 28, color: C.ink },
  cadence: { fontSize: 13, color: C.muted, fontWeight: "700", marginBottom: 5 },
  currentTag: { fontSize: 11.5, fontWeight: "800", color: C.teal, marginTop: 6 },
  featRow: { flexDirection: "row", alignItems: "center", gap: 8 },
  featText: { fontSize: 13, color: C.ink2, fontWeight: "600" },
  note: { flexDirection: "row", alignItems: "center", gap: 8, marginTop: 14, justifyContent: "center" },
  noteText: { fontSize: 12, color: C.muted, fontWeight: "600" },

  // ---- per-learner plan management ----
  learnerChips: { flexDirection: "row", flexWrap: "wrap", gap: 8, marginBottom: 12 },
  learnerChip: { borderWidth: 1.5, borderColor: C.border, backgroundColor: "#fff", borderRadius: RADIUS.pill, paddingHorizontal: 14, paddingVertical: 7 },
  learnerChipOn: { borderColor: C.primary, backgroundColor: C.primaryWash },
  learnerChipText: { fontWeight: "800", fontSize: 13, color: C.ink2 },
  learnerChipTextOn: { color: C.primary },
  learnerCard: { backgroundColor: "#fff", borderWidth: 1, borderColor: C.border, borderRadius: RADIUS.card, padding: 16, ...shadow(2) },
  learnerCardHead: { flexDirection: "row", alignItems: "center", gap: 10 },
  learnerCardKicker: { fontSize: 11, fontWeight: "800", color: C.muted, textTransform: "uppercase", letterSpacing: 0.4 },
  learnerCardName: { fontFamily: FONT.headingMd, fontWeight: "700", fontSize: 18, color: C.ink, marginTop: 2 },
  learnerCardPrice: { fontSize: 12.5, color: C.muted, marginTop: 2, fontWeight: "600" },
  statusPill: { backgroundColor: C.primaryWash2, borderRadius: RADIUS.pill, paddingHorizontal: 11, paddingVertical: 4 },
  statusPillText: { color: C.primary, fontWeight: "800", fontSize: 11.5, textTransform: "capitalize" },
  trialNote: { marginTop: 10, fontSize: 12.5, fontWeight: "700", color: "#0369A1" },
  cancelNote: { marginTop: 10, fontSize: 12.5, fontWeight: "700", color: "#B45309" },
  orgNote: { marginTop: 10, fontSize: 12.5, color: C.muted, fontWeight: "600", lineHeight: 18 },
  usageCard: { backgroundColor: "#fff", borderWidth: 1, borderColor: C.border, borderRadius: RADIUS.card, padding: 16, marginTop: 12, ...shadow(2) },
  usageRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginBottom: 8 },
  usageTitle: { fontWeight: "800", fontSize: 13.5, color: C.ink },
  usageCount: { fontSize: 12.5, color: C.muted, fontWeight: "700" },
  usageTrack: { height: 10, borderRadius: RADIUS.pill, backgroundColor: C.primaryWash2, overflow: "hidden" },
  usageFill: { height: "100%", borderRadius: RADIUS.pill, backgroundColor: C.primary },
  usageResets: { marginTop: 8, fontSize: 11.5, color: C.muted, fontWeight: "600" },
  usageUnavailable: { fontSize: 12.5, color: C.muted, fontWeight: "600", lineHeight: 18 },

  // ---- Pro subject picker ----
  subjectsCard: { backgroundColor: "#fff", borderWidth: 1, borderColor: C.border, borderRadius: RADIUS.card, padding: 16, marginTop: 12, ...shadow(2) },
  subjectsHead: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginBottom: 2 },
  subjectsTitle: { fontFamily: FONT.headingMd, fontWeight: "700", fontSize: 15.5, color: C.ink },
  subjectsCount: { fontSize: 12, fontWeight: "800", color: C.muted },
  subjectsSub: { fontSize: 12.5, color: C.muted, marginBottom: 12, lineHeight: 18, fontFamily: FONT.body },
  subjectChips: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  subjectChip: { borderWidth: 1.5, borderColor: C.border, backgroundColor: "#fff", borderRadius: RADIUS.pill, paddingHorizontal: 13, paddingVertical: 7 },
  subjectChipOn: { borderColor: C.primary, backgroundColor: C.primary },
  subjectChipDim: { opacity: 0.55, backgroundColor: C.slateBorderSoft },
  subjectChipText: { fontWeight: "800", fontSize: 12.5, color: C.ink2 },
  subjectChipTextOn: { color: "#fff" },
  subjectChipTextDim: { color: C.muted },
  subjectsActions: { flexDirection: "row", alignItems: "center", gap: 12, marginTop: 14 },
  saveBtn: { backgroundColor: C.primary, borderRadius: RADIUS.md, paddingHorizontal: 18, paddingVertical: 11 },
  saveBtnDim: { opacity: 0.45 },
  saveBtnText: { color: "#fff", fontWeight: "800", fontSize: 13.5 },
  unsavedHint: { fontSize: 12, color: C.muted, fontWeight: "700" },
  savedRow: { flexDirection: "row", alignItems: "center", gap: 7, marginTop: 10, backgroundColor: "#ECFDF5", borderWidth: 1, borderColor: "#C7F0DF", borderRadius: RADIUS.md, paddingHorizontal: 14, paddingVertical: 10 },
  savedText: { color: C.teal, fontWeight: "800", fontSize: 12.5, flex: 1 },
  saveError: { marginTop: 12, color: "#DC2626", fontWeight: "800", fontSize: 12.5 },
});
