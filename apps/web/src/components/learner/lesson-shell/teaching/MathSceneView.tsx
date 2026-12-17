"use client";

import * as React from "react";
import { useTranslations } from "next-intl";
import {
  areaModelResult,
  clockHands,
  angleKind,
  arrayLabel,
  countCompareCount,
  dataDisplayStats,
  fractionOperationResult,
  measurementValue,
  openLineLanding,
  openLineRound,
  patternTerms,
  placeValueNumber,
  shapeFacts,
  tapeDiagramResult,
  balanceX,
  balanceTilt,
  bondLabel,
  lineEquationLabel,
  lineIntercept,
  numberLineLabel,
  numberLineLanding,
  slopeLabel,
  type MathSceneModel,
} from "@aivo/lesson-shell/client";
import { cn } from "@/lib/cn";
import { BATCH_TWO_SCENES } from "./scenes";
import type { BatchTwoSceneKind } from "./scenes/sceneTypes";

type MathKind = Extract<MathSceneModel["kind"], string>;
type StateFor<K extends MathKind> = Extract<MathSceneModel, { kind: K }>["beats"][number]["state"];

function svgCoordinate(value: number): number {
  return Math.round(value * 10_000) / 10_000;
}

export interface MathSceneViewProps {
  kind: MathKind;
  state: unknown;
  mini?: boolean;
  reducedMotion: boolean;
  largeText: boolean;
}

const ink = "var(--teaching-scene-gray-800)";
const accent = "var(--teaching-scene-violet-600)";
const muted = "var(--teaching-scene-slate-500)";

