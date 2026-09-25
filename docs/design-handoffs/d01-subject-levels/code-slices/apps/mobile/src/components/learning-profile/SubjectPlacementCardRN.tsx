import React, { useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { AREA_COLOR, AREA_TUTOR, F, R, T, TARGET, TONE } from "./theme-bridge";
import { CoverageChipRN, PlacementPrecisionLabelRN, type CoverageState, type PrecisionKind } from "./Chips";
import { s } from "./strings";

/** Mirrors the web Precision type; produced by the shared model, consumed here. */
export type Precision = { kind: "point"; value: number; uncertainty: number; testOnly: boolean } | { kind: "band"; label: string } | { kind: "none" };

export interface AcademicCardModel {
  areaKey: "math" | "ela";
  coverage: CoverageState;
  coverageLabel?: string;
  stale: boolean;
  precision: Precision;
  supported: string | null;
  supportedCondition?: string | null;
  start: string | null;
  evidenceLine: string | null;
  howUsed: string | null;
  subdomains?: Array<{ key: "reading" | "writing"; precision: Precision; note: string | null }>;
}

const subjectName = (k: string) => s(`subjects.${k}` as never);

export function levelText(p: Precision, subject: string): string {
  if (p.kind === "point") return s("card.pointValue", { value: p.value.toFixed(1), uncertainty: p.uncertainty.toFixed(1), subject });
  if (p.kind === "band") return s("card.bandValue", { range: p.label });
  return s("precision.none");
}

function Row({ label, value, muted = false, highlight = false }: { label: string; value: string; muted?: boolean; highlight?: boolean }) {
  return (
    <View style={[st.row, highlight && st.rowHighlight]}>
      <Text style={[st.rowLabel, highlight && { color: TONE.primarySoft.fg, fontFamily: F.bold }]}>{label}</Text>
      <Text style={[st.rowValue, muted && { color: T.muted }]}>{value}</Text>
    </View>
  );
}

/** Collapsible academic card (boards 1e/1f). Tapping the header toggles details; state is exposed to VoiceOver/TalkBack. */
export function SubjectPlacementCardRN({ model, initiallyExpanded = false }: { model: AcademicCardModel; initiallyExpanded?: boolean }) {
  const [expanded, setExpanded] = useState(initiallyExpanded);
  const subject = subjectName(model.areaKey);
  return (
    <View style={st.card}>
      <Pressable
        onPress={() => setExpanded((v) => !v)}
        accessibilityRole="button"
        accessibilityState={{ expanded }}
        accessibilityLabel={s("card.expand", { subject })}
        style={st.header}
        hitSlop={8}
      >
        <View style={st.titleRow}>
          <View style={[st.dot, { backgroundColor: AREA_COLOR[model.areaKey] }]} />
          <Text style={st.title}>{subject}</Text>
          <Text style={st.tutor}>with {AREA_TUTOR[model.areaKey]}</Text>
        </View>
        <Text style={st.chevron} accessible={false}>{expanded ? "▴" : "▾"}</Text>
      </Pressable>
      <View style={st.chips}>
        <CoverageChipRN state={model.coverage} stale={model.stale} label={model.stale ? undefined : model.coverageLabel} />
        <PlacementPrecisionLabelRN kind={model.precision.kind as PrecisionKind} testOnly={model.precision.kind === "point" && model.precision.testOnly} />
      </View>
      <Row label={s("card.independent")} value={levelText(model.precision, subject)} />
      <Row label={s("card.supported")} value={model.supported ?? s("card.noSupported")} muted={!model.supported} />
      {model.start ? <Row label={s("card.start")} value={model.start} highlight /> : null}
      {expanded ? (
        <>
          {model.subdomains?.length ? (
            <View style={st.subs}>
              <Text style={st.eyebrow}>{s("card.insideEla")}</Text>
              {model.subdomains.map((sub) => (
                <View key={sub.key} style={st.subRow}>
                  <View style={st.subLabel}>
                    <Text style={st.subName}>{subjectName(sub.key)}</Text>
                    <PlacementPrecisionLabelRN kind={sub.precision.kind as PrecisionKind} small />
                  </View>
                  <View style={{ alignItems: "flex-end" }}>
                    <Text style={st.rowValue}>{levelText(sub.precision, subjectName(sub.key))}</Text>
                    {sub.note ? <Text style={st.note}>{sub.note}</Text> : null}
                  </View>
                </View>
              ))}
              <Text style={st.note}>{s("card.elaNote")}</Text>
            </View>
          ) : null}
          {model.evidenceLine ? <Text style={st.note}>{model.evidenceLine}</Text> : null}
          {model.stale ? <Text style={[st.note, { color: TONE.amber.fg }]}>{s("card.staleNote")}</Text> : null}
          {model.precision.kind === "band" ? <Text style={st.note}>{s("card.bandNote")}</Text> : null}
          {model.howUsed ? (
            <View style={st.howUsed}>
              <Text style={st.eyebrow}>{s("howUsed.title")}</Text>
              <Text style={st.howUsedText}>{model.howUsed}</Text>
            </View>
          ) : null}
        </>
      ) : null}
    </View>
  );
}

export const cardStyles = StyleSheet.create({
  card: { backgroundColor: T.card, borderRadius: R.card, borderWidth: 1, borderColor: T.border, padding: 14, gap: 8 },
});

const st = StyleSheet.create({
  ...cardStyles,
  header: { minHeight: TARGET - 8, flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  titleRow: { flexDirection: "row", alignItems: "center", gap: 8, flexShrink: 1 },
  dot: { width: 10, height: 10, borderRadius: 5 },
  title: { fontFamily: F.bold, fontSize: 14, color: T.ink },
  tutor: { fontFamily: F.body, fontSize: 11.5, color: T.muted },
  chevron: { fontSize: 16, color: T.muted, paddingHorizontal: 4 },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: 6 },
  row: { flexDirection: "row", justifyContent: "space-between", alignItems: "flex-start", gap: 8 },
  rowHighlight: { backgroundColor: TONE.primarySoft.bg, borderRadius: 10, paddingHorizontal: 10, paddingVertical: 8 },
  rowLabel: { fontFamily: F.body, fontSize: 12.5, color: T.muted, flexShrink: 0 },
  rowValue: { fontFamily: F.bold, fontSize: 12.5, color: T.ink, textAlign: "right", flexShrink: 1 },
  subs: { gap: 8, borderTopWidth: 1, borderTopColor: T.border, paddingTop: 8 },
  subRow: { flexDirection: "row", justifyContent: "space-between", alignItems: "flex-start", gap: 8 },
  subLabel: { flexDirection: "row", alignItems: "center", gap: 6 },
  subName: { fontFamily: F.bold, fontSize: 12.5, color: T.ink },
  eyebrow: { fontFamily: F.bold, fontSize: 11, color: T.muted, textTransform: "uppercase", letterSpacing: 0.4 },
  note: { fontFamily: F.body, fontSize: 11.5, lineHeight: 17, color: T.muted },
  howUsed: { backgroundColor: T.bg, borderRadius: 12, padding: 10, gap: 4 },
  howUsedText: { fontFamily: F.body, fontSize: 12.5, lineHeight: 18, color: T.ink },
});
