import * as React from "react";
import { Pressable, Text, StyleSheet } from "react-native";
import { C, RADIUS } from "@mobile/theme";
import { useApp } from "@mobile/AppContext";
import { useLearnerProfile } from "@mobile/learnerProfile";

/** "← Home" back affordance used by the learner sub-screens. Re-themes per age tier. */
export function BackToHome({ label = "Home" }: { label?: string }) {
  const { setScreen } = useApp();
  const { theme } = useLearnerProfile();
  return (
    <Pressable onPress={() => setScreen("home")} accessibilityRole="button" style={[s.back, { backgroundColor: theme.card, borderColor: theme.cardBorder }]}>
      <Text style={[s.text, { color: theme.accent }]}>←  {label}</Text>
    </Pressable>
  );
}

const s = StyleSheet.create({
  back: { alignSelf: "flex-start", backgroundColor: "#fff", borderWidth: 1, borderColor: C.borderSoft, borderRadius: RADIUS.pill, paddingHorizontal: 14, paddingVertical: 8, marginBottom: 14 },
  text: { color: C.primary, fontWeight: "800", fontSize: 13.5 },
});