export function MathSceneView({ kind, state: raw, mini = false, reducedMotion, largeText }: MathSceneViewProps) {
  const t = useTranslations("learner.lesson.teaching.mathScene");
  const scale = mini ? 0.72 : 1;
  const miniFontSize = (fontSize: number) => mini ? Math.max(fontSize, 26) : fontSize;
  const motion = reducedMotion ? undefined : "opacity 200ms ease";
  const common = { viewBox: "0 0 320 180", role: "img" as const, className: cn("w-full", mini ? "max-h-28" : "max-h-56", largeText && !mini && "max-h-64"), style: { transition: motion } };
  let aria: string = kind;
  let content: React.ReactNode;

  if (kind === "number_line") {
    const state = raw as StateFor<"number_line">;
    const landing = numberLineLabel(state);
    const x = 24 + (numberLineLanding(state) - state.start) / (state.end - state.start || 1) * 272;
    aria = state.showLanding ? t("numberLineLanding", { landing }) : t("numberLine");
    content = <>
      <line x1="24" y1="94" x2="296" y2="94" stroke={ink} strokeWidth="4" />
      {Array.from({ length: state.partitions + 1 }, (_, i) => {
        const tx = 24 + (272 * i) / state.partitions;
        return <g key={i} data-tick={i}><line x1={tx} y1="84" x2={tx} y2="104" stroke={ink} strokeWidth="2" />{state.tickLabels && <text x={tx} y="125" textAnchor="middle" fill={muted} fontSize={miniFontSize(12)}>{numberLineLabel({ ...state, hops: i })}</text>}</g>;
      })}
      {state.hops > 0 && <path d={`M 28 73 Q ${Math.max(42, x / 2)} 36 ${x} 73`} fill="none" stroke={accent} strokeWidth="3" />}
      <circle cx={x} cy="94" r="8" fill={accent} data-testid="math-landing" data-landing={state.showLanding ? landing : undefined} />
      {state.showLanding && <text x={x} y="55" textAnchor="middle" fill={ink} fontSize={miniFontSize(16)} fontWeight="700" data-testid="math-landing-label">{landing}</text>}
    </>;
  } else if (kind === "angle") {
    const state = raw as StateFor<"angle">;
    const radius = 55 * (state.rayScale ?? 1);
    const overlayRadius = 55 * (state.overlayScale ?? 0.4);
    const radians = (state.degrees * Math.PI) / 180;
    const ex = svgCoordinate(110 + radius * Math.cos(radians));
    const ey = svgCoordinate(112 - radius * Math.sin(radians));
    const overlayX = svgCoordinate(110 + overlayRadius * Math.cos(radians));
    const overlayY = svgCoordinate(112 - overlayRadius * Math.sin(radians));
    const angleLabels = {
      acute: t("angleKinds.acute"),
      right: t("angleKinds.right"),
      obtuse: t("angleKinds.obtuse"),
      straight: t("angleKinds.straight"),
      reflex: t("angleKinds.reflex"),
    };
    aria = t("angle", { degrees: state.degrees, kind: angleLabels[angleKind(state.degrees)] });
    content = <>
      <line x1="110" y1="112" x2={110 + radius} y2="112" stroke={accent} strokeWidth="5" />
      <line x1="110" y1="112" x2={ex} y2={ey} stroke={accent} strokeWidth="5" />
      {state.overlayScale !== undefined && <>
        <line x1="110" y1="112" x2={overlayX} y2="112" stroke={muted} strokeWidth="3" strokeDasharray="5 4" data-testid="angle-overlay-base" />
        <line x1="110" y1="112" x2={overlayX} y2={overlayY} stroke={muted} strokeWidth="3" strokeDasharray="5 4" data-testid="angle-overlay-ray" />
      </>}
      {state.rightMark && <path d="M 130 112 L 130 92 L 110 92" fill="none" stroke={ink} strokeWidth="3" data-testid="angle-right-mark" />}
      {state.showMeasure && <text x="176" y="78" textAnchor="middle" fill={ink} fontSize={miniFontSize(18)} fontWeight="700" data-testid="angle-measure">{state.degrees}°</text>}
      <circle cx="110" cy="112" r="5" fill={ink} />
    </>;
  } else if (kind === "balance") {
    const state = raw as StateFor<"balance">;
    const tilt = balanceTilt(state);
    const yLeft = tilt === 0 ? 72 : tilt < 0 ? 80 : 64;
    const yRight = tilt === 0 ? 72 : tilt < 0 ? 64 : 80;
    aria = state.showSolution
      ? t("balanceSolution", { solution: balanceX(state) })
      : tilt === 0 ? t("balanceLevel") : t("balanceTilted");
    content = <>
      <line x1="62" y1={yLeft} x2="258" y2={yRight} stroke={accent} strokeWidth="8" strokeLinecap="round" data-testid="balance-beam" data-tilt={tilt} />
      <path d="M 160 80 L 132 142 L 188 142 Z" fill="var(--teaching-scene-slate-300)" stroke={ink} strokeWidth="2" />
      <line x1="84" y1={yLeft} x2="74" y2="117" stroke={ink} strokeWidth="2" /><line x1="236" y1={yRight} x2="246" y2="117" stroke={ink} strokeWidth="2" />
      <path d={`M 50 ${yLeft + 8} Q 84 ${yLeft + 28} 118 ${yLeft + 8} Z`} fill="var(--teaching-scene-violet-100)" stroke={ink} /><path d={`M 202 ${yRight + 8} Q 236 ${yRight + 28} 270 ${yRight + 8} Z`} fill="var(--teaching-scene-violet-100)" stroke={ink} />
      <text x="84" y="113" textAnchor="middle" fill={ink} fontSize={miniFontSize(16)}>{state.xCount === 1 ? "x" : `${state.xCount}x`} + {state.leftUnits - state.removedLeft}</text>
      <text x="236" y="113" textAnchor="middle" fill={ink} fontSize={miniFontSize(16)}>{state.rightUnits - state.removedRight}</text>
      {state.showSolution && <text x="160" y="28" textAnchor="middle" fill={accent} fontSize={miniFontSize(18)} fontWeight="700" data-testid="balance-solution">x = {balanceX(state)}</text>}
    </>;
  } else if (kind === "coordinate") {
    const state = raw as StateFor<"coordinate">;
    const max = state.max as number;
    const min = state.min ?? 0;
    const span = max - min || 1;
    const pos = (x: number, y: number) => ({ x: 32 + (256 * (x - min)) / span, y: 148 - (128 * (y - min)) / span });
    const origin = pos(0, 0);
    const visiblePoints = state.points.filter((point: { show?: boolean }) => point.show !== false);
    aria = t("coordinate");
    content = <>
      {Array.from({ length: span + 1 }, (_, i) => <g key={i}><line x1={32 + (256 * i) / span} y1="20" x2={32 + (256 * i) / span} y2="148" stroke="var(--teaching-scene-slate-300)" strokeWidth="1" /><line x1="32" y1={148 - (128 * i) / span} x2="288" y2={148 - (128 * i) / span} stroke="var(--teaching-scene-slate-300)" strokeWidth="1" /></g>)}
      <line x1="32" y1={origin.y} x2="294" y2={origin.y} stroke={ink} strokeWidth="2" /><line x1={origin.x} y1="154" x2={origin.x} y2="18" stroke={ink} strokeWidth="2" />
      {state.trace && <path d={`M ${origin.x} ${origin.y} L ${pos(state.trace.x, 0).x} ${origin.y} L ${pos(state.trace.x, state.trace.y).x} ${pos(state.trace.x, state.trace.y).y}`} fill="none" stroke={muted} strokeWidth="3" strokeDasharray="5 4" data-testid="coordinate-trace" />}
      {state.polygon && visiblePoints.length >= 3 && <polygon points={visiblePoints.map((p: { x: number; y: number }) => `${pos(p.x, p.y).x},${pos(p.x, p.y).y}`).join(" ")} fill="rgba(124, 58, 237, 0.12)" stroke={accent} strokeWidth="2" data-testid="coordinate-polygon" />}
      {visiblePoints.map((p: { x: number; y: number; label?: boolean }, i: number) => <g key={i} data-point={`(${p.x}, ${p.y})`}><circle cx={pos(p.x, p.y).x} cy={pos(p.x, p.y).y} r="7" fill={accent} />{p.label && <text x={pos(p.x, p.y).x + 7} y={pos(p.x, p.y).y - 8} fill={ink} fontSize={miniFontSize(12)} data-testid={`coordinate-label-${p.x}-${p.y}`}>({p.x}, {p.y})</text>}</g>)}
    </>;
  } else if (kind === "linear_function") {
    const state = raw as StateFor<"linear_function">;
    const points = state.points as [[number, number], [number, number]];
    const xAt = (x: number) => 160 + x * 20;
    const yAt = (y: number) => 90 - y * 12;
    const slopeText = slopeLabel(state);
    const intercept = lineIntercept(state);
    aria = state.showEquation
      ? t("linearFunctionEquation", { equation: lineEquationLabel(state) })
      : state.showSlope
        ? t("linearFunctionSlope", { slope: slopeText })
        : state.showRiseRun
        ? t("riseRun", { rise: points[1][1] - points[0][1], run: points[1][0] - points[0][0] })
        : t("linearFunction");
    content = <>
      {[-6, -4, -2, 0, 2, 4, 6].map((n) => <g key={n}><line x1={xAt(n)} y1="18" x2={xAt(n)} y2="162" stroke="var(--teaching-scene-slate-200)" /><line x1="24" y1={yAt(n)} x2="296" y2={yAt(n)} stroke="var(--teaching-scene-slate-200)" /></g>)}
      <line x1="24" y1="90" x2="296" y2="90" stroke={ink} /><line x1="160" y1="18" x2="160" y2="162" stroke={ink} />
      {state.showLine && <line x1={xAt(points[0][0])} y1={yAt(points[0][1])} x2={xAt(points[1][0])} y2={yAt(points[1][1])} stroke={accent} strokeWidth="4" data-testid="function-line" />}
      {points.map(([x, y], i) => <circle key={i} cx={xAt(x)} cy={yAt(y)} r="6" fill={accent} data-point={`(${x}, ${y})`} />)}
      {state.showRiseRun && <text x="160" y="154" textAnchor="middle" fill={muted} fontSize={miniFontSize(13)} data-testid="function-rise-run">{t("riseRun", { rise: points[1][1] - points[0][1], run: points[1][0] - points[0][0] })}</text>}
      {state.showSlope && <text x="160" y="138" textAnchor="middle" fill={ink} fontSize={miniFontSize(14)} fontWeight="700" data-testid="function-slope">{slopeText}</text>}
      {state.showIntercept && <text x="276" y="42" textAnchor="end" fill={muted} fontSize={miniFontSize(13)} data-testid="function-intercept">{t("yIntercept", { intercept })}</text>}
      {state.showEquation && <text x="160" y="24" textAnchor="middle" fill={ink} fontSize={miniFontSize(15)} fontWeight="700" data-testid="function-equation">{lineEquationLabel(state)}</text>}
    </>;
  } else if (kind === "count_bond") {
    const state = raw as StateFor<"count_bond">;
    const equation = bondLabel(state);
    aria = state.showEquation && equation ? t("numberBondEquation", { equation }) : t("numberBond");
    const frameSize = state.total <= 5 ? 5 : 10;
    content = <>
      {Array.from({ length: frameSize }, (_, i) => <circle key={i} cx={25 + (i % 5) * 32} cy={42 + Math.floor(i / 5) * 38} r="13" fill={i < state.left ? accent : i < state.left + state.right ? "var(--teaching-scene-violet-300)" : "white"} stroke={i >= state.left && i < state.left + state.right ? accent : ink} strokeWidth="2" data-counter={i} data-group={i < state.left ? "first" : i < state.left + state.right ? "counted-on" : "empty"} />)}
      <circle cx="248" cy="118" r="24" fill="var(--teaching-scene-violet-100)" stroke={accent} strokeWidth="3" data-testid="bond-total-node" /><circle cx="208" cy="58" r="17" fill="white" stroke={ink} strokeWidth="2" data-testid="bond-left-node" /><circle cx="288" cy="58" r="17" fill="white" stroke={ink} strokeWidth="2" data-testid="bond-right-node" />
      <path d="M 232 99 L 216 74 M 264 99 L 280 74" stroke={ink} strokeWidth="2" />
      <text x="248" y="124" textAnchor="middle" fill={ink} fontSize={miniFontSize(16)} data-testid="bond-total-label">{state.total}</text><text x="208" y="64" textAnchor="middle" fill={ink} fontSize={miniFontSize(14)} data-testid="bond-left-label">{state.left}</text><text x="288" y="64" textAnchor="middle" fill={ink} fontSize={miniFontSize(14)} data-testid="bond-right-label">{state.right}</text>
      {state.showEquation && bondLabel(state) && <text x="248" y="162" textAnchor="middle" fill={accent} fontSize={miniFontSize(15)} fontWeight="700" data-testid="bond-equation">{bondLabel(state)}</text>}
    </>;
  } else if (kind === "count_compare") {
    const state = raw as StateFor<"count_compare">;
    aria = t("topicModel", { kind: t("models.counters", { left: state.leftCount, right: state.rightCount }) });
    content = <>
      {[state.leftCount, state.rightCount].map((count, group) => Array.from({ length: count }, (_, i) => {
        const x = 34 + i % 6 * 27 + group * 155;
        const y = 68 + Math.floor(i / 6) * 30;
        return <g key={`${group}-${i}`}><circle cx={x} cy={y} r="9" fill={accent} /><text x={x} y={y + 4} textAnchor="middle" fill="white" fontSize={miniFontSize(10)}>{state.showTags ? i + 1 : ""}</text></g>;
      }))}
      {state.showTags && <text x="160" y="158" textAnchor="middle" fill={ink} fontSize={miniFontSize(14)}>{countCompareCount(state, "left")} counters</text>}
    </>;
  } else if (kind === "shape_attributes") {
    const state = raw as StateFor<"shape_attributes">;
    const facts = shapeFacts(state.shape);
    aria = t("topicModel", { kind: t("models.shapeFacts", { shape: state.shape, sides: facts.sides, vertices: facts.vertices }) });
    const points = facts.sides >= 3 && facts.sides < 20
      ? Array.from({ length: facts.sides }, (_, i) => `${svgCoordinate(160 + 58 * Math.cos((i * 2 * Math.PI) / facts.sides - Math.PI / 2))},${svgCoordinate(90 + 58 * Math.sin((i * 2 * Math.PI) / facts.sides - Math.PI / 2))}`).join(" ")
      : "105,50 205,50 205,130 105,130";
    content = state.shape === "circle"
      ? <circle cx="160" cy="90" r="58" fill="var(--teaching-scene-violet-100)" stroke={accent} strokeWidth="4" />
      : <polygon points={points} fill="var(--teaching-scene-violet-100)" stroke={accent} strokeWidth="4" data-shape={state.shape} />;
  } else if (kind === "measurement") {
    const state = raw as StateFor<"measurement">;
    const value = measurementValue(state);
    aria = t("topicModel", { kind: `${state.tool}: ${value} ${state.unit}` });
    if (state.tool === "clock") {
      const hands = clockHands(state.value);
      const minuteRadians = hands.minuteDegrees * Math.PI / 180;
      const hourRadians = hands.hourDegrees * Math.PI / 180;
      content = <>
        <circle cx="160" cy="90" r="60" fill="white" stroke={ink} strokeWidth="3" />
        <line x1="160" y1="90" x2={svgCoordinate(160 + 44 * Math.sin(minuteRadians))} y2={svgCoordinate(90 - 44 * Math.cos(minuteRadians))} stroke={accent} strokeWidth="3" />
        <line x1="160" y1="90" x2={svgCoordinate(160 + 30 * Math.sin(hourRadians))} y2={svgCoordinate(90 - 30 * Math.cos(hourRadians))} stroke={ink} strokeWidth="5" />
      </>;
    } else if (state.tool === "coins") {
      content = <>{state.coins?.map((coin, i) => <g key={i}><circle cx={70 + i * 58} cy="90" r={18 + Math.min(coin.denomination / 5, 8)} fill="var(--teaching-scene-amber-200)" stroke={ink} strokeWidth="2" /><text x={70 + i * 58} y="95" textAnchor="middle" fontSize={miniFontSize(12)}>{coin.denomination}¢</text></g>)}</>;
    } else {
      content = <><line x1="40" y1="120" x2="280" y2="120" stroke={ink} strokeWidth="3" /><rect x="70" y="82" width={Math.min(170, Math.max(15, value * 8))} height="28" rx="4" fill={accent} /><text x="160" y="57" textAnchor="middle" fill={ink} fontSize={miniFontSize(17)}>{state.tool === "ruler" ? `${state.start} → ${state.value}` : `${value} ${state.unit}`}</text></>;
    }
  } else if (kind === "data_display") {
    const state = raw as StateFor<"data_display">;
    const stats = dataDisplayStats(state);
    aria = t("topicModel", { kind: t("models.stats", { view: state.view, mean: stats.mean, median: stats.median }) });
    const values = state.values.slice(0, 12);
    content = <>{values.map((value, i) => <g key={i}><rect x={40 + i * 21} y={145 - Math.min(110, Math.max(3, value * 8))} width="14" height={Math.min(110, Math.max(3, value * 8))} fill={accent} /><text x={47 + i * 21} y="162" textAnchor="middle" fontSize={miniFontSize(9)}>{value}</text></g>)}</>;
  } else if (kind === "pattern") {
    const state = raw as StateFor<"pattern">;
    const terms = patternTerms(state, 5);
    aria = t("topicModel", { kind: `${state.view}: ${terms.join(", ")}` });
    content = <text x="160" y="96" textAnchor="middle" fill={ink} fontSize={miniFontSize(18)}>{terms.join(" · ")}</text>;
  } else if (kind === "open_line") {
    const state = raw as StateFor<"open_line">;
    const result = state.focus === "round" && state.roundTo ? openLineRound(state.start, state.roundTo) : openLineLanding(state);
    const x = (value: number) => 34 + (value - state.min) / (state.max - state.min || 1) * 252;
    aria = t("topicModel", { kind: t("models.numberLineRange", { min: state.min, max: state.max }) });
    content = <><line x1="34" y1="90" x2="286" y2="90" stroke={ink} strokeWidth="4" />{Array.from({ length: 9 }, (_, i) => { const v = state.min + i * (state.max - state.min) / 8; return <line key={i} x1={x(v)} y1="80" x2={x(v)} y2="100" stroke={muted} />; })}<circle cx={x(state.showLanding ? result : state.start)} cy="90" r="8" fill={accent} />{state.showLanding && <text x={x(result)} y="62" textAnchor="middle" fill={ink}>{result}</text>}</>;
  } else if (kind === "place_value") {
    const state = raw as StateFor<"place_value">;
    const value = placeValueNumber(state.places);
    aria = t("topicModel", { kind: t("models.placeValue", { value }) });
    content = <>{state.places.map((place, i) => <g key={i}><rect x={34 + i * 48} y="48" width="38" height="68" rx="3" fill="var(--teaching-scene-violet-100)" stroke={accent} /><text x={53 + i * 48} y="84" textAnchor="middle" fill={ink} fontSize={miniFontSize(16)}>{place.count}</text><text x={53 + i * 48} y="135" textAnchor="middle" fill={muted} fontSize={miniFontSize(10)}>10^{place.power}</text></g>)}</>;
  } else if (kind === "tape_diagram") {
    const state = raw as StateFor<"tape_diagram">;
    const value = tapeDiagramResult(state);
    aria = t("topicModel", { kind: t("models.tapeTotal", { value }) });
    content = <><rect x="42" y="52" width="105" height="44" fill="var(--teaching-scene-violet-100)" stroke={accent} strokeWidth="2" /><rect x="147" y="52" width="125" height="44" fill="var(--teaching-scene-violet-200)" stroke={accent} strokeWidth="2" /><text x="94" y="80" textAnchor="middle">{state.a}</text><text x="208" y="80" textAnchor="middle">{state.b}</text><text x="160" y="139" textAnchor="middle" fill={ink}>{state.showResult ? value : "?"}</text></>;
  } else if (kind === "fraction_ops") {
    const state = raw as StateFor<"fraction_ops">;
    const result = fractionOperationResult(state);
    aria = t("topicModel", { kind: t("models.fractionOperation", { op: state.op }) });
    content = <><rect x="48" y="55" width="224" height="54" fill="white" stroke={accent} strokeWidth="3" /><line x1="48" y1="82" x2="272" y2="82" stroke={ink} strokeWidth="2" /><text x="160" y="45" textAnchor="middle" fontSize={miniFontSize(18)}>{state.a.numerator}/{state.a.denominator}{state.b ? ` ${state.op} ${state.b.numerator}/${state.b.denominator}` : ""}</text>{state.showResult && <text x="160" y="145" textAnchor="middle">{result.numerator}/{result.denominator}</text>}</>;
  } else if (kind === "area_model") {
    const state = raw as StateFor<"area_model">;
    const result = areaModelResult(state);
    const rows = Math.min(12, state.rows);
    const columns = Math.min(12, state.columns);
    aria = t("topicModel", { kind: `${state.view}: ${result}` });
    content = <>{Array.from({ length: rows * columns }, (_, i) => <rect key={i} x={40 + (i % columns) * 20} y={28 + Math.floor(i / columns) * 12} width="18" height="10" fill={accent} fillOpacity="0.55" stroke="white" />)}{(state.rows > 12 || state.columns > 12) && <text x="160" y="168" textAnchor="middle" fontSize={miniFontSize(12)}>{state.rows} × {state.columns}</text>}{state.showResult && <text x="160" y="160" textAnchor="middle" fill={ink}>{result}</text>}</>;
  } else if (kind in BATCH_TWO_SCENES) {
    const BatchTwoRenderer = BATCH_TWO_SCENES[kind as BatchTwoSceneKind];
    const state = raw as Record<string, unknown>;
    const detail = (state.logic ?? state.finance ?? state) as Record<string, unknown>;
    const focus = String(state.focus ?? detail.focus ?? "model");
    const facts = [detail.a, detail.b, detail.c, detail.values]
      .filter((value) => value !== undefined)
      .map((value) => Array.isArray(value) ? value.flat().join(", ") : String(value))
      .join("; ");
    aria = state.showAnswer === true
      ? t("models.revealedResult", { kind, focus, answer: String(state.answer ?? "") })
      : facts
        ? t("models.workspaceForValues", { kind, focus, facts })
        : t("models.workspaceFor", { kind, focus });
    content = <BatchTwoRenderer state={raw} mini={mini} largeText={largeText} />;
  } else if (kind === "array") {
    const state = raw as StateFor<"array">;
    const equation = arrayLabel(state);
    aria = state.showEquation && equation
      ? t("arrayEquation", { equation })
      : t("array", { rows: state.rows, columns: state.columns });
    const cols = state.columns as number;
    const dotCount = state.filledRows * cols;
    content = <>
      {Array.from({ length: state.rows * cols }, (_, i) => <circle key={i} cx={44 + (i % cols) * Math.min(30, 230 / Math.max(1, cols - 1))} cy={34 + Math.floor(i / cols) * Math.min(25, 120 / Math.max(1, state.rows - 1))} r="7" fill={Math.floor(i / cols) < state.filledRows ? accent : "white"} stroke={ink} strokeWidth="2" data-array-cell={i} />)}
      {state.showEquation && arrayLabel(state) && <text x="160" y="166" textAnchor="middle" fill={accent} fontSize={miniFontSize(17)} fontWeight="700" data-testid="array-equation">{arrayLabel(state)}</text>}
      <text x="160" y="18" textAnchor="middle" fill={muted} fontSize={miniFontSize(12)} data-filled-cells={dotCount}>{t("models.rowsFilled", { filled: state.filledRows, rows: state.rows })}</text>
    </>;
  } else {
    aria = t("models.unsupported");
    content = null;
  }

  return <svg {...common} aria-label={aria} data-kind={kind} data-testid="math-scene-view" data-scale={scale}>{content}</svg>;
}
