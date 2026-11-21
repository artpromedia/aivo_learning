import * as React from "react";
import { StyleSheet, View } from "react-native";
import { Text } from "../../../ApprovedType";
import { useTranslations } from "@mobile/i18n";
import { C, FONT, RADIUS } from "@mobile/theme";

export interface PixelAlgorithmSnapshot {
  records: { label: string; key: number; next: number }[];
  frames: { index: number; returned: number | null }[];
  range: { low: number; high: number } | null;
  comparisons: number; orderChecks: number; swaps: number; calls: number; returns: number; operations: number;
  result: string | null; note: string;
  runs: { algorithm: string; comparisons: number; orderChecks: number; swaps: number; operations: number; result: string }[];
}
export interface PixelAlgorithmState {
  algorithm: "trace";
  derived: {
    program: string[]; stack: string[]; snapshot: PixelAlgorithmSnapshot; trace: PixelAlgorithmSnapshot[];
    countingRule: string; usesNextReward: boolean;
    cells: { index: number; label: string; key: number; next: number; active: boolean }[];
  };
}
export function PixelAlgorithmStateView({ state, large = false }: { state: PixelAlgorithmState; large?: boolean }) {
  const s = useTranslations("learner.lesson.teaching.domains.pixel"), d = state.derived, current = d.snapshot, body = [styles.body, large && styles.large], metrics = ["comparisons", "orderChecks", "swaps", "calls", "returns", "operations"] as const;
  return <View style={styles.wrap} testID="pixel-algorithm-state">
    <Text style={body}>{s("program")}</Text><Text style={body}>{d.program.join("\n")}</Text>
    <View testID="pixel-algorithm-cards"><Text style={body}>{s("records")}</Text>{d.cells.map(cell => <View style={[styles.box, cell.active && styles.current]} key={cell.index}><Text style={body}>{cell.active ? "→ " : ""}{s("index")}: {cell.index} · {cell.label} · {s("recordKey")}: {cell.key}</Text>{d.usesNextReward && <Text style={body}>{s("nextReward")}: {cell.next}</Text>}</View>)}</View>
    {current.range && <Text style={body}>{s("range", { low: current.range.low, high: current.range.high })}</Text>}
    <Text style={body}>{current.note}</Text><Text style={body}>{d.countingRule}</Text>
    <View testID="pixel-algorithm-counts">{metrics.map(key => <Text key={key} style={body} testID={`pixel-algorithm-${key}`}>{s(key)}: {current[key]}</Text>)}</View>
    <View testID="pixel-algorithm-stack"><Text style={body}>{s("callStack")}</Text>{d.stack.map((frame, i) => <Text key={i} style={body}>{frame}</Text>)}</View>
    {current.runs.length > 0 && <View testID="pixel-algorithm-runs"><Text style={body}>{s("algorithmRuns")}</Text>{current.runs.map((run, i) => <View key={i} style={styles.box}><Text style={body}>{run.algorithm}</Text><Text style={body}>{s("comparisons")}: {run.comparisons} · {s("orderChecks")}: {run.orderChecks} · {s("swaps")}: {run.swaps} · {s("operations")}: {run.operations}</Text><Text style={body}>{run.result}</Text></View>)}</View>}
    <Text style={body}>{s("console")}</Text><Text style={body} testID="pixel-algorithm-output">{current.result ?? ""}</Text>
    <View testID="pixel-algorithm-trace"><Text style={body}>{s("trace")}</Text>{d.trace.map((row, i) => <View key={i} style={styles.box}><Text style={body}>{row.note}</Text><Text style={body}>{row.records.map(r => `${r.label}:${r.key}`).join(" · ")}</Text><Text style={body}>{s("comparisons")}: {row.comparisons} · {s("swaps")}: {row.swaps} · {s("operations")}: {row.operations}</Text></View>)}</View>
  </View>;
}
const styles = StyleSheet.create({
  wrap: { gap: 8, minWidth: 0 }, box: { marginVertical: 4, padding: 8, borderWidth: 1, borderColor: C.border, borderRadius: RADIUS.md }, current: { borderColor: C.ink },
  body: { color: C.ink, fontFamily: FONT.body, fontSize: 16, lineHeight: 24, flexShrink: 1 }, large: { fontSize: 20, lineHeight: 30 },
});
