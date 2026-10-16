/**
 * WS8 Admin 4 — adaptive-promise release evidence: FIVE independent labels
 * with their own state, owner and receipt. No aggregate badge exists by
 * design; "DONE MEANS" is satisfied only when all five are true and the UI
 * never implies that early. Rendered from @aivo/serving-coverage's
 * release-evidence record (server component safe; English-first internal).
 */
import * as React from "react";
import { ADAPTIVE_PROMISE_RELEASE_EVIDENCE, COVERAGE_MATRIX, MODEL_PROGRAM_TRUTH, coverageCounts, type ReleaseLabelState } from "@aivo/serving-coverage";

const STATE_TONE: Record<ReleaseLabelState, string> = {
  complete: "bg-emerald-50 text-emerald-700 border-emerald-200",
  passing: "bg-emerald-50 text-emerald-700 border-emerald-200",
  partial: "bg-sky-50 text-sky-700 border-sky-200",
  hold: "bg-amber-50 text-amber-800 border-amber-200",
  not_yet: "bg-slate-100 text-slate-600 border-slate-200",
  not_started: "bg-slate-100 text-slate-500 border-slate-200",
};

export function ReleaseEvidencePanel() {
  const ev = ADAPTIVE_PROMISE_RELEASE_EVIDENCE;
  const counts = coverageCounts();
  return (
    <section aria-labelledby="release-evidence-heading" className="mt-6 rounded-[22px] border border-[#E8E6F1] bg-white p-5 shadow-sm">
      <h2 id="release-evidence-heading" className="font-heading text-[16px] font-bold text-[#1B1A22]">Adaptive promise · release evidence</h2>
      <p className="text-[12px] text-[#5E5A6E]">
        Audited baseline {ev.candidate.auditedBaseline.slice(0, 12)} · matrix v{COVERAGE_MATRIX.version} ({counts.supported} supported, {counts["evaluated-limited"]} evaluated-limited) · truth {MODEL_PROGRAM_TRUTH.overallProductionDecision} · INTERNAL, not a customer surface
      </p>
      <ol className="mt-3 grid gap-3 md:grid-cols-5">
        {ev.labels.map((l, i) => (
          <li key={l.key} className="rounded-2xl border border-[#E8E6F1] p-3">
            <div className="text-[10.5px] uppercase tracking-wide text-[#5E5A6E]">{i + 1} · {l.title}</div>
            <div className={`mt-1 inline-block rounded-full border px-2 py-0.5 text-[11px] font-bold ${STATE_TONE[l.state]}`}>{l.state.replace(/_/g, " ")}</div>
            <p className="mt-1.5 text-[12px] leading-snug text-[#34313F]">{l.detail}</p>
            <p className="mt-1 text-[11px] text-[#5E5A6E]">owner: {l.owner}</p>
            <p className="font-mono text-[10.5px] text-[#5E5A6E]">{l.receipt}</p>
          </li>
        ))}
      </ol>
      <h3 className="mt-5 text-[13px] font-bold text-[#1B1A22]">Remaining external dependencies</h3>
      <table className="mt-2 w-full border-collapse text-[12px]">
        <thead>
          <tr className="border-b border-[#E8E6F1] text-left text-[10.5px] uppercase tracking-[0.07em] text-[#5E5A6E]">
            <th className="py-1.5 pr-3">Named role</th><th className="py-1.5 pr-3">Concrete action</th><th className="py-1.5 pr-3">Expected receipt</th><th className="py-1.5 pr-3">State</th>
          </tr>
        </thead>
        <tbody>
          {ev.dependencies.map((d) => (
            <tr key={d.role + d.action} className="border-b border-[#F0EEF6] align-top">
              <td className="py-1.5 pr-3 font-bold text-[#34313F]">{d.role}</td>
              <td className="py-1.5 pr-3 text-[#34313F]">{d.action}</td>
              <td className="py-1.5 pr-3 text-[#5E5A6E]">{d.receipt}</td>
              <td className="py-1.5 pr-3">{d.state}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <h3 className="mt-5 text-[13px] font-bold text-[#1B1A22]">Runtime flags · name + expected state (never values)</h3>
      <ul className="mt-1 grid gap-1 text-[12px] md:grid-cols-2">
        {ev.flags.map((f) => (
          <li key={f.name} className="flex justify-between gap-3 border-b border-[#F0EEF6] py-1">
            <span className="font-mono">{f.name}</span>
            <span className="text-right text-[#5E5A6E]">{f.expected} · <em>{f.observed}</em></span>
          </li>
        ))}
      </ul>
      <p className="mt-4 rounded-xl bg-[#F6F5FB] px-3 py-2 text-[12px] text-[#1B1A22]">{ev.handoffStatement}</p>
    </section>
  );
}
