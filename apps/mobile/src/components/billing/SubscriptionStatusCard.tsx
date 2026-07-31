import * as React from "react";
import { View, Text, Pressable, StyleSheet } from "react-native";
import { C, FONT, RADIUS, shadow } from "@mobile/theme";
import type { SubscriptionLifecycleStatus } from "@aivo/billing-entitlements";
import type { BillingState } from "@mobile/shared";
import { useTranslations } from "@mobile/i18n";

/**
 * Subscription status card (design boards 1f/1g/1i, gap G-10).
 *
 * Switches ONLY on the canonical lifecycle enum (@aivo/billing-entitlements
 * SUBSCRIPTION_LIFECYCLE_STATUSES) + purchase origin — never on raw store
 * payloads. Variants:
 *   active/trialing      → purple card, renews line
 *   grace_period /
 *   billing_retry        → warn wash, deadline (graceExpiresAt) + fix-payment
 *                          CTA routed to the ORIGIN's store surface
 *   on_hold              → warn wash, honest access-paused truth + fix CTA
 *   cancelled_active     → info wash, end date + resubscribe
 *   expired              → danger-soft, "on Free, progress saved"
 *   revoked / refunded   → danger-soft, factual
 *   paused               → info wash, manage CTA
 *   pending_purchase     → renders NOTHING here: the persistent
 *                          purchase-pending recovery card in Billing.tsx is
 *                          that state's surface (server pendingPurchase-fed,
 *                          survives restart, has the Check-again action).
 * Always shows the purchase-origin line when the server reports one
 * ("via the App Store / Google Play / aivolearning.com").
 */

/** lifecycleStatus with an honest legacy fallback for pre-wave-2 backends. */
export function effectiveLifecycle(state: BillingState): SubscriptionLifecycleStatus {
  if (state.lifecycleStatus) return state.lifecycleStatus;
  switch (state.status) {
    case "trialing":
      return "trialing";
    case "past_due":
      return "billing_retry";
    case "cancel_at_period_end":
      return "cancelled_active";
    case "cancelled":
      return "expired";
    default:
      return "active";
  }
}

export function SubscriptionStatusCard({
  state,
  planName,
  onFixPayment,
  onResubscribe,
  onManage,
}: {
  state: BillingState;
  planName: string;
  /** Opens the payment-fix surface on the subscription's own rail. */
  onFixPayment?: () => void;
  /** Starts a new purchase / reactivation flow. */
  onResubscribe?: () => void;
  /** Opens the manage surface on the subscription's own rail. */
  onManage?: () => void;
}) {
  const t = useTranslations("mobile.components.subscriptionStatus");
  const lifecycle = effectiveLifecycle(state);

  const originLine =
    state.origin === "apple"
      ? t("originApple")
      : state.origin === "google"
        ? t("originGoogle")
        : state.origin === "stripe"
          ? t("originStripe")
          : null;

  const fmt = (iso: string | null | undefined): string | null =>
    iso ? new Date(iso).toDateString() : null;
  const periodEnd = fmt(state.renewsAt || null);
  const graceEnd = fmt(state.graceExpiresAt ?? null);

  // The purchase-pending recovery card in Billing.tsx owns this state.
  if (lifecycle === "pending_purchase") return null;

  if (lifecycle === "active" || lifecycle === "trialing") {
    return (
      <View style={s.current} testID="subscription-status-card">
        <View style={{ flex: 1 }}>
          <View style={s.curRow}>
            <Text style={s.curName}>{t("planLabel", { plan: planName })}</Text>
            <View style={s.activePill}>
              <Text style={s.activeText}>{lifecycle === "trialing" ? t("trial") : t("active")}</Text>
            </View>
          </View>
          <Text style={s.curMeta}>
            {periodEnd ? t("renews", { date: periodEnd }) : t("activeNoDate")}
            {state.paymentMethod ? ` · ${state.paymentMethod.brand} ····${state.paymentMethod.last4}` : ""}
          </Text>
          {originLine ? <Text style={s.curOrigin}>{originLine}</Text> : null}
        </View>
      </View>
    );
  }

  const tone =
    lifecycle === "grace_period" || lifecycle === "billing_retry" || lifecycle === "on_hold"
      ? "warn"
      : lifecycle === "cancelled_active" || lifecycle === "paused"
        ? "info"
        : "danger"; // expired | revoked | refunded

  const title =
    lifecycle === "grace_period"
      ? t("graceTitle")
      : lifecycle === "billing_retry"
        ? t("billingRetryTitle")
        : lifecycle === "on_hold"
          ? t("onHoldTitle")
          : lifecycle === "cancelled_active"
            ? t("cancelledActiveTitle")
            : lifecycle === "paused"
              ? t("pausedTitle")
              : lifecycle === "expired"
                ? t("expiredTitle")
                : lifecycle === "revoked"
                  ? t("revokedTitle")
                  : t("refundedTitle");

  const body =
    lifecycle === "grace_period"
      ? graceEnd
        ? t("graceBody", { plan: planName, date: graceEnd })
        : t("graceBodyNoDate", { plan: planName })
      : lifecycle === "billing_retry"
        ? graceEnd
          ? t("billingRetryBody", { date: graceEnd })
          : t("billingRetryBodyNoDate")
        : lifecycle === "on_hold"
          ? t("onHoldBody")
          : lifecycle === "cancelled_active"
            ? periodEnd
              ? t("cancelledActiveBody", { plan: planName, date: periodEnd })
              : t("cancelledActiveBodyNoDate", { plan: planName })
            : lifecycle === "paused"
              ? t("pausedBody")
              : lifecycle === "expired"
                ? t("expiredBody")
                : lifecycle === "revoked"
                  ? t("revokedBody")
                  : t("refundedBody");

  const showFix =
    (lifecycle === "grace_period" || lifecycle === "billing_retry" || lifecycle === "on_hold") &&
    !!onFixPayment;
  const showResubscribe = (lifecycle === "cancelled_active" || lifecycle === "expired") && !!onResubscribe;
  const showManage = lifecycle === "paused" && !!onManage;

  return (
    <View
      style={[s.card, tone === "warn" ? s.warnCard : tone === "info" ? s.infoCard : s.dangerCard]}
      accessibilityLiveRegion="polite"
      testID="subscription-status-card"
    >
      <Text style={[s.cardTitle, tone === "warn" ? s.warnTitle : tone === "info" ? s.infoTitle : s.dangerTitle]}>
        {title}
      </Text>
      <Text style={[s.cardBody, tone === "warn" ? s.warnBody : tone === "info" ? s.infoBody : s.dangerBody]}>
        {body}
      </Text>
      {originLine ? <Text style={s.originLine}>{originLine}</Text> : null}
      {showFix || showResubscribe || showManage ? (
        <View style={s.actions}>
          {showFix ? (
            <Pressable onPress={onFixPayment} accessibilityRole="button" style={s.actionBtn}>
              <Text style={s.actionText}>{t("fixPayment")}</Text>
            </Pressable>
          ) : null}
          {showResubscribe ? (
            <Pressable onPress={onResubscribe} accessibilityRole="button" style={s.actionBtn}>
              <Text style={s.actionText}>{t("resubscribe")}</Text>
            </Pressable>
          ) : null}
          {showManage ? (
            <Pressable onPress={onManage} accessibilityRole="button" style={s.actionBtn}>
              <Text style={s.actionText}>{t("manage")}</Text>
            </Pressable>
          ) : null}
        </View>
      ) : null}
    </View>
  );
}

