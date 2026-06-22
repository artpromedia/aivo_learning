import * as React from "react";
import { View, Text, Pressable, ScrollView, StyleSheet } from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import { C, FONT, RADIUS, shadow } from "@mobile/theme";
import { useApp } from "@mobile/AppContext";
import { useLearnerProfile } from "@mobile/learnerProfile";
import { Icon } from "@mobile/icons";
import { BackToHome } from "@mobile/components/LearnerBits";

type TabId = "quests" | "challenges" | "shop" | "leaderboard";
const TABS: { id: TabId; label: string; emoji: string }[] = [
  { id: "quests", label: "Quests", emoji: "🗺️" },
  { id: "challenges", label: "Challenges", emoji: "⚡" },
  { id: "shop", label: "Shop", emoji: "🛍️" },
  { id: "leaderboard", label: "Stars", emoji: "🏆" },
];
const START_STARS = 285;
type ShopItem = { emoji: string; name: string; cost: number; owned?: boolean };

const WORLDS = [
  { name: "Reading Forest", emoji: "🌳", grad: ["#34D399", "#0D9488"] as const, done: 4, total: 6 },
  { name: "Number Galaxy", emoji: "🚀", grad: ["#818CF8", "#6366F1"] as const, done: 3, total: 5 },
  { name: "Science Lab", emoji: "🔬", grad: ["#F472B6", "#DB2777"] as const, done: 1, total: 4 },
];
const CHALLENGES = [
  { title: "Read 3 stories", done: 2, total: 3, reward: 15 },
  { title: "Practice math 10 min", done: 1, total: 1, reward: 10 },
  { title: "Try a new tutor", done: 0, total: 1, reward: 20 },
  { title: "Keep a 5-day streak", done: 5, total: 5, reward: 25 },
];
const SHOP: ShopItem[] = [
  { emoji: "🎩", name: "Cloud hat", cost: 50, owned: true },
  { emoji: "🌈", name: "Rainbow theme", cost: 120 },
  { emoji: "✨", name: "Sparkle trail", cost: 80 },
  { emoji: "🐉", name: "Pet dragon", cost: 200 },
  { emoji: "🎵", name: "Sound pack", cost: 60 },
  { emoji: "🏰", name: "Castle background", cost: 150 },
];
const LEADERS = [
  { rank: "🥇", name: "Maya", stars: 340 },
  { rank: "🥈", name: "You (Jordan)", stars: 285, you: true },
  { rank: "🥉", name: "Noah", stars: 210 },
  { rank: "4", name: "Ava", stars: 180 },
];

