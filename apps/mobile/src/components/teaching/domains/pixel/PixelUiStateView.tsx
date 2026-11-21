import * as React from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { Text } from "../../../ApprovedType";
import { useTranslations } from "@mobile/i18n";
import { C, FONT, RADIUS } from "@mobile/theme";

export interface PixelUiState {
  ui: "events";
  derived: {
    program: string[]; controls: { name: string; label: string; focus: number; keyboard: boolean; handler: number }[];
    snapshot: { count: number; mode: string; status: string; preview: string; event: string | null; handler: number | null; note: string; checks: string[] | null; focusPath: string[] };
    trace: { note: string; preview: string; count: number; status: string }[];
  };
}
export function PixelUiStateView({ state, large = false }: { state: PixelUiState; large?: boolean }) {
  const s = useTranslations("learner.lesson.teaching.domains.pixel"), d = state.derived, current = d.snapshot, body = [styles.body, large && styles.large];
  const [showCode, setShowCode] = React.useState(false);
  return <View style={styles.wrap} testID="pixel-ui-state">
    <View testID="pixel-ui-controls"><Text style={body}>{s("controls")}</Text>{d.controls.map((row, i) => <Text key={i} style={body}>{row.name}</Text>)}</View>
    <Pressable accessibilityRole="button" accessibilityLabel={s("program")} accessibilityState={{ expanded: showCode }} style={styles.box} testID="pixel-ui-code-toggle" onPress={() => setShowCode(v => !v)}><Text style={body}>{s("program")}</Text></Pressable>
    {showCode && <View testID="pixel-ui-code"><Text style={body}>{d.program.join("\n")}</Text>{d.controls.map((row, i) => <Text key={i} style={body}>{JSON.stringify(row)}</Text>)}<Text style={body}>{s("memory")}</Text><Text style={body} testID="pixel-ui-memory">{JSON.stringify({ count: current.count, mode: current.mode, status: current.status })}</Text></View>}
    <Text style={body}>{s("uiPreview")}</Text><View style={styles.box}><Text style={body} testID="pixel-ui-preview">{current.preview}</Text></View>
    <Text style={body} testID="pixel-ui-event">{current.event ?? ""}</Text><Text style={body}>{current.note}</Text>
    <View testID="pixel-ui-checks"><Text style={body}>{s("accessChecks")}</Text>{current.checks?.map((row, i) => <Text style={body} key={i}>{row}</Text>)}<Text style={body} testID="pixel-ui-focus">{current.focusPath.join(" → ")}</Text></View>
    <View testID="pixel-ui-trace"><Text style={body}>{s("eventTrace")}</Text>{d.trace.map((row, i) => <View key={i} style={styles.box}><Text style={body}>{row.note}</Text><Text style={body}>{JSON.stringify({ count: row.count, request: row.status, feedback: row.preview })}</Text></View>)}</View>
  </View>;
}
const styles = StyleSheet.create({
  wrap: { gap: 8, minWidth: 0 }, box: { marginVertical: 4, padding: 8, borderWidth: 1, borderColor: C.border, borderRadius: RADIUS.md },
  body: { color: C.ink, fontFamily: FONT.body, fontSize: 16, lineHeight: 24, flexShrink: 1 }, large: { fontSize: 20, lineHeight: 30 },
});