const s = StyleSheet.create({
  // active/trialing — the existing purple current-plan card
  current: { flexDirection: "row", alignItems: "center", backgroundColor: C.primary, borderRadius: RADIUS.card, padding: 18, ...shadow(4) },
  curRow: { flexDirection: "row", alignItems: "center", gap: 8 },
  curName: { fontFamily: FONT.headingMd, fontWeight: "700", fontSize: 18, color: "#fff" },
  activePill: { backgroundColor: "rgba(255,255,255,0.22)", borderRadius: RADIUS.pill, paddingHorizontal: 9, paddingVertical: 3 },
  activeText: { color: "#fff", fontWeight: "800", fontSize: 11 },
  curMeta: { fontSize: 12.5, color: "rgba(255,255,255,0.85)", marginTop: 4, fontWeight: "600" },
  curOrigin: { fontSize: 11.5, color: "rgba(255,255,255,0.75)", marginTop: 3, fontWeight: "700" },
  // non-active lifecycle cards
  card: { borderWidth: 1, borderRadius: RADIUS.card, padding: 16 },
  warnCard: { backgroundColor: C.warnWash, borderColor: C.warnBorderGoldSoft },
  infoCard: { backgroundColor: C.primaryWash2, borderColor: C.borderSoft },
  dangerCard: { backgroundColor: C.dangerWash, borderColor: C.dangerBorder },
  cardTitle: { fontFamily: FONT.headingMd, fontWeight: "600", fontSize: 15.5 },
  warnTitle: { color: C.warnInk },
  infoTitle: { color: C.ink },
  dangerTitle: { color: C.dangerInk },
  cardBody: { fontSize: 13, fontWeight: "600", marginTop: 4, lineHeight: 18 },
  warnBody: { color: C.warnInkBronze },
  infoBody: { color: C.ink2 },
  dangerBody: { color: C.dangerInk },
  originLine: { fontSize: 11.5, color: C.muted, fontWeight: "700", marginTop: 8 },
  actions: { flexDirection: "row", flexWrap: "wrap", gap: 10, marginTop: 12 },
  actionBtn: { backgroundColor: "#fff", borderWidth: 1.5, borderColor: C.border, borderRadius: RADIUS.md, paddingHorizontal: 14, paddingVertical: 9 },
  actionText: { fontWeight: "800", fontSize: 13, color: C.primary },
});
