import * as React from "react";
import { View } from "react-native";
import Svg, { Circle, Line, Path, Polygon, Rect, Text as SvgText } from "react-native-svg";
import {
  areaModelResult,
  clockHands,
  angleKind,
  arrayLabel,
  balanceX,
  balanceTilt,
  bondLabel,
  lineEquationLabel,
  lineIntercept,
  numberLineLabel,
  numberLineLanding,
  dataDisplayStats,
  fractionOperationResult,
  measurementValue,
  openLineLanding,
  openLineRound,
  patternTerms,
  placeValueNumber,
  shapeFacts,
  tapeDiagramResult,
  slopeLabel,
  type MathSceneModel,
} from "@aivo/lesson-shell/client";
import { useTranslations } from "@mobile/i18n";
import { C } from "@mobile/theme";
import { BATCH_TWO_NATIVE_SCENES } from "./teaching-scenes";
import type { BatchTwoSceneKind } from "./teaching-scenes/types";

type MathKind = MathSceneModel["kind"];
type StateFor<K extends MathKind> = Extract<MathSceneModel, { kind: K }>["beats"][number]["state"];
const INK = C.slateInkDeep;
const ACCENT = C.primary;
const MUTED = C.slateMuted;

export function MathSceneViewNative({ kind, state: raw, mini = false, large = false }: { kind: MathKind; state: unknown; mini?: boolean; large?: boolean }) {
  const t = useTranslations("learner.lesson.teaching.mathScene");
  const contents: React.ReactNode[] = [];
  const miniFontSize = (fontSize: number) => mini ? Math.max(fontSize, 26) : fontSize;
  let label: string = kind;
  if (kind === "number_line") {
    const state = raw as StateFor<"number_line">;
    const landing = numberLineLabel(state);
    const x = 24 + (numberLineLanding(state) - state.start) / (state.end - state.start || 1) * 272;
    label = state.showLanding ? t("numberLineLanding", { landing }) : t("numberLine");
    contents.push(<Line key="line" x1="24" y1="94" x2="296" y2="94" stroke={INK} strokeWidth="4" />);
    for (let i = 0; i <= state.partitions; i++) {
      const tx = 24 + (272 * i) / state.partitions;
      contents.push(<Line key={`tick-${i}`} x1={tx} y1="84" x2={tx} y2="104" stroke={INK} strokeWidth="2" />);
      if (state.tickLabels) contents.push(<SvgText key={`label-${i}`} x={tx} y="125" fill={MUTED} fontSize={miniFontSize(12)} textAnchor="middle">{numberLineLabel({ ...state, hops: i })}</SvgText>);
    }
    if (state.hops > 0) contents.push(<Path key="hop" d={`M 28 73 Q ${Math.max(42, x / 2)} 36 ${x} 73`} fill="none" stroke={ACCENT} strokeWidth="3" />);
    contents.push(<Circle key="landing" cx={x} cy="94" r="8" fill={ACCENT} testID="math-landing" />);
    if (state.showLanding) contents.push(<SvgText key="landing-label" x={x} y="55" fill={INK} fontSize={miniFontSize(16)} fontWeight="700" textAnchor="middle" testID="math-landing-label">{landing}</SvgText>);
  } else if (kind === "angle") {
    const state = raw as StateFor<"angle">;
    const radius = 55 * (state.rayScale ?? 1);
    const overlayRadius = 55 * (state.overlayScale ?? 0.4);
    const rad = state.degrees * Math.PI / 180;
    const ex = 110 + radius * Math.cos(rad);
    const ey = 112 - radius * Math.sin(rad);
    const overlayX = 110 + overlayRadius * Math.cos(rad);
    const overlayY = 112 - overlayRadius * Math.sin(rad);
    const angleLabels = {
      acute: t("angleKinds.acute"),
      right: t("angleKinds.right"),
      obtuse: t("angleKinds.obtuse"),
      straight: t("angleKinds.straight"),
      reflex: t("angleKinds.reflex"),
    };
    label = t("angle", { degrees: state.degrees, kind: angleLabels[angleKind(state.degrees)] });
    contents.push(<Line key="base-ray" x1="110" y1="112" x2={110 + radius} y2="112" stroke={ACCENT} strokeWidth="5" />);
    contents.push(<Line key="turned-ray" x1="110" y1="112" x2={ex} y2={ey} stroke={ACCENT} strokeWidth="5" />);
    if (state.overlayScale !== undefined) {
      contents.push(<Line key="overlay-base" x1="110" y1="112" x2={overlayX} y2="112" stroke={MUTED} strokeWidth="3" strokeDasharray="5 4" testID="angle-overlay-base" />);
      contents.push(<Line key="overlay-ray" x1="110" y1="112" x2={overlayX} y2={overlayY} stroke={MUTED} strokeWidth="3" strokeDasharray="5 4" testID="angle-overlay-ray" />);
    }
    if (state.rightMark) contents.push(<Path key="right-mark" d="M 130 112 L 130 92 L 110 92" fill="none" stroke={INK} strokeWidth="3" testID="angle-right-mark" />);
    if (state.showMeasure) contents.push(<SvgText key="measure" x="176" y="78" fill={INK} fontSize={miniFontSize(18)} fontWeight="700" textAnchor="middle" testID="angle-measure">{state.degrees}°</SvgText>);
  } else if (kind === "balance") {
    const state = raw as StateFor<"balance">;
    const tilt = balanceTilt(state);
    const leftY = tilt === 0 ? 72 : tilt < 0 ? 80 : 64;
    const rightY = tilt === 0 ? 72 : tilt < 0 ? 64 : 80;
    label = state.showSolution
      ? t("balanceSolution", { solution: balanceX(state) })
      : tilt === 0 ? t("balanceLevel") : t("balanceTilted");
    contents.push(<Line key="beam" x1="62" y1={leftY} x2="258" y2={rightY} stroke={ACCENT} strokeWidth="8" strokeLinecap="round" testID="balance-beam" />);
    contents.push(<Path key="base" d="M 160 80 L 132 142 L 188 142 Z" fill={C.slateBorderStrong} stroke={INK} strokeWidth="2" />);
    contents.push(<Line key="left-chain" x1="84" y1={leftY} x2="74" y2="117" stroke={INK} strokeWidth="2" />);
    contents.push(<Line key="right-chain" x1="236" y1={rightY} x2="246" y2="117" stroke={INK} strokeWidth="2" />);
    contents.push(<Path key="left-pan" d={`M 50 ${leftY + 8} Q 84 ${leftY + 28} 118 ${leftY + 8} Z`} fill={C.primaryWashDeep} stroke={INK} />);
    contents.push(<Path key="right-pan" d={`M 202 ${rightY + 8} Q 236 ${rightY + 28} 270 ${rightY + 8} Z`} fill={C.primaryWashDeep} stroke={INK} />);
    contents.push(<SvgText key="left-label" x="84" y="113" fill={INK} fontSize={miniFontSize(16)} textAnchor="middle">{state.xCount === 1 ? "x" : `${state.xCount}x`} + {state.leftUnits - state.removedLeft}</SvgText>);
    contents.push(<SvgText key="right-label" x="236" y="113" fill={INK} fontSize={miniFontSize(16)} textAnchor="middle">{state.rightUnits - state.removedRight}</SvgText>);
    if (state.showSolution) contents.push(<SvgText key="solution" x="160" y="28" fill={ACCENT} fontSize={miniFontSize(18)} fontWeight="700" textAnchor="middle" testID="balance-solution">x = {balanceX(state)}</SvgText>);
  } else if (kind === "coordinate") {
    const state = raw as StateFor<"coordinate">;
    const max = state.max;
    const min = state.min ?? 0;
    const span = max - min || 1;
    const pos = (x: number, y: number) => ({ x: 32 + 256 * (x - min) / span, y: 148 - 128 * (y - min) / span });
    const origin = pos(0, 0);
    const visiblePoints = state.points.filter((point: { show?: boolean }) => point.show !== false);
    label = t("coordinate");
    for (let i = 0; i <= span; i++) {
      contents.push(<Line key={`gx-${i}`} x1={32 + 256 * i / span} y1="20" x2={32 + 256 * i / span} y2="148" stroke={C.slateBorderStrong} />);
      contents.push(<Line key={`gy-${i}`} x1="32" y1={148 - 128 * i / span} x2="288" y2={148 - 128 * i / span} stroke={C.slateBorderStrong} />);
    }
    contents.push(<Line key="x-axis" x1="32" y1={origin.y} x2="294" y2={origin.y} stroke={INK} strokeWidth="2" />);
    contents.push(<Line key="y-axis" x1={origin.x} y1="154" x2={origin.x} y2="18" stroke={INK} strokeWidth="2" />);
    if (state.trace) contents.push(<Path key="trace" d={`M ${origin.x} ${origin.y} L ${pos(state.trace.x, 0).x} ${origin.y} L ${pos(state.trace.x, state.trace.y).x} ${pos(state.trace.x, state.trace.y).y}`} fill="none" stroke={MUTED} strokeWidth="3" strokeDasharray="5 4" testID="coordinate-trace" />);
    if (state.polygon && visiblePoints.length >= 3) contents.push(<Polygon key="polygon" points={visiblePoints.map((p: { x: number; y: number }) => `${pos(p.x, p.y).x},${pos(p.x, p.y).y}`).join(" ")} fill="rgba(124,58,237,0.12)" stroke={ACCENT} strokeWidth="2" testID="coordinate-polygon" />);
    visiblePoints.forEach((p: { x: number; y: number; label?: boolean }, i: number) => {
      contents.push(<Circle key={`point-${i}`} cx={pos(p.x, p.y).x} cy={pos(p.x, p.y).y} r="7" fill={ACCENT} testID={`coordinate-point-${p.x}-${p.y}`} />);
      if (p.label) contents.push(<SvgText key={`label-${i}`} x={pos(p.x, p.y).x + 7} y={pos(p.x, p.y).y - 8} fill={INK} fontSize={miniFontSize(12)} testID={`coordinate-label-${p.x}-${p.y}`}>{`(${p.x}, ${p.y})`}</SvgText>);
    });
  } else if (kind === "linear_function") {
    const state = raw as StateFor<"linear_function">;
    const points = state.points as [[number, number], [number, number]];
    const xAt = (x: number) => 160 + x * 20;
    const yAt = (y: number) => 90 - y * 12;
    const slope = slopeLabel(state);
    const rise = points[1][1] - points[0][1];
    const run = points[1][0] - points[0][0];
    const intercept = lineIntercept(state);
    label = state.showEquation
      ? t("linearFunctionEquation", { equation: lineEquationLabel(state) })
      : state.showSlope
        ? t("linearFunctionSlope", { slope })
        : state.showRiseRun
        ? t("riseRun", { rise, run })
        : t("linearFunction");
    contents.push(<Line key="x-axis" x1="24" y1="90" x2="296" y2="90" stroke={INK} />);
    contents.push(<Line key="y-axis" x1="160" y1="18" x2="160" y2="162" stroke={INK} />);
    if (state.showLine) contents.push(<Line key="function-line" x1={xAt(points[0][0])} y1={yAt(points[0][1])} x2={xAt(points[1][0])} y2={yAt(points[1][1])} stroke={ACCENT} strokeWidth="4" testID="function-line" />);
    points.forEach(([x, y], i) => contents.push(<Circle key={`point-${i}`} cx={xAt(x)} cy={yAt(y)} r="6" fill={ACCENT} />));
    if (state.showRiseRun) contents.push(<SvgText key="rise-run" x="160" y="154" fill={MUTED} fontSize={miniFontSize(13)} textAnchor="middle" testID="function-rise-run">{t("riseRun", { rise, run })}</SvgText>);
    if (state.showSlope) contents.push(<SvgText key="slope" x="160" y="138" fill={INK} fontSize={miniFontSize(14)} fontWeight="700" textAnchor="middle" testID="function-slope">{slope}</SvgText>);
    if (state.showIntercept) contents.push(<SvgText key="intercept" x="276" y="42" fill={MUTED} fontSize={miniFontSize(13)} textAnchor="end" testID="function-intercept">{t("yIntercept", { intercept })}</SvgText>);
    if (state.showEquation) contents.push(<SvgText key="equation" x="160" y="24" fill={INK} fontSize={miniFontSize(15)} fontWeight="700" textAnchor="middle" testID="function-equation">{lineEquationLabel(state)}</SvgText>);
  } else if (kind === "count_bond") {
    const state = raw as StateFor<"count_bond">;
    const equation = bondLabel(state);
    label = state.showEquation && equation ? t("numberBondEquation", { equation }) : t("numberBond");
    const frameSize = state.total <= 5 ? 5 : 10;
    for (let i = 0; i < frameSize; i++) {
      const firstGroup = i < state.left;
      const countedOn = i >= state.left && i < state.left + state.right;
      contents.push(<Circle key={`counter-${i}`} cx={25 + i % 5 * 32} cy={42 + Math.floor(i / 5) * 38} r="13" fill={firstGroup ? ACCENT : countedOn ? C.primaryTintSoft : "#fff"} stroke={countedOn ? ACCENT : INK} strokeWidth="2" testID={`counter-${i}`} />);
    }
    contents.push(<Circle key="total" cx="248" cy="118" r="24" fill={C.primaryWashDeep} stroke={ACCENT} strokeWidth="3" testID="bond-total-node" />);
    contents.push(<Circle key="left" cx="208" cy="58" r="17" fill="#fff" stroke={INK} strokeWidth="2" testID="bond-left-node" />);
    contents.push(<Circle key="right" cx="288" cy="58" r="17" fill="#fff" stroke={INK} strokeWidth="2" testID="bond-right-node" />);
    contents.push(<Path key="left-branch" d="M 232 99 L 216 74" stroke={INK} strokeWidth="2" />);
    contents.push(<Path key="right-branch" d="M 264 99 L 280 74" stroke={INK} strokeWidth="2" />);
    contents.push(<SvgText key="total-label" x="248" y="124" fill={INK} fontSize={miniFontSize(16)} textAnchor="middle" testID="bond-total-label">{state.total}</SvgText>);
    contents.push(<SvgText key="left-label" x="208" y="64" fill={INK} fontSize={miniFontSize(14)} textAnchor="middle" testID="bond-left-label">{state.left}</SvgText>);
    contents.push(<SvgText key="right-label" x="288" y="64" fill={INK} fontSize={miniFontSize(14)} textAnchor="middle" testID="bond-right-label">{state.right}</SvgText>);
    if (state.showEquation && bondLabel(state)) contents.push(<SvgText key="equation" x="248" y="162" fill={ACCENT} fontSize={miniFontSize(15)} fontWeight="700" textAnchor="middle" testID="bond-equation">{bondLabel(state)}</SvgText>);
  } else if (kind === "count_compare") {
    const state = raw as StateFor<"count_compare">;
    label = t("topicModel", { kind: `${state.leftCount} and ${state.rightCount} counters` });
    [state.leftCount, state.rightCount].forEach((count, group) => {
      for (let i = 0; i < count; i++) contents.push(<Circle key={`${group}-${i}`} cx={34 + i % 6 * 27 + group * 155} cy={68 + Math.floor(i / 6) * 30} r="9" fill={ACCENT} />);
    });
  } else if (kind === "shape_attributes") {
    const state = raw as StateFor<"shape_attributes">;
    const facts = shapeFacts(state.shape);
    label = t("topicModel", { kind: state.shape });
    if (state.shape === "circle") contents.push(<Circle key="shape" cx="160" cy="90" r="58" fill={C.primaryWashDeep} stroke={ACCENT} strokeWidth="4" />);
    else contents.push(<Rect key="shape" x="95" y="42" width="130" height="96" rx="4" fill={C.primaryWashDeep} stroke={ACCENT} strokeWidth="4" testID={`shape-${facts.sides}`} />);
  } else if (kind === "measurement") {
    const state = raw as StateFor<"measurement">;
    const value = measurementValue(state);
    label = t("topicModel", { kind: `${state.tool}: ${value} ${state.unit}` });
    if (state.tool === "clock") {
      const hands = clockHands(state.value);
      contents.push(<Circle key="clock" cx="160" cy="90" r="60" fill="white" stroke={INK} strokeWidth="3" />);
      contents.push(<Line key="minute" x1="160" y1="90" x2={160 + 44 * Math.sin(hands.minuteDegrees * Math.PI / 180)} y2={90 - 44 * Math.cos(hands.minuteDegrees * Math.PI / 180)} stroke={ACCENT} strokeWidth="3" />);
      contents.push(<Line key="hour" x1="160" y1="90" x2={160 + 30 * Math.sin(hands.hourDegrees * Math.PI / 180)} y2={90 - 30 * Math.cos(hands.hourDegrees * Math.PI / 180)} stroke={INK} strokeWidth="5" />);
    } else {
      contents.push(<Rect key="measure" x="55" y="60" width={Math.min(210, Math.max(20, value * 8))} height="45" fill={C.primaryTintSoft} stroke={ACCENT} strokeWidth="2" />);
      contents.push(<SvgText key="measure-label" x="160" y="142" fill={INK} fontSize={miniFontSize(16)} textAnchor="middle">{state.tool === "ruler" ? `${state.start} → ${state.value}` : `${value} ${state.unit}`}</SvgText>);
    }
  } else if (kind === "data_display") {
    const state = raw as StateFor<"data_display">;
    const stats = dataDisplayStats(state);
    label = t("topicModel", { kind: `${state.view}; mean ${stats.mean}, median ${stats.median}` });
    state.values.slice(0, 12).forEach((value, i) => contents.push(<Rect key={i} x={40 + i * 21} y={145 - Math.min(110, Math.max(3, value * 8))} width="14" height={Math.min(110, Math.max(3, value * 8))} fill={ACCENT} />));
  } else if (kind === "pattern") {
    const state = raw as StateFor<"pattern">;
    const terms = patternTerms(state, 5);
    label = t("topicModel", { kind: `${state.view}: ${terms.join(", ")}` });
    contents.push(<SvgText key="terms" x="160" y="96" fill={INK} fontSize={miniFontSize(18)} textAnchor="middle">{terms.join(" · ")}</SvgText>);
  } else if (kind === "open_line") {
    const state = raw as StateFor<"open_line">;
    const result = state.focus === "round" && state.roundTo ? openLineRound(state.start, state.roundTo) : openLineLanding(state);
    const x = (value: number) => 34 + (value - state.min) / (state.max - state.min || 1) * 252;
    label = t("topicModel", { kind: `number line ${state.min} to ${state.max}` });
    contents.push(<Line key="line" x1="34" y1="90" x2="286" y2="90" stroke={INK} strokeWidth="4" />);
    for (let i = 0; i < 9; i++) { const value = state.min + i * (state.max - state.min) / 8; contents.push(<Line key={`tick-${i}`} x1={x(value)} y1="80" x2={x(value)} y2="100" stroke={MUTED} />); }
    contents.push(<Circle key="marker" cx={x(state.showLanding ? result : state.start)} cy="90" r="8" fill={ACCENT} />);
  } else if (kind === "place_value") {
    const state = raw as StateFor<"place_value">;
    const value = placeValueNumber(state.places);
    label = t("topicModel", { kind: `place value ${value}` });
    contents.push(<SvgText key="places" x="160" y="96" fill={INK} fontSize={miniFontSize(20)} textAnchor="middle">{state.places.map((place) => `${place.count}×10^${place.power}`).join(" + ")}</SvgText>);
  } else if (kind === "tape_diagram") {
    const state = raw as StateFor<"tape_diagram">;
    label = t("topicModel", { kind: `tape diagram: ${state.a}, ${state.b}` });
    contents.push(<Rect key="part-a" x="42" y="52" width="105" height="44" fill={C.primaryWashDeep} stroke={ACCENT} strokeWidth="2" />);
    contents.push(<Rect key="part-b" x="147" y="52" width="125" height="44" fill={C.primaryBorderLight} stroke={ACCENT} strokeWidth="2" />);
    contents.push(<SvgText key="tape-values" x="160" y="80" fill={INK} fontSize={miniFontSize(16)} textAnchor="middle">{state.a}  |  {state.b}</SvgText>);
    if (state.showResult) contents.push(<SvgText key="tape-total" x="160" y="142" fill={INK} fontSize={miniFontSize(16)} textAnchor="middle">{tapeDiagramResult(state)}</SvgText>);
  } else if (kind === "fraction_ops") {
    const state = raw as StateFor<"fraction_ops">;
    const result = fractionOperationResult(state);
    label = t("topicModel", { kind: `fraction ${state.op}` });
    contents.push(<Rect key="fraction-strip" x="48" y="55" width="224" height="54" fill="white" stroke={ACCENT} strokeWidth="3" />);
    contents.push(<SvgText key="fraction-values" x="160" y="94" fill={INK} fontSize={miniFontSize(18)} textAnchor="middle">{state.a.numerator}/{state.a.denominator}{state.b ? ` ${state.op} ${state.b.numerator}/${state.b.denominator}` : ""}</SvgText>);
    if (state.showResult) contents.push(<SvgText key="fraction-result" x="160" y="145" fill={INK} fontSize={miniFontSize(16)} textAnchor="middle">{result.numerator}/{result.denominator}</SvgText>);
  } else if (kind === "area_model") {
    const state = raw as StateFor<"area_model">;
    const result = areaModelResult(state);
    const rows = Math.min(12, state.rows);
    const columns = Math.min(12, state.columns);
    label = t("topicModel", { kind: `${state.view}: ${state.rows} by ${state.columns}` });
    for (let i = 0; i < rows * columns; i++) contents.push(<Rect key={i} x={40 + i % columns * 20} y={28 + Math.floor(i / columns) * 12} width="18" height="10" fill={C.primaryTintSoft} stroke="white" />);
    if (state.showResult) contents.push(<SvgText key="area-result" x="160" y="165" fill={INK} fontSize={miniFontSize(15)} textAnchor="middle">{result}</SvgText>);
  } else if (kind in BATCH_TWO_NATIVE_SCENES) {
    const BatchTwoRenderer = BATCH_TWO_NATIVE_SCENES[kind as BatchTwoSceneKind];
    const state = raw as Record<string, unknown>;
    const detail = (state.logic ?? state.finance ?? state) as Record<string, unknown>;
    const focus = String(state.focus ?? detail.focus ?? "model");
    const facts = [detail.a, detail.b, detail.c, detail.values]
      .filter((value) => value !== undefined)
      .map((value) => Array.isArray(value) ? value.flat().join(", ") : String(value))
      .join("; ");
    label = state.showAnswer === true
      ? `${kind} ${focus} workspace; revealed result ${String(state.answer ?? "")}`
      : `${kind} workspace for ${focus}${facts ? `; values ${facts}` : ""}`;
    contents.push(<BatchTwoRenderer key="batch-two-scene" state={raw} mini={mini} />);
  } else if (kind === "array") {
    const state = raw as StateFor<"array">;
    const equation = arrayLabel(state);
    label = state.showEquation && equation
      ? t("arrayEquation", { equation })
      : t("array", { rows: state.rows, columns: state.columns });
    const cols = state.columns as number;
    for (let i = 0; i < state.rows * cols; i++) contents.push(<Circle key={`cell-${i}`} cx={44 + i % cols * Math.min(30, 230 / Math.max(1, cols - 1))} cy={34 + Math.floor(i / cols) * Math.min(25, 120 / Math.max(1, state.rows - 1))} r="7" fill={Math.floor(i / cols) < state.filledRows ? ACCENT : "#fff"} stroke={INK} strokeWidth="2" testID={`array-cell-${i}`} />);
    if (state.showEquation && arrayLabel(state)) contents.push(<SvgText key="equation" x="160" y="166" fill={ACCENT} fontSize={miniFontSize(17)} fontWeight="700" textAnchor="middle" testID="array-equation">{arrayLabel(state)}</SvgText>);
  } else {
    label = "Unsupported math scene";
  }
  return <View accessible accessibilityRole="image" accessibilityLabel={label} testID="math-scene-view" accessibilityHint={mini ? t("choicePicture") : undefined} style={{ width: "100%", height: mini ? 84 : large ? 220 : 180 }}><Svg width="100%" height="100%" viewBox="0 0 320 180">{contents}</Svg></View>;
}
