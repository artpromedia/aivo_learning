import * as React from "react";
import { Pressable, Text, StyleSheet } from "react-native";
import { C, RADIUS } from "@mobile/theme";
import { useApp } from "@mobile/AppContext";

/** "← Home" back affordance used by the learner sub-screens. */
export function BackToHome({ label = "Home" }: { label?: string }) {
  const { setScreen } = useApp();
  return (
    <Pressable onPress={() => setScreen("home")} accessibilityRole="button" style={s.back}>
      <Text style={s.text}>←  {label}</Text>
    </Pressable>
  );
}

const s = StyleSheet.create({
  back: { alignSelf: "flex-start", backgroundColor: "#fff", borderWidth: 1, borderColor: C.borderSoft, borderRadius: RADIUS.pill, paddingHorizontal: 14, paddingVertical: 8, marginBottom: 14 },
  text: { color: C.primary, fontWeight: "800", fontSize: 13.5 },
});
