import * as React from "react";
import { View, Text, Pressable, Image, StyleSheet } from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import { C, GRADIENT, ROLE_BADGE } from "@mobile/theme";
import type { Role } from "@mobile/shared";
import { Icon } from "@mobile/icons";
import { useTranslations } from "@mobile/i18n";
import { useApp } from "@mobile/AppContext";
import { ROLES } from "@mobile/nav";

export function RoleBadge({ role }: { role: Role }) {
  const t = useTranslations("mobile.badge");
  const b = ROLE_BADGE[role];
  return (
    <View style={[s.badge, { backgroundColor: b.bg }]}>
      <Icon name="shield" size={13} color={b.color} />
      <Text style={{ fontSize: 12, fontWeight: "800", color: b.color }}>{t(role)}</Text>
    </View>
  );
}

export function PhoneHeader({ role, onMenu }: { role: Role; onMenu: () => void }) {
  return (
    <View style={s.header}>
      <Pressable onPress={onMenu} accessibilityRole="button" accessibilityLabel="Menu" style={s.menuBtn}>
        <Icon name="menu" size={20} color={C.primary} strokeWidth={2.2} />
      </Pressable>
      <Image source={require("@assets/aivo-logo-purple.png")} style={s.logo} />
      <RoleBadge role={role} />
    </View>
  );
}

/** Demo control above the device frame — pick which role's experience to view. */
export function RoleSwitcher() {
  const { role, setRole } = useApp();
  const t = useTranslations("mobile.roleName");
  return (
    <View style={s.switcher}>
      {ROLES.map((r) => {
        const active = r === role;
        const label = <Text style={{ fontWeight: "800", fontSize: 13.5, color: active ? "#fff" : C.muted2 }}>{t(r)}</Text>;
        return (
          <Pressable key={r} onPress={() => setRole(r)} accessibilityRole="button" style={{ borderRadius: 9999, overflow: "hidden" }}>
            {active ? (
              <LinearGradient colors={[GRADIENT[0], GRADIENT[1]]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={s.pill}>
                {label}
              </LinearGradient>
            ) : (
              <View style={s.pill}>{label}</View>
            )}
          </Pressable>
        );
      })}
    </View>
  );
}

const s = StyleSheet.create({
  badge: { flexDirection: "row", alignItems: "center", gap: 6, borderRadius: 9999, paddingHorizontal: 12, paddingVertical: 7 },
  header: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingHorizontal: 18, paddingTop: 8, paddingBottom: 6 },
  menuBtn: { width: 42, height: 42, borderRadius: 13, borderWidth: 1, borderColor: C.border, backgroundColor: "#fff", alignItems: "center", justifyContent: "center" },
  logo: { height: 26, width: 92, resizeMode: "contain" },
  switcher: { flexDirection: "row", flexWrap: "wrap", justifyContent: "center", gap: 7, backgroundColor: "#fff", borderWidth: 1, borderColor: C.border, borderRadius: 9999, padding: 6, marginBottom: 18 },
  pill: { paddingHorizontal: 16, paddingVertical: 9, borderRadius: 9999 },
});
