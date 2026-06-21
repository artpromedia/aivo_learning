import * as React from "react";
import { View, Text, StyleSheet } from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import { C, FONT, RADIUS } from "@mobile/theme";
import { useApp } from "@mobile/AppContext";
import { useTranslations } from "@mobile/i18n";
import { Bob } from "@mobile/components/Bob";
import { Card, GradientButton, OutlineButton, ProgressDots, HeadingText } from "@mobile/components/ui";

const CLOUD = require("@assets/cloud-coach.png");

export function LearnerHome({ tablet }: { tablet?: boolean }) {
  const { setScreen } = useApp();
  const t = useTranslations("mobile.learner.home");

  const cta = <GradientButton large label={`✦ ${t("startNext")}`} onPress={() => setScreen("tutor")} style={{ width: "100%", marginBottom: 14 }} />;
  const quick = (
    <View style={s.quickRow}>
      <OutlineButton label={`🎮 ${t("myStages")}`} onPress={() => setScreen("stages")} style={{ flex: 1 }} />
      <OutlineButton label={`🍃 ${t("calm")}`} onPress={() => setScreen("calm")} tint={C.teal} bg={C.tealWash} style={{ flex: 1 }} />
    </View>
  );
  const progress = (
    <Card style={{ width: "100%" }}>
      <View style={s.progHead}>
        <Text style={{ fontWeight: "800", fontSize: 16, color: C.ink }}>{t("progressTitle")}</Text>
        <Text style={{ fontSize: 22 }}>⭐</Text>
      </View>
      <ProgressDots filled={1} />
      <Text style={{ fontSize: 13, color: C.muted, marginTop: 8 }}>{t("progressNote")}</Text>
    </Card>
  );

  if (tablet) {
    return (
      <View style={s.tabletRow}>
        <View style={{ flex: 1.3 }}>
          <HeadingText style={{ fontSize: 38, marginBottom: 6 }}>{t("greeting")}</HeadingText>
          <Text style={{ fontSize: 16, color: C.muted, marginBottom: 18 }}>{t("coachBubble")}</Text>
          {cta}
          {quick}
          <View style={{ marginTop: 18 }}>{progress}</View>
        </View>
        <LinearGradient colors={["#F1ECFD", "#EDE7FB"]} style={s.coachPanel}>
          <Bob source={CLOUD} size={220} />
          <View style={s.coachPanelBubble}>
            <Text style={{ fontSize: 15, fontWeight: "600", color: C.ink2, lineHeight: 22, textAlign: "center" }}>{t("coachBubble")}</Text>
          </View>
        </LinearGradient>
      </View>
    );
  }

  return (
    <View style={{ alignItems: "center" }}>
      <HeadingText style={{ fontSize: 30, marginBottom: 12, textAlign: "center" }}>{t("greeting")}</HeadingText>
      <Bob source={CLOUD} size={170} />
      <View style={s.coachRow}>
        <View style={s.coachAvatar}><Text style={{ fontSize: 18 }}>☁️</Text></View>
        <Text style={s.coachText}>{t("coachBubble")}</Text>
      </View>
      {cta}
      {quick}
      {progress}
    </View>
  );
}

const s = StyleSheet.create({
  tabletRow: { flexDirection: "row", gap: 28, alignItems: "flex-start" },
  coachPanel: { flex: 1, borderWidth: 1, borderColor: C.borderSoft, borderRadius: RADIUS.xxl, padding: 30, alignItems: "center" },
  coachPanelBubble: { backgroundColor: "#fff", borderRadius: RADIUS.lg, padding: 16, marginTop: 10, width: "100%" },
  coachRow: { flexDirection: "row", alignItems: "center", gap: 11, backgroundColor: C.primaryWash, borderRadius: RADIUS.lg, padding: 14, marginVertical: 16, width: "100%" },
  coachAvatar: { width: 38, height: 38, borderRadius: 19, backgroundColor: "#fff", alignItems: "center", justifyContent: "center" },
  coachText: { flex: 1, fontSize: 14.5, fontWeight: "600", color: C.ink2, lineHeight: 20 },
  quickRow: { flexDirection: "row", gap: 12, marginBottom: 18, width: "100%" },
  progHead: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginBottom: 10 },
});
