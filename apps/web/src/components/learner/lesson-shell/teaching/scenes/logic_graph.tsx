import * as React from "react";
import { logicGraphResult } from "@aivo/lesson-shell/client";
import type { BatchTwoSceneProps } from "./BatchTwoScene";

type Detail = Parameters<typeof logicGraphResult>[0];
type State = { logic?: Detail; showAnswer?: boolean };

export function LogicGraphScene({ state: raw, mini = false }: Omit<BatchTwoSceneProps, "kind">) {
  const state = raw as State;
  const detail = state.logic;
  if (!detail) return null;
  const [a = 0, b = 0, n = 0] = detail.values;
  const show = state.showAnswer === true;
  const result = show ? logicGraphResult(detail) : "";
  const font = mini ? 9 : 12;
  if (detail.focus === "venn_sets") {
    const counts = { outside: 0, a: 0, both: 0, b: 0 };
    const elements = show ? Array.from({ length: a }, (_, i) => i + 1).map((value) => {
      const inA = value % 2 === 0;
      const inB = value % 3 === 0;
      const region = inA && inB ? "both" : inA ? "a" : inB ? "b" : "outside";
      const x = { outside: 42, a: 103, both: 160, b: 217 }[region];
      const y = 73 + counts[region]++ * 20;
      return <text key={value} x={x} y={y} textAnchor="middle" fontSize={font}>{value}</text>;
    }) : null;
    return <svg viewBox="0 0 320 180" role="img" aria-label="Venn diagram workspace" className="h-auto w-full">
      <rect x="10" y="20" width="300" height="145" rx="10" fill="#f8fafc" stroke="#475569" />
      <text x="160" y="38" textAnchor="middle" fontSize={font}>Universe: 1–{a}</text>
      <circle cx="128" cy="100" r="48" fill="#c4b5fd55" stroke="#6d28d9" strokeWidth="2" />
      <circle cx="192" cy="100" r="48" fill="#93c5fd55" stroke="#1d4ed8" strokeWidth="2" />
      <text x="100" y="57" textAnchor="middle" fontSize={font}>A: even</text><text x="220" y="57" textAnchor="middle" fontSize={font}>B: ×3</text>
      {elements}<text x="160" y="155" textAnchor="middle" fontSize={font}>{show ? `A ∩ B = ${result}` : "Place values in both sets."}</text>
    </svg>;
  }
  if (detail.focus === "truth_table") {
    return <svg viewBox="0 0 320 180" role="img" aria-label="Implication truth table workspace" className="h-auto w-full">
      <text x="160" y="25" textAnchor="middle" fontSize={font + 2} fontWeight="700">Implication truth table</text>
      {[["p", 55], ["q", 145], ["p → q", 245]].map(([label, x]) => <text key={label} x={Number(x)} y="49" textAnchor="middle" fontSize={font}>{label}</text>)}
      {[[1, 1], [1, 0], [0, 1], [0, 0]].map(([p, q], index) => {
        const y = 72 + index * 23;
        const answer = logicGraphResult({ ...detail, values: [p!, q!] });
        const target = p === a && q === b;
        return <g key={`${p}${q}`}><rect x="25" y={y - 15} width="270" height="20" rx="4" fill={target ? "#ede9fe" : "white"} stroke="#cbd5e1" />
          <text x="55" y={y} textAnchor="middle" fontSize={font}>{p ? "T" : "F"}</text><text x="145" y={y} textAnchor="middle" fontSize={font}>{q ? "T" : "F"}</text>
          <text x="245" y={y} textAnchor="middle" fontSize={font}>{show ? answer.toUpperCase() : ""}</text></g>;
      })}
    </svg>;
  }
  if (detail.focus === "conditional") {
    const [p = "p", q = "q"] = detail.text;
    return <svg viewBox="0 0 320 180" role="img" aria-label="Conditional statement workspace" className="h-auto w-full">
      <rect x="18" y="48" width="125" height="42" rx="7" fill="#ede9fe" stroke="#6d28d9" />
      <rect x="177" y="48" width="125" height="42" rx="7" fill="#dbeafe" stroke="#1d4ed8" />
      <text x="80" y="74" textAnchor="middle" fontSize={font}>{p.includes("4") ? "multiple of 4" : p}</text><text x="160" y="74" textAnchor="middle" fontSize={font + 2}>→</text><text x="239" y="74" textAnchor="middle" fontSize={font}>{q.includes("even") ? "even" : q}</text>
      <text x="160" y="122" textAnchor="middle" fontSize={font}>{show ? result : "Test the converse with a counterexample."}</text>
      {show && <text x="160" y="147" textAnchor="middle" fontSize={font}>Counterexample: {a}</text>}
    </svg>;
  }
  if (detail.focus === "shortest_path") {
    const points: Record<string, [number, number]> = { A: [40, 90], B: [105, 45], C: [105, 135], D: [205, 135], E: [275, 90] };
    const path = show ? result.split(" (")[0]!.split(" → ") : [];
    const pathEdges = new Set(path.slice(1).map((to, i) => [path[i], to].sort().join("-")));
    return <svg viewBox="0 0 320 180" role="img" aria-label="Weighted route graph workspace" className="h-auto w-full">
      {detail.edges.map(([from, to, weight], index) => {
        const [x1, y1] = points[from] ?? [30, 30]; const [x2, y2] = points[to] ?? [290, 150];
        const highlighted = pathEdges.has([from, to].sort().join("-"));
        return <g key={index}><line x1={x1} y1={y1} x2={x2} y2={y2} stroke={highlighted ? "#16a34a" : "#64748b"} strokeWidth={highlighted ? 4 : 2} />
          <text x={(x1 + x2) / 2} y={(y1 + y2) / 2 - 5} textAnchor="middle" fontSize={font}>{weight}</text></g>;
      })}
      {detail.nodes.map((node) => { const [x, y] = points[node] ?? [30, 30]; return <g key={node}><circle cx={x} cy={y} r="15" fill="white" stroke="#4f46e5" strokeWidth="2" /><text x={x} y={y + 4} textAnchor="middle" fontSize={font}>{node}</text></g>; })}
      <text x="160" y="170" textAnchor="middle" fontSize={font}>{show ? `Shortest: ${result}` : "Compare every route's total weight."}</text>
    </svg>;
  }
  if (detail.focus === "recursion_trace") {
    return <svg viewBox="0 0 320 180" role="img" aria-label="Recursion trace table" className="h-auto w-full">
      <text x="160" y="25" textAnchor="middle" fontSize={font + 2} fontWeight="700">Term trace: start {a}, add {b}</text>
      {Array.from({ length: n }, (_, i) => i + 1).map((index) => { const y = 52 + (index - 1) * Math.min(19, 100 / n); const value = index === 1 ? a : show ? a + (index - 1) * b : "—"; return <g key={index}><rect x="48" y={y - 12} width="224" height="18" fill={index === n ? "#ede9fe" : "white"} stroke="#cbd5e1" /><text x="110" y={y} textAnchor="middle" fontSize={font}>a{index}</text><text x="210" y={y} textAnchor="middle" fontSize={font}>{value}</text></g>; })}
    </svg>;
  }
  return <svg viewBox="0 0 320 180" role="img" aria-label="Pattern and proof workspace" className="h-auto w-full">
    <text x="160" y="25" textAnchor="middle" fontSize={font + 2} fontWeight="700">Test cases are evidence, not a proof</text>
    {Array.from({ length: 4 }, (_, i) => { const value = n + i; return <g key={value}><rect x={20 + i * 70} y="58" width="64" height="45" rx="5" fill="white" stroke="#64748b" /><text x={52 + i * 70} y="77" textAnchor="middle" fontSize={font}>n={value}</text><text x={52 + i * 70} y="93" textAnchor="middle" fontSize={font}>{value * value + value + 41}</text></g>; })}
    <text x="160" y="137" textAnchor="middle" fontSize={font}>{show ? result : "Find a counterexample before claiming always."}</text>
  </svg>;
}
