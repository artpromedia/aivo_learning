import * as React from "react";
import { useTranslations } from "next-intl";

export interface PixelDebugState {
  bench: "debug";
  derived: {
    requirement: string;
    lines: string[];
    cases: { label: string; expected: string; actual: string | null; passed: boolean | null }[];
    repairs: { label: string; changes: number }[];
    plans: string[];
    summary: { matching: number; total: number; earlierKept: number | null } | null;
  };
}
export function PixelDebugStateView({ state }: { state: PixelDebugState }) {
  const s = useTranslations("learner.lesson.teaching.domains.pixel"), summary = state.derived.summary;
  return <div className="min-w-0 space-y-3" data-testid="pixel-debug-state">
    <p>{state.derived.requirement}</p>
    <h4 className="font-bold">{s("program")}</h4><pre className="whitespace-pre-wrap break-words" data-testid="pixel-debug-program">{state.derived.lines.join("\n")}</pre>
    <table className="w-full table-fixed text-left text-sm" data-testid="pixel-debug-tests"><caption>{s("testCases")}</caption><thead><tr><th>{s("inputConsole")}</th><th>{s("expected")}</th><th>{s("actual")}</th><th>{s("state")}</th></tr></thead><tbody>{state.derived.cases.map((test, i) => <tr key={i}><td className="break-words">{test.label}</td><td className="break-words"><code>{test.expected}</code></td><td className="break-words"><code>{test.actual ?? s("notRun")}</code></td><td className="break-words">{test.passed === null ? "·" : s(test.passed ? "matches" : "differs")}</td></tr>)}</tbody></table>
    {summary && <div data-testid="pixel-debug-summary"><p>{s("testSummary", { matching: summary.matching, total: summary.total })}</p>{summary.earlierKept !== null && <p>{s("earlierKept", { count: summary.earlierKept })}</p>}</div>}
    <h4 className="font-bold">{s("repairOptions")}</h4><ul>{state.derived.repairs.map((repair, i) => <li key={i} className="break-words"><code className="whitespace-pre-wrap break-words">{repair.label}</code></li>)}</ul>
    <h4 className="font-bold">{s("checkPlans")}</h4><ul>{state.derived.plans.map((plan, i) => <li key={i} className="break-words">{plan}</li>)}</ul>
  </div>;
}
