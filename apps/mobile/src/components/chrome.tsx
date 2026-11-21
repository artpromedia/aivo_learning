import * as React from "react";
import { View, StyleSheet } from "react-native";
import { Text } from "./ApprovedType";
import { ROLE_BADGE } from "@mobile/theme";
import type { Role } from "@mobile/shared";
import { Icon } from "@mobile/icons";
import { useTranslations } from "@mobile/i18n";

/** Per-role security badge (shield + label) shown in the role's header. */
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

const s = StyleSheet.create({
  badge: { flexDirection: "row", alignItems: "center", gap: 6, borderRadius: 9999, paddingHorizontal: 12, paddingVertical: 7 },
});
