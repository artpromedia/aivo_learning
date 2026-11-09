import * as React from "react";
import { financeLedgerResult, financeLedgerTimeline } from "@aivo/lesson-shell/client";
import type { BatchTwoSceneProps } from "./sceneTypes";

type Detail = Parameters<typeof financeLedgerResult>[0];
type State = { finance?: Detail; showAnswer?: boolean };
const money = (cents: number) => `${cents < 0 ? "−" : ""}$${Math.floor(Math.abs(cents) / 100)}.${String(Math.abs(cents) % 100).padStart(2, "0")}`;
const titles: Record<string, string> = {
  make_change: "Making change", budget: "Budget", discount_tax: "Discount and tax",
  simple_interest: "Simple interest", compound_interest: "Compound interest",
  loan_total: "Loan repayment", inflation: "Inflation", insurance_ev: "Insurance and expected loss",
};

export function FinanceLedgerScene({ state: raw, mini = false }: Omit<BatchTwoSceneProps, "kind">) {
  const state = raw as State;
  const detail = state.finance;
  if (!detail) return null;
  const [a = 0, b = 0, c = 0] = detail.values;
  const show = state.showAnswer === true;
  const result = financeLedgerResult(detail);
  const font = mini ? 9 : 12;
  const row = (label: string, value: string, index: number) => <g key={label}>
    <rect x="25" y={44 + index * 21} width="270" height="19" rx="3" fill={index % 2 ? "#f8fafc" : "white"} stroke="#cbd5e1" />
    <text x="38" y={58 + index * 21} fontSize={font}>{label}</text><text x="280" y={58 + index * 21} textAnchor="end" fontSize={font}>{value}</text>
  </g>;
  if (["simple_interest", "compound_interest", "inflation", "loan_total"].includes(detail.focus)) {
    const timeline = financeLedgerTimeline(detail);
    const shown = timeline.length > 5 ? [...timeline.slice(0, 2), ...timeline.slice(-3)] : timeline;
    return <svg viewBox="0 0 320 180" role="img" aria-label="Money timeline workspace" className="h-auto w-full">
      <text x="160" y="23" textAnchor="middle" fontSize={font + 2} fontWeight="700">{titles[detail.focus] ?? "Money timeline"}</text>
      <text x="160" y="40" textAnchor="middle" fontSize={font}>Starting amount {money(a)} · rate {b / 100}%</text>
      {shown.map((point, index) => row(`${detail.focus === "loan_total" ? "Payment" : "Year"} ${point.period}`, show ? money(point.balanceCents) : point.period === 0 ? money(a) : "—", index))}
      {detail.focus === "loan_total" && <text x="160" y="169" textAnchor="middle" fontSize={font}>{c} equal payments · total {show ? money(result) : "?"}</text>}
    </svg>;
  }
  if (detail.focus === "discount_tax" || detail.focus === "insurance_ev") {
    const leftLabel = detail.focus === "discount_tax" ? "Original price" : "Expected loss";
    const rightLabel = detail.focus === "discount_tax" ? "After discount + tax" : "Insurance premium";
    const leftValue = detail.focus === "discount_tax" ? a : result;
    const rightValue = detail.focus === "discount_tax" ? result : c;
    return <svg viewBox="0 0 320 180" role="img" aria-label="Side-by-side money scenario comparison" className="h-auto w-full">
      <text x="160" y="28" textAnchor="middle" fontSize={font + 2} fontWeight="700">{titles[detail.focus] ?? "Compare scenarios"}</text>
      {[{ x: 22, label: leftLabel, value: leftValue }, { x: 166, label: rightLabel, value: rightValue }].map((item) => <g key={item.label}>
        <rect x={item.x} y="55" width="132" height="82" rx="8" fill="#f8fafc" stroke="#64748b" />
        <text x={item.x + 66} y="82" textAnchor="middle" fontSize={font}>{item.label}</text>
        <text x={item.x + 66} y="112" textAnchor="middle" fontSize={font + 2}>{show || item.label === "Original price" || item.label === "Insurance premium" ? money(item.value) : "—"}</text>
      </g>)}
      {detail.focus === "insurance_ev" && <text x="160" y="164" textAnchor="middle" fontSize={font}>{show ? `${money(result)} expected loss vs ${money(c)} premium` : "Compare expected loss with the premium."}</text>}
    </svg>;
  }
  const lines: [string, string][] = detail.focus === "make_change"
    ? [["Price", money(a)], ["Paid", money(b)], ["Change", show ? money(result) : "—"]]
    : detail.focus === "budget"
      ? [["Income", money(a)], ...detail.values.slice(2).map((value, i) => [`Expense ${i + 1}`, money(value)] as [string, string]), ["Savings goal", money(b)], ["Remaining", show ? money(result) : "—"]]
      : detail.focus === "discount_tax"
        ? [["Price", money(a)], ["Discount", `${b / 100}%`], ["Tax after discount", `${c / 100}%`], ["Final total", show ? money(result) : "—"]]
        : detail.focus === "insurance_ev"
          ? [["Loss if event occurs", money(a)], ["Event probability", `${b / 100}%`], ["Expected loss", show ? money(result) : "—"], ["Premium", money(c)]]
          : [["Principal", money(a)], ["Rate", `${b / 100}%`], ["Time", `${c} years`], ["Result", show ? money(result) : "—"]];
  return <svg viewBox="0 0 320 180" role="img" aria-label="Money ledger workspace" className="h-auto w-full">
    <text x="160" y="25" textAnchor="middle" fontSize={font + 2} fontWeight="700">{titles[detail.focus] ?? "Money plan"}</text>
    {lines.slice(0, 6).map(([label, value], index) => row(label, value, index))}
  </svg>;
}
