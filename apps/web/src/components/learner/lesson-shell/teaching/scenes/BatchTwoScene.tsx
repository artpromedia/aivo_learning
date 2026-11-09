import * as React from "react";

export type BatchTwoSceneKind =
  | "ratio_table" | "expression" | "function_family" | "probability" | "transformation"
  | "solid_figure" | "circle_measure" | "right_triangle" | "proof_steps" | "unit_circle"
  | "vector_plane" | "matrix_grid" | "rate_of_change";

export interface BatchTwoSceneProps {
  kind: BatchTwoSceneKind;
  state: unknown;
  mini?: boolean;
  largeText?: boolean;
}

const TITLES: Record<BatchTwoSceneKind, string> = {
  ratio_table: "Matching quantities",
  expression: "Expression steps",
  function_family: "Input and output",
  probability: "Possible outcomes",
  transformation: "Shape and image",
  solid_figure: "Solid figure",
  circle_measure: "Circle measure",
  right_triangle: "Right triangle",
  proof_steps: "Statement and reason",
  unit_circle: "Unit-circle point",
  vector_plane: "Vector or complex number",
  matrix_grid: "Matrix",
  rate_of_change: "Change in a function",
};

function display(value: unknown): string {
  if (Array.isArray(value)) return value.map((item) => Array.isArray(item) ? `[${item.join(", ")}]` : String(item)).join("  ");
  return String(value ?? "");
}

export function BatchTwoScene({ kind, state: raw, mini = false, largeText = false }: BatchTwoSceneProps) {
  const state = raw as Record<string, unknown>;
  const lines = kind === "transformation"
    ? [`Start: ${display(state.points)}`, `Image: ${display(state.imagePoints)}`]
    : kind === "expression" && Array.isArray(state.ledger)
      ? state.ledger.flatMap((row) => {
        const item = row as { expression: string; reason: string };
        return [item.expression, item.reason];
      })
      : kind === "matrix_grid"
        ? [display(state.a), display(state.b)]
        : state.values
          ? [display(state.values), state.showAnswer ? `Answer: ${display(state.answer)}` : "Use the values and the rule."]
          : [display(state.a), display(state.b), state.showAnswer ? `Answer: ${display(state.answer)}` : "Use the values and the rule."];
  const fontSize = mini ? 24 : largeText ? 17 : 14;
  return <>
    <rect x="18" y="20" width="284" height="140" rx="12" fill="#f5f3ff" stroke="#7c3aed" strokeWidth="2" />
    <text x="160" y="43" textAnchor="middle" fill="#4c1d95" fontSize={mini ? 20 : 13} fontWeight="700">{TITLES[kind]}</text>
    {lines.slice(0, 5).map((line, index) => <text key={`${line}-${index}`} x="160" y={68 + index * (mini ? 18 : 19)} textAnchor="middle" fill="#1f2937" fontSize={fontSize}>{line.length > (mini ? 20 : 34) ? `${line.slice(0, mini ? 18 : 32)}…` : line}</text>)}
    {kind === "probability" && <><rect x="48" y="142" width="224" height="7" rx="3" fill="#ddd6fe" /><rect x="48" y="142" width={224 * Math.max(0, Math.min(1, Number(state.b ?? 0) / Math.max(1, Number(state.a ?? 1))))} height="7" rx="3" fill="#7c3aed" /></>}
    {kind === "circle_measure" && <circle cx="160" cy="112" r="35" fill="none" stroke="#7c3aed" strokeWidth="2" />}
    {kind === "right_triangle" && <path d="M 96 138 L 224 138 L 224 66 Z" fill="#ddd6fe" stroke="#7c3aed" strokeWidth="2" />}
    {kind === "solid_figure" && <path d="M 108 122 L 108 82 L 160 54 L 212 82 L 212 122 Z M 108 82 L 160 108 L 212 82 M 160 108 L 160 54" fill="none" stroke="#7c3aed" strokeWidth="2" />}
  </>;
}
