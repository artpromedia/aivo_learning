"use client";
import * as React from "react";

export interface Formula { formula: string; parts: { text: string; subscript: boolean }[] }
export function FormulaText({ text, formulas = [] }: { text: string; formulas?: Formula[] }) {
  const unique = [...new Map(formulas.map(f => [f.formula, f])).values()].sort((a, b) => b.formula.length - a.formula.length);
  if (!unique.length) return <>{text}</>;
  const pattern = new RegExp(`(${unique.map(f => f.formula.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("|")})`, "g");
  return <>{text.split(pattern).map((part, i) => { const f = unique.find(f => f.formula === part); return f ? <span key={i} aria-label={f.formula}>{f.parts.map((p, j) => p.subscript ? <sub key={j}>{p.text}</sub> : <React.Fragment key={j}>{p.text}</React.Fragment>)}</span> : <React.Fragment key={i}>{part}</React.Fragment>; })}</>;
}
