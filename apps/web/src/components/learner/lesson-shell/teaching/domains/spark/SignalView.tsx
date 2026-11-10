"use client";
import * as React from "react";
import { useTranslations } from "next-intl";
import { LabRecord, type LabState } from "./MatterView";

interface SignalState extends LabState {
  derived: { display: LabState["derived"]["display"] & {
    waveforms: { label: string; points: { x: number; y: number }[] }[];
    rays: { x1: number; y1: number; x2: number; y2: number; label: string }[];
    wires: { x1: number; y1: number; x2: number; y2: number; label: string }[];
    parts: { kind: string; x: number; y: number; label: string; currentLabel: string; active: boolean }[];
  } };
}
export interface WaveState extends SignalState { wave: unknown }
export interface CircuitState extends SignalState { battery: number }
export function SignalView({ state, task = false }: { state: WaveState | CircuitState; task?: boolean }) {
  const t = useTranslations("learner.lesson.teaching.domains.spark"), d = state.derived.display, circuit = "battery" in state;
  const record = task && circuit ? { ...state, derived: { display: { ...d, ledger: [] } } } : state;
  return <figure className="min-w-0 space-y-3 rounded-lg border border-slate-300 p-3" data-testid={circuit ? "spark-circuits" : "spark-waves"}>
    <figcaption className="font-bold">{state.title} · {t(`${state.source}Data`)}</figcaption>
    {d.waveforms.length > 0 && <><svg viewBox="0 0 320 180" role="img" aria-label={t("waveform")} className="mx-auto w-full max-w-lg" data-testid="waveform">
      <line x1="20" y1="90" x2="300" y2="90" stroke="currentColor" />
      {d.waveforms.map((w, j) => <polyline key={j} points={w.points.map(p => `${p.x},${p.y}`).join(" ")} fill="none" stroke="currentColor" strokeWidth="2" strokeDasharray={j ? "6 4" : undefined}><title>{w.label}</title></polyline>)}
    </svg><ul>{d.waveforms.map((w, j) => <li key={j}>{w.label}</li>)}</ul></>}
    {d.rays.length > 0 && <><svg viewBox="0 0 320 180" role="img" aria-label={t("rayDiagram")} className="mx-auto w-full max-w-lg" data-testid="ray-diagram">
      {d.rays.map((a, j) => <line key={j} x1={a.x1} y1={a.y1} x2={a.x2} y2={a.y2} stroke="currentColor" strokeWidth="2"><title>{a.label}</title></line>)}
    </svg><ul>{d.rays.map((a, j) => <li key={j}>{a.label}</li>)}</ul></>}
    {circuit && d.parts.length > 0 && <><svg viewBox="0 0 320 200" role="img" aria-label={t("circuitDiagram")} className="mx-auto w-full max-w-lg" data-testid="circuit-diagram">
      {d.wires.map((a, j) => <line key={j} x1={a.x1} y1={a.y1} x2={a.x2} y2={a.y2} stroke="currentColor" strokeWidth="2"><title>{a.label}</title></line>)}
      {d.parts.map((p, j) => <g key={j} data-testid="circuit-part"><title>{p.label}</title>
        {p.kind === "bulb" ? <circle cx={p.x} cy={p.y} r="12" fill="var(--background, white)" stroke="currentColor" strokeWidth={p.active && !task ? 3 : 1} /> : p.kind === "battery" ? <><rect x={p.x - 15} y={p.y - 15} width="30" height="30" fill="var(--background, white)" /><line x1={p.x} y1={p.y - 15} x2={p.x} y2={p.y - 5} stroke="currentColor" /><line x1={p.x - 15} y1={p.y - 5} x2={p.x + 15} y2={p.y - 5} stroke="currentColor" strokeWidth="2" /><line x1={p.x - 8} y1={p.y + 5} x2={p.x + 8} y2={p.y + 5} stroke="currentColor" strokeWidth="2" /><line x1={p.x} y1={p.y + 5} x2={p.x} y2={p.y + 15} stroke="currentColor" /></> : p.kind === "switch" ? <><rect x={p.x - 15} y={p.y - 15} width="30" height="30" fill="var(--background, white)" /><line x1={p.x - 15} y1={p.y} x2={p.x + 15} y2={p.active ? p.y : p.y - 15} stroke="currentColor" strokeWidth="2" /></> : <rect x={p.x - 12} y={p.y - 10} width="24" height="20" fill="var(--background, white)" stroke="currentColor" />}
        {!task && <text x={p.x} y={p.y + 27} textAnchor="middle" fontSize="10" fill="currentColor">{p.currentLabel}</text>}
      </g>)}
    </svg><ul>{d.parts.map((p, j) => <li key={j}>{p.label}{!task && p.currentLabel ? ` · ${t("currentLabel")}: ${p.currentLabel}` : ""}</li>)}</ul><p>{t("virtualCircuit")}</p></>}
    <LabRecord state={record} task={task} />
  </figure>;
}
