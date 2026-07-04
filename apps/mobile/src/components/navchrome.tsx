import * as React from "react";
import { View, Text, Pressable, Modal, ScrollView, StyleSheet } from "react-native";
import { C, ROLE_AVATAR } from "@mobile/theme";
import type { Role } from "@mobile/shared";
import { Icon } from "@mobile/icons";
import { useTranslations } from "@mobile/i18n";
import { useApp, type Scenario } from "@mobile/AppContext";
import { navFor, type NavItem } from "@mobile/nav";
import { Avatar } from "@mobile/components/ui";

/** Floating bottom tab bar: first 4 nav items + a More (menu) button. */
export function BottomTabs({ nav, onMore }: { nav: NavItem[]; onMore: () => void }) {
  const { screen, setScreen } = useApp();
  return (
    <View style={s.tabbar}>
      {nav.slice(0, 4).map((it) => {
        const active = screen === it.id;
        return (
          <Pressable key={it.id} onPress={() => setScreen(it.id)} accessibilityRole="button" style={[s.tabBtn, active && { backgroundColor: "#F1EEFA" }]}>
            <Icon name={it.icon} size={20} color={active ? C.primary : "#B7B0CC"} />
          </Pressable>
        );
      })}
      <Pressable onPress={onMore} accessibilityRole="button" accessibilityLabel="More" style={s.tabBtn}>
        <Icon name="more" size={20} color="#B7B0CC" />
      </Pressable>
    </View>
  );
}

