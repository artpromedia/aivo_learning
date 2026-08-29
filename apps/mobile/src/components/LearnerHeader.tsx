import * as React from "react";
import { View, Text, Pressable, Image, Modal, ScrollView, StyleSheet } from "react-native";
import { C, FONT, RADIUS, shadow } from "@mobile/theme";
import { useApp } from "@mobile/AppContext";
import { useLearnerProfile } from "@mobile/learnerProfile";
import { TIER_ORDER, TIERS } from "@mobile/tierTheme";
import { Icon } from "@mobile/icons";
import { useTranslations } from "@mobile/i18n";

const LOGO = require("@assets/aivo-logo-purple.png");

/**
 * Learner drawer destinations. Labels are i18n KEYS (the registry's
 * mobile.nav.* vocabulary, already translated in all ten catalogs), resolved
 * at render time: the copy audit cannot judge data arrays, so this array
 * carries no copy at all (D9).
 */
const NAV: ReadonlyArray<{ id: string; labelKey: string; icon: string }> = [
  { id: "home", labelKey: "mobile.nav.home", icon: "home" },
  { id: "tutors", labelKey: "mobile.nav.stages", icon: "tutor" },
  { id: "homework", labelKey: "mobile.nav.homework", icon: "notes" },
  { id: "quizzes", labelKey: "mobile.nav.quizzes", icon: "notes" },
  { id: "play", labelKey: "mobile.nav.play", icon: "stages" },
  { id: "surfaces", labelKey: "mobile.nav.surfaces", icon: "resources" },
  { id: "special-needs", labelKey: "mobile.nav.supports", icon: "calm" },
  { id: "rewards", labelKey: "mobile.nav.rewards", icon: "rewards" },
  { id: "calm", labelKey: "mobile.nav.calm", icon: "calm" },
  { id: "settings", labelKey: "mobile.nav.settings", icon: "settings" },
];

/** Learner top header: hamburger (nav + sign-out), logo, Safe Space badge, avatar.
 *  On tablet the left nav rail handles navigation, so the hamburger is hidden.
 *  No name prop = no avatar letter and no greeting: an honest absence, never a
 *  placeholder person (the old hardcoded default name is retired, D9). */
export function LearnerHeader({ name, tablet }: { name?: string; tablet?: boolean }) {
  const { screen, setScreen, logout } = useApp();
  const { tierId, setTierId, scanning, setScanning, audioFirst, setAudioFirst } = useLearnerProfile();
  const [menu, setMenu] = React.useState(false);
  const t = useTranslations("mobile.components.learnerHeader");
  // Root-scoped translator for keys carried as data (NAV labels, tier names).
  const tRoot = useTranslations();
  const go = (id: string) => { setScreen(id); setMenu(false); };
  const initial = (name ?? "").trim().charAt(0);

  return (
    <View style={s.header}>
      <View style={s.left}>
        {tablet ? null : (
          <Pressable onPress={() => setMenu(true)} accessibilityRole="button" accessibilityLabel={t("menu")} testID="learner-menu" style={s.menuBtn}>
            <Icon name="menu" size={20} color={C.primary} strokeWidth={2.2} />
          </Pressable>
        )}
        <Image source={LOGO} style={s.logo} />
      </View>
      <View style={s.right}>
        <View style={s.badge}>
          <Icon name="shield" size={14} color={C.teal} />
          <Text style={s.badgeText}>{t("safeSpace")}</Text>
        </View>
        {initial ? (
          <View style={s.avatar}><Text style={s.avatarText}>{initial}</Text></View>
        ) : null}
      </View>

      <Modal visible={menu} transparent animationType="fade" onRequestClose={() => setMenu(false)}>
        {/* accessible={false} on BOTH wrappers: an iOS Pressable is accessible
            by default and collapses its subtree into one XCUITest element,
            so every child testID (learner-sign-out) vanished from the tree the
            driver queries; run 239 lost all nine iOS walk-outs to a Sign out
            that was plainly on screen. Android never collapses, which is why
            only iOS failed. */}
        <Pressable accessible={false} style={s.scrim} onPress={() => setMenu(false)}>
          {/* Sheet absorbs the press so taps inside don't trigger the scrim's close.
              It scrolls: ten nav rows + preference blocks + sign-out overflow
              every phone viewport, and a clipped sign-out is unreachable (run 236
              lost all nine iOS walk-outs to exactly that). */}
          <Pressable accessible={false} style={s.sheet} onPress={undefined}>
            <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={s.sheetContent} testID="learner-menu-sheet">
            {/* No name from the session = no greeting line. Never a stand-in name. */}
            {name ? <Text style={s.sheetName}>{t("greeting", { name })}</Text> : null}
            {NAV.map((it) => {
              const active = screen === it.id;
              return (
                <Pressable key={it.id} onPress={() => go(it.id)} style={[s.item, active && { backgroundColor: C.primaryWash }]}>
                  <View style={[s.itemIcon, { backgroundColor: active ? C.primary : C.primaryWash3 }]}>
                    <Icon name={it.icon} size={16} color={active ? "#fff" : C.primary} />
                  </View>
                  <Text style={s.itemLabel}>{tRoot(it.labelKey)}</Text>
                </Pressable>
              );
            })}
            {/* D4: the numbered Support-level 1-5 picker is GONE from every
                learner surface (a clinical dial the learner should never be
                handed). In its place: a plain-language door to My Learning
                Setup, where helps are one tap to add and adult-required ones
                route to the adult workflow.
                TODO(new-screen wiring wave): retarget this row at the
                dedicated My Learning Setup screen id ("setup", backed by
                screens/LearnerSetup.tsx) once routeParity/App.tsx wire it;
                today the learner branch of the "settings" screen hosts the
                setup surface (nav-registry: /learner/setup -> mobileScreen
                "settings"). */}
            <Pressable onPress={() => go("settings")} accessibilityRole="button" testID="learner-setup-link" style={s.setupRow}>
              <View style={[s.itemIcon, { backgroundColor: C.primaryWash3 }]}>
                <Icon name="settings" size={16} color={C.primary} />
              </View>
              <View style={s.setupTextCol}>
                <Text style={s.itemLabel}>{t("setupLink")}</Text>
                <Text style={s.setupSub}>{t("setupLinkSub")}</Text>
              </View>
            </Pressable>
            <View style={s.prefBlock}>
              <Text style={s.prefLabel}>{t("learningTheme")}</Text>
              <View style={s.prefRow}>
                {TIER_ORDER.map((id) => {
                  const active = tierId === id;
                  return (
                    <Pressable key={id} onPress={() => setTierId(id)} style={[s.prefPill, active && { backgroundColor: C.primary, borderColor: C.primary }]}>
                      <Text style={[s.prefPillText, active && { color: "#fff" }]} numberOfLines={1}>{tRoot(TIERS[id].nameKey)}</Text>
                    </Pressable>
                  );
                })}
              </View>
            </View>
            <View style={s.prefBlock}>
              <Text style={s.prefLabel}>{t("access")}</Text>
              <View style={s.prefRow}>
                <Pressable onPress={() => setScanning(!scanning)} accessibilityRole="switch" accessibilityState={{ checked: scanning }} style={[s.togglePill, scanning && { backgroundColor: C.primary, borderColor: C.primary }]}>
                  <Text style={[s.togglePillText, scanning && { color: "#fff" }]}>{t("switchScan", { state: scanning ? t("on") : t("off") })}</Text>
                </Pressable>
                <Pressable onPress={() => setAudioFirst(!audioFirst)} accessibilityRole="switch" accessibilityState={{ checked: audioFirst }} style={[s.togglePill, audioFirst && { backgroundColor: C.primary, borderColor: C.primary }]}>
                  <Text style={[s.togglePillText, audioFirst && { color: "#fff" }]}>{t("audioFirst", { state: audioFirst ? t("on") : t("off") })}</Text>
                </Pressable>
              </View>
            </View>
            <Pressable onPress={logout} accessibilityRole="button" testID="learner-sign-out" style={s.signout}>
              <Text style={s.signoutText}>{t("signOut")}</Text>
            </Pressable>
            </ScrollView>
          </Pressable>
        </Pressable>
      </Modal>
    </View>
  );
}

