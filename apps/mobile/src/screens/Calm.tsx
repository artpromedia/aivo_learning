import * as React from "react";
import { View, Text, Alert, StyleSheet } from "react-native";
import { C, FONT, RADIUS } from "@mobile/theme";
import { useTranslations } from "@mobile/i18n";
import { Bob } from "@mobile/components/Bob";
import { Card, GradientButton, HeadingText } from "@mobile/components/ui";

const CLOUD = require("@assets/cloud-coach.png");

interface Control { icon: string; label: string; value: string }

export function Calm({ tablet }: { tablet?: boolean }) {
  const t = useTranslations("mobile.learner.calm");
  const controls = t.raw<Control[]>("controls") || [];

  const breath = (
    <View style={{ alignItems: "center" }}>
      <HeadingText style={{ fontSize: tablet ? 32 : 28, marginBottom: 4, textAlign: "center" }}>{t("title")}</HeadingText>
      <Text style={{ fontSize: tablet ? 16 : 15, color: C.muted, marginBottom: 14, textAlign: "center" }}>{t("sub")}</Text>
      <Bob source={CLOUD} size={tablet ? 200 : 150} />
      <Text style={{ fontSize: tablet ? 18 : 17, fontWeight: "600", color: C.muted2, marginVertical: 16, textAlign: "center" }}>{t("breath")}</Text>
      <GradientButton label={`≋ ${t("start")}`} onPress={() => Alert.alert(t("start"))} style={{ width: "100%" }} />
    </View>
  );

  const workspace = (
    <Card style={{ width: "100%" }}>
      <Text style={{ fontFamily: FONT.heading, fontWeight: "700", fontSize: 16, color: C.ink, marginBottom: 3 }}>✦ {t("workspace")}</Text>
      <Text style={{ fontSize: 12.5, color: C.muted, marginBottom: 14 }}>{t("workspaceSub")}</Text>
      <View style={s.grid}>
        {controls.map((c, i) => (
          <View key={i} style={s.control}>
            <Text style={{ fontSize: 22 }}>{c.icon}</Text>
            <Text style={{ fontWeight: "800", fontSize: 12.5, color: C.ink, marginTop: 4 }}>{c.label}</Text>
            <Text style={{ fontSize: 11.5, color: C.primary, fontWeight: "700" }}>{c.value}</Text>
          </View>
        ))}
      </View>
    </Card>
  );

  if (tablet) {
    return (
      <View style={s.row}>
        <View style={{ flex: 1, justifyContent: "center" }}>{breath}</View>
        <View style={{ flex: 1 }}>{workspace}</View>
      </View>
    );
  }
  return <View style={{ alignItems: "center" }}>{breath}<View style={{ height: 18 }} />{workspace}</View>;
}

const s = StyleSheet.create({
  row: { flexDirection: "row", gap: 28, alignItems: "center" },
  grid: { flexDirection: "row", flexWrap: "wrap", gap: 10 },
  control: { width: "47%", flexGrow: 1, borderWidth: 1, borderColor: "#F0EAFA", borderRadius: RADIUS.md, padding: 14, alignItems: "center" },
});
