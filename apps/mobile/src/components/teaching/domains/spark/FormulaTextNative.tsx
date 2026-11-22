import * as React from "react";
import { Text } from "../../../ApprovedType";

export interface Formula { formula: string; parts: { text: string; subscript: boolean }[] }
const SUBSCRIPT_TEST_ID = "chemical-subscript";
const SUBSCRIPT_DIGITS = "₀₁₂₃₄₅₆₇₈₉";
export function FormulaTextNative({ text, formulas = [] }: { text: string; formulas?: Formula[] }) {
  const unique = [...new Map(formulas.map(f => [f.formula, f])).values()].sort((a, b) => b.formula.length - a.formula.length);
  if (!unique.length) return <>{text}</>;
  const pattern = new RegExp(`(${unique.map(f => f.formula.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("|")})`, "g");
  return <>{text.split(pattern).map((part, i) => { const f = unique.find(f => f.formula === part); return f ? <Text key={i} accessibilityLabel={f.formula}>{f.parts.map((p, j) => <Text key={j} testID={p.subscript ? SUBSCRIPT_TEST_ID : undefined}>{p.subscript ? p.text.replace(/\d/g, d => SUBSCRIPT_DIGITS[Number(d)]!) : p.text}</Text>)}</Text> : <React.Fragment key={i}>{part}</React.Fragment>; })}</>;
}
