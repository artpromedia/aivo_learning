import * as React from "react";
import Svg, { Circle, Line, Rect, Text as SvgText } from "react-native-svg";
import { logicGraphResult } from "@aivo/lesson-shell/client";
import { useTranslations } from "@mobile/i18n";
import type { BatchTwoNativeSceneProps } from "./types";

type Detail = Parameters<typeof logicGraphResult>[0];
type State = { logic?: Detail; showAnswer?: boolean };
export function LogicGraphSceneNative({ state: raw, mini = false }: BatchTwoNativeSceneProps) {
  const t = useTranslations("learner.lesson.teaching.domains.nova");
  const state = raw as State;
  const detail = state.logic;
  if (!detail) return null;
  const [a = 0, b = 0, n = 0] = detail.values;
  const show = state.showAnswer === true;
  const result = show ? logicGraphResult(detail) : "";
  const size = mini ? 10 : 13;
  const points: Record<string, [number, number]> = { A: [40, 90], B: [105, 45], C: [105, 135], D: [205, 135], E: [275, 90] };
  const vennElements = show && detail.focus === "venn_sets" ? (() => {
    const counts = { outside: 0, a: 0, both: 0, b: 0 };
    return Array.from({ length: a }, (_, i) => i + 1).map((value) => {
      const inA = value % 2 === 0; const inB = value % 3 === 0;
      const region = inA && inB ? "both" : inA ? "a" : inB ? "b" : "outside";
      const x = { outside: 42, a: 103, both: 160, b: 217 }[region];
      return <SvgText key={value} x={x} y={73 + counts[region]++ * 20} textAnchor="middle" fontSize={size}>{value}</SvgText>;
    });
  })() : null;
  if (detail.focus === "venn_sets") return <Svg viewBox="0 0 320 180" width="100%" height={mini ? 90 : 180} accessibilityRole="image" accessibilityLabel={t("vennWorkspace")}>
    <Rect x="10" y="20" width="300" height="145" rx="10" fill="#f8fafc" stroke="#475569" /><SvgText x="160" y="38" textAnchor="middle" fontSize={size}>Universe 1–{a}</SvgText>
    <Circle cx="128" cy="100" r="48" fill="#c4b5fd55" stroke="#6d28d9" strokeWidth="2" /><Circle cx="192" cy="100" r="48" fill="#93c5fd55" stroke="#1d4ed8" strokeWidth="2" />
    <SvgText x="100" y="57" textAnchor="middle" fontSize={size}>A: even</SvgText><SvgText x="220" y="57" textAnchor="middle" fontSize={size}>B: ×3</SvgText>
    {vennElements}
    <SvgText x="160" y="155" textAnchor="middle" fontSize={size}>{show ? `A ∩ B = ${result}` : "Place values in both sets"}</SvgText>
  </Svg>;
  if (detail.focus === "truth_table") return <Svg viewBox="0 0 320 180" width="100%" height={mini ? 90 : 180} accessibilityRole="image" accessibilityLabel={t("truthTableWorkspace")}>
    <SvgText x="160" y="25" textAnchor="middle" fontSize={size + 2}>p → q</SvgText>
    {[[1, 1], [1, 0], [0, 1], [0, 0]].map(([p, q], i) => {
      const y = 55 + i * 27; const answer = logicGraphResult({ ...detail, values: [p!, q!] });
      return <React.Fragment key={`${p}${q}`}><Rect x="30" y={y - 17} width="260" height="22" fill={p === a && q === b ? "#ede9fe" : "white"} stroke="#94a3b8" />
        <SvgText x="75" y={y} fontSize={size}>{p ? "T" : "F"}</SvgText><SvgText x="155" y={y} fontSize={size}>{q ? "T" : "F"}</SvgText><SvgText x="235" y={y} fontSize={size}>{show ? answer.toUpperCase() : ""}</SvgText></React.Fragment>;
    })}
  </Svg>;
  if (detail.focus === "conditional") {
    const [p = "p", q = "q"] = detail.text;
    return <Svg viewBox="0 0 320 180" width="100%" height={mini ? 90 : 180} accessibilityRole="image" accessibilityLabel={t("conditionalWorkspace")}>
      <Rect x="18" y="48" width="125" height="42" rx="7" fill="#ede9fe" stroke="#6d28d9" /><Rect x="177" y="48" width="125" height="42" rx="7" fill="#dbeafe" stroke="#1d4ed8" />
      <SvgText x="80" y="74" textAnchor="middle" fontSize={size}>{p.includes("4") ? "multiple of 4" : p}</SvgText><SvgText x="160" y="74" textAnchor="middle" fontSize={size + 2}>→</SvgText><SvgText x="239" y="74" textAnchor="middle" fontSize={size}>{q.includes("even") ? "even" : q}</SvgText>
      <SvgText x="160" y="122" textAnchor="middle" fontSize={size}>{show ? result : "Test the converse with a counterexample"}</SvgText>
      {show && <SvgText x="160" y="147" textAnchor="middle" fontSize={size}>Counterexample: {a}</SvgText>}
    </Svg>;
  }
  if (detail.focus === "shortest_path") {
    const path = show ? result.split(" (")[0]!.split(" → ") : [];
    const highlight = new Set(path.slice(1).map((to, i) => [path[i], to].sort().join("-")));
    return <Svg viewBox="0 0 320 180" width="100%" height={mini ? 90 : 180} accessibilityRole="image" accessibilityLabel={t("weightedGraphWorkspace")}>
      {detail.edges.map(([from, to, weight], i) => { const [x1, y1] = points[from] ?? [30, 30]; const [x2, y2] = points[to] ?? [290, 150]; const active = highlight.has([from, to].sort().join("-")); return <React.Fragment key={i}><Line x1={x1} y1={y1} x2={x2} y2={y2} stroke={active ? "#16a34a" : "#64748b"} strokeWidth={active ? 4 : 2} /><SvgText x={(x1 + x2) / 2} y={(y1 + y2) / 2} fontSize={size}>{weight}</SvgText></React.Fragment>; })}
      {detail.nodes.map((node) => { const [x, y] = points[node] ?? [30, 30]; return <React.Fragment key={node}><Circle cx={x} cy={y} r="15" fill="white" stroke="#4f46e5" strokeWidth="2" /><SvgText x={x} y={y + 4} textAnchor="middle" fontSize={size}>{node}</SvgText></React.Fragment>; })}
      <SvgText x="160" y="170" textAnchor="middle" fontSize={size}>{show ? result : "Compare route weights"}</SvgText>
    </Svg>;
  }
  if (detail.focus === "recursion_trace") return <Svg viewBox="0 0 320 180" width="100%" height={mini ? 90 : 180} accessibilityRole="image" accessibilityLabel={t("recursionTraceWorkspace")}>
    <SvgText x="160" y="25" textAnchor="middle" fontSize={size + 2}>Start {a}, add {b}</SvgText>
    {Array.from({ length: n }, (_, i) => i + 1).map((index) => { const y = 52 + (index - 1) * Math.min(19, 100 / n); return <React.Fragment key={index}><Rect x="48" y={y - 12} width="224" height="18" fill={index === n ? "#ede9fe" : "white"} stroke="#cbd5e1" /><SvgText x="110" y={y} textAnchor="middle" fontSize={size}>a{index}</SvgText><SvgText x="210" y={y} textAnchor="middle" fontSize={size}>{index === 1 ? a : show ? a + (index - 1) * b : "—"}</SvgText></React.Fragment>; })}
  </Svg>;
  return <Svg viewBox="0 0 320 180" width="100%" height={mini ? 90 : 180} accessibilityRole="image" accessibilityLabel={t("patternProofWorkspace")}>
    <SvgText x="160" y="25" textAnchor="middle" fontSize={size + 2}>Test cases are not a proof</SvgText>
    {Array.from({ length: 4 }, (_, i) => { const value = n + i; return <React.Fragment key={value}><Rect x={20 + i * 70} y="58" width="64" height="45" rx="5" fill="white" stroke="#64748b" /><SvgText x={52 + i * 70} y="78" textAnchor="middle" fontSize={size}>n={value}</SvgText><SvgText x={52 + i * 70} y="94" textAnchor="middle" fontSize={size}>{value * value + value + 41}</SvgText></React.Fragment>; })}
    <SvgText x="160" y="137" textAnchor="middle" fontSize={size}>{show ? result : "Find a counterexample"}</SvgText>
  </Svg>;
}
