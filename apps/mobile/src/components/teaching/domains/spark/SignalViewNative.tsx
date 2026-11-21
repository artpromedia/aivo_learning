import * as React from "react";
import { StyleSheet, View } from "react-native";
import { Text } from "../../../ApprovedType";
import Svg, { Circle, G, Line, Polyline, Rect, Text as SvgText } from "react-native-svg";
import { useTranslations } from "@mobile/i18n";
import { C, FONT, RADIUS } from "@mobile/theme";
import { LabRecordNative, type LabState } from "./MatterViewNative";

interface SignalState extends LabState {
  derived: { display: LabState["derived"]["display"] & {
    waveforms: { label: string; points: { x: number; y: number }[] }[];
    rays: { x1: number; y1: number; x2: number; y2: number; label: string }[];
    wires: { x1: number; y1: number; x2: number; y2: number; label: string }[];
    parts: { kind: string; x: number; y: number; label: string; currentLabel: string; active: boolean }[];
  } };
}
export interface WaveState extends SignalState { wave: unknown }
export interface CircuitState extends SignalState { battery: number }
export function SignalViewNative({ state, task = false, large = false }: { state: WaveState | CircuitState; task?: boolean; large?: boolean }) {
  const t = useTranslations("learner.lesson.teaching.domains.spark"), d = state.derived.display, circuit = "battery" in state, text = [styles.text, large && styles.large];
  const record = task && circuit ? { ...state, derived: { display: { ...d, ledger: [] } } } : state;
  return <View style={styles.card} testID={circuit ? "spark-circuits" : "spark-waves"}>
    <Text style={text} accessibilityRole="header">{state.title} · {t(`${state.source}Data`)}</Text>
    {d.waveforms.length > 0 && <><Svg viewBox="0 0 320 180" width="100%" height={200} accessibilityRole="image" accessibilityLabel={t("waveform")} testID="waveform">
      <Line x1="20" y1="90" x2="300" y2="90" stroke={C.ink} />
      {d.waveforms.map((w, j) => <Polyline key={j} points={w.points.map(p => `${p.x},${p.y}`).join(" ")} fill="none" stroke={C.ink} strokeWidth="2" strokeDasharray={j ? "6 4" : undefined} accessibilityLabel={w.label} />)}
    </Svg>{d.waveforms.map((w, j) => <Text key={j} style={text}>{w.label}</Text>)}</>}
    {d.rays.length > 0 && <><Svg viewBox="0 0 320 180" width="100%" height={200} accessibilityRole="image" accessibilityLabel={t("rayDiagram")} testID="ray-diagram">
      {d.rays.map((a, j) => <Line key={j} x1={a.x1} y1={a.y1} x2={a.x2} y2={a.y2} stroke={C.ink} strokeWidth="2" accessibilityLabel={a.label} />)}
    </Svg>{d.rays.map((a, j) => <Text key={j} style={text}>{a.label}</Text>)}</>}
    {circuit && d.parts.length > 0 && <><Svg viewBox="0 0 320 200" width="100%" height={220} accessibilityRole="image" accessibilityLabel={t("circuitDiagram")} testID="circuit-diagram">
      {d.wires.map((a, j) => <Line key={j} x1={a.x1} y1={a.y1} x2={a.x2} y2={a.y2} stroke={C.ink} strokeWidth="2" accessibilityLabel={a.label} />)}
      {d.parts.map((p, j) => <G key={j} testID="circuit-part" accessibilityLabel={p.label}>
        {p.kind === "bulb" ? <Circle cx={p.x} cy={p.y} r="12" fill={C.bg} stroke={C.ink} strokeWidth={p.active && !task ? 3 : 1} /> : p.kind === "battery" ? <><Rect x={p.x - 15} y={p.y - 15} width="30" height="30" fill={C.bg} /><Line x1={p.x} y1={p.y - 15} x2={p.x} y2={p.y - 5} stroke={C.ink} /><Line x1={p.x - 15} y1={p.y - 5} x2={p.x + 15} y2={p.y - 5} stroke={C.ink} strokeWidth="2" /><Line x1={p.x - 8} y1={p.y + 5} x2={p.x + 8} y2={p.y + 5} stroke={C.ink} strokeWidth="2" /><Line x1={p.x} y1={p.y + 5} x2={p.x} y2={p.y + 15} stroke={C.ink} /></> : p.kind === "switch" ? <><Rect x={p.x - 15} y={p.y - 15} width="30" height="30" fill={C.bg} /><Line x1={p.x - 15} y1={p.y} x2={p.x + 15} y2={p.active ? p.y : p.y - 15} stroke={C.ink} strokeWidth="2" /></> : <Rect x={p.x - 12} y={p.y - 10} width="24" height="20" fill={C.bg} stroke={C.ink} />}
        {!task && <SvgText x={p.x} y={p.y + 27} textAnchor="middle" fontSize="10" fill={C.ink}>{p.currentLabel}</SvgText>}
      </G>)}
    </Svg>{d.parts.map((p, j) => <Text key={j} style={text}>{p.label}{!task && p.currentLabel ? ` · ${t("currentLabel")}: ${p.currentLabel}` : ""}</Text>)}<Text style={text}>{t("virtualCircuit")}</Text></>}
    <LabRecordNative state={record} task={task} large={large} />
  </View>;
}
const styles = StyleSheet.create({ card: { borderWidth: 1, borderColor: C.border, borderRadius: RADIUS.md, backgroundColor: C.bg, padding: 12, gap: 10 }, text: { color: C.ink, fontFamily: FONT.body, fontSize: 16, lineHeight: 24, flexShrink: 1 }, large: { fontSize: 20, lineHeight: 30 } });
