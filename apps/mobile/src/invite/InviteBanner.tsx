import * as React from "react";
import { View, Text, Pressable, StyleSheet } from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import { C } from "@mobile/theme";
import type { Role } from "@mobile/shared";
import { useTranslations } from "@mobile/i18n";

const INVITE_ROLES = ["caregiver", "therapist", "teacher"] as const;
export function inviteShown(role: Role, screen: string): boolean {
  return screen === "home" && (INVITE_ROLES as readonly string[]).includes(role);
}

/** Home banner for invited roles → opens the accept sheet. */
export function InviteBanner({ role, onOpen }: { role: Role; onOpen: () => void }) {
  const t = useTranslations("mobile.invite");
  return (
    <Pressable onPress={onOpen} accessibilityRole="button">
      <LinearGradient colors={["#F1ECFD", "#EDE7FB"]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={s.banner}>
        <View style={s.tile}><Text style={{ fontSize: 18 }}>✉️</Text></View>
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text numberOfLines={1} style={s.title}>{t(`roles.${role}.bannerTitle`)}</Text>
          <Text style={s.sub}>{t("bannerSub")}</Text>
        </View>
        <View style={s.cta}><Text style={s.ctaText}>{t("review")}</Text></View>
      </LinearGradient>
    </Pressable>
  );
}

const s = StyleSheet.create({
  banner: { flexDirection: "row", alignItems: "center", gap: 11, borderWidth: 1, borderColor: "#E4DDF4", borderRadius: 16, paddingHorizontal: 15, paddingVertical: 13, marginBottom: 12 },
  tile: { width: 36, height: 36, borderRadius: 11, backgroundColor: "#fff", alignItems: "center", justifyContent: "center" },
  title: { fontWeight: "800", fontSize: 13, color: C.ink },
  sub: { fontSize: 11.5, color: C.muted },
  cta: { backgroundColor: C.primary, borderRadius: 10, paddingHorizontal: 14, paddingVertical: 8 },
  ctaText: { fontWeight: "800", fontSize: 12.5, color: "#fff" },
});
