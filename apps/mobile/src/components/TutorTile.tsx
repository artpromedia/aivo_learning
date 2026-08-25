import * as React from "react";
import { View, Text, StyleSheet } from "react-native";
import { getTutorShell } from "@aivo/lesson-shell";
import { C, shadow } from "@mobile/theme";
import { Icon } from "@mobile/icons";

/**
 * Tutor identity tile (Aivo redesign W1 §5.2): a rounded-square tint swatch
 * carrying the tutor's emoji glyph. Identity (emoji, tint, accent) comes from
 * the CANONICAL @aivo/lesson-shell registry — never a hand-written map — so a
 * tutor added or re-skinned in the registry shows up here without edits.
 *
 * `locked` renders the entitlement state honestly: dimmed art + a lock badge
 * (native has no CSS grayscale filter; reduced opacity is the platform
 * equivalent of the web's grayscale treatment).
 */
export function TutorTile({
  tutorId,
  size,
  locked,
  tintOverride,
}: {
  tutorId: string;
  size: number;
  locked?: boolean;
  tintOverride?: string;
}) {
  const shell = getTutorShell(tutorId);
  const radius = Math.round(size * 0.24);
  return (
    <View style={{ width: size, height: size }}>
      <View
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
        style={[
          s.tile,
          {
            width: size,
            height: size,
            borderRadius: radius,
            backgroundColor: tintOverride ?? shell?.tint ?? C.primaryWash,
          },
          locked && { opacity: 0.55 },
        ]}
      >
        <Text style={{ fontSize: Math.round(size * 0.5) }}>{shell?.emoji ?? "✨"}</Text>
      </View>
      {locked ? (
        <View style={[s.lockBadge, { width: Math.max(22, size * 0.3), height: Math.max(22, size * 0.3), borderRadius: Math.max(11, size * 0.15) }]}>
          <Icon name="lock" size={Math.max(11, Math.round(size * 0.14))} color={C.warmInkSoft} />
        </View>
      ) : null}
    </View>
  );
}

const s = StyleSheet.create({
  tile: { alignItems: "center", justifyContent: "center", overflow: "hidden" },
  lockBadge: {
    position: "absolute",
    right: -4,
    bottom: -4,
    backgroundColor: "#fff",
    borderWidth: 1.5,
    borderColor: C.warmControlBorder,
    alignItems: "center",
    justifyContent: "center",
    ...shadow(2),
  },
});
