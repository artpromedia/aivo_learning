import * as React from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { Text } from "../../../ApprovedType";
import { useTranslations } from "@mobile/i18n";
import { C, FONT, RADIUS } from "@mobile/theme";

export interface PixelChangeState {
  change: "project";
  program: { synthetic: true; caseId: string; baseVersion?: string; artifact: object; requirements: { id: string; criteria: { id: string; input: number; expected: number }[] }[]; commits: object[]; tests: string[]; dependencies: object[]; tasks: object[]; action: object };
  derived: { snapshot: {
    result: string | null; facts: { subject: string; outcome: string }[];
    artifact?: object | null;
    history?: { commit: string; author: string; reason: string; requirements: string[]; changes: { field: string; before: unknown; after: unknown }[]; substantive: boolean }[];
    blame?: { field: string; commit: string }[];
    checks?: { criterion: string; requirement: string; input: number; expected: number; actual: number | null; matches: boolean; selected: boolean }[];
    findings?: { kind: string; subject: string }[]; conflicts?: string[]; tasks?: object[]; delivery?: object | null;
  }; trace: { event: string | null; result: string | null }[] };
}

export function PixelChangeStateView({ state, large = false }: { state: PixelChangeState; large?: boolean }) {
  const s = useTranslations("learner.lesson.teaching.domains.pixel"), p = state.program, d = state.derived.snapshot, body = [styles.body, large && styles.large];
  const [showCode, setShowCode] = React.useState(false);
  return <View style={styles.wrap} testID="pixel-change-state">
    <Text style={body} testID="pixel-change-sandbox">{s("changeSandbox")}</Text>
    <View testID="pixel-change-board"><Text style={body}>{s("changeArtifact")} · {p.caseId} · {p.baseVersion}</Text><Text style={body}>{JSON.stringify(p.artifact)}</Text>
      <Text style={body}>{s("changeRequirements")}</Text>{p.requirements.map(r => <View key={r.id}><Text style={body}>{r.id}</Text>{r.criteria.map(c => <Text style={body} key={c.id}>{c.id}({c.input}) → {c.expected}</Text>)}</View>)}
      <Text style={body}>{s("testCases")}</Text><Text style={body}>{p.tests.join(", ")}</Text>
      <Text style={body}>{s("changeBuild")}</Text>{p.dependencies.map((v, i) => <Text style={body} key={i}>{JSON.stringify(v)}</Text>)}
      <Text style={body}>{s("changeTasks")}</Text>{p.tasks.map((v, i) => <Text style={body} key={i}>{JSON.stringify(v)}</Text>)}
      <Text style={body}>{s("changeHistory")}</Text>{p.commits.map((v, i) => <Text style={body} key={i}>{JSON.stringify(v)}</Text>)}
      <Text style={body}>{s("program")}</Text><Text style={body} testID="pixel-change-action">{JSON.stringify(p.action, null, 2)}</Text>
    </View>
    <Pressable accessibilityRole="button" accessibilityLabel={s("program")} accessibilityState={{ expanded: showCode }} style={styles.box} testID="pixel-change-code-toggle" onPress={() => setShowCode(v => !v)}><Text style={body}>{s("program")}</Text></Pressable>
    {showCode && <Text style={body} testID="pixel-change-code">{JSON.stringify(p, null, 2)}</Text>}
    <Text style={body}>{s("changeResult")}</Text><Text style={body} testID="pixel-change-result">{d.result ?? ""}</Text>
    <View testID="pixel-change-history"><Text style={body}>{s("changeHistory")}</Text>{d.history?.map(c => <View key={c.commit}><Text style={body}>{c.commit} · {c.author} · {c.reason} · {c.requirements.join(", ")}</Text>{c.changes.map(v => <Text key={v.field} style={body}>{v.field}: {JSON.stringify(v.before)} → {JSON.stringify(v.after)}</Text>)}</View>)}</View>
    <View testID="pixel-change-blame"><Text style={body}>{s("changeBlame")}</Text>{d.blame?.map(b => <Text key={b.field} style={body}>{b.field}: {b.commit}</Text>)}</View>
    <View testID="pixel-change-checks"><Text style={body}>{s("changeChecks")}</Text>{d.checks?.map(c => <View key={c.criterion}><Text style={body}>{c.requirement} · {c.criterion}({c.input})</Text><Text style={body}>{s("expected")}: {c.expected} · {s("actual")}: {c.actual ?? ""}</Text></View>)}</View>
    <View testID="pixel-change-findings"><Text style={body}>{s("changeFindings")}</Text>{d.findings?.map((f, i) => <Text key={i} style={body}>{f.kind}: {f.subject}</Text>)}</View>
    <View testID="pixel-change-conflicts"><Text style={body}>{s("changeConflicts")}</Text>{d.conflicts?.map(f => <Text key={f} style={body}>{f}</Text>)}</View>
    <View testID="pixel-change-tasks"><Text style={body}>{s("changeTasks")}</Text>{d.tasks?.map((v, i) => <Text key={i} style={body}>{JSON.stringify(v)}</Text>)}</View>
    <View testID="pixel-change-delivery"><Text style={body}>{s("changeDelivery")}</Text>{d.delivery && <Text style={body}>{JSON.stringify(d.delivery)}</Text>}</View>
    <View testID="pixel-change-facts"><Text style={body}>{s("changeFacts")}</Text>{d.facts.map((f, i) => <Text key={i} style={body}>{f.subject}: {f.outcome}</Text>)}</View>
    <View testID="pixel-change-trace"><Text style={body}>{s("changeTrace")}</Text>{state.derived.trace.map((r, i) => <View key={i} style={styles.box}><Text style={body}>{r.event}</Text><Text style={body}>{r.result}</Text></View>)}</View>
  </View>;
}
const styles = StyleSheet.create({
  wrap: { gap: 8, minWidth: 0 }, box: { marginVertical: 4, padding: 8, borderWidth: 1, borderColor: C.border, borderRadius: RADIUS.md },
  body: { color: C.ink, fontFamily: FONT.body, fontSize: 16, lineHeight: 24, flexShrink: 1 }, large: { fontSize: 20, lineHeight: 30 },
});
