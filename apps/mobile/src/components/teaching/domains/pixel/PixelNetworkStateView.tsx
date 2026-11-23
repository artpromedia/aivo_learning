import * as React from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { Text } from "../../../ApprovedType";
import { useTranslations } from "@mobile/i18n";
import { C, FONT, RADIUS } from "@mobile/theme";

export interface PixelNetworkState {
  network: "simulation";
  program: { simulation: true; nodes: { id: string; kind: string }[]; links: { from: string; to: string; up: boolean }[]; action: object };
  derived: { snapshot: { result: string | null; path: string[]; packets: { index: number; text: string }[]; missing: number[]; ticks: number | null }; trace: { event: string | null; result: string | null }[] };
}
export function PixelNetworkStateView({ state, large = false }: { state: PixelNetworkState; large?: boolean }) {
  const s = useTranslations("learner.lesson.teaching.domains.pixel"), d = state.derived, current = d.snapshot, body = [styles.body, large && styles.large];
  const [showCode, setShowCode] = React.useState(false);
  return <View style={styles.wrap} testID="pixel-network-state">
    <Text style={body} testID="pixel-network-simulation">{s("networkSimulation")}</Text>
    <View testID="pixel-network-components"><Text style={body}>{s("networkComponents")}</Text>{state.program.nodes.map(n => <Text key={n.id} style={body}>{n.id}: {n.kind}</Text>)}</View>
    <View testID="pixel-network-links"><Text style={body}>{s("networkLinks")}</Text>{state.program.links.map((l, i) => <Text key={i} style={body}>{l.from} → {l.to} · {s(l.up ? "networkLive" : "networkBroken")}</Text>)}</View>
    <Pressable accessibilityRole="button" accessibilityLabel={s("program")} accessibilityState={{ expanded: showCode }} style={styles.box} testID="pixel-network-code-toggle" onPress={() => setShowCode(v => !v)}><Text style={body}>{s("program")}</Text></Pressable>
    {showCode && <Text style={body} testID="pixel-network-code">{JSON.stringify(state.program.action, null, 2)}</Text>}
    <Text style={body}>{s("networkResult")}</Text><Text style={body} testID="pixel-network-result">{current.result ?? ""}</Text>
    <View testID="pixel-network-path"><Text style={body}>{s("networkPath")}</Text><Text style={body}>{current.path.join(" → ")}</Text></View>
    <View testID="pixel-network-packets"><Text style={body}>{s("networkPackets")}</Text>{current.packets.map(p => <Text key={p.index} style={body}>{p.index}: {p.text}</Text>)}</View>
    <Text style={body}>{s("networkMissing")}</Text><Text style={body} testID="pixel-network-missing">{current.missing.join(", ")}</Text>
    <Text style={body}>{s("networkTicks")}</Text><Text style={body} testID="pixel-network-ticks">{current.ticks ?? ""}</Text>
    <View testID="pixel-network-trace"><Text style={body}>{s("networkTrace")}</Text>{d.trace.map((r, i) => <View key={i} style={styles.box}><Text style={body}>{r.event}</Text><Text style={body}>{r.result}</Text></View>)}</View>
  </View>;
}
const styles = StyleSheet.create({
  wrap: { gap: 8, minWidth: 0 }, box: { marginVertical: 4, padding: 8, borderWidth: 1, borderColor: C.border, borderRadius: RADIUS.md },
  body: { color: C.ink, fontFamily: FONT.body, fontSize: 16, lineHeight: 24, flexShrink: 1 }, large: { fontSize: 20, lineHeight: 30 },
});
