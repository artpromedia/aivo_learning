import * as React from "react";
import { View, Text, Pressable, StyleSheet, Platform, Linking, AppState } from "react-native";
import { C, FONT, RADIUS, shadow } from "@mobile/theme";
import { api } from "@mobile/shared";
import type { BillingState, BillingPlan, PlanId, Learner } from "@mobile/shared";
import { useApp, useSessionTenantId, useSessionUserId } from "@mobile/AppContext";
import { useData } from "@mobile/useData";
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
      ? `I agree to the Terms & Conditions — my card will be charged ${chosenDef.priceLabel} when my ${chosenDef.trialDays}-day free trial ends unless I cancel.`
      : `I agree to the Terms & Conditions — my card will be charged ${chosenDef.priceLabel}.`
    : "I agree to the Terms & Conditions.";
  const checkoutReady = termsAgreed && !!checkoutLearner;

  const startCheckout = async (plan: "pro" | "premium") => {
    if (startingCheckout) return;
    // iOS builds render the web-fallback card instead of this CTA; the guard is
    // defense in depth — an un-entitled build must never deep-link Stripe.
    if (!EXTERNAL_CHECKOUT_ENABLED) return;
    if (!termsAgreed) { setActionError("Please agree to the Terms & Conditions first."); return; }
    if (!checkoutLearner) {
      setActionError(
        learners.length > 1
          ? "Choose which learner this plan is for."
          : "Plans are per learner — add a learner before starting a plan.",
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
          "Checkout is unavailable right now — try again in a moment.",
      );
      return;
    }
    try {
      // Same device-browser hand-off as SSO (sso.ts): Stripe Checkout completes
      // in the browser; the entitlement lands via webhook, never a client claim.
      await Linking.openURL(res.data.checkoutUrl);
      setAwaitingPayment(true);
    } catch {
      setActionError("Couldn't open the secure checkout page on this device.");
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
    flash(`Your ${planName(livePlan)} plan is active.`);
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
    if (!termsAgreed) { setActionError("Please agree to the Terms & Conditions first."); return; }
    if (!checkoutLearner) {
      setActionError(
        learners.length > 1
          ? "Choose which learner this plan is for."
          : "Plans are per learner — add a learner before starting a plan.",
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
          "We couldn't verify your purchase. It will be retried automatically.",
      );
      return;
    }
    // Server confirmed: acknowledge to StoreKit, then re-read the real state.
    await finishTransaction(purchase.value);
    setSelected(null);
    setTermsAgreed(false);
    flash(`Your ${planName(plan)} plan is active.`);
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
      flash("No previous purchases found for this Apple ID.");
      return;
    }
    const res = await api.restoreApplePurchases(tid, restored.value.map((p) => p.signedTransaction));
    setRestoring(false);
    if (res.status !== "success") {
      setActionError(
        (res.status === "error" && res.error?.message) || "We couldn't restore your purchases — try again.",
      );
      return;
    }
    if ((res.data?.restored ?? 0) > 0) {
      flash("Your purchase was restored.");
      subR.reload();
    } else {
      flash("Nothing to restore for this account.");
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
          "The billing portal is unavailable right now — try again.",
      );
      return;
    }
    try {
      await Linking.openURL(res.data.portalUrl);
    } catch {
      setActionError("Couldn't open the billing portal on this device.");
    }
  };

  const apply = async () => {
    if (!chosen || switching || startingCheckout) return;
    if (chosen === activePlan) { flash(`You're already on the ${planName(chosen)} plan.`); return; }
    if (!switchable(chosen)) {
      flash("Manage Free or Enterprise moves from your plan settings on the web.");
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
    if (res.status === "error") { flash(`Couldn't switch plans — try again.`); return; }
    flash(`Switched to the ${planName(chosen)} plan.`);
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

  return (
    <View>
      <Pressable onPress={() => setScreen("settings")} style={s.back} accessibilityRole="button">
        <View style={{ transform: [{ rotate: "180deg" }] }}><Icon name="chevron" size={15} color={C.muted} /></View>
        <Text style={s.backText}>Settings</Text>
      </Pressable>

      <Text style={s.title}>Billing & Plan</Text>
      <Text style={s.sub}>Manage your family's subscription.</Text>

      {banner ? <View style={s.banner} accessibilityLiveRegion="polite"><Text style={s.bannerText}>✓ {banner}</Text></View> : null}

      <DataState<BillingState | undefined> r={subR} isEmpty={(d) => !d}>
        {(state) => (
          <View style={s.current}>
            <View style={{ flex: 1 }}>
              <View style={s.curRow}>
                <Text style={s.curName}>{planName(state!.plan)} Plan</Text>
                <View style={s.activePill}><Text style={s.activeText}>{state!.status === "active" ? "Active" : state!.status.replace(/_/g, " ")}</Text></View>
              </View>
              <Text style={s.curMeta}>
                Renews {new Date(state!.renewsAt).toDateString()}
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
            <OutlineButton label={portalBusy ? "Opening billing portal…" : "Manage billing"} onPress={openPortal} />
          </View>
        ) : (
          <Text style={s.webHint}>Manage billing (card, invoices, cancel) from aivo on the web.</Text>
        )
      ) : null}

      <Text style={s.section}>Choose a plan</Text>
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
                    <Text style={s.cadence}>{p.pricePerMonth > 0 ? "/mo" : ""}</Text>
                  </View>
                  {p.current ? <Text style={s.currentTag}>Current plan</Text> : null}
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
          <Text style={s.waitTitle}>Waiting for payment confirmation…</Text>
          <Text style={s.waitBody}>
            Finish checkout in your browser, then come back here. Payment not confirmed yet — it can take a minute after you pay; your plan updates the moment it's active.
          </Text>
          <View style={{ flexDirection: "row", gap: 10, marginTop: 12 }}>
            <OutlineButton label="Check again" onPress={() => { subR.reload(); plansR.reload(); }} />
            <OutlineButton label="Back to plans" tint={C.muted} onPress={() => setAwaitingPayment(false)} />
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
              {chosenDef.trialDays}-day free trial — card required, you won't be charged until the trial ends.
            </Text>
          ) : null}
          {learnersR.status === "error" ? (
            <Pressable onPress={learnersR.reload} style={s.learnerRetry} accessibilityRole="button">
              <Icon name="refresh" size={13} color="#DC2626" />
              <Text style={s.learnerRetryText}>Couldn't load your learners — tap to retry.</Text>
            </Pressable>
          ) : learnersR.status === "success" && learners.length === 0 ? (
            <Text style={s.learnerHint}>Plans are per learner — add a learner before starting a plan.</Text>
          ) : learners.length > 1 ? (
            <View>
              <Text style={s.learnerLabel}>This plan is for</Text>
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
              ? `Purchase securely through the App Store (${applePriceFor(chosen)}). Your access appears here as soon as Apple confirms the purchase.`
              : "Purchase securely through the App Store. Your access appears here as soon as Apple confirms the purchase."}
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
            Start your plan from aivo on the web — your access appears here as soon as it's active.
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
                ? "Switching…"
                : iapBusy
                  ? "Confirming with the App Store…"
                  : startingCheckout
                    ? "Opening secure checkout…"
                    : iosPurchaseFlow
                      ? `Start ${planName(chosen)}${applePriceFor(chosen as "pro" | "premium") ? ` · ${applePriceFor(chosen as "pro" | "premium")}` : ""}`
                      : checkoutFlow
                        ? `Start ${planName(chosen)} — continue to checkout`
                        : confirming && chosen && switchable(chosen)
                          ? `Confirm — I accept the ${planName(chosen)} price`
                          : chosen && chosen !== activePlan
                            ? `Switch to ${planName(chosen)}`
                            : `Keep ${planName(activePlan)} Plan`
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
              accessibilityLabel="Restore previous purchases"
              style={s.restoreRow}
              disabled={restoring}
            >
              <Text style={s.restoreText}>{restoring ? "Restoring…" : "Restore purchases"}</Text>
            </Pressable>
          ) : null}
        </View>
      ) : null}
      <View style={s.note}>
        <Icon name="lock" size={13} color={C.muted} />
        <Text style={s.noteText}>Secure billing · cancel anytime · account & billing stay with the parent.</Text>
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
});
