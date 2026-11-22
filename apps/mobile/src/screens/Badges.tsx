import * as React from "react";
import { View, StyleSheet } from "react-native";
import { Text } from "../components/ApprovedType";
import { C, FONT } from "@mobile/theme";
import { api } from "@mobile/shared";
import type { EngagementState } from "@mobile/shared";
import { useSessionUserId } from "@mobile/AppContext";
import { useData } from "@mobile/useData";
import { useTranslations } from "@mobile/i18n";
import { useLearnerProfile } from "@mobile/learnerProfile";
import { BackToHome } from "@mobile/components/LearnerBits";
import { Icon } from "@mobile/icons";
import { MobileButton, MobileCard, MobileHeader, MobileThemeProvider } from "@mobile/components/mobile-foundation";

const RARITY: Record<string, { bg: string }> = {
  common: { bg: C.infoWash },
  rare: { bg: C.primaryWash },
  epic: { bg: C.warnWash },
  legendary: { bg: C.dangerWashWarm },
};

/** Learner badges — REAL: getEngagementState (earned badges). */
export function Badges({ tablet }: { tablet?: boolean }) {
  const { theme } = useLearnerProfile();
  const t = useTranslations("mobile.pages.badges");
  const unit = useTranslations("mobileLearnerAuthA.badges");
  const foundation = useTranslations("mobileFoundation");
  const learnerId = useSessionUserId();
  const r = useData<EngagementState | undefined>(() => api.getEngagementState(learnerId), [learnerId], undefined as never);
  const cols = tablet ? 4 : 2;

  const content = () => {
    if (r.status === "loading") {
      return (
        <MobileCard title={foundation("loadingTitle")} testID="badges-loading">
          <Text style={s.stateText}>{foundation("loadingBody")}</Text>
        </MobileCard>
      );
    }
    if (r.status === "error") {
      return (
        <MobileCard title={unit("title")} testID="badges-unavailable">
          <Text style={s.stateText}>{unit("unavailable")}</Text>
          <MobileButton label={foundation("retry")} onPress={r.reload} variant="outline" />
        </MobileCard>
      );
    }
    if (!r.data) {
      return (
        <MobileCard title={unit("title")} testID="badges-unavailable">
          <Text style={s.stateText}>{unit("unavailable")}</Text>
        </MobileCard>
      );
    }
    const state = r.data;
    if (state.badges.length === 0) {
      return (
        <MobileCard title={unit("title")} testID="badges-empty">
          <Text style={s.stateText}>{t("empty")}</Text>
        </MobileCard>
      );
    }
    return (
      <>
        <Text style={[s.sub, { color: theme.textMuted }]}>{t("earnedCount", { count: state.badges.length })}</Text>
        <View style={s.grid} testID="badges-list">
          {state.badges.map((badge) => {
            const rarity = RARITY[badge.rarity] ?? RARITY.common;
            return (
              <MobileCard
                key={badge.id}
                style={[s.badge, { backgroundColor: theme.card, borderColor: theme.cardBorder, width: `${100 / cols - 3}%` }]}
                testID={`badge-${badge.id}`}
              >
                <View style={[s.iconPlate, { backgroundColor: rarity.bg }]}>
                  <Icon name="rewards" size={28} color={C.primary} />
                </View>
                <Text style={[s.badgeTitle, { color: theme.text }]} numberOfLines={2}>{badge.name}</Text>
                <Text style={[s.rarity, { color: theme.textMuted }]} numberOfLines={1}>{badge.rarity}</Text>
                <View style={[s.earnedPill, { backgroundColor: theme.surface }]}>
                  <Text style={[s.earnedText, { color: C.teal }]}>{t("earned")}</Text>
                </View>
              </MobileCard>
            );
          })}
        </View>
      </>
    );
  };

  return (
    <MobileThemeProvider tone="learner">
      <View style={s.root} testID="badges-root">
        <BackToHome />
        <MobileHeader title={unit("title")} />
        {content()}
      </View>
    </MobileThemeProvider>
  );
}

const s = StyleSheet.create({
  root: { width: "100%", gap: 12 },
  sub: { fontSize: 16, marginBottom: 4, fontFamily: FONT.body, fontWeight: "600" },
  stateText: { fontSize: 16, lineHeight: 24, fontFamily: FONT.body, color: C.muted },
  grid: { flexDirection: "row", flexWrap: "wrap", gap: 12 },
  badge: { flexGrow: 1, alignItems: "center", borderRadius: 12, paddingVertical: 16, paddingHorizontal: 10 },
  iconPlate: { width: 56, height: 56, borderRadius: 8, alignItems: "center", justifyContent: "center", marginBottom: 9 },
  badgeTitle: { fontFamily: FONT.bodyBold, fontSize: 18, textAlign: "center" },
  rarity: { fontFamily: FONT.body, fontSize: 14, textAlign: "center", marginTop: 2 },
  earnedPill: { borderRadius: 6, paddingHorizontal: 12, paddingVertical: 5, marginTop: 9 },
  earnedText: { fontFamily: FONT.bodyBold, fontSize: 12 },
});
