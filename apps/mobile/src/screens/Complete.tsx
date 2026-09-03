import * as React from "react";
import { View, Text, Pressable, StyleSheet } from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import Svg, { Circle } from "react-native-svg";
import { C, FONT, RADIUS } from "@mobile/theme";
import { api } from "@mobile/shared";
import type { XpAwardResult } from "@mobile/shared";
import { useApp, useSessionUserId } from "@mobile/AppContext";
import { useLearnerProfile } from "@mobile/learnerProfile";
import { useTranslations } from "@mobile/i18n";
import { Bob } from "@mobile/components/Bob";
import { Card, GradientButton, HeadingText } from "@mobile/components/ui";

const CLOUD = require("@assets/cloud-coach.png");

// Idempotency guard: award a lesson's XP at most once per learner+tutor within an app session
// (a per-lessonRun key on the backend is the robust fix).
const awardedThisSession = new Set<string>();
const awardedResults = new Map<string, XpAwardResult>();

/** Growth ring (the tablet panel), drawn with an SVG stroke arc. */
function GrowthRing({ pct }: { pct: number }) {
  const t = useTranslations("mobile.learner.complete");
  const size = 150, stroke = 19, r = (size - stroke) / 2, circ = 2 * Math.PI * r;
  return (
    <View style={{ width: size, height: size, alignItems: "center", justifyContent: "center" }}>
      <Svg width={size} height={size} style={{ position: "absolute", transform: [{ rotate: "-90deg" }] }}>
        <Circle cx={size / 2} cy={size / 2} r={r} stroke={C.borderSoft} strokeWidth={stroke} fill="none" />
        <Circle cx={size / 2} cy={size / 2} r={r} stroke={C.primary} strokeWidth={stroke} fill="none" strokeLinecap="round" strokeDasharray={`${(circ * pct) / 100} ${circ}`} />
      </Svg>
      <View style={s.ringInner}>
        <Text style={{ fontFamily: FONT.heading, fontWeight: "700", fontSize: 32, color: C.primary }}>{pct}%</Text>
        <Text style={{ fontSize: 12, color: C.muted, fontWeight: "700" }}>{t("growth")}</Text>
      </View>
    </View>
  );
}

/**
 * Lesson celebration — REAL: awards XP for "lesson_completed" on mount (engagement-svc) and shows
 * the actual stars earned, level, and any new badges. (Re-awards on remount; the backend tracks
 * totals — a per-lessonRun idempotency key is a follow-up.)
 */
export function Complete({ tablet }: { tablet?: boolean }) {
  const { setScreen, stageTutor } = useApp();
  const { theme } = useLearnerProfile();
  const t = useTranslations("mobile.learner.complete");
  const recap = t.raw<string[]>("recap") || [];
  const learnerId = useSessionUserId();
  // Award XP once per lesson completion; guarded so returning to this screen doesn't re-award.
  const [xp, setXp] = React.useState<XpAwardResult | null>(() => awardedResults.get(`${learnerId}:${stageTutor}`) ?? null);
  React.useEffect(() => {
    const key = `${learnerId}:${stageTutor}`;
    if (awardedThisSession.has(key)) { setXp(awardedResults.get(key) ?? null); return; }
    awardedThisSession.add(key);
    api.awardXp(learnerId, "lesson_completed", 12).then((r) => {
      if (r.status === "success" && r.data) { setXp(r.data); awardedResults.set(key, r.data); }
    });
  }, [learnerId, stageTutor]);
  const stars = xp?.xpAwarded ?? 12;
  const level = xp?.level;
  const newBadges = xp?.newBadges ?? [];
  const ringPct = xp ? Math.min(100, Math.max(8, xp.totalXp % 100)) : 80;

  const rewardLine = (
    <Text style={{ fontWeight: "700", fontSize: 15, color: theme.text, marginTop: 8, textAlign: "center" }}>
      {t("starsEarned", { stars })}{level ? t("levelSuffix", { level }) : ""}
    </Text>
  );
  const badgesLine = newBadges.length ? (
    <Text style={{ fontWeight: "800", fontSize: 13.5, color: C.teal, marginTop: 4, textAlign: "center" }}>
      {newBadges.length > 1
        ? t("newBadges", { names: newBadges.join(", ") })
        : t("newBadge", { names: newBadges.join(", ") })}
    </Text>
  ) : null;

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
      <View testID="learner-session-complete">
        <HeadingText style={{ fontSize: 30, marginBottom: 4, color: theme.text }}>{t("title")}</HeadingText>
        <Text style={{ fontSize: 15, color: theme.textMuted, marginBottom: 18 }}>{t("sub")}</Text>
        <View style={s.row}>
          <View style={{ flex: 1 }}>{recapCard}</View>
          <LinearGradient colors={[C.primaryWash6, C.primaryWash7]} style={s.ringPanel}>
            <GrowthRing pct={ringPct} />
            {rewardLine}
            {badgesLine}
            <GradientButton label={`🎁 ${t("seeRewards")}`} onPress={() => setScreen("rewards")} style={{ marginTop: 14, width: "100%" }} />
          </LinearGradient>
        </View>
      </View>
    );
  }

  return (
    <View style={{ alignItems: "center" }} testID="learner-session-complete">
      <Bob source={CLOUD} size={140} />
      <HeadingText style={{ fontSize: 25, textAlign: "center", marginTop: 6, lineHeight: 30, color: theme.text }}>{t("title")}</HeadingText>
      <Text style={{ fontSize: 14, color: theme.textMuted, marginVertical: 8, textAlign: "center" }}>{t("sub")}</Text>
      {rewardLine}
      {badgesLine}
      <View style={{ height: 14 }} />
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
