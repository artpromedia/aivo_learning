import * as React from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { Text } from "../../../ApprovedType";
import { useTranslations } from "@mobile/i18n";
import { C, FONT, RADIUS } from "@mobile/theme";

export interface PixelAccessState {
  access: "sandbox";
  program: { synthetic: true; caseId: string; action: object };
  derived: { snapshot: { result: string | null; facts: { subject: string; outcome: string }[] }; trace: { event: string | null; result: string | null }[] };
}
export function PixelAccessStateView({ state, large = false }: { state: PixelAccessState; large?: boolean }) {
  const s = useTranslations("learner.lesson.teaching.domains.pixel"), d = state.derived, body = [styles.body, large && styles.large];
  const [showCode, setShowCode] = React.useState(false);
  return <View style={styles.wrap} testID="pixel-access-state">
    <Text style={body} testID="pixel-access-sandbox">{s("accessSandbox")}</Text>
    <View testID="pixel-access-board"><Text style={body}>{s("accessScenario")} · {state.program.caseId}</Text><Text style={body}>{s("accessField")} · {s("accessGiven")}</Text>{Object.entries(state.program.action).map(([key, value]) => <Text key={key} style={body}>{key} · {JSON.stringify(value)}</Text>)}</View>
    <Pressable accessibilityRole="button" accessibilityLabel={s("program")} accessibilityState={{ expanded: showCode }} style={styles.box} testID="pixel-access-code-toggle" onPress={() => setShowCode(v => !v)}><Text style={body}>{s("program")}</Text></Pressable>
    {showCode && <Text style={body} testID="pixel-access-code">{JSON.stringify(state.program.action, null, 2)}</Text>}
    <Text style={body}>{s("accessResult")}</Text><Text style={body} testID="pixel-access-result">{d.snapshot.result ?? ""}</Text>
    <View testID="pixel-access-facts"><Text style={body}>{s("accessFacts")}</Text>{d.snapshot.facts.map((f, i) => <Text key={i} style={body}>{f.subject}: {f.outcome}</Text>)}</View>
    <View testID="pixel-access-trace"><Text style={body}>{s("accessTrace")}</Text>{d.trace.map((r, i) => <View key={i} style={styles.box}><Text style={body}>{r.event}</Text><Text style={body}>{r.result}</Text></View>)}</View>
  </View>;
}
const styles = StyleSheet.create({
  wrap: { gap: 8, minWidth: 0 }, box: { marginVertical: 4, padding: 8, borderWidth: 1, borderColor: C.border, borderRadius: RADIUS.md },
  body: { color: C.ink, fontFamily: FONT.body, fontSize: 16, lineHeight: 24, flexShrink: 1 }, large: { fontSize: 20, lineHeight: 30 },
});
