import * as React from "react";
import { View, Text, Pressable, ScrollView, StyleSheet } from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import { C, FONT, RADIUS, shadow, ART } from "@mobile/theme";
import { api } from "@mobile/shared";
import type { QuestWorld, QuestProgress, ShopItem, EngagementState, Challenge, LeaderboardEntry } from "@mobile/shared";
import { useApp, useSessionUserId } from "@mobile/AppContext";
import { useTranslations } from "@mobile/i18n";
import { useData } from "@mobile/useData";
import { DataState } from "@mobile/components/StateKit";
import { useLearnerProfile } from "@mobile/learnerProfile";
import { Icon } from "@mobile/icons";
import { BackToHome } from "@mobile/components/LearnerBits";

type TabId = "quests" | "shop" | "challenges" | "leaderboard";
const TABS: { id: TabId; label: string; emoji: string }[] = [
  { id: "quests", label: "Quests", emoji: "🗺️" },
  { id: "shop", label: "Shop", emoji: "🛍️" },
  { id: "challenges", label: "Challenges", emoji: "⚡" },
  { id: "leaderboard", label: "Stars", emoji: "🏆" },
];
const WORLD_GRAD: Record<string, readonly [string, string]> = {
  nova: [C.indigoLight, C.indigo], sage: [C.successAccent, C.teal], spark: [ART.pink400, C.dangerInkMagenta],
  chrono: [C.warnAccent, C.warnInkStrong], pixel: [C.cyanLight, C.cyan],
  echo: [C.successAccentTeal, C.teal], harmony: [ART.purple400, ART.purple600], atlas: [C.successAccent, C.successInk],
  cadence: [ART.pink400, C.dangerInkMagenta], vigor: [C.dangerAccentRose, C.dangerInkRose], lingua: [C.infoAccent, C.blue],
  forge: [C.slateMutedLight, C.slateInkMid], compass: [C.warnAccent, C.warnInkStrong], muse: [ART.fuchsia300, ART.fuchsia600],
};
const WORLD_EMOJI: Record<string, string> = {
  nova: "🚀", sage: "🌳", spark: "🔬", chrono: "🏛️", pixel: "💡",
  echo: "🗣️", harmony: "💜", atlas: "🌍", cadence: "🎵", vigor: "🏃", lingua: "🌐", forge: "⚙️", compass: "🧭", muse: "🎨",
};
const SHOP_EMOJI: Record<string, string> = { hat: "🎩", theme: "🌈", trail: "✨", pet: "🐉", sound: "🎵", background: "🏰", avatar: "🧒", accessory: "🎀" };
const shopEmoji = (it: ShopItem) => SHOP_EMOJI[(it.category ?? "").toLowerCase()] ?? "🎁";

/** Games hub - REAL: quests, shop, challenges, leaderboard, currency, and personal stats
 *  are all read through engagement-svc endpoints from the shared API layer. */
