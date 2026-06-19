import * as React from "react";
import { View, Text, StyleSheet } from "react-native";
import { C, FONT } from "@mobile/theme";
import { useApp } from "@mobile/AppContext";
import { useTranslations } from "@mobile/i18n";
import { Bob } from "@mobile/components/Bob";
import { Card, GradientButton, OutlineButton, ProgressDots, HeadingText } from "@mobile/components/ui";

const CLOUD = require("@assets/cloud-coach.png");

export function LearnerHome({ tablet }: { tablet?: boolean }) {
  const { setScreen } = useApp();
  const t = useTranslations("mobile.learner.home");

  return (
    <View style={{ alignItems: "center" }}>
      <HeadingText style={{ fontSize: tablet ? 34 : 30, marginBottom: 12, textAlign: "center" }}>{t("greeting")}</HeadingText>
      <Bob source={CLOUD} size={tablet ? 200 : 170} />

      <View style={s.coachRow}>
        <View style={s.coachAvatar}><Text style={{ fontSize: 18 }}>☁️</Text></View>
        <Text style={s.coachText}>{t("coachBubble")}</Text>
      </View>

      <GradientButton large label={`✦ ${t("startNext")}`} onPress={() => setScreen("tutor")} style={{ width: "100%", marginBottom: 14 }} />

      <View style={s.quickRow}>
        <OutlineButton label={`🎮 ${t("myStages")}`} onPress={() => setScreen("stages")} style={{ flex: 1 }} />
        <OutlineButton label={`🍃 ${t("calm")}`} onPress={() => setScreen("calm")} tint={C.teal} bg={C.tealWash} style={{ flex: 1, borderColor: C.tealWash }} />
      </View>

      <Card style={{ width: "100%" }}>
        <View style={s.progHead}>
          <Text style={{ fontWeight: "800", fontSize: 15, color: C.ink }}>{t("progressTitle")}</Text>
          <Text style={{ fontSize: 22 }}>⭐</Text>
        </View>
        <ProgressDots filled={1} />
        <Text style={{ fontSize: 13, color: C.muted, marginTop: 8 }}>{t("progressNote")}</Text>
      </Card>
    </View>
  );
}

const s = StyleSheet.create({
  coachRow: { flexDirection: "row", alignItems: "center", gap: 11, backgroundColor: C.primaryWash, borderRadius: 16, padding: 14, marginVertical: 16 },
  coachAvatar: { width: 38, height: 38, borderRadius: 19, backgroundColor: "#fff", alignItems: "center", justifyContent: "center" },
  coachText: { flex: 1, fontSize: 14.5, fontWeight: "600", color: C.ink2, lineHeight: 20 },
  quickRow: { flexDirection: "row", gap: 12, marginBottom: 18, width: "100%" },
  progHead: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginBottom: 10 },
});
