import * as React from "react";
import { StyleSheet, View } from "react-native";
import { Text } from "../../../ApprovedType";
import Svg, { Circle, G, Line, Rect, Text as SvgText } from "react-native-svg";
import { useTranslations } from "@mobile/i18n";
import { C, FONT, RADIUS } from "@mobile/theme";
import { LabRecordNative, type LabState } from "./MatterViewNative";

type Display = LabState["derived"]["display"] & {
  nodes: { id: string; label: string; x: number; y: number; secret: boolean }[];
  links: { from: string; to: string; label: string }[];
  grid: { rowLabels: string[]; colLabels: string[]; cells: string[][]; secret: boolean } | null;
  layers: { label: string; y: number; height: number }[];
  bodies: { label: string; x: number; y: number; radius: number }[];
  bars: { label: string; phase: string; x: number; y: number; width: number; height: number; value: number }[];
  graph: { xLabel: string; yLabel: string; points: { x: number; y: number; label: string }[] } | null;
  arrows: { label: string; x1: number; y1: number; x2: number; y2: number }[];
};
/** Life and Earth/space state (S09–S14): every fact comes from the engine; the renderer never solves. */
export interface FieldState extends LabState { record: string; derived: { answer: string; display: Display } }

const HIDDEN = "?";
export function FieldViewNative({ state, task = false, large = false }: { state: FieldState; task?: boolean; large?: boolean }) {
  const t = useTranslations("learner.lesson.teaching.domains.spark"), d = state.derived.display, text = [styles.text, large && styles.large];
  const label = (n: Display["nodes"][number]) => task && n.secret ? HIDDEN : n.label;
  const bars = task ? d.bars.filter(b => b.phase !== "after") : d.bars;
  return <View style={styles.card} testID="spark-field">
    <Text style={text} accessibilityRole="header">{state.title} · {t(`${state.source}Data`)}</Text>
    {d.nodes.length > 0 && d.layers.length === 0 && <><Svg viewBox="0 0 320 180" width="100%" height={200} accessibilityRole="image" accessibilityLabel={t("pathwayDiagram")} testID="field-pathway">
      {d.links.map((l, j) => { const a = d.nodes.find(n => n.id === l.from), b = d.nodes.find(n => n.id === l.to); return a && b ? <Line key={j} x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke={C.ink} strokeWidth="2" /> : null; })}
      {d.nodes.map(n => <G key={n.id} testID="field-node"><Circle cx={n.x} cy={n.y} r="7" fill={C.bg} stroke={C.ink} strokeWidth="2" /><SvgText x={n.x} y={n.y + 22} textAnchor="middle" fontSize="10" fill={C.ink}>{label(n)}</SvgText></G>)}
    </Svg>{d.nodes.map((n, j) => <Text key={n.id} style={text} accessibilityLabel={task && n.secret ? t("hiddenUntilChoice") : undefined}>{j + 1}. {label(n)}</Text>)}</>}
    {d.grid && <View testID="field-grid" style={styles.stack}><Text style={text} accessibilityRole="header">{t(d.grid.secret ? "alleleSquare" : "traitTable")}</Text>
      <View style={styles.row}><Text style={[text, styles.cell]} />{d.grid.colLabels.map((c, j) => <Text key={j} style={[text, styles.cell]}>{c}</Text>)}</View>
      {d.grid.rowLabels.map((r, i) => <View key={i} style={styles.row}><Text style={[text, styles.cell]}>{r}</Text>{d.grid!.cells[i]!.map((c, j) => <Text key={j} style={[text, styles.cell]} accessibilityLabel={task && d.grid!.secret ? t("hiddenUntilChoice") : undefined}>{task && d.grid!.secret ? HIDDEN : c}</Text>)}</View>)}
    </View>}
    {d.layers.length > 0 && <Svg viewBox="0 0 320 160" width="100%" height={180} accessibilityRole="image" accessibilityLabel={t("layerDiagram")} testID="field-layers">
      {d.layers.map((l, j) => <G key={j}><Rect x="20" y={l.y} width="280" height={l.height} fill="none" stroke={C.ink} strokeDasharray={j % 2 ? "4 3" : undefined} /><SvgText x="30" y={l.y + l.height / 2 + 4} fontSize="11" fill={C.ink}>{l.label}</SvgText></G>)}
      {d.nodes.map(n => <G key={n.id}><Line x1={n.x} y1="150" x2={n.x} y2={n.y} stroke={C.ink} strokeWidth="4" /><SvgText x={n.x + 8} y={n.y + 12} fontSize="11" fill={C.ink}>{n.label}</SvgText></G>)}
    </Svg>}
    {d.bodies.length > 0 && <><Svg viewBox="0 0 320 180" width="100%" height={200} accessibilityRole="image" accessibilityLabel={t("skyDiagram")} testID="field-sky">
      {d.bodies.map((b, j) => <G key={j}><Circle cx={b.x} cy={b.y} r={b.radius} fill={j === 0 ? C.ink : C.bg} stroke={C.ink} /><SvgText x={b.x} y={b.y - b.radius - 4} textAnchor="middle" fontSize="10" fill={C.ink}>{b.label}</SvgText></G>)}
    </Svg><Text style={text}>{t("notToScale")}</Text></>}
    {bars.length > 0 && <Svg viewBox="0 0 320 160" width="100%" height={180} accessibilityRole="image" accessibilityLabel={t("barChart")} testID="field-bars">
      {bars.map((b, j) => <G key={j}><Rect x={b.x} y={b.y} width={b.width} height={b.height} fill="none" stroke={C.ink} strokeWidth="2" strokeDasharray={b.phase === "after" ? "5 3" : undefined} /><SvgText x={b.x + b.width / 2} y={155} textAnchor="middle" fontSize="9" fill={C.ink}>{`${b.label}: ${b.value}`}</SvgText></G>)}
    </Svg>}
    {d.graph && <Svg viewBox="0 0 320 160" width="100%" height={180} accessibilityRole="image" accessibilityLabel={t("dataGraph")} testID="field-graph">
      <Line x1="20" y1="150" x2="310" y2="150" stroke={C.ink} /><Line x1="20" y1="10" x2="20" y2="150" stroke={C.ink} />
      {d.graph.points.map((p, j) => <G key={j}><Circle cx={p.x} cy={p.y} r="4" fill={C.ink} /><SvgText x={p.x} y={p.y - 8} textAnchor="middle" fontSize="9" fill={C.ink}>{p.label}</SvgText></G>)}
    </Svg>}
    {d.arrows.length > 0 && <><Svg viewBox="0 0 320 180" width="100%" height={200} accessibilityRole="image" accessibilityLabel={t("motionArrows")} testID="field-arrows">
      {d.arrows.map((a, j) => <Line key={j} x1={a.x1} y1={a.y1} x2={a.x2} y2={a.y2} stroke={C.ink} strokeWidth="3" />)}
    </Svg>{d.arrows.map((a, j) => <Text key={j} style={text}>{a.label}</Text>)}</>}
    <LabRecordNative state={state} task={task} large={large} />
  </View>;
}
const styles = StyleSheet.create({ card: { borderWidth: 1, borderColor: C.border, borderRadius: RADIUS.md, backgroundColor: C.bg, padding: 12, gap: 10 }, stack: { gap: 6 }, row: { flexDirection: "row" }, cell: { flex: 1, borderWidth: 1, borderColor: C.border, padding: 6 }, text: { color: C.ink, fontFamily: FONT.body, fontSize: 16, lineHeight: 24, flexShrink: 1 }, large: { fontSize: 20, lineHeight: 30 } });
