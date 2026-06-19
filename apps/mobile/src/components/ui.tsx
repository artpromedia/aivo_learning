import * as React from "react";
import { View, Text, Pressable, StyleSheet, type ViewStyle } from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import { C, FONT, GRADIENT, avatarBg, tagStyle, isCountTag } from "@mobile/theme";
import { Icon } from "@mobile/icons";

export function Card({ children, style }: { children: React.ReactNode; style?: ViewStyle | ViewStyle[] }) {
  return <View style={[s.card, style as ViewStyle]}>{children}</View>;
}

export function Avatar({ text, bg, size = 36, radius = 10 }: { text: string; bg?: string; size?: number; radius?: number }) {
  return (
    <View style={{ width: size, height: size, borderRadius: radius, backgroundColor: bg || avatarBg(text), alignItems: "center", justifyContent: "center" }}>
      <Text style={{ color: "#fff", fontWeight: "800", fontSize: Math.round(size * 0.34) }}>{text}</Text>
    </View>
  );
}

export function EmojiTile({ emoji, bg, size = 36, radius = 10 }: { emoji: string; bg: string; size?: number; radius?: number }) {
  return (
    <View style={{ width: size, height: size, borderRadius: radius, backgroundColor: bg, alignItems: "center", justifyContent: "center" }}>
      <Text style={{ fontSize: Math.round(size * 0.46) }}>{emoji}</Text>
    </View>
  );
}

export function Tag({ label }: { label: string }) {
  if (isCountTag(label)) {
    return (
      <View style={{ minWidth: 20, height: 20, borderRadius: 10, backgroundColor: C.pink, paddingHorizontal: 6, alignItems: "center", justifyContent: "center" }}>
        <Text style={{ color: "#fff", fontWeight: "800", fontSize: 11 }}>{label}</Text>
      </View>
    );
  }
  const t = tagStyle(label);
  return (
    <View style={{ backgroundColor: t.bg, borderRadius: 9999, paddingHorizontal: 9, paddingVertical: 3 }}>
      <Text style={{ color: t.color, fontWeight: "800", fontSize: 10.5 }}>{label}</Text>
    </View>
  );
}

export function GradientButton({
  label,
  onPress,
  icon,
  large,
  style,
}: {
  label: string;
  onPress?: () => void;
  icon?: string;
  large?: boolean;
  style?: ViewStyle;
}) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      style={({ pressed }) => [{ borderRadius: 16, overflow: "hidden" }, pressed && { opacity: 0.92 }, style]}
    >
      <LinearGradient colors={[GRADIENT[0], GRADIENT[1]]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={[s.grad, large && { padding: 18 }]}>
        {icon ? <Icon name={icon} size={large ? 20 : 18} color="#fff" /> : null}
        <Text style={[s.gradText, large && { fontSize: 18 }]}>{label}</Text>
      </LinearGradient>
    </Pressable>
  );
}

export function OutlineButton({ label, onPress, icon, tint = C.primary, bg = "#fff", style }: { label: string; onPress?: () => void; icon?: string; tint?: string; bg?: string; style?: ViewStyle }) {
  return (
    <Pressable onPress={onPress} accessibilityRole="button" style={({ pressed }) => [s.outline, { backgroundColor: bg }, pressed && { opacity: 0.9 }, style]}>
      {icon ? <Text style={{ fontSize: 15 }}>{icon}</Text> : null}
      <Text style={{ color: tint, fontWeight: "700", fontSize: 14 }}>{label}</Text>
    </Pressable>
  );
}

/** 4-segment progress meter (learner "making progress" card). */
export function ProgressDots({ filled, total = 4 }: { filled: number; total?: number }) {
  return (
    <View style={{ flexDirection: "row", gap: 6 }}>
      {Array.from({ length: total }).map((_, i) => (
        <View key={i} style={{ flex: 1, height: 9, borderRadius: 9999, backgroundColor: i < filled ? C.primary : i === filled ? "#D8CEF3" : "#EDEAF7" }} />
      ))}
    </View>
  );
}

export const HeadingText = ({ children, style }: { children: React.ReactNode; style?: any }) => (
  <Text style={[{ fontFamily: FONT.heading, color: C.ink, fontWeight: "700" }, style]}>{children}</Text>
);

const s = StyleSheet.create({
  card: { backgroundColor: C.card, borderWidth: 1, borderColor: C.border, borderRadius: 18, padding: 18 },
  grad: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 10, padding: 16 },
  gradText: { color: "#fff", fontFamily: FONT.heading, fontWeight: "600", fontSize: 16 },
  outline: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8, borderWidth: 1, borderColor: C.borderSoft, borderRadius: 14, padding: 14 },
});
