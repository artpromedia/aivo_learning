import * as React from "react";
import { View, Text, Pressable, Image, ScrollView, StyleSheet } from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import { C, FONT, GRADIENT_CTA, RADIUS, shadow, shadowPurple } from "@mobile/theme";
import { api } from "@mobile/shared";
import type { Role } from "@mobile/shared";
import { Icon } from "@mobile/icons";

const CLOUD = require("@assets/cloud-coach.png");

type Variant = { role: Role; label: string; inviter: string; learner: string; learnerId: string; sees: string[] };
const VARIANTS: Variant[] = [
  { role: "teacher", label: "Teacher", inviter: "Sarah Hill", learner: "Liam", learnerId: "liam", sees: ["Liam's progress & mastery", "IEP goals and reviews", "Messages with the family"] },
  { role: "therapist", label: "Therapist", inviter: "Sarah Hill", learner: "Liam", learnerId: "liam", sees: ["Therapy goals & sessions", "Progress evidence", "Messages with the family"] },
  { role: "caregiver", label: "Caregiver", inviter: "Sarah Hill", learner: "Liam", learnerId: "liam", sees: ["Liam's progress to cheer on", "Calendar & reminders", "Messages with the family"] },
];

/**
 * Care-team invitation acceptance (AcceptInvite.dc.html). Accepting signs in as the
 * invited role and hands off to the shared assessment for the child, so the
 * teacher / caregiver / therapist provides the SAME instrument the parent did.
 */
export function AcceptInvite({ onAccept, onCancel }: { onAccept: (role: Role, learner: { id: string; name: string }) => void; onCancel: () => void }) {
  const [vi, setVi] = React.useState(0);
  const v = VARIANTS[vi];
  return (
    <ScrollView contentContainerStyle={s.scroll} showsVerticalScrollIndicator={false}>
      <View style={s.top}>
        <Text style={s.brand}>AIVO Learning</Text>
        <View style={s.secure}><Icon name="lock" size={13} color={C.slateMuted} /><Text style={s.secureText}>Secure invitation</Text></View>
      </View>

      <View style={s.card}>
        <Image source={CLOUD} style={s.cloud} />
        <View style={s.pill}><Icon name="students" size={13} color={C.teal} /><Text style={s.pillText}>You're invited as {v.label}</Text></View>
        <Text style={s.title}>{v.inviter} invited you to support {v.learner}</Text>
        <Text style={s.sub}>{v.inviter} would like you to join {v.learner}'s care team so you can support {v.learner} together.</Text>

        <View style={s.seeBox}>
          <Text style={s.seeHead}>WHAT YOU'LL BE ABLE TO SEE</Text>
          {v.sees.map((line) => (
            <View key={line} style={s.seeRow}>
              <Icon name="check" size={15} color={C.teal} strokeWidth={2.6} />
              <Text style={s.seeText}>{line}</Text>
            </View>
          ))}
        </View>

        <View style={s.emailBox}>
          <View style={s.emailIcon}><Icon name="mail" size={15} color={C.primary} /></View>
          <View style={{ flex: 1 }}>
            <Text style={s.email}>a.johnson@school.edu</Text>
            <Text style={s.expiry}>Invitation sent today · expires in 7 days</Text>
          </View>
        </View>

        <Pressable onPress={async () => { await api.acceptInvite(); onAccept(v.role, { id: v.learnerId, name: v.learner }); }} accessibilityRole="button" style={[s.cta, shadowPurple(10)]}>
          <LinearGradient colors={GRADIENT_CTA} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={s.ctaGrad}>
            <Text style={s.ctaText}>Accept &amp; provide assessment</Text>
          </LinearGradient>
        </Pressable>
        <Pressable onPress={onCancel} style={s.decline}><Text style={s.declineText}>Decline invitation</Text></Pressable>

        <View style={s.note}>
          <Icon name="shield" size={13} color={C.slateMuted} />
          <Text style={s.noteText}>{v.inviter} controls your access and can change or remove it anytime. You'll only ever see what they share.</Text>
        </View>
      </View>

      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8, paddingVertical: 4 }}>
        {VARIANTS.map((vv, i) => (
          <Pressable key={vv.role} onPress={() => setVi(i)} style={[s.tab, vi === i && s.tabActive]}>
            <Text style={[s.tabText, vi === i && s.tabTextActive]}>Parent → {vv.label}</Text>
          </Pressable>
        ))}
      </ScrollView>
    </ScrollView>
  );
}

