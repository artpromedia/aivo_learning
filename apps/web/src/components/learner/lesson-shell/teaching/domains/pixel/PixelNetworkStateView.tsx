import * as React from "react";
import { useTranslations } from "next-intl";

export interface PixelNetworkState {
  network: "simulation";
  program: { simulation: true; nodes: { id: string; kind: string }[]; links: { from: string; to: string; up: boolean }[]; action: object };
  derived: { snapshot: { result: string | null; path: string[]; packets: { index: number; text: string }[]; missing: number[]; ticks: number | null }; trace: { event: string | null; result: string | null }[] };
}
export function PixelNetworkStateView({ state }: { state: PixelNetworkState }) {
  const s = useTranslations("learner.lesson.teaching.domains.pixel"), d = state.derived, current = d.snapshot;
  return <div className="min-w-0 space-y-3" data-testid="pixel-network-state">
    <p className="font-bold" data-testid="pixel-network-simulation">{s("networkSimulation")}</p>
    <section data-testid="pixel-network-components"><h4 className="font-bold">{s("networkComponents")}</h4>{state.program.nodes.map(n => <p key={n.id}><code>{n.id}: {n.kind}</code></p>)}</section>
    <section data-testid="pixel-network-links"><h4 className="font-bold">{s("networkLinks")}</h4>{state.program.links.map((l, i) => <p key={i}><code>{l.from} → {l.to}</code> · {s(l.up ? "networkLive" : "networkBroken")}</p>)}</section>
    <details data-testid="pixel-network-code"><summary className="cursor-pointer focus-visible:outline" data-testid="pixel-network-code-toggle">{s("program")}</summary><pre className="whitespace-pre-wrap break-words">{JSON.stringify(state.program.action, null, 2)}</pre></details>
    <h4 className="font-bold">{s("networkResult")}</h4><p data-testid="pixel-network-result">{current.result ?? ""}</p>
    <section data-testid="pixel-network-path"><h4 className="font-bold">{s("networkPath")}</h4><p>{current.path.join(" → ")}</p></section>
    <section data-testid="pixel-network-packets"><h4 className="font-bold">{s("networkPackets")}</h4>{current.packets.map(p => <p key={p.index}><code>{p.index}: {p.text}</code></p>)}</section>
    <h4 className="font-bold">{s("networkMissing")}</h4><p data-testid="pixel-network-missing">{current.missing.join(", ")}</p>
    <h4 className="font-bold">{s("networkTicks")}</h4><p data-testid="pixel-network-ticks">{current.ticks ?? ""}</p>
    <section data-testid="pixel-network-trace"><h4 className="font-bold">{s("networkTrace")}</h4>{d.trace.map((r, i) => <div key={i}><code>{r.event}</code><p>{r.result}</p></div>)}</section>
  </div>;
}
