import * as React from "react";
import { View, Pressable, StyleSheet, type ViewStyle } from "react-native";
import { Text } from "./ApprovedType";
import { LinearGradient } from "expo-linear-gradient";
import { ACTIVE_WORKSPACE_THEME, C, FONT, GRADIENT, RADIUS, radiusAction, radiusCard, shadow, shadowPurple, avatarBg, tagStyle, isCountTag, ART } from "@mobile/theme";
import { Icon } from "@mobile/icons";

/** White rounded card with the soft purple-tinted shadow + hairline border. */
export function Card({ children, style, testID }: { children: React.ReactNode; style?: ViewStyle | ViewStyle[]; testID?: string }) {
  return <View style={[s.card, { borderRadius: radiusCard }, style as ViewStyle]} testID={testID}>{children}</View>;
}

/** Initials avatar chip. */
export function Avatar({ text, bg, size = 36, radius }: { text: string; bg?: string; size?: number; radius?: number }) {
  return (
    <View style={{ width: size, height: size, borderRadius: radius ?? size * 0.28, backgroundColor: bg || avatarBg(text), alignItems: "center", justifyContent: "center" }}>
      <Text style={{ color: C.white, fontWeight: "800", fontSize: Math.round(size * 0.34) }}>{text}</Text>
    </View>
  );
}

/** Rounded emoji tile (list-item leading icon). */
export function EmojiTile({ emoji, bg, size = 36, radius }: { emoji: string; bg: string; size?: number; radius?: number }) {
  return (
    <View style={{ width: size, height: size, borderRadius: radius ?? size * 0.28, backgroundColor: bg, alignItems: "center", justifyContent: "center" }}>
      <Text style={{ fontSize: Math.round(size * 0.46) }}>{emoji}</Text>
    </View>
  );
}

/** Status/count tag pill. Numeric labels render as the pink count bubble. */
const TONE: Record<string, { bg: string; color: string }> = {
  ok: { bg: C.successWashStrong, color: C.successInkGreen },
  warn: { bg: C.warnWashAmber, color: C.warnInk },
  info: { bg: ART.indigo100, color: C.indigoDeep },
  neutral: { bg: C.slateBorderSoft, color: C.slateInkMid },
};
export function Tag({ label, tone }: { label: string; tone?: "ok" | "warn" | "info" | "neutral" }) {
  if (isCountTag(label)) {
    return (
      <View style={{ minWidth: 20, height: 20, borderRadius: ACTIVE_WORKSPACE_THEME === "warm" ? RADIUS.chip : 10, backgroundColor: C.pink, paddingHorizontal: 6, alignItems: "center", justifyContent: "center" }}>
        <Text style={{ color: C.white, fontWeight: "800", fontSize: 11 }}>{label}</Text>
      </View>
    );
  }
  const t = tone ? TONE[tone] : tagStyle(label);
  return (
    <View style={{ backgroundColor: t.bg, borderRadius: ACTIVE_WORKSPACE_THEME === "warm" ? RADIUS.chip : RADIUS.pill, paddingHorizontal: 9, paddingVertical: 3 }}>
      <Text style={{ color: t.color, fontWeight: "800", fontSize: 10.5 }} numberOfLines={1}>{label}</Text>
    </View>
  );
}

/** Primary gradient CTA. `large` matches the learner-home "Start my next thing" button. */
export function GradientButton({ label, onPress, icon, large, style, testID }: { label: string; onPress?: () => void; icon?: string; large?: boolean; style?: ViewStyle; testID?: string }) {
  return (
    <Pressable onPress={onPress} accessibilityRole="button" testID={testID} style={({ pressed }) => [{ borderRadius: radiusAction, overflow: "hidden" }, ACTIVE_WORKSPACE_THEME === "classic" && shadowPurple(large ? 14 : 11), pressed && { opacity: 0.92 }, style]}>
      {ACTIVE_WORKSPACE_THEME === "warm" ? (
        <View style={[s.grad, { backgroundColor: C.actionBg }, large && { padding: 18 }]}>
          {icon ? <Icon name={icon} size={large ? 20 : 18} color={C.actionFg} /> : null}
          <Text style={[s.gradText, { color: C.actionFg }, large && { fontSize: 19 }]}>{label}</Text>
        </View>
      ) : (
        <LinearGradient colors={GRADIENT} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={[s.grad, large && { padding: 18 }]}>
          {icon ? <Icon name={icon} size={large ? 20 : 18} color={C.actionFg} /> : null}
          <Text style={[s.gradText, large && { fontSize: 19 }]}>{label}</Text>
        </LinearGradient>
      )}
    </Pressable>
  );
}

/** Soft secondary button (outline or tinted fill). */
export function OutlineButton({ label, onPress, icon, tint = C.primary, bg = C.card, style, testID }: { label: string; onPress?: () => void; icon?: string; tint?: string; bg?: string; style?: ViewStyle; testID?: string }) {
  return (
    <Pressable onPress={onPress} accessibilityRole="button" testID={testID} style={({ pressed }) => [s.outline, { backgroundColor: bg, borderColor: bg === C.card ? C.borderSoft : bg }, pressed && { opacity: 0.9 }, style]}>
      {icon ? <Text style={{ fontSize: 15 }}>{icon}</Text> : null}
      <Text style={{ color: tint, fontWeight: "700", fontSize: 14 }}>{label}</Text>
    </Pressable>
  );
}

/** Segmented progress meter (learner "making progress" card). */
export function ProgressDots({ filled, total = 4 }: { filled: number; total?: number }) {
  return (
    <View style={{ flexDirection: "row", gap: 6 }}>
      {Array.from({ length: total }).map((_, i) => (
        <View key={i} style={{ flex: 1, height: 9, borderRadius: 9999, backgroundColor: i < filled ? C.primary : i === filled ? C.primaryBorderVivid : C.primarySurfaceMuted }} />
      ))}
    </View>
  );
}

/** Small soft pill (read-aloud / hear-again chips). */
export function Pill({ label, color = C.primary, bg = C.primaryWash2 }: { label: string; color?: string; bg?: string }) {
  return (
    <View style={{ backgroundColor: bg, borderRadius: ACTIVE_WORKSPACE_THEME === "warm" ? RADIUS.chip : RADIUS.pill, paddingHorizontal: 11, paddingVertical: 6 }}>
      <Text style={{ fontSize: 12, fontWeight: "700", color }}>{label}</Text>
    </View>
  );
}

export const HeadingText = ({ children, style }: { children: React.ReactNode; style?: object }) => (
  <Text style={[{ fontFamily: FONT.heading, color: C.ink, fontWeight: "700" }, style]}>{children}</Text>
);

const s = StyleSheet.create({
  card: { backgroundColor: C.card, borderWidth: 1, borderColor: C.border, borderRadius: RADIUS.xl, padding: 18, ...shadow(4) },
  grad: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 10, padding: 16 },
  gradText: { color: C.actionFg, fontFamily: FONT.headingMd, fontWeight: "600", fontSize: 16 },
  outline: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8, borderWidth: 1, borderColor: C.borderSoft, borderRadius: RADIUS.md, padding: 14 },
});
