import * as React from "react";

export type BatchTwoSceneKind =
  | "ratio_table" | "expression" | "function_family" | "probability" | "transformation"
  | "solid_figure" | "circle_measure" | "right_triangle" | "proof_steps" | "unit_circle"
  | "vector_plane" | "matrix_grid" | "rate_of_change" | "logic_graph" | "finance_ledger";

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
  logic_graph: "Logic and graph reasoning",
  finance_ledger: "Financial ledger",
};

function display(value: unknown): string {
  if (Array.isArray(value)) return value.map((item) => Array.isArray(item) ? `[${item.join(", ")}]` : String(item)).join("  ");
  return String(value ?? "");
}

function specialLines(kind: BatchTwoSceneKind, detail: Record<string, unknown>, state: Record<string, unknown>): string[] {
  const focus = String(detail.focus);
  const values = Array.isArray(detail.values) ? detail.values.map(Number) : [];
  const [a = 0, b = 0, c = 0] = values;
  const answer = state.showAnswer ? String(state.answer ?? "") : "";
  const money = (cents: number) => `$${Math.floor(cents / 100)}.${String(cents % 100).padStart(2, "0")}`;
  const percent = (basisPoints: number) => `${basisPoints / 100}%`;
  if (kind === "logic_graph") {
    if (focus === "venn_sets") {
      const setA = Array.from({ length: a }, (_, i) => i + 1).filter((n) => n % 2 === 0);
      const setB = Array.from({ length: a }, (_, i) => i + 1).filter((n) => n % 3 === 0);
      return [`Universe: 1–${a}`, `A (even): {${setA.join(", ")}}`, `B (multiples of 3): {${setB.join(", ")}}`, answer ? `A ∩ B = ${answer}` : "Find A ∩ B."];
    }
    if (focus === "conditional") return [`p: ${String((detail.text as string[])[0])}`, `q: ${String((detail.text as string[])[1])}`, `Test ${a}`, answer ? answer : "Check whether the converse holds."];
    if (focus === "truth_table") return state.showAnswer
      ? ["p  q  p → q", "T  T  T", "T  F  F", "F  T  T", "F  F  T"]
      : [`p=${a ? "T" : "F"}, q=${b ? "T" : "F"}`, "Find the value of p → q."];
    if (focus === "recursion_trace") return [`a₁ = ${a}`, `Add ${b} each step`, `Find a${c}`, answer ? `a${c} = ${answer}` : "Count n − 1 steps from a₁."];
    if (focus === "shortest_path") {
      const edges = detail.edges as [string, string, number][];
      const first = edges.slice(0, 2).map(([from, to, weight]) => `${from}–${to}:${weight}`).join(", ");
      const second = edges.slice(2).map(([from, to, weight]) => `${from}–${to}:${weight}`).join(", ");
      return [`Nodes: ${(detail.nodes as string[]).join(", ")}`, first, second, answer ? `Shortest: ${answer}` : "Compare total route weights."];
    }
    return [`Check n = ${a} to ${b}`, "Claim: n² + n + 41 is always prime.", answer || "Look for a counterexample."];
  }
  if (focus === "make_change") return [`Price: ${money(a)}`, `Paid: ${money(b)}`, answer ? `Change: ${answer}` : "Subtract using cents."];
  if (focus === "budget") return [`Income: ${money(a)}`, `Expenses: ${detail.values instanceof Array ? (detail.values as number[]).slice(2).map(money).join(", ") : ""}`, `Savings goal: ${money(b)}`, answer ? `Left: ${answer}` : "Subtract expenses and the goal."];
  if (focus === "discount_tax") return [`Price: ${money(a)}`, `Discount: ${percent(b)}; tax: ${percent(c)}`, answer ? `Total after tax: ${answer}` : "Apply tax after the discount."];
  if (focus === "simple_interest") return [`Principal: ${money(a)}`, `Rate: ${percent(b)} for ${c} years`, answer ? `Interest: ${answer}` : "Simple interest uses P × r × t."];
  if (focus === "compound_interest") return [`Principal: ${money(a)}`, `Rate: ${percent(b)} for ${c} years`, answer ? `Balance: ${answer}` : "Compound once each year."];
  if (focus === "loan_total") return [`Principal: ${money(a)}`, `Monthly rate: ${percent(b)}`, `${c} equal payments`, answer ? `Total paid: ${answer}` : "Compute the payment, then multiply by n."];
  if (focus === "inflation") return [`Starting cost: ${money(a)}`, `Rate: ${percent(b)} for ${c} years`, answer ? `Future cost: ${answer}` : "Compound the yearly rate."];
  return [`Loss: ${money(a)}`, `Chance: ${percent(b)}; premium: ${money(c)}`, `Preference: ${String((detail.text as string[])[0]).replace("_", "-")}`, answer ? `Expected loss: ${answer}` : "Compare expected loss with premium."];
}

export function BatchTwoScene({ kind, state: raw, mini = false, largeText = false }: BatchTwoSceneProps) {
  const state = raw as Record<string, unknown>;
  const special = (kind === "logic_graph" ? state.logic : kind === "finance_ledger" ? state.finance : null) as Record<string, unknown> | null;
  const lines = special
    ? specialLines(kind, special, state)
    : kind === "transformation"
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
