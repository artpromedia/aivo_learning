import * as React from "react";
import { View, Text, Pressable, Image, Modal, StyleSheet } from "react-native";
import { C, FONT, RADIUS, shadow } from "@mobile/theme";
import { useApp } from "@mobile/AppContext";
import { Icon } from "@mobile/icons";

const LOGO = require("@assets/aivo-logo-purple.png");

const NAV = [
  { id: "home", label: "Home", icon: "home" },
  { id: "tutors", label: "Tutors", icon: "tutor" },
  { id: "rewards", label: "Rewards", icon: "rewards" },
  { id: "calm", label: "Calm Space", icon: "calm" },
];

/** Learner top header: hamburger (nav + sign-out), logo, Safe Space badge, Jordan avatar.
 *  On tablet the left nav rail handles navigation, so the hamburger is hidden. */
export function LearnerHeader({ name = "Jordan", tablet }: { name?: string; tablet?: boolean }) {
  const { screen, setScreen, logout } = useApp();
  const [menu, setMenu] = React.useState(false);
  const go = (id: string) => { setScreen(id); setMenu(false); };

  return (
    <View style={s.header}>
      <View style={s.left}>
        {tablet ? null : (
          <Pressable onPress={() => setMenu(true)} accessibilityRole="button" accessibilityLabel="Menu" style={s.menuBtn}>
            <Icon name="menu" size={20} color={C.primary} strokeWidth={2.2} />
          </Pressable>
        )}
        <Image source={LOGO} style={s.logo} />
      </View>
      <View style={s.right}>
        <View style={s.badge}>
          <Icon name="shield" size={14} color={C.teal} />
          <Text style={s.badgeText}>Safe Space</Text>
        </View>
        <View style={s.avatar}><Text style={s.avatarText}>{name[0]}</Text></View>
      </View>

      <Modal visible={menu} transparent animationType="fade" onRequestClose={() => setMenu(false)}>
        <Pressable style={s.scrim} onPress={() => setMenu(false)}>
          <Pressable style={s.sheet} onPress={() => {}}>
            <Text style={s.sheetName}>Hi {name}! 👋</Text>
            {NAV.map((it) => {
              const active = screen === it.id;
              return (
                <Pressable key={it.id} onPress={() => go(it.id)} style={[s.item, active && { backgroundColor: C.primaryWash }]}>
                  <View style={[s.itemIcon, { backgroundColor: active ? C.primary : "#F1EEFA" }]}>
                    <Icon name={it.icon} size={16} color={active ? "#fff" : C.primary} />
                  </View>
                  <Text style={s.itemLabel}>{it.label}</Text>
                </Pressable>
              );
            })}
            <Pressable onPress={logout} style={s.signout}>
              <Text style={s.signoutText}>Sign out</Text>
            </Pressable>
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
  sheet: { position: "absolute", top: 0, bottom: 0, left: 0, width: 280, backgroundColor: "#fff", padding: 18, paddingTop: 56, ...shadow(16) },
  sheetName: { fontFamily: FONT.heading, fontWeight: "700", fontSize: 22, color: C.ink, marginBottom: 16 },
  item: { flexDirection: "row", alignItems: "center", gap: 12, padding: 12, borderRadius: RADIUS.md, marginBottom: 4 },
  itemIcon: { width: 32, height: 32, borderRadius: 10, alignItems: "center", justifyContent: "center" },
  itemLabel: { fontWeight: "800", fontSize: 15, color: C.ink },
  signout: { marginTop: "auto", borderWidth: 1, borderColor: C.slateBorder, borderRadius: RADIUS.md, padding: 14, alignItems: "center" },
  signoutText: { fontWeight: "800", fontSize: 14, color: C.slateMuted },
});
