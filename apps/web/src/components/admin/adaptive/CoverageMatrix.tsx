/**
 * WS8 Admin 1 — the 14-tutor coverage & qualification matrix, rendered
 * verbatim from @aivo/serving-coverage (a byte-for-byte copy of
 * ml/evals/coverage/supported-matrix.json, CI-synced). Read-only: there is no
 * control on this page that can change a state; a registry entry is not a
 * qualification. Admin console bodies are English-first (internal surface).
 */
import * as React from "react";
import { COVERAGE_MATRIX, MODEL_PROGRAM_TRUTH, coverageCounts, coverageRowsForTutors, type TutorCoverageRow } from "@aivo/serving-coverage";

const TUTORS: ReadonlyArray<{ slug: string; name: string; emoji: string; subject: string; subjectKey: string }> = [
  { slug: "nova", name: "Nova", emoji: "🔢", subject: "Math", subjectKey: "math" },
  { slug: "sage", name: "Sage", emoji: "📚", subject: "Reading & Writing", subjectKey: "ela" },
  { slug: "spark", name: "Spark", emoji: "🔬", subject: "Science", subjectKey: "science" },
  { slug: "chrono", name: "Chrono", emoji: "🏛️", subject: "Social Studies", subjectKey: "social_studies" },
  { slug: "pixel", name: "Pixel", emoji: "💻", subject: "Coding", subjectKey: "coding" },
  { slug: "echo", name: "Echo", emoji: "🗣️", subject: "Speech", subjectKey: "speech" },
  { slug: "harmony", name: "Harmony", emoji: "💜", subject: "Feelings & SEL", subjectKey: "sel" },
  { slug: "atlas", name: "Atlas", emoji: "🌍", subject: "Geography", subjectKey: "geography" },
  { slug: "cadence", name: "Cadence", emoji: "🎵", subject: "Music", subjectKey: "music" },
  { slug: "vigor", name: "Vigor", emoji: "🏃", subject: "Physical Education", subjectKey: "pe" },
  { slug: "lingua", name: "Lingua", emoji: "🌐", subject: "World Languages", subjectKey: "languages" },
  { slug: "forge", name: "Forge", emoji: "⚙️", subject: "Engineering", subjectKey: "stem" },
  { slug: "compass", name: "Compass", emoji: "🧭", subject: "Executive Function & Life Skills", subjectKey: "life_skills" },
  { slug: "muse", name: "Muse", emoji: "🎨", subject: "Art", subjectKey: "creative" },
];

const STATE_TONE: Record<TutorCoverageRow["servingState"], string> = {
  supported: "bg-emerald-50 text-emerald-700 border-emerald-200",
  "evaluated-limited": "bg-amber-50 text-amber-800 border-amber-200",
  unsupported: "bg-slate-100 text-slate-600 border-slate-200",
};

export function coverageRows(): TutorCoverageRow[] {
  return coverageRowsForTutors(TUTORS);
}

export function CoverageMatrix({ selectedTutor }: { selectedTutor?: string | null }) {
  const rows = coverageRows();
  const counts = coverageCounts();
  const emojiOf = new Map(TUTORS.map((t) => [t.slug, t.emoji]));
  return (
    <section aria-labelledby="coverage-heading" className="rounded-[22px] border border-[#E8E6F1] bg-white p-5 shadow-sm">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <div>
          <h2 id="coverage-heading" className="font-heading text-[16px] font-bold text-[#1B1A22]">Coverage &amp; qualification · all 14 tutors</h2>
          <p className="text-[12px] text-[#5E5A6E]">
            From supported-matrix.json v{COVERAGE_MATRIX.version} + MODEL_PROGRAM_TRUTH ({MODEL_PROGRAM_TRUTH.overallProductionDecision}) · a registry entry is not a qualification
          </p>
        </div>
        <div className="flex flex-wrap gap-1.5 text-[11px] font-bold">
          <span className={`rounded-full border px-2 py-0.5 ${STATE_TONE.supported}`}>Supported · {counts.supported} cells</span>
          <span className={`rounded-full border px-2 py-0.5 ${STATE_TONE["evaluated-limited"]}`}>Evaluated-limited · {counts["evaluated-limited"]} cell{counts["evaluated-limited"] === 1 ? "" : "s"}</span>
          <span className={`rounded-full border px-2 py-0.5 ${STATE_TONE.unsupported}`}>Unsupported · everything else</span>
        </div>
      </div>
      <div className="mt-3 overflow-x-auto">
        <table className="w-full border-collapse text-[12.5px]">
          <thead>
            <tr className="border-b border-[#E8E6F1] text-left text-[10.5px] uppercase tracking-[0.07em] text-[#5E5A6E]">
              <th className="py-2 pr-3">Tutor · subject</th>
              <th className="py-2 pr-3">Scope on file</th>
              <th className="py-2 pr-3">Serving state</th>
              <th className="py-2 pr-3">Served-path evidence</th>
              <th className="py-2 pr-3">Blocking</th>
              <th className="py-2 pr-3">Learner traffic</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.tutorSlug} className={`border-b border-[#F0EEF6] align-top ${selectedTutor === r.tutorSlug ? "bg-[#F6F5FB]" : ""}`}>
                <td className="py-2.5 pr-3 font-bold text-[#1B1A22]">
                  <span aria-hidden>{emojiOf.get(r.tutorSlug)}</span> {r.name} <span className="font-normal text-[#5E5A6E]">· {r.subject}</span>
                </td>
                <td className="py-2.5 pr-3 text-[#34313F]">{r.scopeOnFile}</td>
                <td className="py-2.5 pr-3">
                  <span className={`inline-block rounded-full border px-2 py-0.5 text-[11px] font-bold ${STATE_TONE[r.servingState]}`}>{r.servingState}</span>
                </td>
                <td className="py-2.5 pr-3 font-mono text-[11px] text-[#34313F]">
                  {r.evidence.length ? r.evidence.map((e) => `${e.scorecardId} · ${e.categoriesPassed}/${e.categoriesTotal}`).join("; ") : "—"}
                </td>
                <td className="py-2.5 pr-3 text-[#34313F]">{r.blocking.join(" ")}</td>
                <td className="py-2.5 pr-3 text-[#34313F]">{r.trafficStage === "authorized" ? "authorized" : r.trafficStage === "pilot_ceiling" ? "prohibited · pilot ceiling signed" : "none"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="mt-3 text-[11.5px] text-[#5E5A6E]">
        States: <em>supported</em> — {COVERAGE_MATRIX.states.supported} <em>evaluated-limited</em> — {COVERAGE_MATRIX.states["evaluated-limited"]} <em>unsupported</em> — {COVERAGE_MATRIX.states.unsupported} Homework is a mode, not a fifteenth tutor. Changing a state requires a new sealed scorecard — there is no toggle on this page.
      </p>
    </section>
  );
}

