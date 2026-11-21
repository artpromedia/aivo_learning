import * as React from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { Text } from "../../../ApprovedType";
import { useTranslations } from "@mobile/i18n";
import { C, FONT, RADIUS } from "@mobile/theme";

export interface PixelTraceState {
  language: "tiny";
  derived: {
    lines: { line: string; notation: string; current: boolean }[];
    inputs: string[];
    variables: { name: string; value: string }[];
    console: string[];
    currentLine: string | null;
    trace: { line: string; notation: string; variables: { name: string; value: string }[]; console: string[] }[];
  };
}
export function PixelTraceStateView({ state, large = false }: { state: PixelTraceState; large?: boolean }) {
  const s = useTranslations("learner.lesson.teaching.domains.pixel"), body = [styles.body, large && styles.large];
  const [selected, setSelected] = React.useState<number | null>(null);
  React.useEffect(() => setSelected(null), [state]);
  const index = Math.min(selected ?? state.derived.trace.length - 1, state.derived.trace.length - 1), row = state.derived.trace[index];
  const variables = row?.variables ?? [], output = row?.console ?? [];
  const button = (label: string, move: number, disabled: boolean, testID: string) => <Pressable accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ disabled }} disabled={disabled} onPress={() => setSelected(move)} testID={testID} style={[styles.button, disabled && styles.disabled]}><Text style={body}>{label}</Text></Pressable>;
  return <View style={styles.wrap} testID="pixel-text-state">
    <Text style={body}>{s("inputConsole")}</Text><Text style={body}>{state.derived.inputs.join("\n")}</Text>
    <Text style={body}>{s("program")}</Text>{state.derived.lines.map(l => <View key={l.line} style={[styles.line, l.line === row?.line && styles.current]}><Text style={body}>{l.line} {l.line === row?.line ? "→ " : ""}{l.notation}</Text></View>)}
    <Text style={body}>{s("debugger")}</Text><Text style={body} testID="pixel-line-current">{row ? s("currentLine", { line: row.line }) : "·"}</Text>
    <View style={styles.buttons}>{button(s("previousInstruction"), index - 1, index < 0, "pixel-instruction-back")}{button(s("nextInstruction"), index + 1, index >= state.derived.trace.length - 1, "pixel-instruction-next")}</View>
    <Text style={body}>{s("memory")}</Text><View testID="pixel-text-memory">{variables.map(v => <Text key={v.name} style={body}>{v.name} = {v.value}</Text>)}</View>
    <Text style={body}>{s("console")}</Text><Text style={body} testID="pixel-text-console">{output.join("\n")}</Text>
    <View style={styles.wrap} testID="pixel-text-trace"><Text style={body}>{s("trace")}</Text>{state.derived.trace.map((r, i) => <Text style={body} key={i}>{r.line} {r.notation} · {r.variables.map(v => `${v.name} = ${v.value}`).join(" · ")} · {r.console.join(" · ")}</Text>)}</View>
  </View>;
}
const styles = StyleSheet.create({
  wrap: { gap: 8, minWidth: 0 }, buttons: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  line: { padding: 8, borderWidth: 2, borderColor: C.bg, borderRadius: RADIUS.md }, current: { borderColor: C.ink },
  body: { color: C.ink, fontFamily: FONT.body, fontSize: 16, lineHeight: 24, flexShrink: 1 }, large: { fontSize: 20, lineHeight: 30 },
  button: { padding: 12, minHeight: 44, borderRadius: RADIUS.md, backgroundColor: C.bg, borderWidth: 1, borderColor: C.border }, disabled: { opacity: 0.45 },
});
