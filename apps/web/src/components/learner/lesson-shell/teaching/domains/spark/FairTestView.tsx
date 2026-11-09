"use client";

import * as React from "react";
import { useTranslations } from "next-intl";

export interface SparkState {
  view: "notebook" | "fair_test" | "claim_map" | "criteria"; title: string; source: "simulated" | "sample" | "learner"; unit: string; outcome: string;
  setups: { name: string; factors: Record<string, string>; trials: number[] }[];
  statements: { text: string; type: "observation" | "inference" }[];
  evidence: { text: string; relevant: boolean; supports: boolean }[];
  claimText: string;
  criteria: { name: string; limit: number; direction: "at_most" | "at_least"; values: number[]; unit: string }[];
  derived: { factors: { name: string; changed: boolean }[]; means: number[]; ranges: number[]; verdict: "A higher" | "B higher" | "inconclusive" | "unfair"; verdictKey: "verdictHigher" | "inconclusive" | "unfair"; verdictSetup: string | null; statementLabels: string[]; qualifyingDesigns: string[] };
}
export interface SparkTask { id: string; prompt: string; state: SparkState; ask: string; choices: { label: string; feedback?: string }[]; correct: number; hints: string[]; right: string }
export interface SparkBeat { id: string; caption: string; why?: string; state: SparkState }
export interface SparkModel {
  kind: "fair_test"; construct: string; beats: SparkBeat[]; guided: SparkTask;
  misconception: { prompt: string; state: SparkState; claimHolds: boolean; feedbackYes: string; feedbackNo: string; reteach: SparkBeat[]; fresh: SparkTask };
  themes?: { variant: string; label: string; nouns: Record<string, string> }[];
}

export function FairTestView({ state, task = false }: { state: SparkState; task?: boolean }) {
  const t = useTranslations("learner.lesson.teaching.domains.spark");
  const cell = "border border-slate-300 p-2 align-top break-words";
  return <figure className="min-w-0 space-y-3 rounded-lg border border-slate-300 p-3" data-testid="spark-fair-test">
    <figcaption className="font-bold">{state.title} · {t(`${state.source}Data`)}</figcaption>
    {state.view === "notebook" ? <ul className="space-y-2">{state.statements.map((s, i) => <li key={i}><strong>{t(s.type)}: </strong>{s.text}</li>)}</ul> : <>
      <table className="w-full table-fixed text-sm"><caption className="py-2 text-start">{state.outcome} ({state.unit})</caption>
        <thead><tr><th className={cell} scope="col">{t("factor")}</th>{state.setups.map(s => <th className={cell} scope="col" key={s.name}>{s.name}</th>)}</tr></thead>
        <tbody>{state.derived.factors.map(f => <tr key={f.name} className={f.changed ? "bg-amber-50" : ""}>
          <th scope="row" className={cell}>{f.name}<span className="block text-xs">{t(f.changed ? "changed" : "keptSame")}</span></th>
          {state.setups.map(s => <td className={cell} key={s.name}>{s.factors[f.name]}</td>)}
        </tr>)}
        {Array.from({ length: Math.max(...state.setups.map(s => s.trials.length)) }, (_, i) => <tr key={`trial-${i}`}><th scope="row" className={cell}>{t("trial")} {i + 1}</th>{state.setups.map(s => <td key={s.name} className={cell}>{s.trials[i] ?? "—"} {state.unit}</td>)}</tr>)}
        {!task && <>{["mean", "range"].map((label, i) => <tr key={label}><th scope="row" className={cell}>{t(label)}</th>{(i ? state.derived.ranges : state.derived.means).map((v, j) => <td key={j} className={cell}>{i ? v : v.toFixed(1)} {state.unit}</td>)}</tr>)}</>}
        </tbody>
      </table>
      {state.view === "claim_map" && <><p>{state.claimText}</p><ul>{state.evidence.map((e, i) => <li key={i}>{e.text}</li>)}</ul></>}
      {state.view === "criteria" && <ul>{state.criteria.map(c => <li key={c.name}>{c.name}: {t(c.direction === "at_most" ? "atMost" : "atLeast")} {c.limit} {c.unit}. {state.setups.map((s, i) => `${s.name}: ${c.values[i]} ${c.unit}`).join("; ")}</li>)}</ul>}
      {!task && <p><strong>{t("verdict")}: </strong>{t(state.derived.verdictKey, { setup: state.derived.verdictSetup ?? "" })}</p>}
    </>}
  </figure>;
}
