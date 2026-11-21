import * as React from "react";
import { MuseWorkshopView, type WorkshopState } from "./MuseWorkshopView";
import { StyleSheet, View } from "react-native";
import { Text } from "../../../ApprovedType";
import Svg, { Circle, Ellipse, Line, Path, Rect, Text as SvgText } from "react-native-svg";
import { useTranslations } from "@mobile/i18n";
import { C, FONT, RADIUS } from "@mobile/theme";

export interface CompositionState {
  title: string; shapes: { label: string; shape: "rectangle" | "ellipse"; x: number; y: number; w: number; h: number; value: number; layer: number }[]; plans?: { label: string; subject: string; setting: string; placement: string }[];
  derived: { front: string[]; overlaps: string[]; leftWeight: number; rightWeight: number; balance: string; focal: string; positive: number; negative: number; symmetry: boolean };
}
export interface ColorState { title: string; wheel: string[]; samples?: number[]; assignments?: { part: string; hue: string }[]; palette?: string[]; comparison?: { first: string; second: string; backgroundA: string; backgroundB: string }; first: string; second: string; baseValue: number; addition: string; light: string; steps: number; derived: { mixture: string; complement: string; temperature: string; values: number[]; contrast: number; shadow: string; adjustment: string } }
export type MuseState = CompositionState | ColorState | WorkshopState;
interface Task { stage?: "guided"; purpose?: "practice"; id: string; prompt: string; state: MuseState; ask: string; choices: { label: string; feedback?: string }[]; correct: number; hints: string[]; right: string }
interface Beat { id: string; state: MuseState; caption: string; why?: string }
export interface DisplayModel {
  kind: string; focus?: string; construct: string; beats: Beat[]; guided: Task;
  misconception: { prompt: string; state: MuseState; claimHolds: boolean; feedbackYes: string; feedbackNo: string; reteach: Beat[]; fresh: Task };
  create: { prompt: string; options: { id: string; label: string; state: MuseState }[]; reflectionStems: string[] };
  themes?: { variant: string; label: string; nouns: Record<string, string> }[];
}
export function MuseStateView({ state, focus, task = false, large }: { state: MuseState; focus?: string; task?: boolean; large: boolean }) {
  const s = useTranslations("learner.lesson.teaching.domains.muse"), body = [styles.body, large && styles.large];
  const paint = (h: string, value = 4.5) => `hsl(${[0, 15, 30, 45, 60, 90, 120, 165, 240, 260, 280, 320]["wheel" in state ? state.wheel.indexOf(h) : 0] ?? 0}, 70%, ${value * 10}%)`;
  if ("studio" in state) return <MuseWorkshopView state={state} large={large} />;
  if ("shapes" in state && state.plans) return <View style={styles.wrap} testID="muse-canvas">
    <Text style={body} accessibilityRole="header">{state.title}</Text>
    <View style={styles.row}>{state.plans.map(p => <View key={p.label} style={{ width: 140 }} testID="muse-plan">
      <View accessible accessibilityRole="image" accessibilityLabel={`${p.label}: ${p.subject} ${p.placement} ${p.setting}`}><Svg viewBox="0 0 100 80" width={140} height={112}>
        <Rect x={14} y={p.placement === "below" ? 10 : 40} width={28} height={28} fill={C.border} stroke={C.ink} />
        <Circle cx={p.placement === "beside" ? 72 : 28} cy={p.placement === "above" ? 16 : p.placement === "below" ? 62 : 54} r={10} fill={C.blue} stroke={C.ink} />
      </Svg></View>
      <Text style={body}>{p.label}{": "}{p.subject}{" "}{p.placement}{" "}{p.setting}</Text>
    </View>)}</View>
  </View>;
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
      {[...state.shapes].sort((a, b) => a.layer - b.layer).map(p => <Text key={p.label} style={body}>{s("pieceMeasured", { label: p.label, w: p.w, h: p.h, value: p.value })}</Text>)}
      {state.plans?.map(p => <Text key={p.label} style={body}>{p.label}{": "}{p.subject}{" "}{p.placement}{" "}{p.setting}</Text>)}
      {!task && <Text style={body} testID="muse-facts">{s("compositionFacts", { balance: state.derived.balance, focal: state.derived.focal, positive: state.derived.positive, negative: state.derived.negative })}</Text>}
    </> : <>
      <View accessible accessibilityRole="image" accessibilityLabel={state.wheel.join(", ")}><Svg viewBox="0 0 280 280" width="100%" height={280}>
        {state.wheel.map((label, i) => { const angle = i * Math.PI / 6 - Math.PI / 2, x = 140 + Math.cos(angle) * 88, y = 140 + Math.sin(angle) * 88; return <React.Fragment key={label}><Circle cx={x} cy={y} r={15} fill={`hsl(${[0, 15, 30, 45, 60, 90, 120, 165, 240, 260, 280, 320][i]}, 70%, 45%)`} stroke={C.ink} /><SvgText x={x} y={y + 4} textAnchor="middle" fontSize={12} fill={i >= 2 && i <= 7 ? C.ink : C.bg}>{i + 1}</SvgText></React.Fragment>; })}
      </Svg></View>
      {state.wheel.map((label, i) => <Text key={label} style={body}>{i + 1}{". "}{label}</Text>)}
      <View style={styles.row} testID="muse-parent-swatches">{(state.palette ? [...new Set(state.palette)] : state.comparison || state.samples ? [] : ["tint", "shade", "contrast", "value_sort", "complement", "temperature", "shadow"].includes(focus ?? "") ? [state.first] : [state.first, state.second]).map((h, i) => <View key={i}><Svg width={80} height={40} viewBox="0 0 80 40" aria-hidden><Rect width={80} height={40} fill={paint(h, ["tint", "shade", "contrast", "value_sort"].includes(focus ?? "") ? state.baseValue : 4.5)} /></Svg><Text style={[body, styles.swatch]}>{h}</Text>{["tint", "shade", "contrast", "value_sort"].includes(focus ?? "") && <Text style={body}>{state.baseValue}{" / 10"}</Text>}</View>)}</View>
      {["tint", "shade", "contrast"].includes(focus ?? "") && <View><Svg width={80} height={40}><Rect width={80} height={40} fill={state.addition === "white" ? "white" : "black"} stroke={C.ink} /></Svg><Text style={body}>{state.addition}</Text></View>}
      {(!focus || focus === "shadow") && !state.samples && !state.palette && !state.comparison && !state.assignments && <Text style={body}>{s("colorInputs", { value: state.baseValue, addition: state.addition, light: state.light })}</Text>}

      {state.assignments?.map(p => <Text key={p.part} style={body}>{p.part}{": "}{p.hue}</Text>)}
      {state.samples && <View style={styles.row}>{state.samples.map((v, i) => <View key={i}><Svg width={50} height={32}><Rect width={50} height={32} fill={state.palette && new Set(state.palette).size === 1 ? paint(state.first, v) : `hsl(0, 0%, ${v * 10}%)`} /></Svg><Text style={body}>{v}</Text></View>)}</View>}
      {state.comparison && <View style={styles.row}>{[[state.comparison.first, state.comparison.backgroundA], [state.comparison.second, state.comparison.backgroundB]].map(([center, background], i) => <View key={i}><Svg width={120} height={100}><Rect width={120} height={100} fill={paint(background!)}/><Rect x={40} y={30} width={40} height={40} fill={paint(center!)}/></Svg><Text style={body}>{center}{" on "}{background}</Text></View>)}</View>}
      {(!focus || focus === "shadow") && !state.samples && !state.palette && !state.comparison && !state.assignments && <View testID="muse-light" accessible accessibilityRole="image" accessibilityLabel={s("colorInputs", { value: state.baseValue, addition: state.addition, light: state.light })}><Svg viewBox="0 0 240 80" width="100%" height={100}>
        <Path d={state.light === "left" ? "M20 15 L85 40 M70 27 L85 40 L66 42" : "M220 15 L155 40 M170 27 L155 40 L174 42"} stroke={C.ink} strokeWidth={3} fill="none" />
        {!task && <Ellipse cx={state.derived.shadow === "Right side" ? 165 : 75} cy={67} rx={45} ry={9} fill={C.muted} />}
        <Rect x={100} y={25} width={40} height={40} rx={8} fill={C.border} stroke={C.ink} />
      </Svg></View>}
      {!task && (!focus || ["tint", "shade", "contrast"].includes(focus)) && <><View style={styles.row}>{(state.samples ? [] : state.derived.values).map((v, i) => <View key={i}><Svg width={56} height={32} viewBox="0 0 56 32" aria-hidden><Rect width={56} height={32} fill={focus ? paint(state.first, v) : `hsl(0, 0%, ${v * 10}%)`} stroke={C.ink} /></Svg><Text style={[body, styles.swatch]}>{v}</Text></View>)}</View>{!focus && <Text style={body} testID="muse-facts">{s("colorFacts", { mixture: state.derived.mixture, complement: state.derived.complement, shadow: state.derived.shadow })}</Text>}</>}
      {!task && ["mix", "intermediate_mix"].includes(focus ?? "") && <View testID="muse-facts"><Svg width={80} height={40}><Rect width={80} height={40} fill={paint(state.derived.mixture)} stroke={C.ink}/></Svg><Text style={body}>{state.derived.mixture}</Text></View>}
    </>}
  </View>;
}
const styles = StyleSheet.create({
  wrap: { gap: 8, borderWidth: 2, borderColor: C.border, borderRadius: RADIUS.md, padding: 12 },
  row: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  body: { color: C.ink, fontFamily: FONT.body, fontSize: 16, lineHeight: 24 },
  large: { fontSize: 20, lineHeight: 30 }, swatch: { padding: 12, borderWidth: 1, borderColor: C.border },
});
