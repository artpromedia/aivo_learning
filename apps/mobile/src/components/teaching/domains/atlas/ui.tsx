import * as React from "react";
import { Pressable, StyleSheet, type TextProps } from "react-native";
import { Text } from "../../../ApprovedType";
import { C, FONT, RADIUS } from "@mobile/theme";

export function Copy({ large, style, ...props }: TextProps & { large: boolean }) {
  return <Text {...props} allowFontScaling style={[s.copy, large && s.large, style]} />;
}
export function Action({ label, onPress, large, disabled = false, selected = false, checked, role = "button", testID, children }: {
  label: string; onPress: () => void; large: boolean; disabled?: boolean; selected?: boolean;
  checked?: boolean; role?: "button" | "checkbox" | "radio"; testID?: string; children?: React.ReactNode;
}) {
  return <Pressable testID={testID} onPress={onPress} disabled={disabled} accessibilityRole={role} accessibilityLabel={label} accessibilityState={{ disabled, selected, ...(checked === undefined ? {} : { checked }) }} style={[s.action, selected && s.selected, disabled && s.disabled]}>
    {children ?? <Copy large={large}>{label}</Copy>}
  </Pressable>;
}
export const s = StyleSheet.create({
  copy: { fontFamily: FONT.body, fontSize: 16, lineHeight: 24, color: C.ink, flexShrink: 1 },
  large: { fontSize: 20, lineHeight: 30 },
  action: { minHeight: 44, minWidth: 44, maxWidth: "100%", padding: 12, borderWidth: 2, borderColor: C.border, borderRadius: RADIUS.md, justifyContent: "center", backgroundColor: C.bg },
  selected: { borderColor: C.ink, borderWidth: 3 },
  disabled: { opacity: 0.5 },
  wrap: { gap: 12, minWidth: 0, width: "100%", alignSelf: "stretch" },
  row: { flexDirection: "row", flexWrap: "wrap", gap: 8, alignItems: "center" },
  panel: { gap: 8, padding: 8, borderWidth: 1, borderRadius: RADIUS.md, borderColor: C.border, maxWidth: "100%" },
  bold: { fontWeight: "700" },
});
