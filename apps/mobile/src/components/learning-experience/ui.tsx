import * as React from "react";
import { Pressable, ScrollView, StyleSheet, View } from "react-native";
import { Text, TextInput } from "../ApprovedType";
import { C, FONT, RADIUS } from "@mobile/theme";

/**
 * Shared presentation primitives for the native "Complete Learning
 * Experience" screens (projects, portfolio, learner voice, downloads,
 * co-learning, classroom live). Each routed screen lives in its own
 * apps/mobile/src/screens/<Component>.tsx file (the routeParity convention);
 * only the visual building blocks they have in common live here.
 */
export const lxStyles = StyleSheet.create({
  page: { flex: 1, padding: 16, gap: 14 },
  row: { flexDirection: "row", gap: 16 },
  column: { flex: 1, gap: 12, minWidth: 0 },
  card: { padding: 16, borderRadius: RADIUS.lg, backgroundColor: C.card, borderWidth: 1, borderColor: C.border, gap: 10 },
  title: { fontFamily: FONT.heading, fontSize: 24, fontWeight: "700", color: C.ink },
  heading: { fontFamily: FONT.heading, fontSize: 18, fontWeight: "700", color: C.ink },
  body: { fontFamily: FONT.adultRegular, fontSize: 16, color: C.ink },
  button: { minHeight: 48, paddingHorizontal: 16, justifyContent: "center", borderRadius: RADIUS.md, backgroundColor: C.assistantWash },
  primary: { backgroundColor: C.primary },
  buttonText: { fontFamily: FONT.adultBold, fontSize: 16, fontWeight: "600", color: C.ink },
  primaryText: { color: C.card },
  input: { minHeight: 48, borderWidth: 1, borderColor: C.border, borderRadius: RADIUS.md, paddingHorizontal: 12, fontSize: 16, color: C.ink },
  notice: { padding: 12, backgroundColor: C.assistantWash, borderRadius: RADIUS.md },
});

export function Button({ label, onPress, primary = false, disabled = false, selected }: { label: string; onPress: () => void; primary?: boolean; disabled?: boolean; selected?: boolean }) {
  return <Pressable accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ disabled, ...(selected === undefined ? {} : { selected }) }} disabled={disabled} onPress={onPress} style={[lxStyles.button, primary && lxStyles.primary, disabled && { opacity: 0.55 }]}><Text allowFontScaling style={[lxStyles.buttonText, primary && lxStyles.primaryText]}>{label}</Text></Pressable>;
}

export function Field({ label, value, onChangeText, multiline = false, secureTextEntry = false, autoCapitalize, autoComplete }: { label: string; value: string; onChangeText: (value: string) => void; multiline?: boolean; secureTextEntry?: boolean; autoCapitalize?: "none" | "sentences" | "words" | "characters"; autoComplete?: "off" | "one-time-code" }) {
  return <TextInput accessibilityLabel={label} value={value} onChangeText={onChangeText} multiline={multiline} secureTextEntry={secureTextEntry} autoCapitalize={autoCapitalize} autoComplete={autoComplete} textAlignVertical={multiline ? "top" : "center"} style={[lxStyles.input, multiline && { minHeight: 110, paddingTop: 12 }]} />;
}

export function Heading({ children }: { children: React.ReactNode }) { return <Text allowFontScaling style={lxStyles.heading}>{children}</Text>; }

export function Notice({ children }: { children: React.ReactNode }) { return <View style={lxStyles.notice}><Text allowFontScaling style={lxStyles.body}>{children}</Text></View>; }

export function Page({ title, children }: { title: string; children: React.ReactNode }) {
  return <ScrollView contentContainerStyle={lxStyles.page}><Text allowFontScaling style={lxStyles.title}>{title}</Text>{children}</ScrollView>;
}
