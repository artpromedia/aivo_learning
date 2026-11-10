import * as React from "react";
import { useTranslations } from "next-intl";

export interface PixelAccessState {
  access: "sandbox";
  program: { synthetic: true; caseId: string; action: object };
  derived: { snapshot: { result: string | null; facts: { subject: string; outcome: string }[] }; trace: { event: string | null; result: string | null }[] };
}
export function PixelAccessStateView({ state }: { state: PixelAccessState }) {
  const s = useTranslations("learner.lesson.teaching.domains.pixel"), d = state.derived;
  return <div className="min-w-0 space-y-3" data-testid="pixel-access-state">
    <p className="font-bold" data-testid="pixel-access-sandbox">{s("accessSandbox")}</p>
    <div className="overflow-x-auto"><table data-testid="pixel-access-board"><caption>{s("accessScenario")} · {state.program.caseId}</caption>
      <thead><tr><th scope="col">{s("accessField")}</th><th scope="col">{s("accessGiven")}</th></tr></thead>
      <tbody>{Object.entries(state.program.action).map(([key, value]) => <tr key={key}><th scope="row"><code>{key}</code></th><td><pre className="whitespace-pre-wrap break-words">{JSON.stringify(value, null, 2)}</pre></td></tr>)}</tbody>
    </table></div>
    <details data-testid="pixel-access-code"><summary className="cursor-pointer focus-visible:outline" data-testid="pixel-access-code-toggle">{s("program")}</summary><pre className="whitespace-pre-wrap break-words">{JSON.stringify(state.program.action, null, 2)}</pre></details>
    <h4 className="font-bold">{s("accessResult")}</h4><p data-testid="pixel-access-result">{d.snapshot.result ?? ""}</p>
    <section data-testid="pixel-access-facts"><h4 className="font-bold">{s("accessFacts")}</h4>{d.snapshot.facts.map((f, i) => <p key={i}><code>{f.subject}: {f.outcome}</code></p>)}</section>
    <section data-testid="pixel-access-trace"><h4 className="font-bold">{s("accessTrace")}</h4>{d.trace.map((r, i) => <div key={i}><code>{r.event}</code><p>{r.result}</p></div>)}</section>
  </div>;
}
