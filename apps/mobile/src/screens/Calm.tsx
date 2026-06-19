import * as React from "react";
import { View, Text, Alert, StyleSheet } from "react-native";
import { C, FONT } from "@mobile/theme";
import { useTranslations } from "@mobile/i18n";
import { Bob } from "@mobile/components/Bob";
import { Card, GradientButton, HeadingText } from "@mobile/components/ui";

const CLOUD = require("@assets/cloud-coach.png");

interface Control { icon: string; label: string; value: string }

export function Calm() {
  const t = useTranslations("mobile.learner.calm");
  const controls = t.raw<Control[]>("controls") || [];

  return (
    <View style={{ alignItems: "center" }}>
      <HeadingText style={{ fontSize: 28, marginBottom: 4, textAlign: "center" }}>{t("title")}</HeadingText>
      <Text style={{ fontSize: 15, color: C.muted, marginBottom: 14, textAlign: "center" }}>{t("sub")}</Text>
      <Bob source={CLOUD} size={150} />
      <Text style={{ fontSize: 17, fontWeight: "600", color: C.muted2, marginVertical: 16, textAlign: "center" }}>{t("breath")}</Text>
      <GradientButton label={`≋ ${t("start")}`} onPress={() => Alert.alert(t("start"))} style={{ width: "100%", marginBottom: 18 }} />

      <Card style={{ width: "100%" }}>
        <Text style={{ fontFamily: FONT.heading, fontWeight: "700", fontSize: 15, color: C.ink, marginBottom: 3 }}>✦ {t("workspace")}</Text>
        <Text style={{ fontSize: 12.5, color: C.muted, marginBottom: 14 }}>{t("workspaceSub")}</Text>
        <View style={s.grid}>
          {controls.map((c, i) => (
            <View key={i} style={s.control}>
              <Text style={{ fontSize: 20 }}>{c.icon}</Text>
              <Text style={{ fontWeight: "800", fontSize: 12.5, color: C.ink, marginTop: 3 }}>{c.label}</Text>
              <Text style={{ fontSize: 11.5, color: C.primary, fontWeight: "700" }}>{c.value}</Text>
            </View>
          ))}
        </View>
      </Card>
    </View>
  );
}

const s = StyleSheet.create({
  grid: { flexDirection: "row", flexWrap: "wrap", gap: 10 },
  control: { width: "47%", flexGrow: 1, borderWidth: 1, borderColor: "#F0EAFA", borderRadius: 13, padding: 13, alignItems: "center" },
});
