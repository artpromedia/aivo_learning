import * as React from "react";
import { useTranslations } from "next-intl";

export interface WorkshopState {
  studio: "drawing" | "painting" | "collage" | "printing"; title: string;
  visual: { label: string; notes: string[]; marks: { type: string; x: number; y: number; w: number; h: number; fill: string; stroke: string; width: number; path: string }[] }[];
  notes: string[]; derived: unknown;
}
export function MuseWorkshopView({ state }: { state: WorkshopState }) {
  const s = useTranslations("learner.lesson.teaching.domains.muse");
  return <figure data-testid={"muse-" + state.studio} className="min-w-0 space-y-3 rounded-xl border-2 border-current p-3">
    <figcaption className="font-bold">{s(state.studio + "Studio")}: {state.title}</figcaption>
    <p>{s("screenPlan")}</p>
    <div className="flex flex-wrap gap-3">{state.visual.map((p, i) => <section key={i} className="w-full min-w-0 max-w-80" data-testid="muse-source-panel">
      <h3 className="font-semibold">{p.label}</h3>
      {p.marks.length > 0 && <svg data-testid="muse-workshop-panel" viewBox="0 0 240 210" className="w-full bg-white" role="img" aria-label={[p.label, ...p.notes].join(". ")}>
        {p.marks.map((m, j) => {
          const attrs = { fill: m.fill, stroke: m.stroke, strokeWidth: m.width };
          return m.type === "rect" ? <rect key={j} x={m.x} y={m.y} width={m.w} height={m.h} {...attrs} /> :
            m.type === "ellipse" ? <ellipse key={j} cx={m.x + m.w / 2} cy={m.y + m.h / 2} rx={m.w / 2} ry={m.h / 2} {...attrs} /> :
            m.type === "line" ? <line key={j} x1={m.x} y1={m.y} x2={m.w} y2={m.h} {...attrs} /> : <path key={j} d={m.path} {...attrs} />;
        })}
      </svg>}
      <ul>{p.notes.map((note, j) => <li key={j} className="break-words">{note}</li>)}</ul>
    </section>)}</div>
    <ul>{state.notes.map((note, i) => <li key={i} className="break-words">{note}</li>)}</ul>
  </figure>;
}
