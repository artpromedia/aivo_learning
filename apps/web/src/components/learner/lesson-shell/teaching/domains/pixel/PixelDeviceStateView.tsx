import * as React from "react";
import { useTranslations } from "next-intl";
export interface PixelDeviceState {
  device: "simulated";
  program: { simulated: true; caseId: string; origin: { x: number; y: number }; frame: object; samples: object[] };
  derived: { snapshot: { result: string | null; facts: { subject: string; outcome: string }[]; ticks?: { simulated: true; time: number; sampledAt: number; raw: number; calibrated: number; age: number; state: string; requested: number; output: number; saturated: boolean; stale: boolean; x: number; y: number }[] }; trace: { event: string | null; result: string | null }[] };
}

export function PixelDeviceStateView({ state }: { state: PixelDeviceState }) {
  const s = useTranslations("learner.lesson.teaching.domains.pixel"), p = state.program, d = state.derived.snapshot, ticks = d.ticks ?? [];
  const extent = Math.max(4, Math.abs(p.origin.x), Math.abs(p.origin.y), ...ticks.flatMap(t => [Math.abs(t.x), Math.abs(t.y)])) + 2;
  return <div className="min-w-0 space-y-3" data-testid="pixel-device-state">
    <p className="font-bold" data-testid="pixel-device-sandbox">{s("deviceSandbox")}</p>
    <section data-testid="pixel-device-board"><h4>{s("deviceInputs")}</h4><pre className="whitespace-pre-wrap break-words" data-testid="pixel-device-action">{JSON.stringify(p, null, 2)}</pre></section>
    <details data-testid="pixel-device-code"><summary className="cursor-pointer focus-visible:outline" data-testid="pixel-device-code-toggle">{s("program")}</summary><pre className="whitespace-pre-wrap break-words">{JSON.stringify(p, null, 2)}</pre></details>
    <section><h4>{s("deviceScene")}</h4><svg role="img" aria-label={s("deviceScene")} viewBox={[-extent, -extent, extent * 2, extent * 2].join(" ")} className="h-64 w-full" data-testid="pixel-device-scene">
      <path d={`M ${-extent} 0 H ${extent} M 0 ${-extent} V ${extent}`} stroke="currentColor" fill="none" strokeWidth={0.1} />
      <polyline points={[[p.origin.x, -p.origin.y], ...ticks.map(t => [t.x, -t.y])].map(v => v.join(",")).join(" ")} fill="none" stroke="currentColor" strokeWidth={0.2} />
      {ticks.map((t, i) => <circle key={i} data-testid={"pixel-device-marker-" + i} cx={t.x} cy={-t.y} r={0.4} fill="currentColor"><title>{s("deviceScene")} · {t.time} · {t.state} · ({t.x}, {t.y})</title></circle>)}
    </svg></section>
    <div className="overflow-x-auto"><table data-testid="pixel-device-checks"><caption>{s("deviceTimeline")}</caption><thead><tr><th scope="col">{s("deviceTime")}</th><th scope="col">{s("deviceSensor")}</th><th scope="col">{s("deviceOutput")}</th><th scope="col">{s("deviceScene")}</th></tr></thead><tbody>{ticks.map((t, i) => <tr key={i}><th scope="row">{t.time} / {t.sampledAt}</th><td>{t.raw} → {t.calibrated} · {t.age} · {JSON.stringify({ stale: t.stale })}</td><td>{t.requested} → {t.output} · {t.state} · {JSON.stringify({ saturated: t.saturated })}</td><td>({t.x}, {t.y})</td></tr>)}</tbody></table></div>
    <h4>{s("deviceResult")}</h4><p data-testid="pixel-device-result">{d.result ?? ""}</p>
    <section data-testid="pixel-device-facts"><h4>{s("deviceFacts")}</h4>{d.facts.map((f, i) => <p key={i}><code>{f.subject}: {f.outcome}</code></p>)}</section>
    <section data-testid="pixel-device-trace"><h4>{s("deviceTrace")}</h4>{state.derived.trace.map((r, i) => <div key={i}><code>{r.event}</code><p>{r.result}</p></div>)}</section>
  </div>;
}