const s = StyleSheet.create({
  header: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingHorizontal: 16, paddingVertical: 10 },
  left: { flexDirection: "row", alignItems: "center", gap: 12 },
  right: { flexDirection: "row", alignItems: "center", gap: 10 },
  menuBtn: { width: 42, height: 42, borderRadius: 13, borderWidth: 1, borderColor: C.border, backgroundColor: "#fff", alignItems: "center", justifyContent: "center" },
  logo: { height: 28, width: 96, resizeMode: "contain" },
  badge: { flexDirection: "row", alignItems: "center", gap: 6, backgroundColor: C.tealWash, borderRadius: RADIUS.pill, paddingHorizontal: 12, paddingVertical: 7 },
  badgeText: { fontWeight: "800", fontSize: 13, color: C.teal },
  avatar: { width: 34, height: 34, borderRadius: 17, backgroundColor: C.primary, alignItems: "center", justifyContent: "center" },
  avatarText: { color: "#fff", fontWeight: "800", fontSize: 14 },
  scrim: { flex: 1, backgroundColor: "rgba(28,23,51,0.4)" },
  sheet: { position: "absolute", top: 0, bottom: 0, left: 0, width: 280, backgroundColor: "#fff", ...shadow(16) },
  sheetContent: { padding: 18, paddingTop: 56, paddingBottom: 32 },
  sheetName: { fontFamily: FONT.heading, fontWeight: "700", fontSize: 22, color: C.ink, marginBottom: 16 },
  item: { flexDirection: "row", alignItems: "center", gap: 12, padding: 12, borderRadius: RADIUS.md, marginBottom: 4 },
  itemIcon: { width: 32, height: 32, borderRadius: 10, alignItems: "center", justifyContent: "center" },
  itemLabel: { fontWeight: "800", fontSize: 15, color: C.ink },
  setupRow: { flexDirection: "row", alignItems: "center", gap: 12, padding: 12, borderRadius: RADIUS.md, marginTop: 12, borderWidth: 1, borderColor: C.borderSoft, backgroundColor: C.primaryWash },
  setupTextCol: { flex: 1, gap: 2 },
  setupSub: { fontSize: 11.5, fontWeight: "600", color: C.muted, fontFamily: FONT.body },
  prefBlock: { marginTop: 16 },
  prefLabel: { fontSize: 10.5, fontWeight: "800", color: C.muted, letterSpacing: 0.5, marginBottom: 8 },
  prefRow: { flexDirection: "row", flexWrap: "wrap", gap: 6 },
  prefPill: { borderWidth: 1, borderColor: C.border, borderRadius: RADIUS.pill, paddingHorizontal: 10, paddingVertical: 7 },
  prefPillText: { fontWeight: "800", fontSize: 11.5, color: C.ink2 },
  togglePill: { borderWidth: 1, borderColor: C.border, borderRadius: RADIUS.pill, paddingHorizontal: 11, paddingVertical: 8 },
  togglePillText: { fontWeight: "800", fontSize: 11.5, color: C.ink2 },
  signout: { marginTop: 18, borderWidth: 1, borderColor: C.slateBorder, borderRadius: RADIUS.md, padding: 14, alignItems: "center" },
  signoutText: { fontWeight: "800", fontSize: 14, color: C.slateMuted },
});
