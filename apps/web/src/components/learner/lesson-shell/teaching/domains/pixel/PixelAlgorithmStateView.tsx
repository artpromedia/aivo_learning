import * as React from "react";
import { useTranslations } from "next-intl";

export interface PixelAlgorithmSnapshot {
  records: { label: string; key: number; next: number }[];
  frames: { index: number; returned: number | null }[];
  range: { low: number; high: number } | null;
  comparisons: number; orderChecks: number; swaps: number; calls: number; returns: number; operations: number;
  result: string | null; note: string;
  runs: { algorithm: string; comparisons: number; orderChecks: number; swaps: number; operations: number; result: string }[];
}
export interface PixelAlgorithmState {
  algorithm: "trace";
  derived: {
    program: string[]; stack: string[]; snapshot: PixelAlgorithmSnapshot; trace: PixelAlgorithmSnapshot[];
    countingRule: string; usesNextReward: boolean;
    cells: { index: number; label: string; key: number; next: number; active: boolean }[];
  };
}
export function PixelAlgorithmStateView({ state }: { state: PixelAlgorithmState }) {
  const s = useTranslations("learner.lesson.teaching.domains.pixel"), d = state.derived, current = d.snapshot;
  const metrics = ["comparisons", "orderChecks", "swaps", "calls", "returns", "operations"] as const;
  return <div className="min-w-0 space-y-3" data-testid="pixel-algorithm-state">
    <h4 className="font-bold">{s("program")}</h4><pre className="whitespace-pre-wrap break-words">{d.program.join("\n")}</pre>
    <table className="w-full table-fixed text-left text-sm" data-testid="pixel-algorithm-cards"><caption>{s("records")}</caption><thead><tr><th>{s("index")}</th><th>{s("recordLabel")}</th><th>{s("recordKey")}</th>{d.usesNextReward && <th>{s("nextReward")}</th>}</tr></thead><tbody>{d.cells.map(cell => <tr key={cell.index} aria-current={cell.active ? "true" : undefined} className={cell.active ? "border border-current font-bold" : ""}><td>{cell.index}</td><td className="break-words">{cell.active ? "→ " : ""}{cell.label}</td><td>{cell.key}</td>{d.usesNextReward && <td>{cell.next}</td>}</tr>)}</tbody></table>
    {current.range && <p>{s("range", { low: current.range.low, high: current.range.high })}</p>}
    <p>{current.note}</p><p>{d.countingRule}</p>
    <dl className="grid grid-cols-2 gap-2" data-testid="pixel-algorithm-counts">{metrics.map(key => <div key={key}><dt>{s(key)}</dt><dd data-testid={`pixel-algorithm-${key}`}>{current[key]}</dd></div>)}</dl>
    <section data-testid="pixel-algorithm-stack"><h4 className="font-bold">{s("callStack")}</h4><ol>{d.stack.map((frame, i) => <li key={i}><code>{frame}</code></li>)}</ol></section>
    {current.runs.length > 0 && <section data-testid="pixel-algorithm-runs"><h4 className="font-bold">{s("algorithmRuns")}</h4>{current.runs.map((run, i) => <div key={i} className="my-2 break-words rounded border border-current p-2"><code>{run.algorithm}</code><p>{s("comparisons")}: {run.comparisons} · {s("orderChecks")}: {run.orderChecks} · {s("swaps")}: {run.swaps} · {s("operations")}: {run.operations}</p><code>{run.result}</code></div>)}</section>}
    <h4 className="font-bold">{s("console")}</h4><pre className="whitespace-pre-wrap break-words" data-testid="pixel-algorithm-output">{current.result ?? ""}</pre>
    <section data-testid="pixel-algorithm-trace"><h4 className="font-bold">{s("trace")}</h4>{d.trace.map((row, i) => <div className="my-2 break-words rounded border border-current p-2" key={i}><p>{row.note}</p><code>{row.records.map(r => `${r.label}:${r.key}`).join(" · ")}</code><p>{s("comparisons")}: {row.comparisons} · {s("swaps")}: {row.swaps} · {s("operations")}: {row.operations}</p></div>)}</section>
  </div>;
}
