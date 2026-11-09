"use client";

import * as React from "react";
import { FormulaText, type Formula } from "./FormulaText";
import { useTranslations } from "next-intl";

export interface LabState {
  view: string; gradeBand: string; title: string; source: string;
  derived: { display: {
    formulas?: Formula[]; givens: { label: string; value: string }[]; results: { label: string; value: string }[];
    points: { x: number; y: number; radius: number }[];
    shells: { radius: number; electrons: { x: number; y: number }[] }[];
    ledger: { label: string; before: number; after: number }[];
  } };
}
export interface MatterState extends LabState { atom: { protons: number; neutrons: number; electrons: number } }
export function LabRecord({ state, task = false }: { state: LabState; task?: boolean }) {
  const t = useTranslations("learner.lesson.teaching.domains.spark"), d = state.derived.display;
  return <div className="min-w-0 space-y-3">
    <dl aria-label={t("givenRecord")} className="space-y-2 break-words">{d.givens.map((r, j) => <div key={j}><dt className="font-bold"><FormulaText text={r.label} formulas={d.formulas} /></dt><dd><FormulaText text={r.value} formulas={d.formulas} /></dd></div>)}</dl>
    {!!d.ledger.length && <table className="w-full table-fixed border-collapse text-sm" data-testid="science-ledger"><caption>{t("quantityLedger")}</caption><thead><tr>{["recordLabel", "beforeSide", "afterSide"].map(key => <th className="border border-slate-300 p-2" scope="col" key={key}>{t(key)}</th>)}</tr></thead>
      <tbody>{d.ledger.map((r, j) => <tr key={j}><th className="break-words border border-slate-300 p-2" scope="row"><FormulaText text={r.label} formulas={d.formulas} /></th><td className="border border-slate-300 p-2">{r.before}</td><td className="border border-slate-300 p-2">{r.after}</td></tr>)}</tbody></table>}
    {!task && <dl aria-label={t("computedRecord")} className="space-y-2 break-words">{d.results.map((r, j) => <div key={j}><dt className="font-bold"><FormulaText text={r.label} formulas={d.formulas} /></dt><dd><FormulaText text={r.value} formulas={d.formulas} /></dd></div>)}</dl>}
  </div>;
}
export function MatterView({ state, task = false }: { state: MatterState; task?: boolean }) {
  const t = useTranslations("learner.lesson.teaching.domains.spark"), d = state.derived.display;
  return <figure className="min-w-0 space-y-3 rounded-lg border border-slate-300 p-3" data-testid="spark-matter">
    <figcaption className="font-bold">{state.title} · {t(`${state.source}Data`)}</figcaption>
    {(d.points.length > 0 || d.shells.length > 0) && <><svg viewBox="0 0 240 160" className="mx-auto w-full max-w-sm" role="img" aria-label={t(state.view === "atom" ? "atomModel" : "particleModel")} data-testid="matter-diagram">
      {d.points.length > 0 && <><rect x="5" y="5" width="225" height="145" fill="none" stroke="currentColor" />{d.points.map((p, j) => <circle key={j} cx={p.x} cy={p.y} r={p.radius} fill="currentColor" data-testid="matter-particle" />)}</>}
      {d.shells.map((shell, j) => <g key={j}><circle cx="120" cy="80" r={shell.radius} fill="none" stroke="currentColor" />{shell.electrons.map((e, k) => <circle key={k} cx={e.x} cy={e.y} r="3" fill="currentColor" data-testid="atom-electron" />)}</g>)}
      {state.view === "atom" && <circle cx="120" cy="80" r="8" fill="currentColor" />}
    </svg><p>{t("notToScale")}</p>{state.view === "atom" && <p>{t("nucleusCounts", { protons: state.atom.protons, neutrons: state.atom.neutrons })}</p>}</>}
    <LabRecord state={state} task={task} />
  </figure>;
}