export function Play({ tablet }: { tablet?: boolean }) {
  const { setScreen, setStageTutor } = useApp();
  const t = useTranslations("mobile.pages.play");
  const { theme } = useLearnerProfile();
  const learnerId = useSessionUserId();
  const [tab, setTab] = React.useState<TabId>("quests");
  const state = useData<EngagementState | undefined>(() => api.getEngagementState(learnerId), [learnerId], undefined as never);
  const worlds = useData<QuestWorld[]>(() => api.listQuestWorlds(), [], []);
  const progress = useData<QuestProgress[]>(() => api.listQuestProgress(learnerId), [learnerId], []);
  const shop = useData<ShopItem[]>(() => api.listShopItems(), [], []);
  const challenges = useData<Challenge[]>(() => api.listChallenges(learnerId), [learnerId], []);
  const leaderboard = useData<LeaderboardEntry[]>(() => api.getLeaderboard(learnerId), [learnerId], []);
  const [owned, setOwned] = React.useState<Set<string>>(new Set());
  const [banner, setBanner] = React.useState<{ text: string; tone: "ok" | "warn" } | null>(null);
  const bannerTimer = React.useRef<ReturnType<typeof setTimeout> | null>(null);
  const card = { backgroundColor: theme.card, borderColor: theme.cardBorder };
  const cols = tablet ? 3 : 2;
  const coins = state.data?.currency.coins ?? 0;
  const questsDone = (progress.data ?? []).filter((p) => p.status === "COMPLETED").length;

  const flash = (text: string, tone: "ok" | "warn") => {
    setBanner({ text, tone });
    if (bannerTimer.current) clearTimeout(bannerTimer.current);
    bannerTimer.current = setTimeout(() => setBanner(null), 2200);
  };
  React.useEffect(() => () => { if (bannerTimer.current) clearTimeout(bannerTimer.current); }, []);

  const buy = async (it: ShopItem) => {
    if (it.isFree || owned.has(it.id)) return;
    if (coins < it.coinPrice) { flash(t("notEnoughCoins", { name: it.name }), "warn"); return; }
    const r = await api.purchaseShopItem(learnerId, it.id, "coins");
    if (r.status === "success") { setOwned((sx) => new Set(sx).add(it.id)); flash(`${t("gotItem", { name: it.name })} 🎉`, "ok"); state.reload(); }
    else flash(t("couldntBuy", { name: it.name }), "warn");
  };
  const playWorld = (w: QuestWorld) => { setStageTutor(w.tutorKey); setScreen("stage"); };

  return (
    <View>
      <View style={s.topRow}>
        <BackToHome />
        <View style={[s.starPill, card]}><Text style={{ fontSize: 15 }}>🪙</Text><Text style={[s.starText, { color: theme.text }]}>{coins}</Text></View>
      </View>
      <Text style={[s.title, { color: theme.text }]}>{t("title")}</Text>

      {banner ? (
        <View style={[s.banner, banner.tone === "ok" ? s.bannerOk : s.bannerWarn]} accessibilityLiveRegion="polite">
          <Text style={[s.bannerText, { color: banner.tone === "ok" ? C.teal : C.warnInk }]}>{banner.text}</Text>
        </View>
      ) : null}

      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8, paddingVertical: 14 }}>
        {TABS.map((tb) => (
          <Pressable key={tb.id} onPress={() => setTab(tb.id)} style={[s.tab, card, tab === tb.id && { backgroundColor: theme.accent, borderColor: theme.accent }]}>
            <Text style={[s.tabText, { color: tab === tb.id ? "#fff" : theme.textMuted }]}>{tb.emoji} {t(tb.id)}</Text>
          </Pressable>
        ))}
      </ScrollView>

      {tab === "quests" && (
        <DataState<QuestWorld[]> r={worlds} isEmpty={(d) => !d || d.length === 0}>
          {(list) => (
            <View style={{ gap: 12 }}>
              {list.map((w) => (
                <Pressable key={w.key} onPress={() => playWorld(w)} accessibilityRole="button" style={[s.world, card]}>
                  <LinearGradient colors={WORLD_GRAD[w.tutorKey] ?? ([C.primaryTint, C.primary] as const)} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={s.worldBanner}>
                    <Text style={{ fontSize: 34 }}>{WORLD_EMOJI[w.tutorKey] ?? "🎮"}</Text>
                  </LinearGradient>
                  <View style={{ flex: 1, justifyContent: "center" }}>
                    <Text style={[s.worldName, { color: theme.text }]}>{w.name}</Text>
                    <Text style={[s.worldSub, { color: theme.textMuted }]} numberOfLines={2}>{w.description || t("chapters", { count: w.chapters })}</Text>
                  </View>
                  <Icon name="chevron" size={18} color={theme.textMuted} />
                </Pressable>
              ))}
            </View>
          )}
        </DataState>
      )}

      {tab === "shop" && (
        <DataState<ShopItem[]> r={shop} isEmpty={(d) => !d || d.length === 0}>
          {(list) => (
            <View style={s.grid}>
              {list.map((it) => {
                const isOwned = owned.has(it.id);
                const afford = it.isFree || coins >= it.coinPrice;
                return (
                  <View key={it.id} style={[s.shopItem, card, { width: `${100 / cols - 3}%` }]}>
                    <View style={[s.shopEmoji, { backgroundColor: theme.surface }]}><Text style={{ fontSize: 30 }}>{shopEmoji(it)}</Text></View>
                    <Text style={[s.shopName, { color: theme.text }]} numberOfLines={1}>{it.name}</Text>
                    <Pressable onPress={() => buy(it)} disabled={isOwned || it.isFree}
                      accessibilityRole="button" accessibilityLabel={isOwned ? t("ownedLabel", { name: it.name }) : t("buyLabel", { name: it.name })}
                      style={[s.buyBtn, { backgroundColor: isOwned ? theme.surface : afford ? theme.accent : theme.surface }]}>
                      <Text style={[s.buyText, { color: isOwned || !afford ? theme.textMuted : "#fff" }]}>{isOwned ? t("owned") : it.isFree ? t("free") : `${it.coinPrice} 🪙`}</Text>
                    </Pressable>
                  </View>
                );
              })}
            </View>
          )}
        </DataState>
      )}

      {tab === "challenges" && (
        <DataState<Challenge[]> r={challenges}>
          {(list) => list.length ? (
            <View style={{ gap: 12 }}>
              {list.map((c) => (
                <View key={c.id} style={[s.world, card]}>
                  <LinearGradient colors={[C.amber, C.warnInkStrong] as const} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={s.worldBanner}>
                    <Text style={{ fontSize: 30 }}>⚡</Text>
                  </LinearGradient>
                  <View style={{ flex: 1, justifyContent: "center" }}>
                    <Text style={[s.worldName, { color: theme.text }]} numberOfLines={1}>{c.title}</Text>
                    <Text style={[s.worldSub, { color: theme.textMuted }]} numberOfLines={1}>
                      {c.challengeType}{c.subject ? ` · ${c.subject}` : ""}{c.status ? ` · ${c.status}` : ""}
                    </Text>
                  </View>
                </View>
              ))}
            </View>
          ) : (
            <View style={[s.emptyCard, card]}>
              <Text style={{ fontSize: 34 }}>⚡</Text>
              <Text style={[s.emptyTitle, { color: theme.text }]}>{t("noChallengesTitle")}</Text>
              <Text style={[s.emptyBody, { color: theme.textMuted }]}>{t("noChallengesBody")} 💜</Text>
            </View>
          )}
        </DataState>
      )}

      {tab === "leaderboard" && (
        <DataState<LeaderboardEntry[]> r={leaderboard}>
          {(list) => list.length ? (
            <View style={{ gap: 10 }}>
              {list.map((e, i) => (
                <View key={e.learnerId} style={[s.statRow, card, e.learnerId === learnerId && { borderColor: theme.accent, borderWidth: 2 }]}>
                  <Text style={s.statRank}>{["🥇", "🥈", "🥉"][i] ?? `${i + 1}`}</Text>
                  <Text style={[s.statName, { color: theme.text }]} numberOfLines={1}>{e.name || (e.learnerId === learnerId ? t("you") : t("learner"))}</Text>
                  <Text style={[s.statVal, { color: theme.accent }]}>{e.totalXp} XP</Text>
                </View>
              ))}
              <Text style={[s.lbNote, { color: theme.textMuted }]}>{t("lbNoteCheer")} 💜</Text>
            </View>
          ) : (
            <View style={{ gap: 12 }}>
              <View style={[s.statRow, card]}>
                <Text style={s.statRank}>⭐</Text>
                <Text style={[s.statName, { color: theme.text }]}>{t("yourStars")}</Text>
                <Text style={[s.statVal, { color: theme.accent }]}>{state.data?.xp ?? 0} XP</Text>
              </View>
              <View style={[s.statRow, card]}>
                <Text style={s.statRank}>🗺️</Text>
                <Text style={[s.statName, { color: theme.text }]}>{t("questsCompleted")}</Text>
                <Text style={[s.statVal, { color: theme.accent }]}>{questsDone}</Text>
              </View>
              <View style={[s.statRow, card]}>
                <Text style={s.statRank}>🔥</Text>
                <Text style={[s.statName, { color: theme.text }]}>{t("dayStreak")}</Text>
                <Text style={[s.statVal, { color: theme.accent }]}>{state.data?.streakDays ?? 0}</Text>
              </View>
              <Text style={[s.lbNote, { color: theme.textMuted }]}>{t("lbNoteGrow")} 💜</Text>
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
  starText: { fontFamily: FONT.heading, fontWeight: "700", fontSize: 16 },
  title: { fontFamily: FONT.heading, fontWeight: "700", fontSize: 24 },
  banner: { borderRadius: RADIUS.md, borderWidth: 1, paddingHorizontal: 14, paddingVertical: 11, marginTop: 12 },
  bannerOk: { backgroundColor: C.successWash, borderColor: C.successBorder },
  bannerWarn: { backgroundColor: C.warnWash, borderColor: C.warnBorderSand },
  bannerText: { fontWeight: "800", fontSize: 13.5 },
  tab: { paddingHorizontal: 14, paddingVertical: 9, borderRadius: RADIUS.pill, borderWidth: 1 },
  tabText: { fontWeight: "800", fontSize: 13 },
  world: { flexDirection: "row", alignItems: "center", gap: 13, borderWidth: 1, borderRadius: RADIUS.card, padding: 12, ...shadow(2) },
  worldBanner: { width: 64, height: 64, borderRadius: RADIUS.md, alignItems: "center", justifyContent: "center" },
  worldName: { fontFamily: FONT.headingMd, fontWeight: "700", fontSize: 16 },
  worldSub: { fontSize: 12.5, marginTop: 2, fontWeight: "600" },
  grid: { flexDirection: "row", flexWrap: "wrap", gap: 11 },
  shopItem: { flexGrow: 1, alignItems: "center", borderWidth: 1, borderRadius: RADIUS.tile, padding: 12, ...shadow(2) },
  shopEmoji: { width: 60, height: 60, borderRadius: 16, alignItems: "center", justifyContent: "center", marginBottom: 8 },
  shopName: { fontWeight: "800", fontSize: 13, textAlign: "center", marginBottom: 8 },
  buyBtn: { borderRadius: RADIUS.pill, paddingHorizontal: 16, paddingVertical: 8, minWidth: 80, alignItems: "center" },
  buyText: { fontWeight: "800", fontSize: 13 },
  emptyCard: { alignItems: "center", borderWidth: 1, borderRadius: RADIUS.card, padding: 28, gap: 8, ...shadow(2) },
  emptyTitle: { fontFamily: FONT.headingMd, fontWeight: "700", fontSize: 17, textAlign: "center" },
  emptyBody: { fontSize: 13.5, textAlign: "center", lineHeight: 19, fontFamily: FONT.body },
  statRow: { flexDirection: "row", alignItems: "center", gap: 12, borderWidth: 1, borderRadius: RADIUS.card, paddingVertical: 14, paddingHorizontal: 16, ...shadow(2) },
  statRank: { fontSize: 20, width: 28, textAlign: "center" },
  statName: { flex: 1, fontWeight: "800", fontSize: 15 },
  statVal: { fontWeight: "800", fontSize: 15 },
  lbNote: { fontSize: 13, textAlign: "center", fontWeight: "600", fontFamily: FONT.body, marginTop: 4 },
});
