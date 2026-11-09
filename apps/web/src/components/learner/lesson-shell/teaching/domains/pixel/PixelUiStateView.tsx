import * as React from "react";
import { useTranslations } from "next-intl";

export interface PixelUiState {
  ui: "events";
  derived: {
    program: string[]; controls: { name: string; label: string; focus: number; keyboard: boolean; handler: number }[];
    snapshot: { count: number; mode: string; status: string; preview: string; event: string | null; handler: number | null; note: string; checks: string[] | null; focusPath: string[] };
    trace: { note: string; preview: string; count: number; status: string }[];
  };
}
export function PixelUiStateView({ state }: { state: PixelUiState }) {
  const s = useTranslations("learner.lesson.teaching.domains.pixel"), d = state.derived, current = d.snapshot;
  return <div className="min-w-0 space-y-3" data-testid="pixel-ui-state">
    <section data-testid="pixel-ui-controls"><h4 className="font-bold">{s("controls")}</h4>{d.controls.map((row, i) => <p key={i}>{row.name}</p>)}</section>
    <details data-testid="pixel-ui-code"><summary className="cursor-pointer focus-visible:outline" data-testid="pixel-ui-code-toggle">{s("program")}</summary><pre className="whitespace-pre-wrap break-words">{d.program.join("\n")}</pre>
      {d.controls.map((row, i) => <pre className="whitespace-pre-wrap break-words" key={i}>{JSON.stringify(row)}</pre>)}
      <h4 className="font-bold">{s("memory")}</h4><pre className="whitespace-pre-wrap break-words" data-testid="pixel-ui-memory">{JSON.stringify({ count: current.count, mode: current.mode, status: current.status })}</pre>
    </details>
    <h4 className="font-bold">{s("uiPreview")}</h4><p className="break-words rounded border border-current p-3" data-testid="pixel-ui-preview">{current.preview}</p>
    <p data-testid="pixel-ui-event">{current.event ?? ""}</p><p>{current.note}</p>
    <section data-testid="pixel-ui-checks"><h4 className="font-bold">{s("accessChecks")}</h4>{current.checks?.map((row, i) => <p key={i}>{row}</p>)}<p data-testid="pixel-ui-focus">{current.focusPath.join(" → ")}</p></section>
    <section data-testid="pixel-ui-trace"><h4 className="font-bold">{s("eventTrace")}</h4>{d.trace.map((row, i) => <div className="my-2 break-words rounded border border-current p-2" key={i}><p>{row.note}</p><code>{JSON.stringify({ count: row.count, request: row.status, feedback: row.preview })}</code></div>)}</section>
  </div>;
}
