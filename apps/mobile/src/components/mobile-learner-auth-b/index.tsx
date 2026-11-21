import * as React from "react";
import { Pressable, StyleSheet, View, useWindowDimensions, type StyleProp, type TextStyle, type ViewStyle } from "react-native";
import { Text } from "../ApprovedType";
import { C, FONT, RADIUS, SPACE, TARGET } from "@mobile/theme";
import { Icon } from "@mobile/icons";

/**
 * Small warm-system pieces shared by the mobile-learner-auth-b screens. They
 * sit on top of @mobile/components/mobile-foundation and never decide state:
 * callers pass confirmed data and localized copy.
 */
export type NoticeTone = "info" | "warn" | "success" | "danger";

const TONE: Record<NoticeTone, { bg: string; fg: string; icon: string }> = {
  info: { bg: C.card, fg: C.ink, icon: "shield" },
  warn: { bg: C.warmSoftBg, fg: C.ink, icon: "bell" },
  success: { bg: C.warmSoftBg, fg: C.ink, icon: "check" },
  danger: { bg: C.card, fg: C.dangerInk, icon: "refresh" },
};

export function UnitNotice({ children, tone = "info", icon, testID }: { children: React.ReactNode; tone?: NoticeTone; icon?: string; testID?: string }) {
  const t = TONE[tone];
  return (
    <View style={[s.notice, { backgroundColor: t.bg }]} testID={testID} accessibilityLiveRegion="polite"
      accessibilityRole={tone === "danger" ? "alert" : undefined}>
      <Icon name={icon ?? t.icon} color={t.fg} strokeWidth={1.75} />
      <Text style={[s.noticeText, { color: t.fg }]}>{children}</Text>
    </View>
  );
}

export function UnitChip({ label, tone = "neutral", testID }: { label: string; tone?: "neutral" | "learner"; testID?: string }) {
  return (
    <View style={[s.chip, tone === "learner" && s.chipLearner]} testID={testID}>
      <Text style={[s.chipText, tone === "learner" && s.chipLearnerText]}>{label}</Text>
    </View>
  );
}

export function UnitTitle({ title, subtitle, testID }: { title: string; subtitle?: string; testID?: string }) {
  return (
    <View style={s.titleWrap}>
      <Text accessibilityRole="header" style={s.title} testID={testID}>{title}</Text>
      {subtitle ? <Text style={s.subtitle}>{subtitle}</Text> : null}
    </View>
  );
}

export function UnitText({ children, muted = false, mono = false, style, testID }: { children: React.ReactNode; muted?: boolean; mono?: boolean; style?: StyleProp<TextStyle>; testID?: string }) {
  return <Text style={[s.body, muted && s.muted, mono && s.mono, style]} testID={testID}>{children}</Text>;
}

/** On/off control with a visible state word; never implies the change was saved. */
export function UnitToggleRow({ label, description, value, onChange, onLabel, offLabel, disabled = false, testID }: {
  label: string; description?: string; value: boolean; onChange: (next: boolean) => void;
  onLabel: string; offLabel: string; disabled?: boolean; testID?: string;
}) {
  const [focused, setFocused] = React.useState(false);
  return (
    <Pressable accessibilityRole="switch" accessibilityLabel={label} accessibilityHint={description}
      accessibilityState={{ checked: value, disabled }} disabled={disabled} testID={testID}
      onPress={() => onChange(!value)} onFocus={() => setFocused(true)} onBlur={() => setFocused(false)}
      style={({ pressed }) => [s.toggleRow, pressed && { opacity: 0.85 }, disabled && { opacity: 0.55 }, focused && s.focus]}>
      <View style={s.grow}>
        <Text style={s.strong}>{label}</Text>
        {description ? <Text style={s.muted}>{description}</Text> : null}
      </View>
      <View style={[s.toggle, value && s.toggleOn]}>
        <Text style={[s.toggleText, value && s.toggleTextOn]}>{value ? onLabel : offLabel}</Text>
      </View>
    </Pressable>
  );
}

