import * as React from "react";
import { View, Text, Pressable, StyleSheet } from "react-native";
import { C, FONT } from "@mobile/theme";
import { useApp } from "@mobile/AppContext";
import { useTranslations } from "@mobile/i18n";
import { Bob } from "@mobile/components/Bob";
import { Card, GradientButton, HeadingText } from "@mobile/components/ui";

const CLOUD = require("@assets/cloud-coach.png");

export function Complete() {
  const { setScreen } = useApp();
  const t = useTranslations("mobile.learner.complete");
  const recap = t.raw<string[]>("recap") || [];

  return (
    <View style={{ alignItems: "center" }}>
      <Bob source={CLOUD} size={140} />
      <HeadingText style={{ fontSize: 25, textAlign: "center", marginTop: 6, lineHeight: 30 }}>{t("title")}</HeadingText>
      <Text style={{ fontSize: 14, color: C.muted, marginVertical: 8, textAlign: "center" }}>{t("sub")}</Text>

      <Card style={{ width: "100%", marginBottom: 14 }}>
        <Text style={{ fontFamily: FONT.heading, fontWeight: "700", fontSize: 15, color: C.primary, marginBottom: 12 }}>{t("recapTitle")}</Text>
        {recap.map((line, i) => (
          <View key={i} style={[s.recapRow, i < recap.length - 1 && s.divider]}>
            <View style={s.checkCircle}><Text style={{ color: "#fff", fontSize: 12 }}>✓</Text></View>
            <Text style={{ fontSize: 14, fontWeight: "600", color: C.ink2 }}>{line}</Text>
          </View>
        ))}
      </Card>

      <GradientButton label={`🎁 ${t("seeRewards")}`} onPress={() => setScreen("rewards")} style={{ width: "100%", marginBottom: 10 }} />
      <Pressable onPress={() => setScreen("calm")} accessibilityRole="button">
        <Text style={{ color: C.primary, fontWeight: "800", fontSize: 14 }}>🎧 {t("calmBreak")}</Text>
      </Pressable>
    </View>
  );
}

const s = StyleSheet.create({
  recapRow: { flexDirection: "row", alignItems: "center", gap: 11, paddingVertical: 9 },
  divider: { borderBottomWidth: 1, borderBottomColor: "#F4F2FB" },
  checkCircle: { width: 24, height: 24, borderRadius: 12, backgroundColor: C.primary, alignItems: "center", justifyContent: "center" },
});
