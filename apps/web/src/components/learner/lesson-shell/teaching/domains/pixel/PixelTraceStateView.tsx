import * as React from "react";
import { useTranslations } from "next-intl";

export interface PixelTraceState {
  language: "tiny";
  derived: {
    lines: { line: string; notation: string; current: boolean }[];
    inputs: string[];
    variables: { name: string; value: string }[];
    console: string[];
    currentLine: string | null;
    trace: { line: string; notation: string; variables: { name: string; value: string }[]; console: string[] }[];
  };
}
export function PixelTraceStateView({ state }: { state: PixelTraceState }) {
  const s = useTranslations("learner.lesson.teaching.domains.pixel");
  const [selected, setSelected] = React.useState<number | null>(null);
  React.useEffect(() => setSelected(null), [state]);
  const index = Math.min(selected ?? state.derived.trace.length - 1, state.derived.trace.length - 1), row = state.derived.trace[index];
  const variables = row?.variables ?? [], output = row?.console ?? [];
  return <div className="min-w-0 space-y-3" data-testid="pixel-text-state">
    <h4 className="font-bold">{s("inputConsole")}</h4><pre className="whitespace-pre-wrap break-words">{state.derived.inputs.join("\n")}</pre>
    <h4 className="font-bold">{s("program")}</h4><ol className="space-y-1">{state.derived.lines.map(line => <li key={line.line} aria-current={line.line === row?.line ? "step" : undefined} className={`min-w-0 break-words rounded border p-2 ${line.line === row?.line ? "border-current font-bold" : "border-transparent"}`}><code className="whitespace-pre-wrap break-words">{line.line} {line.line === row?.line ? "→ " : ""}{line.notation}</code></li>)}</ol>
    <h4 className="font-bold">{s("debugger")}</h4><p data-testid="pixel-line-current">{row ? s("currentLine", { line: row.line }) : "·"}</p>
    <div className="flex flex-wrap gap-2"><button type="button" className="rounded border border-current px-3 py-2 focus-visible:ring-2" onClick={() => setSelected(index - 1)} disabled={index < 0} data-testid="pixel-instruction-back">{s("previousInstruction")}</button><button type="button" className="rounded border border-current px-3 py-2 focus-visible:ring-2" onClick={() => setSelected(index + 1)} disabled={index >= state.derived.trace.length - 1} data-testid="pixel-instruction-next">{s("nextInstruction")}</button></div>
    <h4 className="font-bold">{s("memory")}</h4><dl data-testid="pixel-text-memory">{variables.map(v => <div className="flex flex-wrap gap-2" key={v.name}><dt><code>{v.name}</code></dt><dd><code>{v.value}</code></dd></div>)}</dl>
    <h4 className="font-bold">{s("console")}</h4><pre className="whitespace-pre-wrap break-words" data-testid="pixel-text-console">{output.join("\n")}</pre>
    <table className="w-full table-fixed text-left text-sm" data-testid="pixel-text-trace"><caption>{s("trace")}</caption><thead><tr><th>{s("program")}</th><th>{s("memory")}</th><th>{s("console")}</th></tr></thead><tbody>{state.derived.trace.map((r, i) => <tr key={i}><td className="break-words"><code>{r.line} {r.notation}</code></td><td className="break-words">{r.variables.map(v => `${v.name} = ${v.value}`).join(" · ")}</td><td className="break-words">{r.console.join(" · ")}</td></tr>)}</tbody></table>
  </div>;
}
