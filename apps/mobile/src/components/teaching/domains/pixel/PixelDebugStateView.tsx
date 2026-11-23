import * as React from "react";
import { StyleSheet, View } from "react-native";
import { Text } from "../../../ApprovedType";
import { useTranslations } from "@mobile/i18n";
import { C, FONT, RADIUS } from "@mobile/theme";

export interface PixelDebugState {
  bench: "debug";
  derived: {
    requirement: string;
    lines: string[];
    cases: { label: string; expected: string; actual: string | null; passed: boolean | null }[];
    repairs: { label: string; changes: number }[];
    plans: string[];
    summary: { matching: number; total: number; earlierKept: number | null } | null;
  };
}
export function PixelDebugStateView({ state, large = false }: { state: PixelDebugState; large?: boolean }) {
  const s = useTranslations("learner.lesson.teaching.domains.pixel"), body = [styles.body, large && styles.large], summary = state.derived.summary;
  return <View style={styles.wrap} testID="pixel-debug-state">
    <Text style={body}>{state.derived.requirement}</Text>
    <Text style={body}>{s("program")}</Text><Text style={body} testID="pixel-debug-program">{state.derived.lines.join("\n")}</Text>
    <View style={styles.wrap} testID="pixel-debug-tests"><Text style={body}>{s("testCases")}</Text>{state.derived.cases.map((test, i) => <View key={i} style={styles.test}>
      <Text style={body}>{test.label}</Text><Text style={body}>{s("expected")}: {test.expected}</Text><Text style={body}>{s("actual")}: {test.actual ?? s("notRun")}</Text>
      {test.passed !== null && <Text style={body}>{s(test.passed ? "matches" : "differs")}</Text>}
    </View>)}</View>
    {summary && <View testID="pixel-debug-summary"><Text style={body}>{s("testSummary", { matching: summary.matching, total: summary.total })}</Text>{summary.earlierKept !== null && <Text style={body}>{s("earlierKept", { count: summary.earlierKept })}</Text>}</View>}
    <Text style={body}>{s("repairOptions")}</Text>{state.derived.repairs.map((r, i) => <Text style={body} key={i}>{r.label}</Text>)}
    <Text style={body}>{s("checkPlans")}</Text>{state.derived.plans.map((p, i) => <Text style={body} key={i}>{p}</Text>)}
  </View>;
}
const styles = StyleSheet.create({
  wrap: { gap: 8, minWidth: 0 }, test: { padding: 8, borderWidth: 1, borderColor: C.border, borderRadius: RADIUS.md },
  body: { color: C.ink, fontFamily: FONT.body, fontSize: 16, lineHeight: 24, flexShrink: 1 }, large: { fontSize: 20, lineHeight: 30 },
});