/** One column on phones, two on Aivo Pad / tablet widths. */
export function UnitColumns({ children, style }: { children: React.ReactNode; style?: StyleProp<ViewStyle> }) {
  const { width } = useWindowDimensions();
  const wide = width >= 820;
  return <View style={[wide ? s.columns : s.stack, style]}>{React.Children.map(children, (child) => child ? <View style={wide ? s.column : undefined}>{child}</View> : null)}</View>;
}

export function UnitAvatar({ name, label }: { name: string; label?: string }) {
  return (
    <View style={s.avatar} accessibilityLabel={label} accessible={Boolean(label)}>
      <Text style={s.avatarText}>{(name.trim()[0] ?? "").toUpperCase()}</Text>
    </View>
  );
}

export const unitStyles = StyleSheet.create({
  stack: { gap: SPACE.md },
  row: { flexDirection: "row", flexWrap: "wrap", gap: SPACE.sm, alignItems: "center" },
  chipRow: { flexDirection: "row", flexWrap: "wrap", gap: SPACE.xs },
});

const s = StyleSheet.create({
  grow: { flex: 1, minWidth: 0, gap: SPACE.xs },
  notice: { flexDirection: "row", gap: SPACE.sm, alignItems: "flex-start", padding: SPACE.md, borderRadius: RADIUS.card, borderWidth: 1, borderColor: C.border },
  noticeText: { flex: 1, fontFamily: FONT.bodyMd, fontSize: 16, lineHeight: 22 },
  chip: { alignSelf: "flex-start", paddingHorizontal: SPACE.sm, paddingVertical: SPACE.xs, borderRadius: RADIUS.action, backgroundColor: C.warmSoftBg },
  chipLearner: { backgroundColor: C.primaryWash3 },
  chipText: { fontFamily: FONT.bodyBold, fontSize: 14, color: C.ink },
  chipLearnerText: { color: C.primaryDark },
  titleWrap: { gap: SPACE.xs },
  title: { fontFamily: FONT.heading, fontSize: 28, color: C.ink },
  subtitle: { fontFamily: FONT.bodyMd, fontSize: 18, lineHeight: 26, color: C.muted },
  body: { fontFamily: FONT.bodyMd, fontSize: 16, lineHeight: 24, color: C.ink },
  muted: { fontFamily: FONT.bodyMd, fontSize: 14, lineHeight: 20, color: C.muted },
  mono: { fontFamily: FONT.bodyMd, fontSize: 14, color: C.muted },
  strong: { fontFamily: FONT.bodyBold, fontSize: 16, color: C.ink },
  toggleRow: { minHeight: TARGET.min, flexDirection: "row", alignItems: "center", gap: SPACE.md, paddingVertical: SPACE.sm, borderBottomWidth: 1, borderBottomColor: C.border, borderRadius: RADIUS.action },
  toggle: { minWidth: TARGET.min, minHeight: TARGET.min, paddingHorizontal: SPACE.md, alignItems: "center", justifyContent: "center", borderRadius: RADIUS.action, borderWidth: 2, borderColor: C.strokeStrong, backgroundColor: C.card },
  toggleOn: { backgroundColor: C.actionBg, borderColor: C.actionBg },
  toggleText: { fontFamily: FONT.bodyBold, fontSize: 16, color: C.ink },
  toggleTextOn: { color: C.actionFg },
  focus: { outlineColor: C.ink, outlineWidth: 2, outlineOffset: 2 },
  stack: { gap: SPACE.md },
  columns: { flexDirection: "row", gap: SPACE.lg, alignItems: "flex-start" },
  column: { flex: 1, minWidth: 0, gap: SPACE.md },
  avatar: { width: 64, height: 64, borderRadius: 32, alignItems: "center", justifyContent: "center", backgroundColor: C.primaryWash3 },
  avatarText: { fontFamily: FONT.heading, fontSize: 28, color: C.primaryDark },
});