const s = StyleSheet.create({
  scroll: { flexGrow: 1, padding: 18, paddingBottom: 30 },
  top: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginBottom: 18 },
  brand: { fontFamily: FONT.heading, fontWeight: "700", fontSize: 18, color: C.primary },
  secure: { flexDirection: "row", alignItems: "center", gap: 6 },
  secureText: { fontWeight: "800", fontSize: 12.5, color: C.slateMuted },
  card: { backgroundColor: "#fff", borderRadius: RADIUS.card, padding: 22, alignItems: "center", ...shadow(10) },
  cloud: { width: 88, height: 88, resizeMode: "contain", marginBottom: 6 },
  pill: { flexDirection: "row", alignItems: "center", gap: 6, backgroundColor: C.tealWash, borderRadius: RADIUS.pill, paddingHorizontal: 12, paddingVertical: 6, marginBottom: 12 },
  pillText: { fontWeight: "800", fontSize: 12.5, color: C.teal },
  title: { fontFamily: FONT.heading, fontWeight: "700", fontSize: 23, color: C.slateInk, textAlign: "center" },
  sub: { fontSize: 14, color: C.slateMuted, textAlign: "center", marginTop: 8, lineHeight: 20, fontFamily: FONT.body },
  seeBox: { alignSelf: "stretch", backgroundColor: C.slateSurface, borderRadius: RADIUS.md, padding: 16, marginTop: 18 },
  seeHead: { fontWeight: "800", fontSize: 11, color: C.slateMutedLight, letterSpacing: 0.8, marginBottom: 11 },
  seeRow: { flexDirection: "row", alignItems: "center", gap: 10, paddingVertical: 6 },
  seeText: { fontSize: 14, color: C.slateInk2, fontWeight: "700" },
  emailBox: { alignSelf: "stretch", flexDirection: "row", alignItems: "center", gap: 11, backgroundColor: C.slateSurface, borderRadius: RADIUS.md, padding: 13, marginTop: 12 },
  emailIcon: { width: 34, height: 34, borderRadius: 9, backgroundColor: C.primaryWash, alignItems: "center", justifyContent: "center" },
  email: { fontWeight: "800", fontSize: 13.5, color: C.slateInk },
  expiry: { fontSize: 12, color: C.slateMuted, marginTop: 1 },
  cta: { alignSelf: "stretch", borderRadius: RADIUS.lg, overflow: "hidden", marginTop: 20 },
  ctaGrad: { height: 54, alignItems: "center", justifyContent: "center" },
  ctaText: { color: "#fff", fontFamily: FONT.headingMd, fontWeight: "600", fontSize: 16.5 },
  decline: { alignItems: "center", padding: 14 },
  declineText: { fontWeight: "800", fontSize: 14, color: C.slateMuted },
  note: { flexDirection: "row", gap: 9, marginTop: 6, paddingTop: 14, borderTopWidth: 1, borderTopColor: C.slateBorderSoft },
  noteText: { flex: 1, fontSize: 12, color: C.slateMuted, lineHeight: 17 },
  tab: { paddingHorizontal: 14, paddingVertical: 8, borderRadius: RADIUS.pill, backgroundColor: "#fff", borderWidth: 1, borderColor: C.slateBorder },
  tabActive: { backgroundColor: C.primary, borderColor: C.primary },
  tabText: { fontWeight: "800", fontSize: 12.5, color: C.slateMuted },
  tabTextActive: { color: "#fff" },
});
