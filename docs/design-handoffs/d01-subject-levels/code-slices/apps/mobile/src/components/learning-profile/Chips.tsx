import React from "react";
import { StyleSheet, Text, View } from "react-native";
import { F, R, TONE, type Tone } from "./theme-bridge";
import { s } from "./strings";

export type CoverageState = "not_started" | "assessing" | "sufficient" | "provisional" | "insufficient" | "inaccessible" | "unsupported" | "deferred";
export type PrecisionKind = "point" | "band" | "none";

const COVERAGE_TONE: Record<CoverageState | "stale", Tone> = {
  not_started: TONE.slate, assessing: TONE.violet, sufficient: TONE.emerald, provisional: TONE.amber, insufficient: TONE.amber,
  inaccessible: TONE.orange, unsupported: TONE.orange, deferred: TONE.orange, stale: TONE.amber,
};
const PRECISION_TONE: Record<PrecisionKind, Tone> = { point: TONE.indigo, band: TONE.primarySoft, none: TONE.slate };

export function Chip({ label, tone, small = false }: { label: string; tone: Tone; small?: boolean }) {
  return (
    <View style={[st.chip, small && st.chipSmall, { backgroundColor: tone.bg }]} accessibilityRole="text">
      <Text style={[st.chipText, small && st.chipTextSmall, { color: tone.fg }]}>{label}</Text>
    </View>
  );
}

export function CoverageChipRN({ state, stale = false, label }: { state: CoverageState; stale?: boolean; label?: string }) {
  const key = stale ? "stale" : state;
  return <Chip label={label ?? s(`coverage.${key}` as never)} tone={COVERAGE_TONE[key]} />;
}

/** Text-only precision label; `kind` comes from the shared model (precisionFor), never decided here. */
export function PlacementPrecisionLabelRN({ kind, testOnly = false, small = false }: { kind: PrecisionKind; testOnly?: boolean; small?: boolean }) {
  const label = kind === "point" ? (testOnly ? s("precision.pointTestOnly") : s("precision.point")) : kind === "band" ? s("precision.band") : s("precision.none");
  return <Chip label={label} tone={PRECISION_TONE[kind]} small={small} />;
}

const st = StyleSheet.create({
  chip: { alignSelf: "flex-start", borderRadius: R.pill, paddingHorizontal: 8, paddingVertical: 3 },
  chipSmall: { paddingHorizontal: 6, paddingVertical: 2 },
  chipText: { fontFamily: F.bold, fontSize: 10.5 },
  chipTextSmall: { fontSize: 10 },
});