export function ScenarioToggle() {
  const { scenario, setScenario } = useApp();
  const t = useTranslations("mobile.scenario");
  const opts: Scenario[] = ["populated", "empty", "error"];
  // Dev-only harness: the empty/error scenarios replace every read with mock
  // states (useData), so this must never reach a signed-in user in a release
  // build — a parent flipping it would see fabricated 5XX errors as real.
  if (!__DEV__) return null;
  return (
    <View style={{ marginTop: 14 }}>
      <Text style={s.scenarioLabel}>{t("label")}</Text>
      <View style={s.segment}>
        {opts.map((o) => {
          const active = scenario === o;
          return (
            <Pressable key={o} onPress={() => setScenario(o)} style={[s.segBtn, active && { backgroundColor: C.primary }]}>
              <Text style={{ fontWeight: "800", fontSize: 12, color: active ? "#fff" : C.muted2 }}>{t(o)}</Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

/** Phone nav sheet (bottom-sheet modal with the full role menu). */
export function NavSheet({ role, open, onClose }: { role: Role; open: boolean; onClose: () => void }) {
  const { screen, setScreen } = useApp();
  const t = useTranslations("mobile");
  const av = ROLE_AVATAR[role];
  const nav = navFor(role);
  const select = (id: string) => { setScreen(id); onClose(); };
  return (
    <Modal visible={open} transparent animationType="slide" onRequestClose={onClose}>
      <Pressable style={s.scrim} onPress={onClose} />
      <View style={s.sheet}>
        <View style={s.grabber} />
        <ScrollView showsVerticalScrollIndicator={false}>
          <View style={s.sheetHead}>
            {av ? <Avatar text={av.initials} bg={av.bg} size={44} radius={22} /> : null}
            <View>
              <Text style={{ fontWeight: "800", fontSize: 15, color: C.ink }}>{t(`avatarName.${role}`)}</Text>
              <Text style={{ fontSize: 12.5, color: C.muted }}>{t(`roleName.${role}`)}</Text>
            </View>
          </View>
          <View style={s.grid}>
            {nav.map((it) => {
              const active = screen === it.id;
              return (
                <Pressable key={it.id} onPress={() => select(it.id)} style={[s.gridBtn, active ? { borderColor: C.primary, backgroundColor: "#F6F1FE" } : null]}>
                  <View style={[s.icoWrap, { backgroundColor: active ? C.primary : "#F1EEFA" }]}>
                    <Icon name={it.icon} size={16} color={active ? "#fff" : C.primary} />
                  </View>
                  <Text style={{ fontWeight: "800", fontSize: 13, color: C.ink }}>{t(`nav.${it.labelKey}`)}</Text>
                </Pressable>
              );
            })}
          </View>
          <ScenarioToggle />
          <Pressable onPress={onClose} style={s.closeBtn}>
            <Text style={{ fontWeight: "800", fontSize: 14, color: C.primary }}>{t("actions.close")}</Text>
          </Pressable>
        </ScrollView>
      </View>
    </Modal>
  );
}

/** Tablet left nav rail (88px, icon + label, avatar at the bottom). Re-themes for dark learner tiers. */
export function NavRail({ role, tier }: { role: Role; tier?: { card: string; cardBorder: string; text: string; textMuted: string; accent: string; dark: boolean } }) {
  const { screen, setScreen } = useApp();
  const t = useTranslations("mobile.nav");
  const av = ROLE_AVATAR[role];
  const nav = navFor(role);
  const bg = tier?.card ?? "#fff";
  const border = tier?.cardBorder ?? C.border;
  const idle = tier?.textMuted ?? "#9A93AE";
  const activeColor = tier?.accent ?? C.primary;
  const activeBg = tier?.dark ? "rgba(255,255,255,0.10)" : "#F1EEFA";
  return (
    <View style={[s.rail, { backgroundColor: bg, borderRightColor: border }]}>
      <ScrollView contentContainerStyle={{ alignItems: "center", paddingVertical: 18, gap: 4 }} showsVerticalScrollIndicator={false}>
        {nav.map((it) => {
          const active = screen === it.id;
          return (
            <Pressable key={it.id} onPress={() => setScreen(it.id)} style={[s.railBtn, active && { backgroundColor: activeBg }]}>
              <Icon name={it.icon} size={20} color={active ? activeColor : idle} />
              <Text numberOfLines={1} style={{ fontSize: 9, fontWeight: "800", color: active ? activeColor : idle, textAlign: "center" }}>
                {t(it.labelKey)}
              </Text>
            </Pressable>
          );
        })}
        {av ? <View style={{ marginTop: 10 }}><Avatar text={av.initials} bg={av.bg} size={42} radius={21} /></View> : null}
      </ScrollView>
    </View>
  );
}

const s = StyleSheet.create({
  tabbar: { position: "absolute", bottom: 18, alignSelf: "center", flexDirection: "row", gap: 5, backgroundColor: "#fff", borderWidth: 1, borderColor: C.border, borderRadius: 9999, padding: 7 },
  tabBtn: { width: 44, height: 44, borderRadius: 9999, alignItems: "center", justifyContent: "center" },
  scrim: { flex: 1, backgroundColor: "rgba(28,23,51,0.4)" },
  sheet: { position: "absolute", left: 0, right: 0, bottom: 0, maxHeight: "80%", backgroundColor: "#fff", borderTopLeftRadius: 28, borderTopRightRadius: 28, padding: 18, paddingBottom: 30 },
  grabber: { width: 42, height: 5, borderRadius: 9999, backgroundColor: "#E0DAEE", alignSelf: "center", marginBottom: 16 },
  sheetHead: { flexDirection: "row", alignItems: "center", gap: 12, marginBottom: 16, paddingHorizontal: 6 },
  grid: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  gridBtn: { width: "48%", flexGrow: 1, flexDirection: "row", alignItems: "center", gap: 10, borderWidth: 1, borderColor: C.border, borderRadius: 14, padding: 12, backgroundColor: "#fff" },
  icoWrap: { width: 30, height: 30, borderRadius: 9, alignItems: "center", justifyContent: "center" },
  closeBtn: { marginTop: 14, backgroundColor: "#F4F1FB", borderRadius: 14, padding: 14, alignItems: "center" },
  scenarioLabel: { fontSize: 11.5, fontWeight: "800", color: C.muted, marginBottom: 6, textTransform: "uppercase", letterSpacing: 0.4 },
  segment: { flexDirection: "row", backgroundColor: "#F4F1FB", borderRadius: 12, padding: 4, gap: 4 },
  segBtn: { flex: 1, alignItems: "center", paddingVertical: 9, borderRadius: 9 },
  rail: { width: 88, backgroundColor: "#fff", borderRightWidth: 1, borderRightColor: C.border },
  railBtn: { width: 64, paddingVertical: 9, borderRadius: 14, alignItems: "center", gap: 4 },
});
