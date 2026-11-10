import * as React from "react";
import { MuseWorkshopView, type WorkshopState } from "./MuseWorkshopView";
import { useTranslations } from "next-intl";

export interface CompositionState {
  title: string; shapes: { label: string; shape: "rectangle" | "ellipse"; x: number; y: number; w: number; h: number; value: number; layer: number }[]; plans?: { label: string; subject: string; setting: string; placement: string }[];
  derived: { front: string[]; overlaps: string[]; leftWeight: number; rightWeight: number; balance: string; focal: string; positive: number; negative: number; symmetry: boolean };
}
export interface ColorState { title: string; wheel: string[]; samples?: number[]; assignments?: { part: string; hue: string }[]; palette?: string[]; comparison?: { first: string; second: string; backgroundA: string; backgroundB: string }; first: string; second: string; baseValue: number; addition: string; light: string; steps: number; derived: { mixture: string; complement: string; temperature: string; values: number[]; contrast: number; shadow: string; adjustment: string } }
export type MuseState = CompositionState | ColorState | WorkshopState;
interface Task { stage?: "guided"; purpose?: "practice"; id: string; prompt: string; state: MuseState; ask: string; choices: { label: string; feedback?: string }[]; correct: number; hints: string[]; right: string }
interface Beat { id: string; state: MuseState; caption: string; why?: string }
export interface DisplayModel {
  kind: string; focus?: string; construct: string; beats: Beat[]; guided: Task;
  misconception: { prompt: string; state: MuseState; claimHolds: boolean; feedbackYes: string; feedbackNo: string; reteach: Beat[]; fresh: Task };
  create: { prompt: string; options: { id: string; label: string; state: MuseState }[]; reflectionStems: string[] };
  themes?: { variant: string; label: string; nouns: Record<string, string> }[];
}
const paints: Record<string, string> = Object.fromEntries(["Red", "Red-orange", "Orange", "Yellow-orange", "Yellow", "Yellow-green", "Green", "Blue-green", "Blue", "Blue-violet", "Violet", "Red-violet"].map((h, i) => [h, `hsl(${[0, 15, 30, 45, 60, 90, 120, 165, 240, 260, 280, 320][i]} 70% 45%)`]));
export function MuseStateView({ state, focus, task = false }: { state: MuseState; focus?: string; task?: boolean }) {
  const s = useTranslations("learner.lesson.teaching.domains.muse");
  const gridId = React.useId();
  const paint = (h: string, value = 4.5) => `hsl(${[0, 15, 30, 45, 60, 90, 120, 165, 240, 260, 280, 320]["wheel" in state ? state.wheel.indexOf(h) : 0] ?? 0} 70% ${value * 10}%)`;
  if ("studio" in state) return <MuseWorkshopView state={state} />;
  if ("shapes" in state && state.plans) return <figure className="min-w-0 space-y-2 rounded-xl border-2 border-current p-3" data-testid="muse-canvas">
    <figcaption className="font-bold">{state.title}</figcaption>
    <div className="flex flex-wrap gap-3">{state.plans.map(p => <div key={p.label} className="w-36" data-testid="muse-plan">
      <svg viewBox="0 0 100 80" role="img" aria-label={`${p.label}: ${p.subject} ${p.placement} ${p.setting}`} className="w-full rounded border border-current">
        <rect x="14" y={p.placement === "below" ? 10 : 40} width="28" height="28" fill="var(--teaching-scene-gray-400)" stroke="currentColor" />
        <circle cx={p.placement === "beside" ? 72 : 28} cy={p.placement === "above" ? 16 : p.placement === "below" ? 62 : 54} r="10" fill="var(--teaching-scene-blue-600)" stroke="currentColor" />
      </svg>
      <p>{p.label}: {p.subject} {p.placement} {p.setting}</p>
    </div>)}</div>
  </figure>;
  return <figure className="min-w-0 space-y-2 rounded-xl border-2 border-current p-3" data-testid={"shapes" in state ? "muse-canvas" : "muse-swatches"}>
    <figcaption className="font-bold">{state.title}</figcaption>
    {"shapes" in state ? <>
      <svg viewBox="0 0 100 100" role="img" aria-label={s("canvasLabel")} className="mx-auto w-full max-w-80 bg-card">
        <defs><pattern id={gridId} width="10" height="10" patternUnits="userSpaceOnUse"><path d="M 10 0 L 0 0 0 10" fill="none" stroke="var(--teaching-scene-gray-300)" strokeWidth=".4" /></pattern></defs>
        <rect width="100" height="100" fill={`url(#${gridId})`} />
        {[...state.shapes].sort((a, b) => a.layer - b.layer).map((p, i) => {
          const gray = Math.round(p.value / 9 * 220), fill = `rgb(${gray},${gray},${gray})`;
          return <g key={p.label}><title>{p.label}</title>{p.shape === "ellipse" ? <ellipse cx={(p.x + p.w / 2) * 10} cy={(p.y + p.h / 2) * 10} rx={p.w * 5} ry={p.h * 5} fill={fill} stroke="var(--teaching-scene-gray-900)" strokeWidth=".6" /> : <rect x={p.x * 10} y={p.y * 10} width={p.w * 10} height={p.h * 10} fill={fill} stroke="var(--teaching-scene-gray-900)" strokeWidth=".6" />}<text x={(p.x + p.w / 2) * 10} y={(p.y + p.h / 2) * 10} textAnchor="middle" fill={p.value < 5 ? "white" : "black"} fontSize="6">{i + 1}</text></g>;
        })}
      </svg>
      <ol className="list-inside list-decimal">{[...state.shapes].sort((a, b) => a.layer - b.layer).map(p => <li key={p.label}>{s("pieceMeasured", { label: p.label, w: p.w, h: p.h, value: p.value })}</li>)}</ol>
      {state.plans && <ul>{state.plans.map(p => <li key={p.label}>{p.label}: {p.subject} {p.placement} {p.setting}</li>)}</ul>}
      {!task && <p data-testid="muse-facts">{s("compositionFacts", { balance: state.derived.balance, focal: state.derived.focal, positive: state.derived.positive, negative: state.derived.negative })}</p>}
    </> : <>
      <svg viewBox="0 0 280 280" role="img" aria-label={state.wheel.join(", ")} className="mx-auto w-full max-w-80">
        {state.wheel.map((label, i) => { const angle = i * Math.PI / 6 - Math.PI / 2, x = 140 + Math.cos(angle) * 88, y = 140 + Math.sin(angle) * 88; return <g key={label}><circle cx={x} cy={y} r="15" fill={`hsl(${[0, 15, 30, 45, 60, 90, 120, 165, 240, 260, 280, 320][i]} 70% 45%)`} stroke="currentColor" /><text x={x} y={y + 4} textAnchor="middle" fontSize="12" fill={i >= 2 && i <= 7 ? "black" : "white"}>{i + 1}</text></g>; })}
      </svg>
      <ol className="grid list-inside list-decimal grid-cols-2 gap-x-2">{state.wheel.map(label => <li key={label}>{label}</li>)}</ol>
      <div className="flex flex-wrap gap-3" data-testid="muse-parent-swatches">{(state.palette ? [...new Set(state.palette)] : state.comparison || state.samples ? [] : ["tint", "shade", "contrast", "value_sort", "complement", "temperature", "shadow"].includes(focus ?? "") ? [state.first] : [state.first, state.second]).map((h, i) => <div key={i} className="min-w-20"><svg viewBox="0 0 80 40" width="80" height="40" aria-hidden="true"><rect width="80" height="40" fill={paint(h, ["tint", "shade", "contrast", "value_sort"].includes(focus ?? "") ? state.baseValue : 4.5)} stroke="currentColor" /></svg><p>{h}</p>{["tint", "shade", "contrast", "value_sort"].includes(focus ?? "") && <p>{state.baseValue} / 10</p>}</div>)}</div>
      {["tint", "shade", "contrast"].includes(focus ?? "") && <div><svg width="80" height="40" aria-hidden="true"><rect width="80" height="40" fill={state.addition === "white" ? "white" : "black"} stroke="currentColor" /></svg><p>{state.addition}</p></div>}
      {(!focus || focus === "shadow") && !state.samples && !state.palette && !state.comparison && !state.assignments && <p>{s("colorInputs", { value: state.baseValue, addition: state.addition, light: state.light })}</p>}

      {state.assignments?.map(p => <p key={p.part}>{p.part}: {p.hue}</p>)}
      {state.samples && <div className="flex flex-wrap gap-2">{state.samples.map((v, i) => <div key={i} className="border p-2" style={{ background: state.palette && new Set(state.palette).size === 1 ? paint(state.first, v) : `hsl(0 0% ${v * 10}%)`, color: v < 5 ? "white" : "black" }}>{v}</div>)}</div>}
      {state.comparison && <div className="flex flex-wrap gap-3">{[[state.comparison.first, state.comparison.backgroundA], [state.comparison.second, state.comparison.backgroundB]].map(([center, background], i) => <div key={i}><svg width="120" height="100" viewBox="0 0 120 100" aria-hidden="true"><rect width="120" height="100" fill={paints[background!]}/><rect x="40" y="30" width="40" height="40" fill={paints[center!]}/></svg><p>{center} on {background}</p></div>)}</div>}
      {(!focus || focus === "shadow") && !state.samples && !state.palette && !state.comparison && !state.assignments && <svg data-testid="muse-light" viewBox="0 0 240 80" role="img" aria-label={s("colorInputs", { value: state.baseValue, addition: state.addition, light: state.light })} className="w-full">
        <path d={state.light === "left" ? "M20 15 L85 40 M70 27 L85 40 L66 42" : "M220 15 L155 40 M170 27 L155 40 L174 42"} stroke="currentColor" strokeWidth="3" fill="none" />
        {!task && <ellipse cx={state.derived.shadow === "Right side" ? 165 : 75} cy="67" rx="45" ry="9" fill="var(--teaching-scene-gray-400)" />}
        <rect x="100" y="25" width="40" height="40" rx="8" fill="var(--teaching-scene-gray-300)" stroke="currentColor" />
      </svg>}
      {!task && (!focus || ["tint", "shade", "contrast"].includes(focus)) && <><div className="flex gap-2">{(state.samples ? [] : state.derived.values).map((v, i) => <div key={i} className="flex-1 border border-current p-2" style={{ background: focus ? paint(state.first, v) : `hsl(0 0% ${v * 10}%)`, color: v < 5 ? "white" : "black" }}>{v}</div>)}</div>{!focus && <p data-testid="muse-facts">{s("colorFacts", { mixture: state.derived.mixture, complement: state.derived.complement, shadow: state.derived.shadow })}</p>}</>}
      {!task && ["mix", "intermediate_mix"].includes(focus ?? "") && <div data-testid="muse-facts"><svg width="80" height="40" aria-hidden="true"><rect width="80" height="40" fill={paint(state.derived.mixture)} stroke="currentColor" /></svg><p>{state.derived.mixture}</p></div>}
    </>}
  </figure>;
}
