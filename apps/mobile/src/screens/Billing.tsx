import * as React from "react";
import { View, Text, Pressable, StyleSheet } from "react-native";
import { C, FONT, RADIUS, shadow } from "@mobile/theme";
import { api } from "@mobile/shared";
import type { BillingState, BillingPlan, PlanId } from "@mobile/shared";
import { useApp } from "@mobile/AppContext";
import { useData } from "@mobile/useData";
import { DataState } from "@mobile/components/StateKit";
import { GradientButton } from "@mobile/components/ui";
import { Icon } from "@mobile/icons";

/**
 * Parent billing & plans — REAL: current subscription (getBilling), the plan catalog (listPlans),
 * and a real plan switch (changePlan → refetch). Tenant comes from the signed-in user.
 */
export function Billing({ tablet }: { tablet?: boolean }) {
  const { currentUser, setScreen } = useApp();
  const tid = currentUser?.tenantId ?? "family";
  const plansR = useData<BillingPlan[]>(() => api.listPlans(), [], []);
  const subR = useData<BillingState | undefined>(() => api.getBilling(tid), [tid], undefined as never);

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
  // Free/enterprise moves are cancel / contact-sales flows, not this switch.
  const [confirming, setConfirming] = React.useState(false);
  const switchable = (id: PlanId | null | undefined): id is "pro" | "premium" =>
    id === "pro" || id === "premium";

  const apply = async () => {
    if (!chosen || switching) return;
    if (chosen === activePlan) { flash(`You're already on the ${planName(chosen)} plan.`); return; }
    if (!switchable(chosen)) {
      flash("Manage Free or Enterprise moves from your plan settings on the web.");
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

      <Text style={s.section}>Choose a plan</Text>
      <DataState<BillingPlan[]> r={plansR} isEmpty={(d) => !d || d.length === 0}>
        {(list) => (
          <View style={[s.plans, tablet && { flexDirection: "row" }]}>
            {list.map((p) => {
              const isChosen = chosen === p.id;
              return (
                <Pressable key={p.id} onPress={() => { setSelected(p.id); setConfirming(false); }} accessibilityRole="button" style={[s.plan, tablet && { flex: 1 }, isChosen && s.planActive]}>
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

      <View style={{ marginTop: 18 }}>
        <GradientButton
          label={
            switching
              ? "Switching…"
              : confirming && chosen && switchable(chosen)
                ? `Confirm — I accept the ${planName(chosen)} price`
                : chosen && chosen !== activePlan
                  ? `Switch to ${planName(chosen)}`
                  : `Keep ${planName(activePlan)} Plan`
          }
          onPress={apply}
        />
      </View>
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
});
