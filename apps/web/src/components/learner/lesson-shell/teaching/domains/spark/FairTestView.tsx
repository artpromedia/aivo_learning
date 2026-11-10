"use client";

import * as React from "react";
import { useTranslations } from "next-intl";

export interface SparkState {
  gradeBand: string; view: "notebook" | "fair_test" | "claim_map" | "criteria"; title: string; source: "simulated" | "sample" | "learner"; unit: string; outcome: string;
  setups: { name: string; factors: Record<string, string>; trials: number[] }[];
  statements: { text: string; type: "observation" | "inference" }[];
  evidence: { text: string; relevant: boolean; supports: boolean }[];
  claimText: string;
  criteria: { name: string; limit: number; direction: "at_most" | "at_least"; values: number[]; unit: string }[];
  derived: { factors: { name: string; changed: boolean }[]; means: number[]; ranges: number[]; verdict: "A higher" | "B higher" | "inconclusive" | "unfair"; verdictKey: "verdictHigher" | "inconclusive" | "unfair"; verdictSetup: string | null; statementLabels: string[]; qualifyingDesigns: string[] };
}
export interface SparkTask<S = SparkState> { id: string; prompt: string; state: S; ask: string; choices: { label: string; feedback?: string }[]; correct: number; hints: string[]; right: string }
export interface SparkBeat<S = SparkState> { id: string; caption: string; why?: string; state: S }
export interface SparkModel<S = SparkState> {
  kind: "fair_test" | "measurement_lab" | "particle_matter" | "reaction_ledger" | "force_motion" | "energy_bar" | "wave_lab" | "circuit_bench" | "life_process" | "inheritance_lab" | "food_web" | "rock_record" | "sky_model" | "earth_cycle"; construct: string; beats: SparkBeat<S>[]; guided: SparkTask<S>;
  misconception: { id: string; prompt: string; state: S; claimHolds: boolean; feedbackYes: string; feedbackNo: string; reteach: SparkBeat<S>[]; fresh: SparkTask<S> };
  themes?: { variant: string; label: string; nouns: Record<string, string> }[];
}

export function FairTestView({ state, task = false }: { state: SparkState; task?: boolean }) {
  const t = useTranslations("learner.lesson.teaching.domains.spark");
  const small = state.gradeBand === "prek2";
  const verdictKey = state.derived.verdictKey === "verdictHigher" ? small ? "verdictMost" : state.gradeBand === "35" ? "verdictAverage" : "verdictHigher" : small && state.derived.verdictKey === "unfair" ? "unfairSimple" : state.derived.verdictKey;
  const cell = "border border-default p-2 align-top break-words";
  return <figure className="min-w-0 space-y-3 rounded-lg border border-default p-3" data-testid="spark-fair-test">
    <figcaption className="font-bold">{state.title} · {t(`${state.source}Data`)}</figcaption>
    {state.view === "notebook" ? <ul className="space-y-2">{state.statements.map((s, i) => <li key={i}><strong>{t(small ? s.type === "observation" ? "whatWeSaw" : "guessWhy" : s.type)}: </strong>{s.text}</li>)}</ul> : <>
      <table className="w-full table-fixed text-sm"><caption className="py-2 text-start">{state.outcome} ({state.unit})</caption>
        <thead><tr><th className={cell} scope="col">{t(small ? "conditions" : "factor")}</th>{state.setups.map(s => <th className={cell} scope="col" key={s.name}>{s.name}</th>)}</tr></thead>
        <tbody>{state.derived.factors.map(f => <tr key={f.name} className={f.changed ? "bg-teaching-hint-bg" : ""}>
          <th scope="row" className={cell}>{f.name}<span className="block text-xs">{t(f.changed ? "changed" : "keptSame")}</span></th>
          {state.setups.map(s => <td className={cell} key={s.name}>{s.factors[f.name]}</td>)}
        </tr>)}
        {Array.from({ length: Math.max(...state.setups.map(s => s.trials.length)) }, (_, i) => <tr key={`trial-${i}`}><th scope="row" className={cell}>{t(small ? "try" : "trial")} {i + 1}</th>{state.setups.map(s => <td key={s.name} className={cell}>{s.trials[i] ?? "—"} {state.unit}</td>)}</tr>)}
        {!task && !small && <>{["mean", "range"].map((label, i) => <tr key={label}><th scope="row" className={cell}>{t(label === "mean" && state.gradeBand === "35" ? "average" : label)}</th>{(i ? state.derived.ranges : state.derived.means).map((v, j) => <td key={j} className={cell}>{i ? v : v.toFixed(1)} {state.unit}</td>)}</tr>)}</>}
        </tbody>
      </table>
      {state.view === "claim_map" && <><p>{state.claimText}</p><ul>{state.evidence.map((e, i) => <li key={i}>{e.text}</li>)}</ul></>}
      {state.view === "criteria" && <ul>{state.criteria.map(c => <li key={c.name}>{c.name}: {t(c.direction === "at_most" ? "atMost" : "atLeast")} {c.limit} {c.unit}. {state.setups.map((s, i) => `${s.name}: ${c.values[i]} ${c.unit}`).join("; ")}</li>)}</ul>}
      {!task && <p><strong>{t("verdict")}: </strong>{t(verdictKey, { setup: state.derived.verdictSetup ?? "" })}</p>}
    </>}
  </figure>;
}
