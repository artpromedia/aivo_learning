import * as React from "react";
import { View, Text, StyleSheet } from "react-native";
import { C, FONT, RADIUS, shadow } from "@mobile/theme";
import { api } from "@mobile/shared";
import type { EngagementState } from "@mobile/shared";
import { useApp, useSessionUserId } from "@mobile/AppContext";
import { useData } from "@mobile/useData";
import { useTranslations } from "@mobile/i18n";
import { DataState } from "@mobile/components/StateKit";
import { useLearnerProfile } from "@mobile/learnerProfile";
import { BackToHome } from "@mobile/components/LearnerBits";

const RARITY: Record<string, { emoji: string; bg: string }> = {
  common: { emoji: "🥉", bg: C.infoWash },
  rare: { emoji: "🥈", bg: C.primaryWash },
  epic: { emoji: "🥇", bg: C.warnWash },
  legendary: { emoji: "🏆", bg: C.dangerWashWarm },
};

/** Learner badges — REAL: getEngagementState (earned badges). */
export function Badges({ tablet }: { tablet?: boolean }) {
  const { theme } = useLearnerProfile();
  const {  } = useApp();
  const t = useTranslations("mobile.pages.badges");
  const learnerId = useSessionUserId();
  const r = useData<EngagementState | undefined>(() => api.getEngagementState(learnerId), [learnerId], undefined as never);
  const cols = tablet ? 4 : 2;

  return (
    <View>
      <BackToHome />
      <Text style={[s.title, { color: theme.text }]}>{t("title")} 🏅</Text>
      <DataState<EngagementState | undefined> r={r} isEmpty={(d) => !d}>
        {(st) => (
          <>
            <Text style={[s.sub, { color: theme.textMuted }]}>{t("earnedCount", { count: st!.badges.length })}</Text>
            {st!.badges.length === 0 ? (
              <Text style={[s.empty, { color: theme.textMuted }]}>{t("empty")} 🌟</Text>
            ) : (
              <View style={s.grid}>
                {st!.badges.map((b) => {
                  const rar = RARITY[b.rarity] ?? RARITY.common;
                  return (
                    <View key={b.id} style={[s.badge, { backgroundColor: theme.card, borderColor: theme.cardBorder, width: `${100 / cols - 3}%` }]}>
                      <View style={[s.chip, { backgroundColor: rar.bg }]}><Text style={{ fontSize: 26 }}>{rar.emoji}</Text></View>
                      <Text style={[s.bTitle, { color: theme.text }]} numberOfLines={1}>{b.name}</Text>
                      <Text style={[s.bSub, { color: theme.textMuted }]} numberOfLines={1}>{b.rarity}</Text>
                      <View style={[s.earnedPill, { backgroundColor: theme.surface }]}><Text style={[s.earnedText, { color: C.teal }]}>✓ {t("earned")}</Text></View>
                    </View>
                  );
                })}
              </View>
            )}
          </>
        )}
      </DataState>
    </View>
  );
}

const s = StyleSheet.create({
  title: { fontFamily: FONT.heading, fontWeight: "700", fontSize: 24 },
  sub: { fontSize: 13.5, marginTop: 3, marginBottom: 16, fontFamily: FONT.body, fontWeight: "600" },
  empty: { fontSize: 14, fontWeight: "600", fontFamily: FONT.body, paddingVertical: 8 },
  grid: { flexDirection: "row", flexWrap: "wrap", gap: 11 },
  badge: { flexGrow: 1, alignItems: "center", borderWidth: 1, borderRadius: RADIUS.tile, paddingVertical: 16, paddingHorizontal: 10, ...shadow(2) },
  chip: { width: 56, height: 56, borderRadius: 18, alignItems: "center", justifyContent: "center", marginBottom: 9 },
  bTitle: { fontWeight: "800", fontSize: 14, textAlign: "center" },
  bSub: { fontSize: 11.5, textAlign: "center", marginTop: 1, fontWeight: "600", textTransform: "capitalize" },
  earnedPill: { borderRadius: RADIUS.pill, paddingHorizontal: 12, paddingVertical: 5, marginTop: 9 },
  earnedText: { fontWeight: "800", fontSize: 11.5 },
});
