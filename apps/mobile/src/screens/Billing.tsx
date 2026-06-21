import * as React from "react";
import { View, Text, Pressable, Alert, StyleSheet } from "react-native";
import { C, FONT, RADIUS, shadow } from "@mobile/theme";
import { useApp } from "@mobile/AppContext";
import { Card, GradientButton } from "@mobile/components/ui";
import { Icon } from "@mobile/icons";

const PLANS = [
  { id: "free", name: "Free", price: "$0", cadence: "", blurb: "1 learner · core tutors", features: ["1 learner", "6 core tutors", "Progress basics"] },
  { id: "single", name: "Single", price: "$9", cadence: "/mo", blurb: "1 learner · all tutors", features: ["1 learner", "All 14 tutors", "Reports & IEP tracking"] },
  { id: "family", name: "Family", price: "$19", cadence: "/mo", best: true, blurb: "Up to 4 learners", features: ["Up to 4 learners", "All 14 tutors", "Care team + sharing", "Priority support"] },
];
const ADDONS = [
  { name: "Atlas", subject: "Geography", emoji: "🌍" },
  { name: "Cadence", subject: "Music", emoji: "🎵" },
  { name: "Lingua", subject: "Languages", emoji: "💬" },
];

/** Parent billing & plans (P12): current plan, plan chooser (Free/Single/Family), add-on tutors. */
export function Billing({ tablet }: { tablet?: boolean }) {
  const { setScreen } = useApp();
  const [selected, setSelected] = React.useState("family");

  return (
    <View>
      <Pressable onPress={() => setScreen("settings")} style={s.back} accessibilityRole="button">
        <View style={{ transform: [{ rotate: "180deg" }] }}><Icon name="chevron" size={15} color={C.muted} /></View>
        <Text style={s.backText}>Settings</Text>
      </Pressable>

      <Text style={s.title}>Billing & Plan</Text>
      <Text style={s.sub}>Manage your family's subscription.</Text>

      <View style={s.current}>
        <View style={{ flex: 1 }}>
          <View style={s.curRow}>
            <Text style={s.curName}>Family Plan</Text>
            <View style={s.activePill}><Text style={s.activeText}>Active</Text></View>
          </View>
          <Text style={s.curMeta}>$19/mo · renews Jun 28, 2026 · 2 learners</Text>
        </View>
        <Pressable onPress={() => Alert.alert("Manage plan")}><Text style={s.manage}>Manage</Text></Pressable>
      </View>

      <Text style={s.section}>Choose a plan</Text>
      <View style={[s.plans, tablet && { flexDirection: "row" }]}>
        {PLANS.map((p) => {
          const active = selected === p.id;
          return (
            <Pressable key={p.id} onPress={() => setSelected(p.id)} accessibilityRole="button"
              style={[s.plan, tablet && { flex: 1 }, active && s.planActive]}>
              {p.best ? <View style={s.bestPill}><Text style={s.bestText}>★ Best value</Text></View> : null}
              <View style={s.planHead}>
                <Text style={s.planName}>{p.name}</Text>
                <View style={[s.radio, active && s.radioOn]}>{active ? <Icon name="check" size={12} color="#fff" strokeWidth={2.8} /> : null}</View>
              </View>
              <View style={{ flexDirection: "row", alignItems: "flex-end", gap: 2, marginTop: 4 }}>
                <Text style={s.price}>{p.price}</Text>
                <Text style={s.cadence}>{p.cadence}</Text>
              </View>
              <Text style={s.blurb}>{p.blurb}</Text>
              <View style={{ marginTop: 10, gap: 6 }}>
                {p.features.map((f) => (
                  <View key={f} style={s.featRow}><Icon name="check" size={13} color={C.teal} strokeWidth={2.6} /><Text style={s.featText}>{f}</Text></View>
                ))}
              </View>
            </Pressable>
          );
        })}
      </View>

      <Card style={{ marginTop: 16 }}>
        <Text style={s.section2}>Add-on tutors</Text>
        <Text style={s.addonSub}>Unlock expansion tutors — $4.99/mo each.</Text>
        {ADDONS.map((a, i) => (
          <View key={a.name} style={[s.addonRow, i < ADDONS.length - 1 && s.divider]}>
            <Text style={{ fontSize: 22 }}>{a.emoji}</Text>
            <View style={{ flex: 1 }}>
              <Text style={s.addonName}>{a.name}</Text>
              <Text style={s.addonSubject}>{a.subject}</Text>
            </View>
            <Pressable onPress={() => Alert.alert("Add tutor", `Add ${a.name} for $4.99/mo?`)} style={s.addBtn}>
              <Text style={s.addBtnText}>+ $4.99</Text>
            </Pressable>
          </View>
        ))}
      </Card>

      <View style={{ marginTop: 18 }}>
        <GradientButton label={selected === "family" ? "Keep Family Plan" : "Switch plan"} onPress={() => Alert.alert("Plan updated", `You selected the ${selected} plan.`)} />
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
  current: { flexDirection: "row", alignItems: "center", backgroundColor: C.primary, borderRadius: RADIUS.card, padding: 18, ...shadow(4) },
  curRow: { flexDirection: "row", alignItems: "center", gap: 8 },
  curName: { fontFamily: FONT.headingMd, fontWeight: "700", fontSize: 18, color: "#fff" },
  activePill: { backgroundColor: "rgba(255,255,255,0.22)", borderRadius: RADIUS.pill, paddingHorizontal: 9, paddingVertical: 3 },
  activeText: { color: "#fff", fontWeight: "800", fontSize: 11 },
  curMeta: { fontSize: 12.5, color: "rgba(255,255,255,0.85)", marginTop: 4, fontWeight: "600" },
  manage: { color: "#fff", fontWeight: "800", fontSize: 13.5, textDecorationLine: "underline" },
  section: { fontFamily: FONT.headingMd, fontWeight: "600", fontSize: 16, color: C.ink, marginTop: 20, marginBottom: 10 },
  plans: { gap: 12 },
  plan: { backgroundColor: "#fff", borderWidth: 1.5, borderColor: C.border, borderRadius: RADIUS.card, padding: 16, ...shadow(2) },
  planActive: { borderColor: C.primary, backgroundColor: C.primaryWash },
  bestPill: { alignSelf: "flex-start", backgroundColor: C.amber, borderRadius: RADIUS.pill, paddingHorizontal: 10, paddingVertical: 4, marginBottom: 8 },
  bestText: { color: "#fff", fontWeight: "800", fontSize: 11 },
  planHead: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  planName: { fontFamily: FONT.headingMd, fontWeight: "700", fontSize: 17, color: C.ink },
  radio: { width: 22, height: 22, borderRadius: 11, borderWidth: 2, borderColor: C.border, alignItems: "center", justifyContent: "center" },
  radioOn: { backgroundColor: C.primary, borderColor: C.primary },
  price: { fontFamily: FONT.heading, fontWeight: "700", fontSize: 28, color: C.ink },
  cadence: { fontSize: 13, color: C.muted, fontWeight: "700", marginBottom: 5 },
  blurb: { fontSize: 13, color: C.muted, marginTop: 2, fontWeight: "600" },
  featRow: { flexDirection: "row", alignItems: "center", gap: 8 },
  featText: { fontSize: 13, color: C.ink2, fontWeight: "600" },
  section2: { fontFamily: FONT.headingMd, fontWeight: "600", fontSize: 16, color: C.ink },
  addonSub: { fontSize: 12.5, color: C.muted, marginTop: 2, marginBottom: 8, fontFamily: FONT.body },
  addonRow: { flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 11 },
  divider: { borderBottomWidth: 1, borderBottomColor: C.divider },
  addonName: { fontWeight: "800", fontSize: 14.5, color: C.ink },
  addonSubject: { fontSize: 12, color: C.muted },
  addBtn: { backgroundColor: C.primaryWash, borderRadius: RADIUS.pill, paddingHorizontal: 14, paddingVertical: 8 },
  addBtnText: { color: C.primary, fontWeight: "800", fontSize: 13 },
  note: { flexDirection: "row", alignItems: "center", gap: 8, marginTop: 14, justifyContent: "center" },
  noteText: { fontSize: 12, color: C.muted, fontWeight: "600" },
});
