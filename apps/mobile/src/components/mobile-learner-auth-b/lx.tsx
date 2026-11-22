import * as React from "react";
import { Pressable, ScrollView, StyleSheet, View } from "react-native";
import { Text, TextInput } from "../ApprovedType";
import { C, FONT, RADIUS, SPACE, TARGET } from "@mobile/theme";
import { MobileThemeProvider } from "@mobile/components/mobile-foundation";

/**
 * Warm-system drop-ins for the learning-experience primitives
 * (components/learning-experience/ui) with the SAME props, so the learner
 * project/voice screens keep their data flow byte-for-byte while adopting the
 * approved surface. Labels are visible (not placeholder-only) and every
 * control keeps its accessible name.
 */
export const lxStyles = StyleSheet.create({
  page: { padding: SPACE.lg, gap: SPACE.lg, width: "100%", maxWidth: 1120, alignSelf: "center" },
  row: { flexDirection: "row", gap: SPACE.lg },
  column: { flex: 1, gap: SPACE.md, minWidth: 0 },
  card: { padding: SPACE.lg, borderRadius: RADIUS.card, backgroundColor: C.card, borderWidth: 1, borderColor: C.border, gap: SPACE.sm },
  title: { fontFamily: FONT.heading, fontSize: 28, color: C.ink },
  heading: { fontFamily: FONT.heading, fontSize: 18, color: C.ink },
  body: { fontFamily: FONT.bodyMd, fontSize: 16, lineHeight: 24, color: C.ink },
  button: { minHeight: TARGET.min, paddingHorizontal: SPACE.lg, justifyContent: "center", alignItems: "center", borderRadius: RADIUS.action, borderWidth: 2, borderColor: C.strokeStrong, backgroundColor: C.card },
  primary: { backgroundColor: C.actionBg, borderColor: C.actionBg },
  selected: { borderColor: C.primary, backgroundColor: C.primaryWash3 },
  buttonText: { fontFamily: FONT.bodyBold, fontSize: 16, color: C.ink, textAlign: "center" },
  primaryText: { color: C.actionFg },
  label: { fontFamily: FONT.bodyBold, fontSize: 14, color: C.ink },
  input: { minHeight: TARGET.min, borderWidth: 1, borderColor: C.strokeStrong, borderRadius: RADIUS.action, paddingHorizontal: SPACE.md, fontFamily: FONT.bodyMd, fontSize: 16, color: C.ink, backgroundColor: C.card },
  focus: { borderColor: C.actionBg, borderWidth: 2 },
  notice: { padding: SPACE.md, backgroundColor: C.warmSoftBg, borderRadius: RADIUS.card, borderWidth: 1, borderColor: C.border },
  screen: { flex: 1, backgroundColor: C.bg },
});

export function Button({ label, onPress, primary = false, disabled = false, selected }: { label: string; onPress: () => void; primary?: boolean; disabled?: boolean; selected?: boolean }) {
  const [focused, setFocused] = React.useState(false);
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ disabled, ...(selected === undefined ? {} : { selected }) }}
      disabled={disabled} onPress={onPress} onFocus={() => setFocused(true)} onBlur={() => setFocused(false)}
      style={({ pressed }) => [lxStyles.button, primary && lxStyles.primary, selected && lxStyles.selected, pressed && { opacity: 0.85 }, disabled && { opacity: 0.55 }, focused && { outlineColor: C.ink, outlineWidth: 2, outlineOffset: 2 }]}>
      <Text allowFontScaling style={[lxStyles.buttonText, primary && lxStyles.primaryText]}>{label}</Text>
    </Pressable>
  );
}

export function Field({ label, value, onChangeText, multiline = false, secureTextEntry = false, autoCapitalize, autoComplete }: { label: string; value: string; onChangeText: (value: string) => void; multiline?: boolean; secureTextEntry?: boolean; autoCapitalize?: "none" | "sentences" | "words" | "characters"; autoComplete?: "off" | "one-time-code" }) {
  const [focused, setFocused] = React.useState(false);
  return (
    <View style={{ gap: SPACE.xs }}>
      <Text allowFontScaling style={lxStyles.label} importantForAccessibility="no" accessibilityElementsHidden>{label}</Text>
      <TextInput accessibilityLabel={label} value={value} onChangeText={onChangeText} multiline={multiline} secureTextEntry={secureTextEntry}
        autoCapitalize={autoCapitalize} autoComplete={autoComplete} textAlignVertical={multiline ? "top" : "center"}
        onFocus={() => setFocused(true)} onBlur={() => setFocused(false)}
        style={[lxStyles.input, multiline && { minHeight: 110, paddingTop: SPACE.sm }, focused && lxStyles.focus]} />
    </View>
  );
}

export function Heading({ children }: { children: React.ReactNode }) { return <Text allowFontScaling accessibilityRole="header" style={lxStyles.heading}>{children}</Text>; }

export function Notice({ children }: { children: React.ReactNode }) { return <View style={lxStyles.notice} accessibilityLiveRegion="polite"><Text allowFontScaling style={lxStyles.body}>{children}</Text></View>; }

export function Page({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <MobileThemeProvider tone="learner">
      <ScrollView style={lxStyles.screen} contentContainerStyle={lxStyles.page} keyboardShouldPersistTaps="handled">
        <Text allowFontScaling accessibilityRole="header" style={lxStyles.title}>{title}</Text>
        {children}
      </ScrollView>
    </MobileThemeProvider>
  );
}
