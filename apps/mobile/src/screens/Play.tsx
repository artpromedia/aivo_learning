import * as React from "react";
import { View, Pressable, ScrollView, StyleSheet } from "react-native";
import { Text } from "../components/ApprovedType";
import { LinearGradient } from "expo-linear-gradient";
import { C, FONT, RADIUS, TARGET, shadow, ART } from "@mobile/theme";
import { api } from "@mobile/shared";
import type { QuestWorld, EngagementState, Challenge } from "@mobile/shared";
import { useApp, useSessionUserId } from "@mobile/AppContext";
import { useTranslations } from "@mobile/i18n";
import { useData } from "@mobile/useData";
import { DataState } from "@mobile/components/StateKit";
import { useLearnerProfile } from "@mobile/learnerProfile";
import { Icon } from "@mobile/icons";
import { BackToHome } from "@mobile/components/LearnerBits";
import { ScanTarget } from "@mobile/components/SwitchScan";

type TabId = "quests" | "challenges";
const TABS: { id: TabId }[] = [
  { id: "quests" },
  { id: "challenges" },
];

const KNOWN_CHALLENGE_TYPES = new Set(["daily", "weekly", "subject", "practice", "quest"]);
const KNOWN_CHALLENGE_STATUSES = new Set(["active", "in_progress", "completed", "available", "expired"]);

function normalizeEnum(raw?: string | null): string {
  return (raw ?? "").trim().toLowerCase().replace(/[\s-]+/g, "_");
}

const WORLD_GRAD: Record<string, readonly [string, string]> = {
  nova: [C.indigoLight, C.indigo], sage: [C.successAccent, C.teal], spark: [ART.pink400, C.dangerInkMagenta],
  chrono: [C.warnAccent, C.warnInkStrong], pixel: [C.cyanLight, C.cyan],
  echo: [C.successAccentTeal, C.teal], harmony: [ART.purple400, ART.purple600], atlas: [C.successAccent, C.successInk],
  cadence: [ART.pink400, C.dangerInkMagenta], vigor: [C.dangerAccentRose, C.dangerInkRose], lingua: [C.infoAccent, C.blue],
  forge: [C.muted, C.ink2], compass: [C.warnAccent, C.warnInkStrong], muse: [ART.fuchsia300, ART.fuchsia600],
};

/**
 * Games hub — quests, challenges, and coin balance read through engagement-svc.
 * The shop is hidden until mobile inventory/equip exist (so coins are never
 * spent on items the learner cannot see), and the sibling XP leaderboard and
 * day-streak tiles are omitted from the learner view.
 */
