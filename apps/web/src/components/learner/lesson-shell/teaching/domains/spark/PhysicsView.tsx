"use client";
import * as React from "react";
import { useTranslations } from "next-intl";
import { LabRecord, type LabState } from "./MatterView";

interface PhysicsState extends LabState {
  derived: { display: LabState["derived"]["display"] & {
    arrows: { label: string; x1: number; y1: number; x2: number; y2: number; head: string }[];
    graph: { xLabel: string; yLabel: string; points: { x: number; y: number; label: string }[] } | null;
    bars: { label: string; phase: "before" | "after" | "surroundings"; x: number; y: number; width: number; height: number; value: number }[];
  } };
}
export interface ForceState extends PhysicsState { forces: unknown[] }
export interface EnergyState extends PhysicsState { storesBefore: Record<string, number> }
export function PhysicsView({ state, task = false }: { state: ForceState | EnergyState; task?: boolean }) {
  const t = useTranslations("learner.lesson.teaching.domains.spark"), d = state.derived.display, energy = "storesBefore" in state;
  const phases = { before: "beforeEnergy", after: "afterEnergy", surroundings: "surroundingsEnergy" } as const;
  return <figure className="min-w-0 space-y-3 rounded-lg border border-slate-300 p-3" data-testid={energy ? "spark-energy" : "spark-forces"}>
    <figcaption className="font-bold">{state.title} · {t(`${state.source}Data`)}</figcaption>
    {state.view === "free_body" && <svg viewBox="0 0 320 190" className="mx-auto w-full max-w-lg" role="img" aria-label={t("forceDiagram")}>
      <rect x="125" y="75" width="30" height="30" fill="none" stroke="currentColor" />
      {d.arrows.map((a, j) => <g key={j} data-testid="force-arrow"><title>{a.label}</title><line x1={a.x1} y1={a.y1} x2={a.x2} y2={a.y2} stroke="currentColor" strokeWidth="2" /><polygon points={a.head} fill="currentColor" /></g>)}
    </svg>}
    {d.graph && <><svg viewBox="0 0 320 190" className="mx-auto w-full max-w-lg" role="img" aria-label={t("distanceGraph")} data-testid="motion-graph">
      <path d="M35 20 V150 H260" fill="none" stroke="currentColor" />
      {d.graph.points.slice(1).map((p, j) => <line key={j} x1={d.graph!.points[j]!.x} y1={d.graph!.points[j]!.y} x2={p.x} y2={p.y} stroke="currentColor" strokeWidth="2" />)}
      {d.graph.points.map((p, j) => <circle key={j} cx={p.x} cy={p.y} r="4" fill="currentColor"><title>{p.label}</title></circle>)}
      <text x="35" y="180" fill="currentColor" fontSize="11">{d.graph.xLabel}</text><text x="35" y="15" fill="currentColor" fontSize="11">{d.graph.yLabel}</text>
    </svg><ul className="text-sm">{d.graph.points.map((p, j) => <li key={j}>{p.label}</li>)}</ul></>}
    {d.bars.length > 0 && <><svg viewBox="0 0 320 185" className="mx-auto w-full max-w-lg" role="img" aria-label={t("energyBars")} data-testid="energy-bars">
      {d.bars.map((b, j) => <rect key={j} data-testid="energy-bar" x={b.x} y={b.y} width={b.width} height={b.height} fill="currentColor" stroke="var(--background, white)"><title>{t(phases[b.phase])}: {b.label}</title></rect>)}
    </svg><ul className="space-y-1 break-words">{d.bars.map((b, j) => <li key={j}>{t(phases[b.phase])}: {b.label}</li>)}</ul></>}
    <LabRecord state={state} task={task} />
  </figure>;
}
