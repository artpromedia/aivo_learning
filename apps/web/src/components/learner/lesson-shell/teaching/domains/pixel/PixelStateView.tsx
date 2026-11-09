import * as React from "react";
import { useTranslations } from "next-intl";

export interface PixelState {
  program: { width: number; height: number; start: { x: number; y: number; heading: string }; obstacles?: { x: number; y: number }[] };
  goal: { x: number; y: number } | null;
  derived: {
    position: { x: number; y: number; heading: string }; pose: string;
    commands: { number: number; notation: string; current: boolean; part: number }[];
    trace: { command: number; notation: string; position: { x: number; y: number; heading: string }; blocked: boolean }[];
    routes: string[];
  };
}
export interface PixelDisplayModel {
  construct: string;
  beats: { id: string; state: PixelState; caption: string; why?: string }[];
  guided: PixelDisplayTask;
  misconception: { prompt: string; state: PixelState; feedbackYes: string; feedbackNo: string; reteach: PixelDisplayModel["beats"]; fresh: PixelDisplayTask };
  themes?: { variant: string; label: string; nouns: Record<string, string> }[];
}
export interface PixelDisplayTask { prompt: string; state: PixelState; choices: { label: string; feedback?: string }[]; correct: number; hints: string[]; right: string }
const arrows: Record<string, string> = { east: "→", south: "↓", west: "←", north: "↑" };
export function PixelStateView({ state }: { state: PixelState }) {
  const s = useTranslations("learner.lesson.teaching.domains.pixel");
  return <div className="min-w-0 space-y-3" data-testid="pixel-state">
    <p>{s("position", { pose: state.derived.pose })}</p>
    <div role="group" dir="ltr" aria-label={s("grid")} className="grid w-full max-w-sm gap-1" style={{ gridTemplateColumns: `repeat(${state.program.width}, minmax(0, 1fr))` }}>
      {Array.from({ length: state.program.width * state.program.height }, (_, index) => {
        const x = index % state.program.width, y = Math.floor(index / state.program.width);
        const robot = x === state.derived.position.x && y === state.derived.position.y;
        const goal = x === state.goal?.x && y === state.goal.y;
        const obstacle = state.program.obstacles?.some(o => o.x === x && o.y === y);
        const label = `${s("cell", { x, y })}${robot ? ` · ${s("robot")} ${arrows[state.derived.position.heading]}` : ""}${goal ? ` · ${s("goal")}` : ""}${obstacle ? ` · ${s("obstacle")}` : ""}`;
        return <span key={index} role="img" aria-label={label} data-testid={robot ? "pixel-robot" : undefined} className="flex min-w-0 flex-col items-center justify-center rounded border border-current text-xs" style={{ aspectRatio: "1" }}>
          <span aria-hidden="true">{robot ? arrows[state.derived.position.heading] + (goal ? "◎" : "") : obstacle ? "■" : goal ? "◎" : "·"}</span><span aria-hidden="true">{x},{y}</span>
        </span>;
      })}
    </div>
    <p>{s("robot")} → · {s("goal")} ◎ · {s("obstacle")} ■</p>
    <h4 className="font-bold">{s("commands")}</h4>
    <ol className="space-y-1">{state.derived.commands.map(c => <li key={c.number} aria-current={c.current ? "step" : undefined} className={`break-words rounded border p-2 ${c.current ? "border-current font-bold" : "border-transparent"}`}>
      {s("part", { number: c.part })} · {c.number}. <code className="whitespace-pre-wrap break-words">{c.notation}</code>
    </li>)}</ol>
    {state.derived.routes.length > 0 && <><h4 className="font-bold">{s("routes")}</h4><ol>{state.derived.routes.map((route, i) => <li key={i} className="break-words"><code className="whitespace-pre-wrap break-words">{route}</code></li>)}</ol></>}
    <table className="w-full table-fixed text-left text-sm" data-testid="pixel-trace"><caption>{s("trace")}</caption><thead><tr><th>{s("card")}</th><th>{s("state")}</th></tr></thead>
      <tbody>{state.derived.trace.map((row, i) => <tr key={i}><td className="break-words">{row.command}. <code className="whitespace-pre-wrap break-words">{row.notation}</code></td><td className="break-words">({row.position.x}, {row.position.y}) {arrows[row.position.heading]}{row.blocked && ` · ${s("blocked")}`}</td></tr>)}</tbody>
    </table>
  </div>;
}
