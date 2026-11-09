import * as React from "react";
import { StyleSheet, Text, View } from "react-native";
import Svg, { Circle, Ellipse, Line, Path, Rect, Text as SvgText } from "react-native-svg";
import { useTranslations } from "@mobile/i18n";
import { C, FONT, RADIUS } from "@mobile/theme";

export interface CompositionState {
  title: string; shapes: { label: string; shape: "rectangle" | "ellipse"; x: number; y: number; w: number; h: number; value: number; layer: number }[];
  derived: { front: string[]; overlaps: string[]; leftWeight: number; rightWeight: number; balance: string; focal: string; positive: number; negative: number; symmetry: boolean };
}
export interface ColorState { title: string; wheel: string[]; first: string; second: string; baseValue: number; addition: string; light: string; steps: number; derived: { mixture: string; complement: string; temperature: string; values: number[]; contrast: number; shadow: string; adjustment: string } }
export type MuseState = CompositionState | ColorState;
interface Task { id: string; prompt: string; state: MuseState; ask: string; choices: { label: string; feedback?: string }[]; correct: number; hints: string[]; right: string }
interface Beat { id: string; state: MuseState; caption: string; why?: string }
export interface DisplayModel {
  kind: string; construct: string; beats: Beat[]; guided: Task;
  misconception: { prompt: string; state: MuseState; claimHolds: boolean; feedbackYes: string; feedbackNo: string; reteach: Beat[]; fresh: Task };
  create: { prompt: string; options: { id: string; label: string; state: MuseState }[]; reflectionStems: string[] };
  themes?: { variant: string; label: string; nouns: Record<string, string> }[];
}
export function MuseStateView({ state, task = false, large }: { state: MuseState; task?: boolean; large: boolean }) {
  const s = useTranslations("learner.lesson.teaching.domains.muse"), body = [styles.body, large && styles.large];
  return <View style={styles.wrap} testID={"shapes" in state ? "muse-canvas" : "muse-swatches"}>
    <Text style={body} accessibilityRole="header">{state.title}</Text>
    {"shapes" in state ? <>
      <View accessible accessibilityRole="image" accessibilityLabel={s("canvasLabel")}>
        <Svg viewBox="0 0 100 100" width="100%" height={260}>
          <Rect width={100} height={100} fill={C.bg} />
          {Array.from({ length: 11 }, (_, i) => <React.Fragment key={i}><Line x1={i * 10} y1={0} x2={i * 10} y2={100} stroke={C.border} strokeWidth={.4} /><Line x1={0} y1={i * 10} x2={100} y2={i * 10} stroke={C.border} strokeWidth={.4} /></React.Fragment>)}
          {[...state.shapes].sort((a, b) => a.layer - b.layer).map((p, i) => {
            const fill = `hsl(0, 0%, ${p.value / 9 * 86}%)`;
            return <React.Fragment key={p.label}>{p.shape === "ellipse" ? <Ellipse cx={(p.x + p.w / 2) * 10} cy={(p.y + p.h / 2) * 10} rx={p.w * 5} ry={p.h * 5} fill={fill} stroke={C.ink} strokeWidth={.6} /> : <Rect x={p.x * 10} y={p.y * 10} width={p.w * 10} height={p.h * 10} fill={fill} stroke={C.ink} strokeWidth={.6} />}<SvgText x={(p.x + p.w / 2) * 10} y={(p.y + p.h / 2) * 10} textAnchor="middle" fill={p.value < 5 ? C.bg : C.ink} fontSize={6}>{i + 1}</SvgText></React.Fragment>;
          })}
        </Svg>
      </View>
      {[...state.shapes].sort((a, b) => a.layer - b.layer).map(p => <Text key={p.label} style={body}>{s("piece", { label: p.label, x: p.x, y: p.y, w: p.w, h: p.h, value: p.value, layer: p.layer })}</Text>)}
      {!task && <Text style={body} testID="muse-facts">{s("compositionFacts", { balance: state.derived.balance, focal: state.derived.focal, positive: state.derived.positive, negative: state.derived.negative })}</Text>}
    </> : <>
      <View accessible accessibilityRole="image" accessibilityLabel={state.wheel.join(", ")}><Svg viewBox="0 0 280 280" width="100%" height={280}>
        {state.wheel.map((label, i) => { const angle = i * Math.PI / 6 - Math.PI / 2, x = 140 + Math.cos(angle) * 88, y = 140 + Math.sin(angle) * 88; return <React.Fragment key={label}><Circle cx={x} cy={y} r={15} fill={`hsl(${[0, 15, 30, 45, 60, 90, 120, 165, 240, 260, 280, 320][i]}, 70%, 45%)`} stroke={C.ink} /><SvgText x={x} y={y + 4} textAnchor="middle" fontSize={12} fill={i >= 2 && i <= 7 ? C.ink : C.bg}>{i + 1}</SvgText></React.Fragment>; })}
      </Svg></View>
      {state.wheel.map((label, i) => <Text key={label} style={body}>{i + 1}{". "}{label}</Text>)}
      <View style={styles.row}>{[state.first, state.second].map((h, i) => <View key={i}><Svg width={80} height={40} viewBox="0 0 80 40" aria-hidden><Rect width={80} height={40} fill={h === "Blue" ? C.blue : h === "Yellow" ? C.amber : C.badge} /></Svg><Text style={[body, styles.swatch]}>{h}</Text></View>)}</View>
      <Text style={body}>{s("colorInputs", { value: state.baseValue, addition: state.addition, light: state.light })}</Text>
      <View accessible accessibilityRole="image" accessibilityLabel={s("colorInputs", { value: state.baseValue, addition: state.addition, light: state.light })}><Svg viewBox="0 0 240 80" width="100%" height={100}>
        <Path d={state.light === "left" ? "M20 15 L85 40 M70 27 L85 40 L66 42" : "M220 15 L155 40 M170 27 L155 40 L174 42"} stroke={C.ink} strokeWidth={3} fill="none" />
        {!task && <Ellipse cx={state.derived.shadow === "Right side" ? 165 : 75} cy={67} rx={45} ry={9} fill={C.muted} />}
        <Rect x={100} y={25} width={40} height={40} rx={8} fill={C.border} stroke={C.ink} />
      </Svg></View>
      {!task && <><View style={styles.row}>{state.derived.values.map((v, i) => <View key={i}><Svg width={56} height={32} viewBox="0 0 56 32" aria-hidden><Rect width={56} height={32} fill={`hsl(0, 0%, ${v * 10}%)`} stroke={C.ink} /></Svg><Text style={[body, styles.swatch]}>{v}</Text></View>)}</View><Text style={body} testID="muse-facts">{s("colorFacts", { mixture: state.derived.mixture, complement: state.derived.complement, shadow: state.derived.shadow })}</Text></>}
    </>}
  </View>;
}
const styles = StyleSheet.create({
  wrap: { gap: 8, borderWidth: 2, borderColor: C.border, borderRadius: RADIUS.md, padding: 12 },
  row: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  body: { color: C.ink, fontFamily: FONT.body, fontSize: 16, lineHeight: 24 },
  large: { fontSize: 20, lineHeight: 30 }, swatch: { padding: 12, borderWidth: 1, borderColor: C.border },
});
