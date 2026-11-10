import * as React from "react";
import { useTranslations } from "next-intl";

export interface PixelChangeState {
  change: "project";
  program: { synthetic: true; caseId: string; baseVersion?: string; artifact: object; requirements: { id: string; criteria: { id: string; input: number; expected: number }[] }[]; commits: object[]; tests: string[]; dependencies: object[]; tasks: object[]; action: object };
  derived: { snapshot: {
    result: string | null; facts: { subject: string; outcome: string }[];
    artifact?: object | null;
    history?: { commit: string; author: string; reason: string; requirements: string[]; changes: { field: string; before: unknown; after: unknown }[]; substantive: boolean }[];
    blame?: { field: string; commit: string }[];
    checks?: { criterion: string; requirement: string; input: number; expected: number; actual: number | null; matches: boolean; selected: boolean }[];
    findings?: { kind: string; subject: string }[]; conflicts?: string[]; tasks?: object[]; delivery?: object | null;
  }; trace: { event: string | null; result: string | null }[] };
}

export function PixelChangeStateView({ state }: { state: PixelChangeState }) {
  const s = useTranslations("learner.lesson.teaching.domains.pixel"), p = state.program, d = state.derived.snapshot;
  return <div className="min-w-0 space-y-3" data-testid="pixel-change-state">
    <p className="font-bold" data-testid="pixel-change-sandbox">{s("changeSandbox")}</p>
    <section data-testid="pixel-change-board"><h4>{s("changeArtifact")} · {p.caseId} · {p.baseVersion}</h4><pre className="whitespace-pre-wrap break-words">{JSON.stringify(p.artifact, null, 2)}</pre>
      <h4>{s("changeRequirements")}</h4>{p.requirements.map(r => <div key={r.id}><h5>{r.id}</h5>{r.criteria.map(c => <p key={c.id}><code>{c.id}({c.input}) → {c.expected}</code></p>)}</div>)}
      <h4>{s("testCases")}</h4><code>{p.tests.join(", ")}</code>
      <h4>{s("changeBuild")}</h4>{p.dependencies.map((v, i) => <pre className="whitespace-pre-wrap break-words" key={i}>{JSON.stringify(v)}</pre>)}
      <h4>{s("changeTasks")}</h4>{p.tasks.map((v, i) => <pre className="whitespace-pre-wrap break-words" key={i}>{JSON.stringify(v)}</pre>)}
      <h4>{s("changeHistory")}</h4>{p.commits.map((v, i) => <pre className="whitespace-pre-wrap break-words" key={i}>{JSON.stringify(v)}</pre>)}
      <h4>{s("program")}</h4><pre className="whitespace-pre-wrap break-words" data-testid="pixel-change-action">{JSON.stringify(p.action, null, 2)}</pre>
    </section>
    <details data-testid="pixel-change-code"><summary className="cursor-pointer focus-visible:outline" data-testid="pixel-change-code-toggle">{s("program")}</summary><pre className="whitespace-pre-wrap break-words">{JSON.stringify(p, null, 2)}</pre></details>
    <h4>{s("changeResult")}</h4><p data-testid="pixel-change-result">{d.result ?? ""}</p>
    <section data-testid="pixel-change-history"><h4>{s("changeHistory")}</h4>{d.history?.map(c => <div key={c.commit}><h5>{c.commit} · {c.author}</h5><code>{c.reason} · {c.requirements.join(", ")}</code>{c.changes.map(v => <p key={v.field}><code>{v.field}: </code><del>{JSON.stringify(v.before)}</del> → <ins>{JSON.stringify(v.after)}</ins></p>)}</div>)}</section>
    <section data-testid="pixel-change-blame"><h4>{s("changeBlame")}</h4>{d.blame?.map(b => <p key={b.field}><code>{b.field}: {b.commit}</code></p>)}</section>
    <div className="overflow-x-auto"><table data-testid="pixel-change-checks"><caption>{s("changeChecks")}</caption><thead><tr><th scope="col">{s("testCases")}</th><th scope="col">{s("expected")}</th><th scope="col">{s("actual")}</th></tr></thead><tbody>{d.checks?.map(c => <tr key={c.criterion}><th scope="row"><code>{c.requirement} · {c.criterion}({c.input})</code></th><td>{c.expected}</td><td>{c.actual ?? ""}</td></tr>)}</tbody></table></div>
    <section data-testid="pixel-change-findings"><h4>{s("changeFindings")}</h4>{d.findings?.map((f, i) => <p key={i}><code>{f.kind}: {f.subject}</code></p>)}</section>
    <section data-testid="pixel-change-conflicts"><h4>{s("changeConflicts")}</h4>{d.conflicts?.map(f => <p key={f}><code>{f}</code></p>)}</section>
    <section data-testid="pixel-change-tasks"><h4>{s("changeTasks")}</h4>{d.tasks?.map((v, i) => <pre className="whitespace-pre-wrap break-words" key={i}>{JSON.stringify(v)}</pre>)}</section>
    <section data-testid="pixel-change-delivery"><h4>{s("changeDelivery")}</h4>{d.delivery && <pre className="whitespace-pre-wrap break-words">{JSON.stringify(d.delivery, null, 2)}</pre>}</section>
    <section data-testid="pixel-change-facts"><h4>{s("changeFacts")}</h4>{d.facts.map((f, i) => <p key={i}><code>{f.subject}: {f.outcome}</code></p>)}</section>
    <section data-testid="pixel-change-trace"><h4>{s("changeTrace")}</h4>{state.derived.trace.map((r, i) => <div key={i}><code>{r.event}</code><p>{r.result}</p></div>)}</section>
  </div>;
}
