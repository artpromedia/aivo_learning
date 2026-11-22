import * as React from "react";
import { StyleSheet, View } from "react-native";
import { Text } from "../../../ApprovedType";
import { useTranslations } from "@mobile/i18n";
import { C, FONT, RADIUS } from "@mobile/theme";

export interface PixelModuleState {
  module: "contract";
  derived: {
    program: string[]; interfaces: string[]; bindings: string[]; stack: string[]; returnLabel: string;
    snapshot: { variables: Record<string, number | null>; object: Record<string, number>; console: number[]; error: string | null; note: string };
    trace: { note: string; variables: Record<string, number | null>; object: Record<string, number> }[];
  };
}
export function PixelModuleStateView({ state, large = false }: { state: PixelModuleState; large?: boolean }) {
  const s = useTranslations("learner.lesson.teaching.domains.pixel"), d = state.derived, body = [styles.body, large && styles.large];
  return <View style={styles.wrap} testID="pixel-module-state">
    <Text style={body}>{s("program")}</Text><Text style={body}>{d.program.join("\n")}</Text>
    <View testID="pixel-module-interfaces"><Text style={body}>{s("interfaces")}</Text>{d.interfaces.map((row, i) => <Text key={i} style={body}>{row}</Text>)}</View>
    <Text style={body}>{s("memory")}</Text><Text style={body} testID="pixel-module-caller">{JSON.stringify(d.snapshot.variables)}</Text>
    <Text style={body}>{s("objectState")}</Text><Text style={body} testID="pixel-module-object">{JSON.stringify(d.snapshot.object)}</Text>
    <View testID="pixel-module-stack"><Text style={body}>{s("callStack")}</Text>{d.stack.map((row, i) => <Text key={i} style={body}>{row}</Text>)}</View>
    <View testID="pixel-module-bindings"><Text style={body}>{s("calls")}</Text>{d.bindings.map((row, i) => <Text key={i} style={body}>{row}</Text>)}</View>
    <Text style={body}>{s("console")}</Text><Text style={body} testID="pixel-module-console">{d.snapshot.console.join(", ")}</Text>
    <Text style={body}>{s("returns")}</Text><Text style={body} testID="pixel-module-return">{d.returnLabel}</Text>
    <Text style={body} testID="pixel-module-error">{d.snapshot.error ?? ""}</Text><Text style={body}>{d.snapshot.note}</Text>
    <View testID="pixel-module-trace"><Text style={body}>{s("trace")}</Text>{d.trace.map((row, i) => <View key={i} style={styles.box}><Text style={body}>{row.note}</Text><Text style={body}>{JSON.stringify(row.variables)} · {JSON.stringify(row.object)}</Text></View>)}</View>
  </View>;
}
const styles = StyleSheet.create({
  wrap: { gap: 8, minWidth: 0 }, box: { marginVertical: 4, padding: 8, borderWidth: 1, borderColor: C.border, borderRadius: RADIUS.md },
  body: { color: C.ink, fontFamily: FONT.body, fontSize: 16, lineHeight: 24, flexShrink: 1 }, large: { fontSize: 20, lineHeight: 30 },
});
