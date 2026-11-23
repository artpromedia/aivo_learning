/**
 * Small activation-only primitives. Everything else comes from
 * @mobile/components/ui — do not duplicate Card/GradientButton/Tag here.
 */
import * as React from "react";
import { Pressable, Switch, View } from "react-native";
import { Text } from "../../../components/ApprovedType";
import { C, RADIUS } from "@mobile/theme";
import { MIN_TARGET } from "../accessibility/a11y";

/** Radio-style choice card (B1 authority, G2 duplicate, C4 answers). */
export function ChoiceCard(p: {
  title: string;
  sub?: string;
  selected: boolean;
  onPress: () => void;
  testID: string;
  disabled?: boolean;
}) {
  return (
    <Pressable
      onPress={p.disabled ? undefined : p.onPress}
      accessibilityRole="radio"
      accessibilityState={{ selected: p.selected, disabled: !!p.disabled }}
      accessibilityLabel={p.sub ? `${p.title}. ${p.sub}` : p.title}
      testID={p.testID}
      style={({ pressed }) => [
        {
          minHeight: MIN_TARGET,
          borderWidth: p.selected ? 2 : 1.5,
          borderColor: p.selected ? C.primary : C.border,
          backgroundColor: p.selected ? C.primaryWash2 : C.card,
          borderRadius: RADIUS.lg,
          padding: 14,
          flexDirection: "row",
          alignItems: "center",
          gap: 12,
        },
        pressed && { opacity: 0.9 },
        p.disabled && { opacity: 0.5 },
      ]}
    >
      <View
        style={{
          width: 22,
          height: 22,
          borderRadius: 11,
          borderWidth: 2,
          borderColor: p.selected ? C.primary : C.borderSoft,
          alignItems: "center",
          justifyContent: "center",
        }}
      >
        {p.selected ? <View style={{ width: 11, height: 11, borderRadius: 6, backgroundColor: C.primary }} /> : null}
      </View>
      <View style={{ flex: 1 }}>
        <Text style={{ fontWeight: "800", fontSize: 14.5, color: C.ink }}>{p.title}</Text>
        {p.sub ? <Text style={{ fontSize: 12, color: C.muted, fontWeight: "600", marginTop: 1 }}>{p.sub}</Text> : null}
      </View>
    </Pressable>
  );
}

/** Labeled switch row (C3 sensory prefs, B3 AI toggle). */
export function ToggleRow(p: {
  title: string;
  sub?: string;
  value: boolean;
  onChange: (v: boolean) => void;
  testID: string;
}) {
  return (
    <View
      accessible
      accessibilityRole="switch"
      accessibilityState={{ checked: p.value }}
      accessibilityLabel={p.sub ? `${p.title}, ${p.sub}` : p.title}
      style={{
        minHeight: MIN_TARGET,
        borderWidth: 1.5,
        borderColor: C.border,
        borderRadius: RADIUS.lg,
        paddingHorizontal: 14,
        paddingVertical: 11,
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "space-between",
        gap: 10,
        backgroundColor: C.card,
      }}
    >
      <Text style={{ flex: 1, fontSize: 13, fontWeight: "800", color: C.ink }}>
        {p.title}
        {p.sub ? <Text style={{ color: C.muted, fontWeight: "600" }}> · {p.sub}</Text> : null}
      </Text>
      <Switch value={p.value} onValueChange={p.onChange} testID={p.testID} />
    </View>
  );
}

/** Multi-select chip (C2 priorities, C1 grade band single-select via exclusive). */
export function Chip(p: {
  label: string;
  selected: boolean;
  onPress: () => void;
  testID: string;
  tint?: "cyan" | "purple";
  /** "radio" inside a single-choice radiogroup; multi-select chips stay checkboxes. */
  role?: "checkbox" | "radio";
}) {
  const on = p.tint === "purple" ? { border: C.primary, bg: C.primaryWash2, ink: C.primaryDeep } : { border: C.infoAccent, bg: C.infoWash, ink: C.infoInkOcean };
  return (
    <Pressable
      onPress={p.onPress}
      accessibilityRole={p.role ?? "checkbox"}
      accessibilityState={{ checked: p.selected }}
      aria-checked={p.selected}
      testID={p.testID}
      style={({ pressed }) => [
        {
          minHeight: 44,
          paddingHorizontal: 16,
          borderRadius: RADIUS.pill,
          borderWidth: p.selected ? 2 : 1.5,
          borderColor: p.selected ? on.border : C.border,
          backgroundColor: p.selected ? on.bg : C.card,
          alignItems: "center",
          justifyContent: "center",
        },
        pressed && { opacity: 0.88 },
      ]}
    >
      <Text style={{ fontWeight: "800", fontSize: 13, color: p.selected ? on.ink : C.ink2 }}>{p.label}</Text>
    </Pressable>
  );
}

/** Affirmative consent checkbox — starts UNCHECKED by contract (B2). */
export function ConsentCheck(p: { label: string; checked: boolean; onToggle: () => void; testID: string }) {
  return (
    <Pressable
      onPress={p.onToggle}
      accessibilityRole="checkbox"
      accessibilityState={{ checked: p.checked }}
      accessibilityLabel={p.label}
      testID={p.testID}
      style={({ pressed }) => [
        {
          borderWidth: 2,
          borderColor: p.checked ? C.primary : C.borderSoft,
          borderRadius: RADIUS.lg,
          padding: 13,
          flexDirection: "row",
          gap: 12,
          alignItems: "flex-start",
          backgroundColor: p.checked ? C.primaryWash2 : C.card,
        },
        pressed && { opacity: 0.9 },
      ]}
    >
      <View
        style={{
          width: 26,
          height: 26,
          borderRadius: 8,
          borderWidth: 2.5,
          borderColor: p.checked ? C.primary : C.borderSoft,
          backgroundColor: p.checked ? C.primary : "transparent",
          alignItems: "center",
          justifyContent: "center",
        }}
      >
        {p.checked ? <Text style={{ color: C.white, fontWeight: "800", fontSize: 14 }}>✓</Text> : null}
      </View>
      <Text style={{ flex: 1, fontSize: 12.5, lineHeight: 19, color: C.ink, fontWeight: "700" }}>{p.label}</Text>
    </Pressable>
  );
}
