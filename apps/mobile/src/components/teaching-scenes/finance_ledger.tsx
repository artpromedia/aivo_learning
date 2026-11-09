import * as React from "react";
import Svg, { Rect, Text as SvgText } from "react-native-svg";
import { financeLedgerResult, financeLedgerTimeline } from "@aivo/lesson-shell/client";
import { useTranslations } from "@mobile/i18n";
import type { BatchTwoNativeSceneProps } from "./types";

type Detail = Parameters<typeof financeLedgerResult>[0];
type State = { finance?: Detail; showAnswer?: boolean };
const money = (cents: number) => `${cents < 0 ? "−" : ""}$${Math.floor(Math.abs(cents) / 100)}.${String(Math.abs(cents) % 100).padStart(2, "0")}`;
const titles: Record<string, string> = {
  make_change: "Making change", budget: "Budget", discount_tax: "Discount and tax",
  simple_interest: "Simple interest", compound_interest: "Compound interest",
  loan_total: "Loan repayment", inflation: "Inflation", insurance_ev: "Insurance and expected loss",
};
export function FinanceLedgerSceneNative({ state: raw, mini = false }: BatchTwoNativeSceneProps) {
  const t = useTranslations("learner.lesson.teaching.domains.nova");
  const state = raw as State;
  const detail = state.finance;
  if (!detail) return null;
  const [a = 0, b = 0, c = 0] = detail.values;
  const show = state.showAnswer === true;
  const result = financeLedgerResult(detail);
  const size = mini ? 9 : 12;
  const row = (label: string, value: string, index: number) => <React.Fragment key={label}>
    <Rect x="25" y={44 + index * 21} width="270" height="19" rx="3" fill={index % 2 ? "#f8fafc" : "white"} stroke="#cbd5e1" />
    <SvgText x="38" y={58 + index * 21} fontSize={size}>{label}</SvgText><SvgText x="280" y={58 + index * 21} textAnchor="end" fontSize={size}>{value}</SvgText>
  </React.Fragment>;
  if (["simple_interest", "compound_interest", "inflation", "loan_total"].includes(detail.focus)) {
    const timeline = financeLedgerTimeline(detail);
    const shown = timeline.length > 5 ? [...timeline.slice(0, 2), ...timeline.slice(-3)] : timeline;
    return <Svg viewBox="0 0 320 180" width="100%" height={mini ? 90 : 180} accessibilityRole="image" accessibilityLabel={t("balanceTimelineWorkspace")}>
      <SvgText x="160" y="23" textAnchor="middle" fontSize={size + 2}>{titles[detail.focus] ?? "Money timeline"}</SvgText>
      <SvgText x="160" y="40" textAnchor="middle" fontSize={size}>Start {money(a)} · rate {b / 100}%</SvgText>
      {shown.map((point, index) => row(`${detail.focus === "loan_total" ? "Payment" : "Year"} ${point.period}`, show ? money(point.balanceCents) : point.period === 0 ? money(a) : "—", index))}
      {detail.focus === "loan_total" && <SvgText x="160" y="169" textAnchor="middle" fontSize={size}>{c} payments · total {show ? money(result) : "?"}</SvgText>}
    </Svg>;
  }
  if (detail.focus === "discount_tax" || detail.focus === "insurance_ev") {
    const leftLabel = detail.focus === "discount_tax" ? "Original price" : "Expected loss";
    const rightLabel = detail.focus === "discount_tax" ? "After discount + tax" : "Insurance premium";
    const leftValue = detail.focus === "discount_tax" ? a : result;
    const rightValue = detail.focus === "discount_tax" ? result : c;
    return <Svg viewBox="0 0 320 180" width="100%" height={mini ? 90 : 180} accessibilityRole="image" accessibilityLabel={t("scenarioComparisonWorkspace")}>
      <SvgText x="160" y="28" textAnchor="middle" fontSize={size + 2}>{titles[detail.focus] ?? "Compare scenarios"}</SvgText>
      {[{ x: 22, label: leftLabel, value: leftValue }, { x: 166, label: rightLabel, value: rightValue }].map((item) => <React.Fragment key={item.label}>
        <Rect x={item.x} y="55" width="132" height="82" rx="8" fill="#f8fafc" stroke="#64748b" />
        <SvgText x={item.x + 66} y="82" textAnchor="middle" fontSize={size}>{item.label}</SvgText>
        <SvgText x={item.x + 66} y="112" textAnchor="middle" fontSize={size + 2}>{show || item.label === "Original price" || item.label === "Insurance premium" ? money(item.value) : "—"}</SvgText>
      </React.Fragment>)}
      {detail.focus === "insurance_ev" && <SvgText x="160" y="164" textAnchor="middle" fontSize={size}>{show ? `${money(result)} expected loss vs ${money(c)} premium` : "Compare expected loss with the premium"}</SvgText>}
    </Svg>;
  }
  const lines: [string, string][] = detail.focus === "make_change"
    ? [["Price", money(a)], ["Paid", money(b)], ["Change", show ? money(result) : "—"]]
    : detail.focus === "budget"
      ? [["Income", money(a)], ...detail.values.slice(2).map((value, i) => [`Expense ${i + 1}`, money(value)] as [string, string]), ["Savings goal", money(b)], ["Remaining", show ? money(result) : "—"]]
      : detail.focus === "discount_tax"
        ? [["Price", money(a)], ["Discount", `${b / 100}%`], ["Tax", `${c / 100}%`], ["Final total", show ? money(result) : "—"]]
        : detail.focus === "insurance_ev"
          ? [["Loss if event occurs", money(a)], ["Probability", `${b / 100}%`], ["Expected loss", show ? money(result) : "—"], ["Premium", money(c)]]
          : [["Principal", money(a)], ["Rate", `${b / 100}%`], ["Time", `${c} years`], ["Result", show ? money(result) : "—"]];
  return <Svg viewBox="0 0 320 180" width="100%" height={mini ? 90 : 180} accessibilityRole="image" accessibilityLabel={t("moneyLedgerWorkspace")}>
    <SvgText x="160" y="25" textAnchor="middle" fontSize={size + 2}>{titles[detail.focus] ?? "Money plan"}</SvgText>
    {lines.slice(0, 6).map(([label, value], index) => row(label, value, index))}
  </Svg>;
}
