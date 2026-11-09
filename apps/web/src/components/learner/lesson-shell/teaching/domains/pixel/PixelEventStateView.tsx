import * as React from "react";
import { useTranslations } from "next-intl";

export interface PixelEventState {
  world: { width: number; height: number };
  derived: {
    sprite: { x: number; y: number; square: string };
    cells: { x: number; y: number; label: string }[];
    variables: { name: string; value: string }[];
    console: string[];
    blocks: { id: string; notation: string; current: boolean; hat: boolean }[];
    triggers: { number: number; notation: string; current: boolean }[];
    trace: { trigger: number; event: string; line: string; notation: string; variables: { name: string; value: string }[]; sprite: { square: string } }[];
  };
}
export function PixelEventStateView({ state }: { state: PixelEventState }) {
  const s = useTranslations("learner.lesson.teaching.domains.pixel");
  return <div className="min-w-0 space-y-3" data-testid="pixel-event-state">
    <p>{s("sprite")} · {state.derived.sprite.square}</p>
    <div role="group" dir="ltr" aria-label={s("spriteWorld")} className="grid w-full max-w-sm gap-1" style={{ gridTemplateColumns: `repeat(${state.world.width}, minmax(0, 1fr))` }}>
      {state.derived.cells.map(cell => {
        const sprite = cell.x === state.derived.sprite.x && cell.y === state.derived.sprite.y;
        return <span key={cell.label} role="img" aria-label={cell.label + (sprite ? " · " + s("sprite") : "")} data-testid={sprite ? "pixel-sprite" : undefined} className="flex min-w-0 flex-col items-center justify-center rounded border border-current text-xs" style={{ aspectRatio: "1" }}><span aria-hidden="true">{sprite ? "★" : "·"}</span><span aria-hidden="true">{cell.label}</span></span>;
      })}
    </div>
    <h4 className="font-bold">{s("triggers")}</h4><ol className="flex flex-wrap gap-2">{state.derived.triggers.map(event => <li key={event.number} aria-current={event.current ? "step" : undefined}><code>{event.number}. {event.notation}</code></li>)}</ol>
    <h4 className="font-bold">{s("blocks")}</h4><ol className="space-y-1">{state.derived.blocks.map(block => <li key={block.id} aria-current={block.current ? "step" : undefined} className={`min-w-0 break-words rounded border p-2 ${block.current ? "border-current font-bold" : "border-transparent"} ${block.hat ? "border-2 font-bold" : ""}`}><code className="whitespace-pre-wrap break-words">{block.notation}</code></li>)}</ol>
    <h4 className="font-bold">{s("memory")}</h4><dl>{state.derived.variables.map(v => <div className="flex flex-wrap gap-2" key={v.name}><dt><code>{v.name}</code></dt><dd><code>{v.value}</code></dd></div>)}</dl>
    <h4 className="font-bold">{s("console")}</h4><pre className="whitespace-pre-wrap break-words" data-testid="pixel-event-console">{state.derived.console.join("\n")}</pre>
    <table className="w-full table-fixed text-left text-sm" data-testid="pixel-event-trace"><caption>{s("eventTrace")}</caption><thead><tr><th>{s("event")}</th><th>{s("blocks")}</th><th>{s("memory")}</th></tr></thead><tbody>{state.derived.trace.map((row, i) => <tr key={i}><td className="break-words">{row.trigger}. {row.event}</td><td className="break-words"><code className="whitespace-pre-wrap break-words">{row.notation}</code></td><td className="break-words">{row.variables.map(v => `${v.name} = ${v.value}`).join(" · ")} · {row.sprite.square}</td></tr>)}</tbody></table>
  </div>;
}
