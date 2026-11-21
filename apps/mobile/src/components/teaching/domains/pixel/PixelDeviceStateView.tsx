import * as React from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { Text } from "../../../ApprovedType";
import { useTranslations } from "@mobile/i18n";
import { C, FONT, RADIUS } from "@mobile/theme";
export interface PixelDeviceState {
  device: "simulated";
  program: { simulated: true; caseId: string; origin: { x: number; y: number }; frame: object; samples: object[] };
  derived: { snapshot: { result: string | null; facts: { subject: string; outcome: string }[]; ticks?: { simulated: true; time: number; sampledAt: number; raw: number; calibrated: number; age: number; state: string; requested: number; output: number; saturated: boolean; stale: boolean; x: number; y: number }[] }; trace: { event: string | null; result: string | null }[] };
}

export function PixelDeviceStateView({ state, large = false }: { state: PixelDeviceState; large?: boolean }) {
  const s = useTranslations("learner.lesson.teaching.domains.pixel"), p = state.program, d = state.derived.snapshot, ticks = d.ticks ?? [], body = [styles.body, large && styles.large];
  const [showCode, setShowCode] = React.useState(false);
  const extent = Math.max(4, Math.abs(p.origin.x), Math.abs(p.origin.y), ...ticks.flatMap(t => [Math.abs(t.x), Math.abs(t.y)])) + 2;
  return <View style={styles.wrap} testID="pixel-device-state">
    <Text style={body} testID="pixel-device-sandbox">{s("deviceSandbox")}</Text>
    <View testID="pixel-device-board"><Text style={body}>{s("deviceInputs")}</Text><Text style={body} testID="pixel-device-action">{JSON.stringify(p, null, 2)}</Text></View>
    <Pressable accessibilityRole="button" accessibilityLabel={s("program")} accessibilityState={{ expanded: showCode }} style={styles.box} testID="pixel-device-code-toggle" onPress={() => setShowCode(v => !v)}><Text style={body}>{s("program")}</Text></Pressable>
    {showCode && <Text style={body} testID="pixel-device-code">{JSON.stringify(p, null, 2)}</Text>}
    <Text style={body}>{s("deviceScene")}</Text>
    <View accessible accessibilityLabel={s("deviceScene")} style={styles.scene} testID="pixel-device-scene">
      {ticks.map((t, i) => <View key={i} testID={"pixel-device-marker-" + i} style={[styles.marker, { left: (t.x / extent + 1) * 120, top: (1 - t.y / extent) * 120 }]} />)}
    </View>
    <View testID="pixel-device-checks"><Text style={body}>{s("deviceTimeline")}</Text>{ticks.map((t, i) => <View key={i}><Text style={body}>{s("deviceTime")}: {t.time} / {t.sampledAt} · ({t.x}, {t.y}) · {t.state}</Text><Text style={body}>{s("deviceSensor")}: {t.raw} → {t.calibrated} · {t.age} · {JSON.stringify({ stale: t.stale })} · {s("deviceOutput")}: {t.requested} → {t.output} · {JSON.stringify({ saturated: t.saturated })}</Text></View>)}</View>
    <Text style={body}>{s("deviceResult")}</Text><Text style={body} testID="pixel-device-result">{d.result ?? ""}</Text>
    <View testID="pixel-device-facts"><Text style={body}>{s("deviceFacts")}</Text>{d.facts.map((f, i) => <Text key={i} style={body}>{f.subject}: {f.outcome}</Text>)}</View>
    <View testID="pixel-device-trace"><Text style={body}>{s("deviceTrace")}</Text>{state.derived.trace.map((r, i) => <View key={i} style={styles.box}><Text style={body}>{r.event}</Text><Text style={body}>{r.result}</Text></View>)}</View>
  </View>;
}
const styles = StyleSheet.create({
  wrap: { gap: 8, minWidth: 0 }, box: { marginVertical: 4, padding: 8, borderWidth: 1, borderColor: C.border, borderRadius: RADIUS.md },
  scene: { height: 250, width: 250, borderWidth: 1, borderColor: C.border }, marker: { position: "absolute", width: 8, height: 8, borderRadius: 4, backgroundColor: C.ink },
  body: { color: C.ink, fontFamily: FONT.body, fontSize: 16, lineHeight: 24, flexShrink: 1 }, large: { fontSize: 20, lineHeight: 30 },
});
