import * as React from "react";
import { useTranslations } from "next-intl";

export interface PixelEvalState {
  evaluation: "workbench";
  program: { caseId: string; dataVersion: string; modelVersion: string; train: { id: string; x: number; y: number }[]; validation: { id: string; x: number; y: number }[]; test: { id: string; x: number; y: number }[]; candidates: { id: string; kind: string; value: number }[]; pipeline: { id: string; kind: string }[] };
  derived: { snapshot: { result: string | null; facts: { subject: string; outcome: string }[]; metrics?: { split: string; count: number; correct: number; accuracy: number | null; mae: number | null; tp: number; tn: number; fp: number; fn: number }[]; predictions?: { id: string; predicted: number; observed: number }[] }; trace: { event: string | null; result: string | null }[] };
}

export function PixelEvalStateView({ state }: { state: PixelEvalState }) {
  const s = useTranslations("learner.lesson.teaching.domains.pixel"), p = state.program, d = state.derived;
  const xs = p.train.map(r => r.x), ys = p.train.map(r => r.y), minX = Math.min(...xs), minY = Math.min(...ys), maxX = Math.max(...xs), maxY = Math.max(...ys);
  return <div className="min-w-0 space-y-3" data-testid="pixel-eval-state">
    <p className="font-bold" data-testid="pixel-eval-sandbox">{s("evalSandbox")}</p>
    <section data-testid="pixel-eval-board"><h4>{s("evalVersions")} · {p.caseId}</h4><p>{p.dataVersion} · {p.modelVersion}</p>
      {p.train.length > 0 && p.candidates.some(c => c.kind === "mean" || c.kind === "line") && <svg role="img" aria-label={s("evalTrain")} viewBox="0 0 240 120" width="240" height="120" className="max-w-full h-auto" data-testid="pixel-eval-chart"><title>{s("evalTrain")}</title>{p.train.map(r => <circle key={r.id} cx={4 + (r.x - minX) / (maxX - minX || 1) * 232} cy={4 + (maxY - r.y) / (maxY - minY || 1) * 112} r="4" fill="currentColor" />)}</svg>}
      {(["train", "validation", "test"] as const).map(split => <div className="overflow-x-auto" key={split}><table data-testid={"pixel-eval-" + split}><caption>{s(split === "train" ? "evalTrain" : split === "validation" ? "evalValidation" : "evalTest")}</caption><thead><tr><th scope="col">id</th><th scope="col">x</th><th scope="col">y</th></tr></thead><tbody>{p[split].map(r => <tr key={r.id}><th scope="row">{r.id}</th><td>{r.x}</td><td>{r.y}</td></tr>)}</tbody></table></div>)}
      <h4>{s("evalCandidates")}</h4>{p.candidates.map(c => <p key={c.id}><code>{c.id}: {c.kind}</code></p>)}
      <h4>{s("evalPipeline")}</h4>{p.pipeline.map(c => <p key={c.id}><code>{c.id}: {c.kind}</code></p>)}
    </section>
    <details data-testid="pixel-eval-code"><summary className="cursor-pointer focus-visible:outline" data-testid="pixel-eval-code-toggle">{s("program")}</summary><pre className="whitespace-pre-wrap break-words">{JSON.stringify(p, null, 2)}</pre></details>
    <h4>{s("evalResult")}</h4><p data-testid="pixel-eval-result">{d.snapshot.result ?? ""}</p>
    <section data-testid="pixel-eval-facts"><h4>{s("evalFacts")}</h4>{d.snapshot.facts.map((f, i) => <p key={i}><code>{f.subject}: {f.outcome}</code></p>)}</section>
    <section data-testid="pixel-eval-metrics"><h4>{s("evalMetrics")}</h4>{d.snapshot.metrics?.map((m, i) => <pre className="whitespace-pre-wrap break-words" key={i}>{JSON.stringify(m)}</pre>)}{d.snapshot.predictions?.map(r => <pre key={r.id}>{JSON.stringify(r)}</pre>)}</section>
    <section data-testid="pixel-eval-trace"><h4>{s("evalTrace")}</h4>{d.trace.map((r, i) => <div key={i}><code>{r.event}</code><p>{r.result}</p></div>)}</section>
  </div>;
}
