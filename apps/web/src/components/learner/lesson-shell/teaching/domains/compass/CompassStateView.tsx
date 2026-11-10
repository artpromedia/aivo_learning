import * as React from "react";
import { useTranslations } from "next-intl";

export interface RoutineState {
  title: string; steps: { id: string; label: string; needs: string[] }[]; done: string[];
  derived: { validOrder: string[]; firstStep: string; nextStep: string; blockedSteps: string[] };
}
export interface TimelineState {
  title: string; tasks: { id: string; label: string; minutes: number }[]; breaks?: { id: string; label: string; minutes: number }[];
  derived: { schedule: { id: string; label: string; startText: string; finishText: string }[]; startText: string; deadlineText: string; finishText?: string; bufferMinutes?: number; latestStartText?: string };
}
export interface MoneyState {
  title: string; note: string; items: { label: string; priceCents: number; qty: number; sizeUnits?: number }[];
  derived: { lines: { label: string; totalText: string; unitPriceText: string | null }[]; totalText: string; remainingText: string; changeText: string; budgetText: string; paidText: string };
}
export interface CheckState {
  title: string; criteria: { id: string; label: string }[]; candidates: { id: string; label: string; met: string[] }[]; predicted: number; observed: number;
  derived: { firstUnmet: string; meetsAll: string[]; predictionGap: number };
}
export interface SortState {
  title: string; rule: string; switchedRule: string; items: { id: string; label: string; attrs: Record<string, string> }[];
  derived: { groups: Record<string, string[]>; switchedGroups: Record<string, string[]> };
}
export interface SafeState {
  title: string; note: string; safetyRule: string; availableHelper: string;
  options: { id: string; label: string; pausesToCheck: boolean; asksTrustedHelp: boolean; sharesPrivate: boolean; followsRule: boolean }[];
  derived: { safestOption: string | null; rejectedOptions: { id: string; label: string; reasonText: string }[] };
}
export type CompassState = RoutineState | TimelineState | MoneyState | CheckState | SortState | SafeState;
export interface CompassTask { id: string; prompt: string; state: CompassState; choices: { label: string; feedback?: string }[]; correct: number; hints: string[]; right: string }
export interface CompassBeat { id: string; state: CompassState; caption: string; why?: string }
export interface CompassDisplayModel {
  kind: string; focus: string; construct: string; adultTransition?: boolean; spec?: { adultTransition?: boolean };
  beats: CompassBeat[]; guided: CompassTask;
  misconception: { id: string; prompt: string; state: CompassState; claimHolds: boolean; feedbackYes: string; feedbackNo: string; reteach: CompassBeat[]; fresh: CompassTask };
  apply: { prompt: string; options: { id: string; label: string; state: CompassState }[]; reflectionStems: string[] };
  themes?: { variant: string; label: string; nouns: Record<string, string> }[];
}
const card = "min-w-0 space-y-2 rounded-xl border border-slate-300 bg-white p-3";
export function CompassStateView({ state, focus, task = false, text = s => s }: { state: CompassState; focus: string; task?: boolean; text?: (s: string) => string }) {
  const t = useTranslations("learner.lesson.teaching.domains.compass");
  const list = (items: string[]) => <ul className="space-y-1">{items.map((item, i) => <li key={i}>{text(item)}</li>)}</ul>;
  const minutes = (n: number) => t("minutes", { n });
  const fact = (label: string, value: React.ReactNode) => <div><span className="font-semibold">{label}: </span>{value}</div>;
  return <figure className="min-w-0 space-y-3 rounded-2xl border-2 border-slate-400 bg-slate-50 p-3 text-slate-950 [overflow-wrap:anywhere]" data-testid="compass-workspace" data-mode={task ? "question" : "worked"}>
    <figcaption className="text-lg font-bold">{text(state.title)}</figcaption>
    {"steps" in state ? <ol className="space-y-2" data-testid="compass-routine">
      {(task ? state.steps.map(step => step.label) : state.derived.validOrder).map(label => {
        const step = state.steps.find(s => s.label === label)!;
        const status = state.done.includes(step.id) ? "done" : !task && state.derived.blockedSteps.includes(label) ? "blocked" : !task && state.derived.nextStep === label ? "ready" : null;
        return <li key={step.id} className={card}><p className="font-semibold">{text(label)}</p>{status && <span className="inline-block rounded border px-2 py-1 text-sm">{t(status === "done" ? "doneStep" : status)}</span>}{step.needs.length > 0 && fact(t("needs"), list(step.needs.map(id => state.steps.find(s => s.id === id)!.label)))}</li>;
      })}
    </ol> : "tasks" in state ? <div className="space-y-2" data-testid="compass-timeline">
      {fact(t("start"), state.derived.startText)}{fact(t("deadline"), state.derived.deadlineText)}
      <ol className="space-y-2">{(task ? [...state.tasks, ...(state.breaks ?? [])] : state.derived.schedule).map(part => <li key={part.id} className={card}><p className="font-semibold">{text(part.label)}</p>{task ? minutes((part as TimelineState["tasks"][number]).minutes) : <p>{(part as TimelineState["derived"]["schedule"][number]).startText} → {(part as TimelineState["derived"]["schedule"][number]).finishText}</p>}</li>)}</ol>
      {!task && <div data-testid="compass-facts">{state.derived.finishText !== undefined && fact(t("finish"), state.derived.finishText)}{state.derived.bufferMinutes !== undefined && fact(t(state.derived.bufferMinutes < 0 ? "lateBy" : "buffer"), minutes(Math.abs(state.derived.bufferMinutes)))}{state.derived.latestStartText !== undefined && fact(t("latestStart"), state.derived.latestStartText)}</div>}
    </div> : "items" in state && "budgetText" in state.derived ? (() => {
      const money = state as MoneyState;
      return <div className="space-y-2" data-testid="compass-money"><p>{text(money.note)}</p>{focus !== "best_value" && <>{fact(t("budget"), money.derived.budgetText)}{fact(t("paid"), money.derived.paidText)}</>}
        <ol className="space-y-2">{money.items.map(item => <li key={item.label} className={card}><p className="font-semibold">{text(item.label)}</p>{fact(t("price"), t("cents", { n: item.priceCents }))}{fact(t("quantity"), item.qty)}{item.sizeUnits !== undefined && fact(t("units"), item.sizeUnits)}</li>)}</ol>
        {!task && <div className="space-y-2" data-testid="compass-facts">{money.derived.lines.map(line => <div key={line.label} className={card}><p className="font-semibold">{text(line.label)}</p>{focus !== "best_value" && fact(t("lineTotal"), line.totalText)}{line.unitPriceText !== null && fact(t("perUnit"), line.unitPriceText)}</div>)}{focus !== "best_value" && <>{fact(t("total"), money.derived.totalText)}{fact(t("remaining"), money.derived.remainingText)}{fact(t("change"), money.derived.changeText)}</>}</div>}
      </div>;
    })() : "criteria" in state ? <div className="space-y-3" data-testid="compass-check">
      {focus === "prediction_gap" && <p>{t("trial", { predicted: state.predicted, observed: state.observed })}</p>}
      {state.candidates.map(candidate => <section key={candidate.id} className={card}><h4 className="font-semibold">{text(candidate.label)}</h4><ul className="space-y-1">{state.criteria.map(criterion => <li key={criterion.id}><span aria-hidden="true">{candidate.met.includes(criterion.id) ? "✓" : "○"} </span>{text(criterion.label)} — {t(candidate.met.includes(criterion.id) ? "evidence" : "noEvidence")}</li>)}</ul></section>)}
      {!task && <div data-testid="compass-facts">{fact(t("firstUnmet"), text(state.derived.firstUnmet))}{fact(t("meetsAll"), list(state.derived.meetsAll))}{focus === "prediction_gap" && fact(t("difference"), minutes(state.derived.predictionGap))}</div>}
    </div> : "rule" in state ? <div className="space-y-3" data-testid="compass-sort">
      {fact(t("rule"), text(state.rule))}{fact(t("newRule"), text(state.switchedRule))}
      {task ? <ul className="space-y-2">{state.items.map(item => <li key={item.id} className={card}><p className="font-semibold">{text(item.label)}</p><dl>{Object.entries(item.attrs).map(([key, value]) => <div key={key}><dt className="inline font-semibold">{text(key)}: </dt><dd className="inline">{text(value)}</dd></div>)}</dl></li>)}</ul> : <div className="space-y-3" data-testid="compass-facts">{[[state.rule, state.derived.groups], [state.switchedRule, state.derived.switchedGroups]].map(([rule, groups], i) => <section key={i}><h4 className="font-bold">{text(rule as string)}</h4><div className="grid gap-2 sm:grid-cols-2">{Object.entries(groups as Record<string, string[]>).map(([label, items]) => <div key={label} className={card}><h5 className="font-semibold">{text(label)}</h5>{list(items)}</div>)}</div></section>)}</div>}
    </div> : "options" in state ? <div className="space-y-2" data-testid="compass-safe">
      <p>{text(state.note)}</p><p className="font-semibold">{text(state.safetyRule)}</p>{fact(t("helper"), text(state.availableHelper))}
      {state.options.map(option => <section key={option.id} className={card}><h4 className="font-semibold">{text(option.label)}</h4>{fact(t("pauseCheck"), t(option.pausesToCheck ? "yes" : "no"))}{fact(t("trustedHelp"), t(option.asksTrustedHelp ? "yes" : "no"))}{fact(t("privateSharing"), t(option.sharesPrivate ? "yes" : "no"))}{fact(t("followsRule"), t(option.followsRule ? "yes" : "no"))}</section>)}
      {!task && <div data-testid="compass-facts">{state.derived.safestOption && fact(t("checkedPlan"), text(state.derived.safestOption))}{state.derived.rejectedOptions.map(option => <p key={option.id}>{text(option.label)}: {text(option.reasonText)}</p>)}</div>}
    </div> : null}
  </figure>;
}
