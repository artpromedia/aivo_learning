import * as React from "react";
import { useTranslations } from "next-intl";

export interface PixelQueryState {
  query: "table";
  program: { provenance: { source: string; version: number; synthetic: boolean } };
  derived: {
    code: string[];
    snapshot: { rows: { id: string; group: string; value: number | null }[]; groups: { group: string; value: number }[]; chart: { group: string; value: number }[]; issues: string[]; result: string | null };
    trace: { operation: string | null; result: string | null }[];
  };
}
export function PixelQueryStateView({ state }: { state: PixelQueryState }) {
  const s = useTranslations("learner.lesson.teaching.domains.pixel"), d = state.derived, current = d.snapshot;
  return <div className="min-w-0 space-y-3" data-testid="pixel-query-state">
    <h4 className="font-bold">{s("querySource")}</h4><code className="break-words">{JSON.stringify(state.program.provenance)}</code>
    <div className="overflow-x-auto"><table data-testid="pixel-query-table"><caption>{s("queryTable")}</caption>
      <thead><tr><th scope="col">{s("queryItem")}</th><th scope="col">{s("queryGroup")}</th><th scope="col">{s("queryValue")}</th></tr></thead>
      <tbody>{current.rows.map((r, i) => <tr key={i}><th scope="row">{r.id}</th><td>{r.group}</td><td><code>{r.value === null ? "null" : r.value}</code></td></tr>)}</tbody>
    </table></div>
    <details data-testid="pixel-query-code"><summary className="cursor-pointer focus-visible:outline" data-testid="pixel-query-code-toggle">{s("program")}</summary><pre className="whitespace-pre-wrap break-words">{d.code.join("\n")}</pre></details>
    <h4 className="font-bold">{s("queryResult")}</h4><p data-testid="pixel-query-result">{current.result ?? ""}</p>
    <section data-testid="pixel-query-chart"><h4 className="font-bold">{s("queryChart")}</h4>{current.chart.map((r, i) => <p key={i}><span aria-hidden="true">{"▮".repeat(Math.min(24, Math.max(0, Math.floor(r.value))))}</span> {r.group}: {r.value}</p>)}</section>
    <section data-testid="pixel-query-trace"><h4 className="font-bold">{s("queryTrace")}</h4>{d.trace.map((r, i) => <div key={i} className="break-words"><code>{r.operation}</code><p>{r.result}</p></div>)}</section>
  </div>;
}