export function Play(_props: { tablet?: boolean }) {
  const { setScreen, setStageTutor } = useApp();
  const t = useTranslations("mobile.pages.play");
  const { theme } = useLearnerProfile();
  const learnerId = useSessionUserId();
  const [tab, setTab] = React.useState<TabId>("quests");
  const state = useData<EngagementState | undefined>(() => api.getEngagementState(learnerId), [learnerId], undefined as never);
  const worlds = useData<QuestWorld[]>(() => api.listQuestWorlds(), [], []);
  const challenges = useData<Challenge[]>(() => api.listChallenges(learnerId), [learnerId], []);
  const card = { backgroundColor: theme.card, borderColor: theme.cardBorder };
  const coins = state.data?.currency.coins ?? 0;

  const playWorld = (w: QuestWorld) => { setStageTutor(w.tutorKey); setScreen("stage"); };

  const formatChallengeMeta = (c: Challenge): string => {
    const typeKey = normalizeEnum(c.challengeType);
    const statusKey = normalizeEnum(c.status);
    const parts: string[] = [
      t(KNOWN_CHALLENGE_TYPES.has(typeKey) ? `challengeTypes.${typeKey}` : "challengeTypes.default"),
    ];
    if (c.subject) parts.push(c.subject);
    if (c.status) {
      parts.push(
        t(KNOWN_CHALLENGE_STATUSES.has(statusKey) ? `challengeStatuses.${statusKey}` : "challengeStatuses.default"),
      );
    }
    return parts.join(" · ");
  };

  return (
    <View>
      <View style={s.topRow}>
        <BackToHome />
        <View style={[s.starPill, card]} testID="play-coin-balance">
          <Icon name="rewards" size={16} color={C.ink} strokeWidth={1.75} />
          <Text style={[s.starText, { color: theme.text }]}>{coins}</Text>
        </View>
      </View>
      <Text style={[s.title, { color: theme.text }]}>{t("title")}</Text>

      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        accessibilityRole="tablist"
        contentContainerStyle={{ gap: 8, paddingVertical: 14 }}
      >
        {TABS.map((tb) => {
          const selected = tab === tb.id;
          return (
            <ScanTarget key={tb.id} id={`play-tab-${tb.id}`} label={t(tb.id)} onSelect={() => setTab(tb.id)}>
              <Pressable
                onPress={() => setTab(tb.id)}
                accessibilityRole="tab"
                accessibilityState={{ selected }}
                testID={`play-tab-${tb.id}`}
                style={[
                  s.tab,
                  card,
                  selected && { backgroundColor: theme.accent, borderColor: theme.accent },
                ]}
              >
                <Text style={[s.tabText, { color: selected ? C.ink : theme.textMuted }]}>{t(tb.id)}</Text>
              </Pressable>
            </ScanTarget>
          );
        })}
      </ScrollView>

      {tab === "quests" && (
        <DataState<QuestWorld[]> r={worlds} isEmpty={(d) => !d || d.length === 0}>
          {(list) => (
            <View style={{ gap: 12 }}>
              {list.map((w) => (
                <ScanTarget key={w.key} id={`play-world-${w.key}`} label={w.name} onSelect={() => playWorld(w)}>
                  <Pressable onPress={() => playWorld(w)} accessibilityRole="button" style={[s.world, card]}>
                    <LinearGradient colors={WORLD_GRAD[w.tutorKey] ?? ([C.primaryTint, C.primary] as const)} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={s.worldBanner}>
                      <Icon name="stages" size={34} color={C.white} strokeWidth={1.75} />
                    </LinearGradient>
                    <View style={{ flex: 1, justifyContent: "center" }}>
                      <Text style={[s.worldName, { color: theme.text }]}>{w.name}</Text>
                      <Text style={[s.worldSub, { color: theme.textMuted }]} numberOfLines={2}>{w.description || t("chapters", { count: w.chapters })}</Text>
                    </View>
                    <Icon name="chevron" size={18} color={theme.textMuted} />
                  </Pressable>
                </ScanTarget>
              ))}
            </View>
          )}
        </DataState>
      )}

      {tab === "challenges" && (
        <DataState<Challenge[]> r={challenges}>
          {(list) => list.length ? (
            <View style={{ gap: 12 }}>
              {list.map((c) => (
                <View key={c.id} style={[s.world, card]} testID={`play-challenge-${c.id}`}>
                  <LinearGradient colors={[C.amber, C.warnInkStrong] as const} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={s.worldBanner}>
                    <Icon name="progress" size={28} color={C.ink} strokeWidth={1.75} />
                  </LinearGradient>
                  <View style={{ flex: 1, justifyContent: "center" }}>
                    <Text style={[s.worldName, { color: theme.text }]} numberOfLines={1}>{c.title}</Text>
                    <Text style={[s.worldSub, { color: theme.textMuted }]} numberOfLines={1}>
                      {formatChallengeMeta(c)}
                    </Text>
                  </View>
                </View>
              ))}
            </View>
          ) : (
            <View style={[s.emptyCard, card]}>
              <Icon name="progress" size={32} color={C.ink} strokeWidth={1.75} />
              <Text style={[s.emptyTitle, { color: theme.text }]}>{t("noChallengesTitle")}</Text>
              <Text style={[s.emptyBody, { color: theme.textMuted }]}>{t("noChallengesBody")}</Text>
            </View>
          )}
        </DataState>
      )}
    </View>
  );
}

const s = StyleSheet.create({
  topRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  starPill: { flexDirection: "row", alignItems: "center", gap: 6, borderWidth: 1, borderRadius: RADIUS.pill, paddingHorizontal: 13, paddingVertical: 8, marginBottom: 14 },
  starText: { fontFamily: FONT.heading, fontSize: 16 },
  title: { fontFamily: FONT.heading, fontSize: 24 },
  tab: { minHeight: TARGET.min, justifyContent: "center", paddingHorizontal: 16, paddingVertical: 10, borderRadius: RADIUS.pill, borderWidth: 1 },
  tabText: { fontWeight: "800", fontSize: 13.5 },
  world: { flexDirection: "row", alignItems: "center", gap: 13, borderWidth: 1, borderRadius: RADIUS.card, padding: 12, ...shadow(2) },
  worldBanner: { width: 64, height: 64, borderRadius: RADIUS.md, alignItems: "center", justifyContent: "center" },
  worldName: { fontFamily: FONT.headingMd, fontSize: 16 },
  worldSub: { fontSize: 12.5, marginTop: 2, fontWeight: "600" },
  emptyCard: { alignItems: "center", borderWidth: 1, borderRadius: RADIUS.card, padding: 28, gap: 8, ...shadow(2) },
  emptyTitle: { fontFamily: FONT.headingMd, fontSize: 17, textAlign: "center" },
  emptyBody: { fontSize: 13.5, textAlign: "center", lineHeight: 19, fontFamily: FONT.body },
});
