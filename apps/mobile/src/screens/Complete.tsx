import * as React from "react";
import { View, Text, Pressable, StyleSheet } from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import Svg, { Circle } from "react-native-svg";
import { C, FONT, RADIUS } from "@mobile/theme";
import { useApp } from "@mobile/AppContext";
import { useLearnerProfile } from "@mobile/learnerProfile";
import { useTranslations } from "@mobile/i18n";
import { Bob } from "@mobile/components/Bob";
import { Card, GradientButton, HeadingText } from "@mobile/components/ui";

const CLOUD = require("@assets/cloud-coach.png");

/** 80% growth ring (the tablet Homework panel), drawn with an SVG stroke arc. */
function GrowthRing({ pct = 80 }: { pct?: number }) {
  const size = 150, stroke = 19, r = (size - stroke) / 2, circ = 2 * Math.PI * r;
  return (
    <View style={{ width: size, height: size, alignItems: "center", justifyContent: "center" }}>
      <Svg width={size} height={size} style={{ position: "absolute", transform: [{ rotate: "-90deg" }] }}>
        <Circle cx={size / 2} cy={size / 2} r={r} stroke="#E4DDF4" strokeWidth={stroke} fill="none" />
        <Circle cx={size / 2} cy={size / 2} r={r} stroke={C.primary} strokeWidth={stroke} fill="none" strokeLinecap="round" strokeDasharray={`${(circ * pct) / 100} ${circ}`} />
      </Svg>
      <View style={s.ringInner}>
        <Text style={{ fontFamily: FONT.heading, fontWeight: "700", fontSize: 32, color: C.primary }}>{pct}%</Text>
        <Text style={{ fontSize: 12, color: C.muted, fontWeight: "700" }}>growth</Text>
      </View>
    </View>
  );
}

export function Complete({ tablet }: { tablet?: boolean }) {
  const { setScreen } = useApp();
  const { theme } = useLearnerProfile();
  const t = useTranslations("mobile.learner.complete");
  const recap = t.raw<string[]>("recap") || [];

  const recapCard = (
    <Card style={{ width: "100%", marginBottom: 14 }}>
      <Text style={{ fontFamily: FONT.heading, fontWeight: "700", fontSize: 15, color: C.primary, marginBottom: 12 }}>{t("recapTitle")}</Text>
      {recap.map((line, i) => (
        <View key={i} style={[s.recapRow, i < recap.length - 1 && s.divider]}>
          <View style={s.checkCircle}><Text style={{ color: "#fff", fontSize: 12 }}>✓</Text></View>
          <Text style={{ fontSize: 14, fontWeight: "600", color: C.ink2, flex: 1 }}>{line}</Text>
        </View>
      ))}
    </Card>
  );

  if (tablet) {
    return (
      <View>
        <HeadingText style={{ fontSize: 30, marginBottom: 4, color: theme.text }}>{t("title")}</HeadingText>
        <Text style={{ fontSize: 15, color: theme.textMuted, marginBottom: 18 }}>{t("sub")}</Text>
        <View style={s.row}>
          <View style={{ flex: 1 }}>{recapCard}</View>
          <LinearGradient colors={["#F1ECFD", "#EDE7FB"]} style={s.ringPanel}>
            <GrowthRing pct={80} />
            <Text style={{ fontWeight: "700", fontSize: 16, color: C.ink, marginTop: 12 }}>+12 stars earned today ⭐</Text>
            <GradientButton label={`🎁 ${t("seeRewards")}`} onPress={() => setScreen("rewards")} style={{ marginTop: 14, width: "100%" }} />
          </LinearGradient>
        </View>
      </View>
    );
  }

  return (
    <View style={{ alignItems: "center" }}>
      <Bob source={CLOUD} size={140} />
      <HeadingText style={{ fontSize: 25, textAlign: "center", marginTop: 6, lineHeight: 30, color: theme.text }}>{t("title")}</HeadingText>
      <Text style={{ fontSize: 14, color: theme.textMuted, marginVertical: 8, textAlign: "center" }}>{t("sub")}</Text>
      {recapCard}
      <GradientButton label={`🎁 ${t("seeRewards")}`} onPress={() => setScreen("rewards")} style={{ width: "100%", marginBottom: 10 }} />
      <Pressable onPress={() => setScreen("calm")} accessibilityRole="button">
        <Text style={{ color: theme.accent, fontWeight: "800", fontSize: 14 }}>🎧 {t("calmBreak")}</Text>
      </Pressable>
    </View>
  );
}

const s = StyleSheet.create({
  row: { flexDirection: "row", gap: 26, alignItems: "flex-start" },
  ringPanel: { flex: 1, borderWidth: 1, borderColor: C.borderSoft, borderRadius: RADIUS.xxl, padding: 30, alignItems: "center" },
  ringInner: { width: 112, height: 112, borderRadius: 56, backgroundColor: "#fff", alignItems: "center", justifyContent: "center" },
  recapRow: { flexDirection: "row", alignItems: "center", gap: 11, paddingVertical: 9 },
  divider: { borderBottomWidth: 1, borderBottomColor: C.divider },
  checkCircle: { width: 24, height: 24, borderRadius: 12, backgroundColor: C.primary, alignItems: "center", justifyContent: "center" },
});
