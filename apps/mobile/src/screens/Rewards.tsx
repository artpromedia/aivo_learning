import * as React from "react";
import { View, Text, Pressable, StyleSheet } from "react-native";
import { C, FONT, RADIUS, shadow } from "@mobile/theme";
import { api } from "@mobile/shared";
import type { EngagementState, LearnerRewards } from "@mobile/shared";
import { useApp, useSessionUserId } from "@mobile/AppContext";
import { useData } from "@mobile/useData";
import { DataState } from "@mobile/components/StateKit";
import { useLearnerProfile } from "@mobile/learnerProfile";
import { BackToHome } from "@mobile/components/LearnerBits";
import { useTranslations } from "@mobile/i18n";

const RARITY: Record<string, { emoji: string; bg: string }> = {
  common: { emoji: "🥉", bg: C.infoWash },
  rare: { emoji: "🥈", bg: C.primaryWash },
  epic: { emoji: "🥇", bg: C.warnWash },
  legendary: { emoji: "🏆", bg: C.dangerWashWarm },
};

/** Learner rewards — REAL: getEngagementState (xp / streak / badges / coins). */
export function Rewards({ tablet }: { tablet?: boolean }) {
  const t = useTranslations("mobile.pages.rewards");
  const { setScreen } = useApp();
  const { theme } = useLearnerProfile();
  const learnerId = useSessionUserId();
  const r = useData<EngagementState | undefined>(() => api.getEngagementState(learnerId), [learnerId], undefined as never);
  // Web parity (RewardsClient): the web rewards page reads the canonical
  // family-svc rewards summary (real earned stars/streak, never fabricated).
  // Mirror the same read; the gamified stats (XP/badges/coins) still come from
  // getEngagementState, and we prefer the rewards figures when present.
  const rew = useData<LearnerRewards | undefined>(() => api.getLearnerRewards(learnerId), [learnerId], undefined as never);
  const statCols = tablet ? 4 : 2;
  const badgeCols = tablet ? 4 : 2;
  const cardStyle = { backgroundColor: theme.card, borderColor: theme.cardBorder };

  return (
    <View>
      <BackToHome />
      <View style={s.coach}>
        <Text style={{ fontSize: 26 }}>☁️</Text>
        <Text style={s.coachText}>{t("earnedHeading")} 🎉</Text>
      </View>

      <View style={s.quickRow}>
        <Pressable onPress={() => setScreen("badges")} accessibilityRole="button" style={[s.quick, cardStyle]}>
          <Text style={{ fontSize: 18 }}>🏅</Text><Text style={[s.quickText, { color: theme.text }]}>{t("allBadges")}</Text>
        </Pressable>
        <Pressable onPress={() => setScreen("gradebook")} accessibilityRole="button" style={[s.quick, cardStyle]}>
          <Text style={{ fontSize: 18 }}>📊</Text><Text style={[s.quickText, { color: theme.text }]}>{t("myGrades")}</Text>
        </Pressable>
      </View>

      <DataState<EngagementState | undefined> r={r} isEmpty={(d) => !d}>
        {(st) => {
          const streakDays = rew.data?.currentStreakDays ?? st!.streakDays;
          const stars = rew.data?.stars;
          const STATS = [
            typeof stars === "number"
              ? { emoji: "⭐", value: String(stars), label: t("stars"), color: C.amber }
              : { emoji: "⭐", value: String(st!.xp), label: t("xp"), color: C.amber },
            { emoji: "🔥", value: String(streakDays), label: t("dayStreak"), color: C.teal },
            { emoji: "🏅", value: String(st!.badges.length), label: t("badges"), color: C.primary },
            { emoji: "🪙", value: String(st!.currency.coins), label: t("coins"), color: C.infoAccentSky },
          ];
          return (
            <>
              <View style={s.grid}>
                {STATS.map((stat) => (
                  <View key={stat.label} style={[s.stat, cardStyle, { width: `${100 / statCols - 3}%` }]}>
                    <Text style={{ fontSize: 24 }}>{stat.emoji}</Text>
                    <Text style={[s.statValue, { color: stat.color }]}>{stat.value}</Text>
                    <Text style={[s.statLabel, { color: theme.textMuted }]}>{stat.label}</Text>
                  </View>
                ))}
              </View>

              <Text style={[s.section, { color: theme.text }]}>{t("myBadges")}</Text>
              {st!.badges.length === 0 ? (
                <Text style={[s.empty, { color: theme.textMuted }]}>{t("noBadges")} 🌟</Text>
              ) : (
                <View style={s.grid}>
                  {st!.badges.map((b) => {
                    const rar = RARITY[b.rarity] ?? RARITY.common;
                    return (
                      <View key={b.id} style={[s.badge, cardStyle, { width: `${100 / badgeCols - 3}%` }]}>
                        <View style={[s.badgeChip, { backgroundColor: rar.bg }]}><Text style={{ fontSize: 22 }}>{rar.emoji}</Text></View>
                        <Text style={[s.badgeTitle, { color: theme.text }]} numberOfLines={1}>{b.name}</Text>
                        <Text style={[s.badgeSub, { color: theme.textMuted }]}>{b.rarity}</Text>
                      </View>
                    );
                  })}
                </View>
              )}
            </>
          );
        }}
      </DataState>
    </View>
  );
}

const s = StyleSheet.create({
  coach: { flexDirection: "row", alignItems: "center", gap: 11, backgroundColor: C.primaryWash, borderRadius: RADIUS.lg, padding: 14, marginBottom: 12 },
  coachText: { flex: 1, fontFamily: FONT.headingMd, fontWeight: "600", fontSize: 16, color: C.ink },
  quickRow: { flexDirection: "row", gap: 11, marginBottom: 16 },
  quick: { flex: 1, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8, borderWidth: 1, borderRadius: RADIUS.lg, paddingVertical: 13, ...shadow(2) },
  quickText: { fontWeight: "800", fontSize: 14 },
  grid: { flexDirection: "row", flexWrap: "wrap", gap: 11 },
  stat: { flexGrow: 1, alignItems: "center", backgroundColor: "#fff", borderWidth: 1, borderColor: C.border, borderRadius: RADIUS.lg, paddingVertical: 16, ...shadow(3) },
  statValue: { fontFamily: FONT.heading, fontWeight: "700", fontSize: 26, marginTop: 4 },
  statLabel: { fontSize: 12, color: C.muted, fontWeight: "700", fontFamily: FONT.body },
  section: { fontFamily: FONT.heading, fontWeight: "700", fontSize: 20, color: C.ink, marginTop: 22, marginBottom: 12 },
  empty: { fontSize: 14, fontWeight: "600", fontFamily: FONT.body, paddingVertical: 8 },
  badge: { flexGrow: 1, alignItems: "center", backgroundColor: "#fff", borderWidth: 1, borderColor: C.border, borderRadius: RADIUS.tile, paddingVertical: 16, paddingHorizontal: 8, ...shadow(3) },
  badgeChip: { width: 52, height: 52, borderRadius: 16, alignItems: "center", justifyContent: "center", marginBottom: 8 },
  badgeTitle: { fontWeight: "800", fontSize: 13.5, color: C.ink, textAlign: "center" },
  badgeSub: { fontSize: 11.5, color: C.muted, textAlign: "center", fontFamily: FONT.body, textTransform: "capitalize" },
});