export function Play({ tablet }: { tablet?: boolean }) {
  const { setScreen } = useApp();
  const { theme } = useLearnerProfile();
  const [tab, setTab] = React.useState<TabId>("quests");
  const [stars, setStars] = React.useState(START_STARS);
  const [shop, setShop] = React.useState<ShopItem[]>(SHOP);
  const [banner, setBanner] = React.useState<{ text: string; tone: "ok" | "warn" } | null>(null);
  const bannerTimer = React.useRef<ReturnType<typeof setTimeout> | null>(null);
  const card = { backgroundColor: theme.card, borderColor: theme.cardBorder };
  const cols = tablet ? 3 : 2;

  const flash = (text: string, tone: "ok" | "warn") => {
    setBanner({ text, tone });
    if (bannerTimer.current) clearTimeout(bannerTimer.current);
    bannerTimer.current = setTimeout(() => setBanner(null), 2200);
  };
  React.useEffect(() => () => { if (bannerTimer.current) clearTimeout(bannerTimer.current); }, []);

  const buy = (item: ShopItem) => {
    if (item.owned) return;
    if (stars < item.cost) { flash(`Not enough stars for ${item.name} — keep earning!`, "warn"); return; }
    setStars((n) => n - item.cost);
    setShop((list) => list.map((it) => (it.name === item.name ? { ...it, owned: true } : it)));
    flash(`You bought ${item.name}! ⭐ ${stars - item.cost} left`, "ok");
  };
  const Bar = ({ v }: { v: number }) => (
    <View style={[s.track, { backgroundColor: theme.surface }]}><View style={[s.fill, { width: `${v}%`, backgroundColor: theme.accent }]} /></View>
  );

  return (
    <View>
      <View style={s.topRow}>
        <BackToHome />
        <View style={[s.starPill, card]}><Text style={{ fontSize: 15 }}>⭐</Text><Text style={[s.starText, { color: theme.text }]}>{stars}</Text></View>
      </View>
      <Text style={[s.title, { color: theme.text }]}>Play & earn</Text>

      {banner ? (
        <View style={[s.banner, banner.tone === "ok" ? s.bannerOk : s.bannerWarn]} accessibilityLiveRegion="polite">
          <Text style={[s.bannerText, { color: banner.tone === "ok" ? C.teal : "#B45309" }]}>{banner.text}</Text>
        </View>
      ) : null}

      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8, paddingVertical: 14 }}>
        {TABS.map((tb) => (
          <Pressable key={tb.id} onPress={() => setTab(tb.id)} style={[s.tab, card, tab === tb.id && { backgroundColor: theme.accent, borderColor: theme.accent }]}>
            <Text style={[s.tabText, { color: tab === tb.id ? "#fff" : theme.textMuted }]}>{tb.emoji} {tb.label}</Text>
          </Pressable>
        ))}
      </ScrollView>

      {tab === "quests" && (
        <View style={{ gap: 12 }}>
          {WORLDS.map((w) => (
            <Pressable key={w.name} onPress={() => setScreen("stage")} accessibilityRole="button" style={[s.world, card]}>
              <LinearGradient colors={w.grad} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={s.worldBanner}>
                <Text style={{ fontSize: 34 }}>{w.emoji}</Text>
              </LinearGradient>
              <View style={{ flex: 1, justifyContent: "center" }}>
                <Text style={[s.worldName, { color: theme.text }]}>{w.name}</Text>
                <Text style={[s.worldSub, { color: theme.textMuted }]}>{w.done}/{w.total} quests complete</Text>
                <View style={{ marginTop: 8 }}><Bar v={(w.done / w.total) * 100} /></View>
              </View>
              <Icon name="chevron" size={18} color={theme.textMuted} />
            </Pressable>
          ))}
        </View>
      )}

      {tab === "challenges" && (
        <View style={[s.listCard, card]}>
          {CHALLENGES.map((c, i) => {
            const done = c.done >= c.total;
            return (
              <View key={c.title} style={[s.chRow, i < CHALLENGES.length - 1 && { borderBottomWidth: 1, borderBottomColor: theme.cardBorder }]}>
                <View style={[s.chCheck, { borderColor: done ? C.teal : theme.cardBorder, backgroundColor: done ? C.teal : "transparent" }]}>
                  {done ? <Icon name="check" size={13} color="#fff" strokeWidth={2.6} /> : null}
                </View>
                <View style={{ flex: 1, minWidth: 0 }}>
                  <Text style={[s.chTitle, { color: theme.text }]}>{c.title}</Text>
                  <Text style={[s.chSub, { color: theme.textMuted }]}>{done ? "Complete!" : `${c.done}/${c.total}`}</Text>
                </View>
                <View style={[s.rewardChip, { backgroundColor: theme.surface }]}><Text style={[s.rewardText, { color: theme.accent }]}>+{c.reward} ⭐</Text></View>
              </View>
            );
          })}
        </View>
      )}

      {tab === "shop" && (
        <View style={s.grid}>
          {shop.map((it) => {
            const afford = stars >= it.cost;
            return (
              <View key={it.name} style={[s.shopItem, card, { width: `${100 / cols - 3}%` }]}>
                <View style={[s.shopEmoji, { backgroundColor: theme.surface }]}><Text style={{ fontSize: 30 }}>{it.emoji}</Text></View>
                <Text style={[s.shopName, { color: theme.text }]} numberOfLines={1}>{it.name}</Text>
                <Pressable onPress={() => buy(it)} disabled={it.owned}
                  accessibilityRole="button" accessibilityLabel={it.owned ? `${it.name}, owned` : `Buy ${it.name} for ${it.cost} stars`}
                  style={[s.buyBtn, { backgroundColor: it.owned ? theme.surface : afford ? theme.accent : theme.surface }]}>
                  <Text style={[s.buyText, { color: it.owned || !afford ? theme.textMuted : "#fff" }]}>{it.owned ? "Owned" : `${it.cost} ⭐`}</Text>
                </Pressable>
              </View>
            );
          })}
        </View>
      )}

      {tab === "leaderboard" && (
        <View style={{ gap: 12 }}>
          <View style={[s.listCard, card]}>
            {LEADERS.map((l, i) => (
              <View key={l.name} style={[s.lbRow, i < LEADERS.length - 1 && { borderBottomWidth: 1, borderBottomColor: theme.cardBorder }, l.you && { backgroundColor: theme.surface, borderRadius: RADIUS.md }]}>
                <Text style={s.lbRank}>{l.rank}</Text>
                <Text style={[s.lbName, { color: theme.text }]}>{l.name}</Text>
                <Text style={[s.lbStars, { color: theme.accent }]}>{l.stars} ⭐</Text>
              </View>
            ))}
          </View>
          <Text style={[s.lbNote, { color: theme.textMuted }]}>It's not about winning — cheer each other on! 💜</Text>
        </View>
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
  bannerOk: { backgroundColor: "#ECFDF5", borderColor: "#C7F0DF" },
  bannerWarn: { backgroundColor: "#FEF7E6", borderColor: "#F6E6BE" },
  bannerText: { fontWeight: "800", fontSize: 13.5 },
  tab: { paddingHorizontal: 14, paddingVertical: 9, borderRadius: RADIUS.pill, borderWidth: 1 },
  tabText: { fontWeight: "800", fontSize: 13 },
  world: { flexDirection: "row", alignItems: "center", gap: 13, borderWidth: 1, borderRadius: RADIUS.card, padding: 12, ...shadow(2) },
  worldBanner: { width: 64, height: 64, borderRadius: RADIUS.md, alignItems: "center", justifyContent: "center" },
  worldName: { fontFamily: FONT.headingMd, fontWeight: "700", fontSize: 16 },
  worldSub: { fontSize: 12.5, marginTop: 2, fontWeight: "600" },
  track: { height: 8, borderRadius: 999, overflow: "hidden" },
  fill: { height: 8, borderRadius: 999 },
  listCard: { borderWidth: 1, borderRadius: RADIUS.card, padding: 6, paddingHorizontal: 14, ...shadow(2) },
  chRow: { flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 13 },
  chCheck: { width: 24, height: 24, borderRadius: 12, borderWidth: 2, alignItems: "center", justifyContent: "center" },
  chTitle: { fontWeight: "800", fontSize: 14.5 },
  chSub: { fontSize: 12, marginTop: 1, fontWeight: "600" },
  rewardChip: { borderRadius: RADIUS.pill, paddingHorizontal: 11, paddingVertical: 6 },
  rewardText: { fontWeight: "800", fontSize: 12.5 },
  grid: { flexDirection: "row", flexWrap: "wrap", gap: 11 },
  shopItem: { flexGrow: 1, alignItems: "center", borderWidth: 1, borderRadius: RADIUS.tile, padding: 12, ...shadow(2) },
  shopEmoji: { width: 60, height: 60, borderRadius: 16, alignItems: "center", justifyContent: "center", marginBottom: 8 },
  shopName: { fontWeight: "800", fontSize: 13, textAlign: "center", marginBottom: 8 },
  buyBtn: { borderRadius: RADIUS.pill, paddingHorizontal: 16, paddingVertical: 8, minWidth: 80, alignItems: "center" },
  buyText: { fontWeight: "800", fontSize: 13 },
  lbRow: { flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 13, paddingHorizontal: 8 },
  lbRank: { fontSize: 18, width: 28, textAlign: "center", fontWeight: "800" },
  lbName: { flex: 1, fontWeight: "800", fontSize: 15 },
  lbStars: { fontWeight: "800", fontSize: 14 },
  lbNote: { fontSize: 13, textAlign: "center", fontWeight: "600", fontFamily: FONT.body },
});
