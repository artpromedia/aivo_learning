import * as React from "react";
import { View, Pressable, StyleSheet } from "react-native";
import { Text } from "../ApprovedType";
import { C, FONT, RADIUS, shadow } from "@mobile/theme";
import { Icon } from "@mobile/icons";

/**
 * Plan card (extracted from Billing.tsx per design board 1f/1g).
 *
 * Pricing honesty rule (AC/board 1g): on a STORE rail (StoreKit or Google
 * Play) the price shown is the store's localized price — the catalog price is
 * NEVER rendered there, because the store is the only party that knows what
 * this user will actually be charged (region, intro offer, tax). While the
 * store price is still loading, the card says so instead of substituting the
 * catalog number. Off the store rails (web/Stripe checkout, Free,
 * Enterprise), the catalog price renders as before.
 *
 * All copy arrives pre-translated via props (RecoveryCard pattern) — this
 * component owns layout, not language.
 */
export function PlanStoreCard({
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
  /** Stable E2E anchor (billing-plan-{planId}) — selection is asserted on
   *  accessibilityState, never on the plan's display name (§04.5). */
  testID?: string;
  features: string[];
  /** Localized "Current plan" tag, or null when this is not the active plan. */
  currentLabel: string | null;
  /** True when this plan is purchased through a store rail on THIS build. */
  storeRail: boolean;
  /** Store-localized price (REQUIRED on store rails once loaded). */
  storePrice: string | null;
  /** Shown on store rails while the store price has not loaded yet. */
  storePriceLoadingLabel: string;
  /** Localized Play intro-offer line ("Intro offer: {price}"), or null. */
  offerChip: string | null;
  /** Catalog price line (e.g. "$39.99") — rendered ONLY off store rails. */
  catalogPrice: string;
  /** Cadence suffix ("/month"), empty for free plans. */
  perMonthLabel: string;
  tablet?: boolean;
}) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityState={{ selected }}
      testID={testID}
      style={[s.plan, tablet && { flex: 1 }, selected && s.planActive]}
    >
      <View style={s.planHead}>
        <Text style={s.planName}>{name}</Text>
        <View style={[s.radio, selected && s.radioOn]}>
          {selected ? <Icon name="check" size={12} color="#fff" strokeWidth={2.8} /> : null}
        </View>
      </View>
      {storeRail ? (
        storePrice ? (
          <View style={{ flexDirection: "row", alignItems: "flex-end", gap: 2, marginTop: 4 }}>
            <Text style={s.price}>{storePrice}</Text>
            <Text style={s.cadence}>{perMonthLabel}</Text>
          </View>
        ) : (
          <Text style={s.priceLoading}>{storePriceLoadingLabel}</Text>
        )
      ) : (
        <View style={{ flexDirection: "row", alignItems: "flex-end", gap: 2, marginTop: 4 }}>
          <Text style={s.price}>{catalogPrice}</Text>
          <Text style={s.cadence}>{perMonthLabel}</Text>
        </View>
      )}
      {offerChip ? (
        <View style={s.offerChip}>
          <Text style={s.offerChipText}>{offerChip}</Text>
        </View>
      ) : null}
      {currentLabel ? <Text style={s.currentTag}>{currentLabel}</Text> : null}
      <View style={{ marginTop: 10, gap: 6 }}>
        {features.map((f) => (
          <View key={f} style={s.featRow}>
            <Icon name="check" size={13} color={C.teal} strokeWidth={2.6} />
            <Text style={s.featText}>{f}</Text>
          </View>
        ))}
      </View>
    </Pressable>
  );
}

const s = StyleSheet.create({
  plan: { backgroundColor: C.card, borderWidth: 1.5, borderColor: C.border, borderRadius: RADIUS.card, padding: 16, ...shadow(2) },
  planActive: { borderColor: C.primary, backgroundColor: C.primaryWash },
  planHead: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  planName: { fontFamily: FONT.headingMd, fontWeight: "700", fontSize: 17, color: C.ink },
  radio: { width: 22, height: 22, borderRadius: 11, borderWidth: 2, borderColor: C.border, alignItems: "center", justifyContent: "center" },
  radioOn: { backgroundColor: C.primary, borderColor: C.primary },
  price: { fontFamily: FONT.heading, fontWeight: "700", fontSize: 28, color: C.ink },
  cadence: { fontSize: 13, color: C.muted, fontWeight: "700", marginBottom: 5 },
  priceLoading: { marginTop: 8, fontSize: 13, color: C.muted, fontWeight: "700" },
  offerChip: { alignSelf: "flex-start", backgroundColor: C.successWash, borderWidth: 1, borderColor: C.successBorder, borderRadius: RADIUS.pill, paddingHorizontal: 10, paddingVertical: 3, marginTop: 8 },
  offerChipText: { color: C.teal, fontWeight: "800", fontSize: 11.5 },
  currentTag: { fontSize: 11.5, fontWeight: "800", color: C.teal, marginTop: 6 },
  featRow: { flexDirection: "row", alignItems: "center", gap: 8 },
  featText: { fontSize: 13, color: C.ink2, fontWeight: "600" },
});
