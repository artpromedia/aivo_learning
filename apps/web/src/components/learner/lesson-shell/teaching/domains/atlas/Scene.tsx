"use client";

import * as React from "react";
import { useTranslations } from "next-intl";
import type { SceneState } from "./types";

const cardColours: Record<string, string> = { red: "var(--teaching-scene-red-100)", blue: "var(--teaching-scene-blue-100)", green: "var(--teaching-scene-green-100)", plain: "var(--teaching-scene-white)" };

export function AtlasScene({ kind, state, worked = false, largeText }: { kind: string; state: SceneState; worked?: boolean; largeText: boolean }) {
  const t = useTranslations("learner.lesson.teaching.domains.atlas");
  const id = React.useId();
  const p = state.presentation;
  const [layers, setLayers] = React.useState(p.layers);
  const [card, setCard] = React.useState<string | null>(null);
  const [placed, setPlaced] = React.useState<Record<string, string>>({});
  const [notice, setNotice] = React.useState("");
  const renderCard = (c: SceneState["presentation"]["cards"][number]) => <button type="button" key={c.id} aria-pressed={card === c.id} onClick={() => setCard(c.id)} className="min-h-11 min-w-0 w-full rounded-lg border-2 p-3 text-left focus-visible:outline focus-visible:outline-4 focus-visible:outline-info" style={{ backgroundColor: cardColours[c.colour], borderColor: card === c.id ? "var(--teaching-scene-blue-700)" : "var(--teaching-scene-slate-500)", padding: c.size === "large" ? 24 : c.size === "small" ? 10 : 16 }}><strong className="block">{c.label}</strong>{c.description}</button>;
  const table = <div role="region" aria-label={t("table")} tabIndex={0} className="max-w-full overflow-x-auto rounded-lg border">
    <table className="w-full border-collapse text-left"><caption className="p-2 font-bold">{t(`scene.${kind}`)}</caption><tbody>{p.rows.map((row, i) => <tr key={i}>{row.map((value, j) => j === 0 ? <th scope="row" colSpan={row.length === 1 ? p.columns : 1} key={j} className="border p-2 font-medium [overflow-wrap:anywhere]">{value}</th> : <td key={j} className="border p-2 [overflow-wrap:anywhere]">{value}</td>)}</tr>)}</tbody></table>
  </div>;
  if (state.view === "table") return <div data-view="table">{table}</div>;
  if (state.view === "steps") return <ol data-view="steps" className="list-inside list-decimal space-y-2">{(worked ? p.steps : state.inputLabels ?? []).map((step, i) => <li key={i}>{step}</li>)}</ol>;
  return <div data-view="map" data-kind={kind} className="min-w-0 max-w-full space-y-3">
    {p.schematic && <p className="font-bold">{t("schematic")}</p>}
    {p.layers.length > 0 && <fieldset className="flex flex-wrap gap-3"><legend>{t("layers")}</legend>{p.layers.map(layer => <label key={layer} className="inline-flex min-h-11 items-center gap-2"><input type="checkbox" checked={layers.includes(layer)} onChange={() => setLayers(values => values.includes(layer) ? values.filter(v => v !== layer) : [...values, layer])} />{layer}</label>)}</fieldset>}
    {p.marks.length > 0 && !largeText && <svg role="img" aria-labelledby={`${id}-title`} viewBox="0 0 640 480" className="block h-auto w-full max-w-full overflow-hidden rounded-lg border bg-card">
      <title id={`${id}-title`}>{t(`scene.${kind}`)}</title>
      <defs><marker id={`${id}-arrow`} viewBox="0 0 10 10" refX="9" refY="5" markerWidth="8" markerHeight="8" orient="auto-start-reverse"><path d="M 0 0 L 10 5 L 0 10 z" fill="var(--teaching-scene-slate-600)" /></marker></defs>
      {p.marks.filter(m => !m.layer || layers.includes(m.layer)).map((m, i) => {
        if (m.type === "text") return <text key={i} x={m.x} y={m.y} fill={m.colour} fontSize={m.fontSize ?? 22}>{m.text}</text>;
        if (m.type === "rect") return <rect key={i} x={m.x} y={m.y} width={m.width} height={m.height} fill={m.colour} stroke="var(--teaching-scene-slate-600)" />;
        if (m.type === "circle") return <circle key={i} cx={m.x} cy={m.y} r={m.r} stroke={m.colour} strokeWidth="3" fill="none" />;
        if (m.type === "polyline") return <polyline key={i} points={m.points} stroke={m.colour} strokeWidth="3" fill="none" />;
        if (m.type === "polygon") return <polygon key={i} points={m.points} stroke={m.colour} fill={m.colour} />;
        return <line key={i} x1={m.x} y1={m.y} x2={m.x2} y2={m.y2} stroke={m.colour} strokeWidth="2" markerEnd={m.arrow ? `url(#${id}-arrow)` : undefined} />;
      })}
    </svg>}
    {p.cards.length > 0 && <div className="space-y-3">
      <p>{t("moveHelp")}</p>
      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">{p.cards.filter(c => !placed[c.id]).map(renderCard)}</div>
      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2" aria-label={t("bins")}>{p.bins.map(bin => <div key={bin.id} data-bin={bin.id} className="min-w-0 space-y-2 rounded-lg border-2 border-dashed p-2"><button type="button" disabled={!card} className="min-h-11 w-full rounded-lg p-3 font-bold disabled:opacity-60" onClick={() => { if (!card) return; setPlaced(values => { const next = { ...values }; if (state.rule?.mode === "sequence") for (const [id, target] of Object.entries(next)) if (target === bin.id) delete next[id]; next[card] = bin.id; return next; }); setNotice(t("placed", { bin: bin.label })); setCard(null); }}>{bin.label}</button>{p.cards.filter(c => placed[c.id] === bin.id).map(renderCard)}</div>)}</div>
      <p role="status">{notice}</p>
    </div>}
    {(largeText || p.marks.length === 0 && p.cards.length === 0) ? table : <details><summary className="cursor-pointer py-2 font-bold">{t("table")}</summary>{table}</details>}
  </div>;
}
