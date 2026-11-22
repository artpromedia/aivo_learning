import * as React from "react";
import { View, StyleSheet } from "react-native";
import { Text } from "../ApprovedType";
import type { TutorRef } from "@aivo/adaptive-states";

/**
 * Tutor identity badge for the adaptive plan/why-this/review surfaces
 * (MOBILE-PARITY-01). These view models already carry the SERVER-resolved
 * tutor identity (@aivo/adaptive-states TutorRef, composed from the
 * @aivo/lesson-shell registry) — per the view-model contract's own doc
 * comment, web renders the registry PNG by id (TutorAvatar) while "mobile
 * falls back to `emoji`". This renders exactly that fallback: the registry
 * `tint` as the badge color and `emoji` as the glyph — never re-deriving
 * identity the server already settled, never a hand-written tutor map.
 */
export function TutorBadge({ tutor, size = 44 }: { tutor: TutorRef; size?: number }) {
  return (
    <View
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={[
        s.badge,
        { width: size, height: size, borderRadius: Math.round(size * 0.28), backgroundColor: tutor.tint },
      ]}
    >
      <Text style={{ fontSize: Math.round(size * 0.48) }}>{tutor.emoji}</Text>
    </View>
  );
}

const s = StyleSheet.create({
  badge: { alignItems: "center", justifyContent: "center" },
});
