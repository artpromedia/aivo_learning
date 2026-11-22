import * as React from "react";
import { StyleSheet, View } from "react-native";
import { Text } from "../../../ApprovedType";
import { useTranslations } from "@mobile/i18n";
import { C, FONT, RADIUS } from "@mobile/theme";

export interface SparkState {
  gradeBand: string; view: "notebook" | "fair_test" | "claim_map" | "criteria"; title: string; source: "simulated" | "sample" | "learner"; unit: string; outcome: string;
  setups: { name: string; factors: Record<string, string>; trials: number[] }[];
  statements: { text: string; type: "observation" | "inference" }[];
  evidence: { text: string; relevant: boolean; supports: boolean }[];
  claimText: string;
  criteria: { name: string; limit: number; direction: "at_most" | "at_least"; values: number[]; unit: string }[];
  derived: { factors: { name: string; changed: boolean }[]; means: number[]; ranges: number[]; verdict: "A higher" | "B higher" | "inconclusive" | "unfair"; verdictKey: "verdictHigher" | "inconclusive" | "unfair"; verdictSetup: string | null; statementLabels: string[]; qualifyingDesigns: string[] };
}
export interface SparkTask<S = SparkState> { id: string; prompt: string; state: S; ask: string; choices: { label: string; feedback?: string }[]; correct: number; hints: string[]; right: string }
export interface SparkBeat<S = SparkState> { id: string; caption: string; why?: string; state: S }
export interface SparkModel<S = SparkState> {
  kind: "fair_test" | "measurement_lab" | "particle_matter" | "reaction_ledger" | "force_motion" | "energy_bar" | "wave_lab" | "circuit_bench" | "life_process" | "inheritance_lab" | "food_web" | "rock_record" | "sky_model" | "earth_cycle"; construct: string; beats: SparkBeat<S>[]; guided: SparkTask<S>;
  misconception: { id: string; prompt: string; state: S; claimHolds: boolean; feedbackYes: string; feedbackNo: string; reteach: SparkBeat<S>[]; fresh: SparkTask<S> };
  themes?: { variant: string; label: string; nouns: Record<string, string> }[];
}
export function FairTestViewNative({ state, task = false, large = false }: { state: SparkState; task?: boolean; large?: boolean }) {
  const t = useTranslations("learner.lesson.teaching.domains.spark");
  const small = state.gradeBand === "prek2";
  const verdictKey = state.derived.verdictKey === "verdictHigher" ? small ? "verdictMost" : state.gradeBand === "35" ? "verdictAverage" : "verdictHigher" : small && state.derived.verdictKey === "unfair" ? "unfairSimple" : state.derived.verdictKey;
  const text = [styles.text, large && styles.large];
  return <View style={styles.card} testID="spark-fair-test">
    <Text style={text} accessibilityRole="header">{state.title} · {t(`${state.source}Data`)}</Text>
    {state.view === "notebook" ? state.statements.map((s, i) => <Text key={i} style={text}>{t(small ? s.type === "observation" ? "whatWeSaw" : "guessWhy" : s.type)}: {s.text}</Text>) : <>
      <Text style={text}>{state.outcome} ({state.unit})</Text>
      {state.setups.map((setup, i) => <View key={setup.name} style={styles.setup}>
        <Text style={text} accessibilityRole="header">{setup.name}</Text>
        {state.derived.factors.map(f => <Text key={f.name} style={text}>{f.name}: {setup.factors[f.name]} · {t(f.changed ? "changed" : "keptSame")}</Text>)}
        {setup.trials.map((value, j) => <Text key={j} style={text}>{t(small ? "try" : "trial")} {j + 1}: {value} {state.unit}</Text>)}
        {!task && !small && <><Text style={text}>{t(state.gradeBand === "35" ? "average" : "mean")}: {state.derived.means[i]!.toFixed(1)} {state.unit}</Text><Text style={text}>{t("range")}: {state.derived.ranges[i]} {state.unit}</Text></>}
      </View>)}
      {state.view === "claim_map" && <><Text style={text}>{state.claimText}</Text>{state.evidence.map((e, i) => <Text key={i} style={text}>{e.text}</Text>)}</>}
      {state.view === "criteria" && state.criteria.map(c => <Text key={c.name} style={text}>{c.name}: {t(c.direction === "at_most" ? "atMost" : "atLeast")} {c.limit} {c.unit}. {state.setups.map((s, i) => `${s.name}: ${c.values[i]} ${c.unit}`).join("; ")}</Text>)}
      {!task && <Text style={text}>{t("verdict")}: {t(verdictKey, { setup: state.derived.verdictSetup ?? "" })}</Text>}
    </>}
  </View>;
}
const styles = StyleSheet.create({
  card: { borderWidth: 1, borderColor: C.border, borderRadius: RADIUS.md, padding: 12, gap: 10, backgroundColor: C.bg },
  setup: { borderWidth: 1, borderColor: C.border, borderRadius: RADIUS.md, padding: 10, gap: 6 },
  text: { color: C.ink, fontFamily: FONT.body, fontSize: 16, lineHeight: 24, flexShrink: 1 },
  large: { fontSize: 20, lineHeight: 30 },
});