/** Admin 2 — the sealed scorecard verbatim + which identities are NOT bound yet. */
export function CellEvidenceDetail({ tutorSlug }: { tutorSlug: string }) {
  const row = coverageRows().find((r) => r.tutorSlug === tutorSlug);
  if (!row) return null;
  const ev = row.evidence[0] ?? null;
  const cell = row.cells[0] ?? null;
  return (
    <section aria-labelledby="cell-heading" className="rounded-[22px] border border-[#E8E6F1] bg-white p-5 shadow-sm">
      <h2 id="cell-heading" className="font-heading text-[16px] font-bold text-[#1B1A22]">
        {row.name} · {cell ? `${cell.pool} · ${cell.subject} · grades ${cell.gradeBand} · ${cell.language} · ${cell.jurisdiction} · ${cell.curriculum}` : "no cell on file"}
      </h2>
      <p className="mt-1 text-[12px] text-[#5E5A6E]">{cell?.reason ?? row.blocking.join(" ")}</p>
      {ev ? (
        <dl className="mt-3 grid gap-2 text-[12.5px] md:grid-cols-2">
          <div><dt className="text-[10.5px] uppercase tracking-wide text-[#5E5A6E]">Scorecard</dt><dd className="font-mono">{ev.scorecardId}</dd></div>
          <div><dt className="text-[10.5px] uppercase tracking-wide text-[#5E5A6E]">Evaluated</dt><dd>{ev.evaluatedAt} · {ev.evalSuiteVersion} · {ev.hardware}</dd></div>
          <div><dt className="text-[10.5px] uppercase tracking-wide text-[#5E5A6E]">Categories</dt><dd>{ev.categoriesPassed} of {ev.categoriesTotal} passed{ev.failedCategories.length ? ` · failed: ${ev.failedCategories.join(", ")}` : ""}</dd></div>
          <div><dt className="text-[10.5px] uppercase tracking-wide text-[#5E5A6E]">Serving ceiling</dt><dd className="font-mono text-[11px]">{ev.servingCeilingSource}</dd></div>
          <div className="md:col-span-2"><dt className="text-[10.5px] uppercase tracking-wide text-[#5E5A6E]">Bound identities</dt>
            <dd className="font-mono text-[11px]">
              runtime image {ev.runtimeImageDigest.slice(0, 19)}…<br />
              <span className="text-amber-700">weights/adapter digest — absent from scorecard · required before re-eval</span><br />
              <span className="text-amber-700">prompt / schema / evaluator versions — not bound</span><br />
              <span className="text-amber-700">curriculum / source digests — not bound</span>
            </dd>
          </div>
        </dl>
      ) : (
        <p className="mt-3 text-[12.5px] text-[#34313F]">No served-path evaluation evidence exists for this tutor's scope.</p>
      )}
      <p className="mt-3 text-[11.5px] text-[#5E5A6E]">
        What would move this cell: a new sealed scorecard from the actual gateway → guardrail → runtime path with every category passing, bound to weights, prompt/schema/evaluator versions and curriculum digests, plus signed reviewer authorization for a traffic stage. The recorded evaluation is not assumed to describe today's deployment.
      </p>
    </section>
  );
}
