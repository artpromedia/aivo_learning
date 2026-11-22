import * as React from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { Text } from "../../../ApprovedType";
import { useTranslations } from "@mobile/i18n";
import { C, FONT, RADIUS } from "@mobile/theme";

export interface PixelEvalState {
  evaluation: "workbench";
  program: { caseId: string; dataVersion: string; modelVersion: string; train: { id: string; x: number; y: number }[]; validation: { id: string; x: number; y: number }[]; test: { id: string; x: number; y: number }[]; candidates: { id: string; kind: string; value: number }[]; pipeline: { id: string; kind: string }[] };
  derived: { snapshot: { result: string | null; facts: { subject: string; outcome: string }[]; metrics?: { split: string; count: number; correct: number; accuracy: number | null; mae: number | null; tp: number; tn: number; fp: number; fn: number }[]; predictions?: { id: string; predicted: number; observed: number }[] }; trace: { event: string | null; result: string | null }[] };
}

export function PixelEvalStateView({ state, large = false }: { state: PixelEvalState; large?: boolean }) {
  const s = useTranslations("learner.lesson.teaching.domains.pixel"), p = state.program, d = state.derived, body = [styles.body, large && styles.large];
  const xs = p.train.map(r => r.x), ys = p.train.map(r => r.y), minX = Math.min(...xs), minY = Math.min(...ys), maxX = Math.max(...xs), maxY = Math.max(...ys);
  const [showCode, setShowCode] = React.useState(false);
  return <View style={styles.wrap} testID="pixel-eval-state">
    <Text style={body} testID="pixel-eval-sandbox">{s("evalSandbox")}</Text>
    <View testID="pixel-eval-board"><Text style={body}>{s("evalVersions")} · {p.caseId}</Text><Text style={body}>{p.dataVersion} · {p.modelVersion}</Text>
      {p.train.length > 0 && p.candidates.some(c => c.kind === "mean" || c.kind === "line") && <View accessibilityRole="image" accessibilityLabel={s("evalTrain")} style={{ width: 240, height: 120 }} testID="pixel-eval-chart">{p.train.map((r, i) => <View key={r.id} testID={"pixel-eval-point-" + i} style={{ position: "absolute", left: (r.x - minX) / (maxX - minX || 1) * 232, top: (maxY - r.y) / (maxY - minY || 1) * 112, width: 8, height: 8, borderRadius: 4, backgroundColor: C.ink }} />)}</View>}
      {(["train", "validation", "test"] as const).map(split => <View key={split} testID={"pixel-eval-" + split}><Text style={body}>{s(split === "train" ? "evalTrain" : split === "validation" ? "evalValidation" : "evalTest")}</Text>{p[split].map(r => <Text key={r.id} style={body}>{r.id}: x={r.x}, y={r.y}</Text>)}</View>)}
      <Text style={body}>{s("evalCandidates")}</Text>{p.candidates.map(c => <Text key={c.id} style={body}>{c.id}: {c.kind}</Text>)}
      <Text style={body}>{s("evalPipeline")}</Text>{p.pipeline.map(c => <Text key={c.id} style={body}>{c.id}: {c.kind}</Text>)}
    </View>
    <Pressable accessibilityRole="button" accessibilityLabel={s("program")} accessibilityState={{ expanded: showCode }} style={styles.box} testID="pixel-eval-code-toggle" onPress={() => setShowCode(v => !v)}><Text style={body}>{s("program")}</Text></Pressable>
    {showCode && <Text style={body} testID="pixel-eval-code">{JSON.stringify(p, null, 2)}</Text>}
    <Text style={body}>{s("evalResult")}</Text><Text style={body} testID="pixel-eval-result">{d.snapshot.result ?? ""}</Text>
    <View testID="pixel-eval-facts"><Text style={body}>{s("evalFacts")}</Text>{d.snapshot.facts.map((f, i) => <Text key={i} style={body}>{f.subject}: {f.outcome}</Text>)}</View>
    <View testID="pixel-eval-metrics"><Text style={body}>{s("evalMetrics")}</Text>{d.snapshot.metrics?.map((m, i) => <Text key={i} style={body}>{JSON.stringify(m)}</Text>)}{d.snapshot.predictions?.map(r => <Text key={r.id} style={body}>{JSON.stringify(r)}</Text>)}</View>
    <View testID="pixel-eval-trace"><Text style={body}>{s("evalTrace")}</Text>{d.trace.map((r, i) => <View key={i} style={styles.box}><Text style={body}>{r.event}</Text><Text style={body}>{r.result}</Text></View>)}</View>
  </View>;
}
const styles = StyleSheet.create({
  wrap: { gap: 8, minWidth: 0 }, box: { marginVertical: 4, padding: 8, borderWidth: 1, borderColor: C.border, borderRadius: RADIUS.md },
  body: { color: C.ink, fontFamily: FONT.body, fontSize: 16, lineHeight: 24, flexShrink: 1 }, large: { fontSize: 20, lineHeight: 30 },
});
