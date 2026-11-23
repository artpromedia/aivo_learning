import * as React from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { Text } from "../../../ApprovedType";
import { useTranslations } from "@mobile/i18n";
import { C, FONT, RADIUS } from "@mobile/theme";

export interface PixelQueryState {
  query: "table";
  program: { provenance: { source: string; version: number; synthetic: boolean } };
  derived: {
    code: string[];
    snapshot: { rows: { id: string; group: string; value: number | null }[]; groups: { group: string; value: number }[]; chart: { group: string; value: number }[]; issues: string[]; result: string | null };
    trace: { operation: string | null; result: string | null }[];
  };
}
export function PixelQueryStateView({ state, large = false }: { state: PixelQueryState; large?: boolean }) {
  const s = useTranslations("learner.lesson.teaching.domains.pixel"), d = state.derived, current = d.snapshot, body = [styles.body, large && styles.large];
  const [showCode, setShowCode] = React.useState(false);
  return <View style={styles.wrap} testID="pixel-query-state">
    <Text style={body}>{s("querySource")}</Text><Text style={body}>{JSON.stringify(state.program.provenance)}</Text>
    <View testID="pixel-query-table"><Text style={body}>{s("queryTable")}</Text><Text style={body}>{s("queryItem")} · {s("queryGroup")} · {s("queryValue")}</Text>{current.rows.map((r, i) => <Text key={i} style={body}>{r.id} · {r.group} · {r.value === null ? "null" : r.value}</Text>)}</View>
    <Pressable accessibilityRole="button" accessibilityLabel={s("program")} accessibilityState={{ expanded: showCode }} style={styles.box} testID="pixel-query-code-toggle" onPress={() => setShowCode(v => !v)}><Text style={body}>{s("program")}</Text></Pressable>
    {showCode && <Text style={body} testID="pixel-query-code">{d.code.join("\n")}</Text>}
    <Text style={body}>{s("queryResult")}</Text><Text style={body} testID="pixel-query-result">{current.result ?? ""}</Text>
    <View testID="pixel-query-chart"><Text style={body}>{s("queryChart")}</Text>{current.chart.map((r, i) => <View key={i}><View testID={`pixel-query-bar-${i}`} style={{ height: 12, width: Math.min(240, Math.max(0, r.value * 12)), backgroundColor: C.ink }} /><Text style={body}>{r.group}: {r.value}</Text></View>)}</View>
    <View testID="pixel-query-trace"><Text style={body}>{s("queryTrace")}</Text>{d.trace.map((r, i) => <View key={i} style={styles.box}><Text style={body}>{r.operation}</Text><Text style={body}>{r.result}</Text></View>)}</View>
  </View>;
}
const styles = StyleSheet.create({
  wrap: { gap: 8, minWidth: 0 }, box: { marginVertical: 4, padding: 8, borderWidth: 1, borderColor: C.border, borderRadius: RADIUS.md },
  body: { color: C.ink, fontFamily: FONT.body, fontSize: 16, lineHeight: 24, flexShrink: 1 }, large: { fontSize: 20, lineHeight: 30 },
});
