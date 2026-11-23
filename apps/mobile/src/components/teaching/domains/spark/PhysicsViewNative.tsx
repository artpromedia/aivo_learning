import * as React from "react";
import { StyleSheet, View } from "react-native";
import { Text } from "../../../ApprovedType";
import Svg, { Circle, G, Line, Path, Polygon, Rect, Text as SvgText } from "react-native-svg";
import { useTranslations } from "@mobile/i18n";
import { C, FONT, RADIUS } from "@mobile/theme";
import { LabRecordNative, type LabState } from "./MatterViewNative";

interface PhysicsState extends LabState {
  derived: { display: LabState["derived"]["display"] & {
    arrows: { label: string; x1: number; y1: number; x2: number; y2: number; head: string }[];
    graph: { xLabel: string; yLabel: string; points: { x: number; y: number; label: string }[] } | null;
    bars: { label: string; phase: "before" | "after" | "surroundings"; x: number; y: number; width: number; height: number; value: number }[];
  } };
}
export interface ForceState extends PhysicsState { forces: unknown[] }
export interface EnergyState extends PhysicsState { storesBefore: Record<string, number> }
export function PhysicsViewNative({ state, task = false, large = false }: { state: ForceState | EnergyState; task?: boolean; large?: boolean }) {
  const t = useTranslations("learner.lesson.teaching.domains.spark"), d = state.derived.display, text = [styles.text, large && styles.large], energy = "storesBefore" in state;
  const phases = { before: "beforeEnergy", after: "afterEnergy", surroundings: "surroundingsEnergy" } as const;
  return <View style={styles.card} testID={energy ? "spark-energy" : "spark-forces"}>
    <Text accessibilityRole="header" style={text}>{state.title} · {t(`${state.source}Data`)}</Text>
    {state.view === "free_body" && <Svg viewBox="0 0 320 190" width="100%" height={210} accessibilityRole="image" accessibilityLabel={t("forceDiagram")}>
      <Rect x="125" y="75" width="30" height="30" fill="none" stroke={C.ink} />
      {d.arrows.map((a, j) => <G key={j} testID="force-arrow" accessibilityLabel={a.label}><Line x1={a.x1} y1={a.y1} x2={a.x2} y2={a.y2} stroke={C.ink} strokeWidth="2" /><Polygon points={a.head} fill={C.ink} /></G>)}
    </Svg>}
    {d.graph && <><Svg viewBox="0 0 320 190" width="100%" height={210} accessibilityRole="image" accessibilityLabel={t("distanceGraph")} testID="motion-graph">
      <Path d="M35 20 V150 H260" fill="none" stroke={C.ink} />
      {d.graph.points.slice(1).map((p, j) => <Line key={j} x1={d.graph!.points[j]!.x} y1={d.graph!.points[j]!.y} x2={p.x} y2={p.y} stroke={C.ink} strokeWidth="2" />)}
      {d.graph.points.map((p, j) => <Circle key={j} cx={p.x} cy={p.y} r="4" fill={C.ink} accessibilityLabel={p.label} />)}
      <SvgText x="35" y="180" fill={C.ink} fontSize="11">{d.graph.xLabel}</SvgText><SvgText x="35" y="15" fill={C.ink} fontSize="11">{d.graph.yLabel}</SvgText>
    </Svg>{d.graph.points.map((p, j) => <Text key={j} style={text}>{p.label}</Text>)}</>}
    {d.bars.length > 0 && <><Svg viewBox="0 0 320 185" width="100%" height={210} accessibilityRole="image" accessibilityLabel={t("energyBars")} testID="energy-bars">
      {d.bars.map((b, j) => <Rect key={j} testID="energy-bar" x={b.x} y={b.y} width={b.width} height={b.height} fill={C.ink} stroke={C.bg} accessibilityLabel={`${t(phases[b.phase])}: ${b.label}`} />)}
    </Svg>{d.bars.map((b, j) => <Text key={j} style={text}>{t(phases[b.phase])}: {b.label}</Text>)}</>}
    <LabRecordNative state={state} task={task} large={large} />
  </View>;
}
const styles = StyleSheet.create({ card: { borderWidth: 1, borderColor: C.border, borderRadius: RADIUS.md, backgroundColor: C.bg, padding: 12, gap: 10 }, text: { color: C.ink, fontFamily: FONT.body, fontSize: 16, lineHeight: 24, flexShrink: 1 }, large: { fontSize: 20, lineHeight: 30 } });
