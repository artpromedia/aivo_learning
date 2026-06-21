import * as React from "react";
import { View, Text, Pressable, Alert, StyleSheet } from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import { C, FONT, GRADIENT, RADIUS, shadowPurple } from "@mobile/theme";
import { useApp } from "@mobile/AppContext";
import { useLearnerProfile } from "@mobile/learnerProfile";
import { Bob } from "@mobile/components/Bob";
import { Icon } from "@mobile/icons";
import { BackToHome } from "@mobile/components/LearnerBits";

const CLOUD = require("@assets/cloud-coach.png");

export function Homework({ tablet }: { tablet?: boolean }) {
  const { setScreen } = useApp();
  const { theme, a11y } = useLearnerProfile();
  const secStyle = [s.secondary, { backgroundColor: theme.card, borderColor: theme.cardBorder, minHeight: a11y.hitTarget }];
  return (
    <View>
      <BackToHome />
      <View style={s.center}>
        <Bob source={CLOUD} size={tablet ? 150 : 120} />
        <Text style={[s.title, { color: theme.text }, tablet && { fontSize: 32 }]}>Got homework? Let's do it together!</Text>
        <Text style={[s.body, { color: theme.textMuted }]}>Show me your worksheet and I'll help you understand it — one step at a time. I never just give answers. 💜</Text>

        <Pressable onPress={() => setScreen("stage")} accessibilityRole="button" style={[s.primary, shadowPurple(12)]}>
          <LinearGradient colors={GRADIENT} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={[s.primaryGrad, { minHeight: a11y.hitTarget }]}>
            <Icon name="calendar" size={18} color="#fff" />
            <Text style={s.primaryText}>Take a photo</Text>
          </LinearGradient>
        </Pressable>
        <Pressable onPress={() => Alert.alert("Upload from device")} accessibilityRole="button" style={secStyle}>
          <Icon name="resources" size={17} color={theme.accent} />
          <Text style={[s.secondaryText, { color: theme.accent }]}>Upload from device</Text>
        </Pressable>
        <Pressable onPress={() => setScreen("stage")} accessibilityRole="button" style={secStyle}>
          <Icon name="notes" size={17} color={theme.accent} />
          <Text style={[s.secondaryText, { color: theme.accent }]}>Type it instead</Text>
        </Pressable>
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  center: { alignItems: "center", maxWidth: 460, width: "100%", alignSelf: "center" },
  title: { fontFamily: FONT.heading, fontWeight: "700", fontSize: 26, color: C.ink, textAlign: "center", marginTop: 4 },
  body: { fontSize: 14.5, color: C.ink2, textAlign: "center", marginTop: 8, marginBottom: 22, lineHeight: 21, fontFamily: FONT.body },
  primary: { width: "100%", borderRadius: RADIUS.lg, overflow: "hidden", marginBottom: 12 },
  primaryGrad: { flexDirection: "row", gap: 10, height: 54, alignItems: "center", justifyContent: "center" },
  primaryText: { color: "#fff", fontFamily: FONT.headingMd, fontWeight: "600", fontSize: 17 },
  secondary: { width: "100%", flexDirection: "row", gap: 10, alignItems: "center", justifyContent: "center", backgroundColor: "#fff", borderWidth: 1, borderColor: C.borderSoft, borderRadius: RADIUS.lg, height: 52, marginBottom: 12 },
  secondaryText: { color: C.primary, fontWeight: "800", fontSize: 15 },
});
