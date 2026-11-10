import * as React from "react";
import { useTranslations } from "next-intl";
import type { ForgeModel, ForgeShape, ForgeState } from "@aivo/lesson-shell/client";

export type ForgeDisplayModel = ForgeModel;
const STROKE: Record<NonNullable<ForgeShape["tone"]>, string> = { ink: "currentColor", muted: "var(--teaching-scene-slate-400)", accent: "var(--teaching-scene-blue-600)", good: "var(--teaching-scene-green-700)", bad: "var(--teaching-scene-red-700)" };
function Shape({ s }: { s: ForgeShape }) {
  const c = STROKE[s.tone ?? "ink"];
  switch (s.t) {
    case "line": return <line x1={s.x1} y1={s.y1} x2={s.x2} y2={s.y2} stroke={c} strokeWidth={3} />;
    case "arrow": return <g><line x1={s.x1} y1={s.y1} x2={s.x2} y2={s.y2} stroke={c} strokeWidth={3} /><circle cx={s.x2} cy={s.y2} r={4} fill={c} /></g>;
    case "rect": return <rect x={s.x} y={s.y} width={s.w} height={s.h} fill="none" stroke={c} strokeWidth={2} rx={3} />;
    case "circle": return <circle cx={s.cx} cy={s.cy} r={s.r} fill="none" stroke={c} strokeWidth={2} />;
    case "poly": return <polyline points={s.points.join(" ")} fill="none" stroke={c} strokeWidth={3} />;
    case "text": return <text x={s.x} y={s.y} fill={c} fontSize={12}>{s.s}</text>;
  }
}
/** Draws only what the engine derived: measurement rows and figure primitives. */
export function ForgeStateView({ state, realize = (x: string) => x }: { state: ForgeState; realize?: (text: string) => string }) {
  const f = useTranslations("learner.lesson.teaching.domains.forge");
  return <div className="min-w-0 space-y-3">
    <p className="font-semibold">{realize(state.title)}</p>
    <svg viewBox="0 0 320 180" className="h-auto w-full max-w-md" role="img" aria-label={realize(state.derived.figure.alt)} data-testid="forge-figure">
      {state.derived.figure.shapes.map((s, i) => <Shape key={i} s={s} />)}
    </svg>
    <table className="w-full table-fixed border-collapse text-left" data-testid="forge-rows">
      <caption className="sr-only">{f("measurements")}</caption>
      <tbody>{state.derived.rows.map((r, i) => <tr key={i} className="border-b border-current/20 align-top"><th scope="row" className="break-words py-1 pr-2 font-medium">{realize(r.label)}</th><td className="break-words py-1">{realize(r.value)}</td></tr>)}</tbody>
    </table>
    {state.derived.verdict && <p className="font-semibold" data-testid="forge-verdict">{realize(state.derived.verdict)}</p>}
    {!state.reveal && <p className="text-sm opacity-80">{f("resultsHidden")}</p>}
  </div>;
}
