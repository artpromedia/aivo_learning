"use client";

import * as React from "react";
import { useTranslations } from "next-intl";
import { LabRecord, type LabState } from "./MatterView";

type Display = LabState["derived"]["display"] & {
  nodes: { id: string; label: string; x: number; y: number; secret: boolean }[];
  links: { from: string; to: string; label: string }[];
  grid: { rowLabels: string[]; colLabels: string[]; cells: string[][]; secret: boolean } | null;
  layers: { label: string; y: number; height: number }[];
  bodies: { label: string; x: number; y: number; radius: number }[];
  bars: { label: string; phase: string; x: number; y: number; width: number; height: number; value: number }[];
  graph: { xLabel: string; yLabel: string; points: { x: number; y: number; label: string }[] } | null;
  arrows: { label: string; x1: number; y1: number; x2: number; y2: number }[];
};
/** Life and Earth/space state (S09–S14): every fact comes from the engine; the renderer never solves. */
export interface FieldState extends LabState { record: string; derived: { answer: string; display: Display } }

const HIDDEN = "?";
export function FieldView({ state, task = false }: { state: FieldState; task?: boolean }) {
  const t = useTranslations("learner.lesson.teaching.domains.spark"), d = state.derived.display;
  const label = (n: Display["nodes"][number]) => task && n.secret ? HIDDEN : n.label;
  const bars = task ? d.bars.filter(b => b.phase !== "after") : d.bars;
  const box = "mx-auto w-full max-w-lg";
  return <figure className="min-w-0 space-y-3 rounded-lg border border-default p-3" data-testid="spark-field" data-record={state.record}>
    <figcaption className="font-bold">{state.title} · {t(state.source === "sample" ? "sampleData" : state.source === "learner" ? "learnerData" : "simulatedData")}</figcaption>
    {d.nodes.length > 0 && d.layers.length === 0 && <><svg viewBox="0 0 320 180" role="img" aria-label={t("pathwayDiagram")} className={box} data-testid="field-pathway">
      {d.links.map((l, j) => { const a = d.nodes.find(n => n.id === l.from), b = d.nodes.find(n => n.id === l.to); return a && b ? <line key={j} x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke="currentColor" strokeWidth="2"><title>{l.label}</title></line> : null; })}
      {d.nodes.map(n => <g key={n.id} data-testid="field-node"><circle cx={n.x} cy={n.y} r="7" fill="var(--background, white)" stroke="currentColor" strokeWidth="2" /><text x={n.x} y={n.y + 22} textAnchor="middle" fontSize="10" fill="currentColor">{label(n)}</text></g>)}
    </svg><ol className="list-decimal ps-6">{d.nodes.map(n => <li key={n.id} aria-label={task && n.secret ? t("hiddenUntilChoice") : undefined}>{label(n)}</li>)}</ol></>}
    {d.grid && <table className="w-full table-fixed border-collapse text-sm" data-testid="field-grid"><caption className="text-start">{t(d.grid.secret ? "alleleSquare" : "traitTable")}</caption>
      <thead><tr><td className="border border-default p-2" />{d.grid.colLabels.map((c, j) => <th key={j} scope="col" className="break-words border border-default p-2">{c}</th>)}</tr></thead>
      <tbody>{d.grid.rowLabels.map((r, i) => <tr key={i}><th scope="row" className="break-words border border-default p-2">{r}</th>{d.grid!.cells[i]!.map((c, j) => <td key={j} className="border border-default p-2 text-center" aria-label={task && d.grid!.secret ? t("hiddenUntilChoice") : undefined}>{task && d.grid!.secret ? HIDDEN : c}</td>)}</tr>)}</tbody></table>}
    {d.layers.length > 0 && <svg viewBox="0 0 320 160" role="img" aria-label={t("layerDiagram")} className={box} data-testid="field-layers">
      {d.layers.map((l, j) => <g key={j}><rect x="20" y={l.y} width="280" height={l.height} fill="none" stroke="currentColor" strokeDasharray={j % 2 ? "4 3" : undefined} /><text x="30" y={l.y + l.height / 2 + 4} fontSize="11" fill="currentColor">{l.label}</text></g>)}
      {d.nodes.map(n => <g key={n.id}><line x1={n.x} y1="150" x2={n.x} y2={n.y} stroke="currentColor" strokeWidth="4" /><text x={n.x + 8} y={n.y + 12} fontSize="11" fill="currentColor">{n.label}</text></g>)}
    </svg>}
    {d.bodies.length > 0 && <><svg viewBox="0 0 320 180" role="img" aria-label={t("skyDiagram")} className={box} data-testid="field-sky">
      {d.bodies.map((b, j) => <g key={j}><circle cx={b.x} cy={b.y} r={b.radius} fill={j === 0 ? "currentColor" : "var(--background, white)"} stroke="currentColor" /><text x={b.x} y={b.y - b.radius - 4} textAnchor="middle" fontSize="10" fill="currentColor">{b.label}</text></g>)}
    </svg><p>{t("notToScale")}</p></>}
    {bars.length > 0 && <svg viewBox="0 0 320 160" role="img" aria-label={t("barChart")} className={box} data-testid="field-bars">
      {bars.map((b, j) => <g key={j}><rect x={b.x} y={b.y} width={b.width} height={b.height} fill="none" stroke="currentColor" strokeWidth="2" strokeDasharray={b.phase === "after" ? "5 3" : undefined} /><text x={b.x + b.width / 2} y={155} textAnchor="middle" fontSize="9" fill="currentColor">{b.label}: {b.value}</text></g>)}
    </svg>}
    {d.graph && <svg viewBox="0 0 320 160" role="img" aria-label={t("dataGraph")} className={box} data-testid="field-graph">
      <line x1="20" y1="150" x2="310" y2="150" stroke="currentColor" /><line x1="20" y1="10" x2="20" y2="150" stroke="currentColor" />
      {d.graph.points.map((p, j) => <g key={j}><circle cx={p.x} cy={p.y} r="4" fill="currentColor" /><text x={p.x} y={p.y - 8} textAnchor="middle" fontSize="9" fill="currentColor">{p.label}</text></g>)}
    </svg>}
    {d.arrows.length > 0 && <><svg viewBox="0 0 320 180" role="img" aria-label={t("motionArrows")} className={box} data-testid="field-arrows">
      {d.arrows.map((a, j) => <line key={j} x1={a.x1} y1={a.y1} x2={a.x2} y2={a.y2} stroke="currentColor" strokeWidth="3"><title>{a.label}</title></line>)}
    </svg><ul>{d.arrows.map((a, j) => <li key={j}>{a.label}</li>)}</ul></>}
    <LabRecord state={state} task={task} />
  </figure>;
}
