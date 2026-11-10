import * as React from "react";
import { useTranslations } from "next-intl";

export interface PixelModuleState {
  module: "contract";
  derived: {
    program: string[]; interfaces: string[]; bindings: string[]; stack: string[]; returnLabel: string;
    snapshot: { variables: Record<string, number | null>; object: Record<string, number>; console: number[]; error: string | null; note: string };
    trace: { note: string; variables: Record<string, number | null>; object: Record<string, number> }[];
  };
}
export function PixelModuleStateView({ state }: { state: PixelModuleState }) {
  const s = useTranslations("learner.lesson.teaching.domains.pixel"), d = state.derived;
  return <div className="min-w-0 space-y-3" data-testid="pixel-module-state">
    <h4 className="font-bold">{s("program")}</h4><pre className="whitespace-pre-wrap break-words">{d.program.join("\n")}</pre>
    <section data-testid="pixel-module-interfaces"><h4 className="font-bold">{s("interfaces")}</h4>{d.interfaces.map((row, i) => <p className="break-words" key={i}><code>{row}</code></p>)}</section>
    <h4 className="font-bold">{s("memory")}</h4><pre className="whitespace-pre-wrap break-words" data-testid="pixel-module-caller">{JSON.stringify(d.snapshot.variables)}</pre>
    <h4 className="font-bold">{s("objectState")}</h4><pre className="whitespace-pre-wrap break-words" data-testid="pixel-module-object">{JSON.stringify(d.snapshot.object)}</pre>
    <section data-testid="pixel-module-stack"><h4 className="font-bold">{s("callStack")}</h4>{d.stack.map((row, i) => <p className="break-words" key={i}><code>{row}</code></p>)}</section>
    <section data-testid="pixel-module-bindings"><h4 className="font-bold">{s("calls")}</h4>{d.bindings.map((row, i) => <p className="break-words" key={i}><code>{row}</code></p>)}</section>
    <h4 className="font-bold">{s("console")}</h4><pre className="whitespace-pre-wrap break-words" data-testid="pixel-module-console">{d.snapshot.console.join(", ")}</pre>
    <h4 className="font-bold">{s("returns")}</h4><code data-testid="pixel-module-return">{d.returnLabel}</code>
    <p data-testid="pixel-module-error">{d.snapshot.error ?? ""}</p><p>{d.snapshot.note}</p>
    <section data-testid="pixel-module-trace"><h4 className="font-bold">{s("trace")}</h4>{d.trace.map((row, i) => <div className="my-2 break-words rounded border border-current p-2" key={i}><p>{row.note}</p><code>{JSON.stringify(row.variables)} · {JSON.stringify(row.object)}</code></div>)}</section>
  </div>;
}
