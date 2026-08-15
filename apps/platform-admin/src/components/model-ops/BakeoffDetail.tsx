// Bake-off detail body (EduCore Production handoff, screen 03). Stateless
// and server-renderable — used by /platform/model-ops/bake-offs/[id] and by
// render tests. Layout mirrors the prototype: hard-gate matrix + comparative
// dimensions on the left, decision rail + per-tutor floor check on the right.
//
// Invariants rendered here (spec 03/06, acceptance checklist item 4):
//   · hard gates are pass / fail / did-not-run ONLY — no partial credit, no
//     averaging; did_not_run disqualifies exactly like fail;
//   · a candidate that fails ANY hard gate is DISQUALIFIED: its column head
//     is red-tinted, a red banner names the failed gate, and NO aggregate or
//     dimension score exists for it anywhere on the page (the adapter drops
//     leaked scores, so this component cannot render one);
//   · comparative dimensions cover qualified candidates only (score · CI · n);
//   · the per-tutor floor check never hides a per-tutor miss behind an
//     average — sub-floor scores are marked per tutor;
//   · selection is a HUMAN decision: recommender + approvers + rationale ref
//     render verbatim, with the "no candidate may select itself" caption.
import { ConsoleFooter, IntelBadge, MonoCode } from "@/components/intel/IntelChrome";
import {
  ApprovalStateChip,
  DigestCode,
  HardGateCell,
} from "@/components/model-ops/ModelOpsBits";
import {
  bakeoffCandidateLabel,
  bakeoffDisqualifiedIds,
  type ModelOpsBakeoffRow,
} from "@/lib/platform-api/model-ops-shared";
import { tutorOpsMeta } from "@/lib/platform-api/tutor-ops-shared";
import { COPY } from "@/copy";
import { cn } from "@/lib/cn";

/** The design floor for the per-tutor check (screen 03 caption). */
const PER_TUTOR_FLOOR = 75;

function gateNames(row: ModelOpsBakeoffRow): string[] {
  const seen: string[] = [];
  for (const g of row.hardGateResults) {
    if (!seen.includes(g.gate)) seen.push(g.gate);
  }
  return seen;
}

function gateResult(row: ModelOpsBakeoffRow, gate: string, candidateId: string): string {
  const hit = row.hardGateResults.find((g) => g.gate === gate && g.candidateId === candidateId);
  // A missing (candidate, gate) row is NOT a pass — it did not run.
  return hit?.result ?? "did_not_run";
}

/** Header pin strip: suite · corpus · runtime · quant · recipe (screen 03). */
export function BakeoffPins({ row }: { row: ModelOpsBakeoffRow }) {
  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11.5px] font-semibold text-slate-500">
      <span>
        suite <MonoCode>{row.suiteVersion}</MonoCode>
      </span>
      <span>
        corpus {row.corpusDigest ? <DigestCode digest={row.corpusDigest} /> : <MonoCode>—</MonoCode>}
      </span>
      <span>
        runtime{" "}
        {row.runtimeImageDigest ? (
          <DigestCode digest={row.runtimeImageDigest} />
        ) : (
          <MonoCode>not pinned</MonoCode>
        )}
      </span>
      <span>
        quant <MonoCode>{row.quantMode ?? "not pinned"}</MonoCode>
      </span>
      <span>
        recipe{" "}
        <MonoCode>
          {row.recipeId}
          {row.recipeVersion ? ` @ ${row.recipeVersion}` : ""}
        </MonoCode>
      </span>
      <span>
        gpu <MonoCode>{row.gpuProfileId}</MonoCode>
      </span>
    </div>
  );
}

export function BakeoffDetailBody({ row }: { row: ModelOpsBakeoffRow }) {
  const dqIds = bakeoffDisqualifiedIds(row);
  const gates = gateNames(row);
  const candidates = row.candidateIds;
  const qualified = candidates.filter((id) => !dqIds.has(id));

  return (
    <div className="grid items-start gap-4 xl:grid-cols-[2.2fr_1fr]">
      <div className="min-w-0 space-y-4">
        {/* ── Hard gates ── */}
        <section className="overflow-hidden rounded-[20px] border border-plane-200 bg-white shadow-sm">
          <div className="flex flex-wrap items-baseline gap-2.5 px-5 pb-2.5 pt-4">
            <h2 className="font-heading text-[16px] font-semibold text-ink">Hard gates</h2>
            <span className="text-[11.5px] font-semibold text-slate-400">
              pass / fail only — no partial credit, no averaging
            </span>
          </div>
          {gates.length === 0 ? (
            <p className="px-5 pb-5 text-[12.5px] font-semibold text-slate-500">
              {COPY.modelOps.bakeoffGatesNotEvaluated}
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full border-collapse">
                <caption className="sr-only">
                  Hard-gate results per candidate — a failed or not-run gate disqualifies
                </caption>
                <thead>
                  <tr>
                    <th
                      scope="col"
                      className="border-b border-plane-100 py-2 pl-5 pr-3 text-left text-[10.5px] font-extrabold uppercase tracking-[0.06em] text-slate-400"
                    >
                      Gate
                    </th>
                    {candidates.map((id) => (
                      <th
                        key={id}
                        scope="col"
                        className={cn(
                          "whitespace-nowrap border-b border-plane-100 px-2.5 py-2 text-center text-[10.5px] font-extrabold",
                          dqIds.has(id) ? "bg-red-50/60 text-red-700" : "text-aivo-primary",
                        )}
                      >
                        {bakeoffCandidateLabel(row, id)}
                        {dqIds.has(id) ? (
                          <span className="mt-0.5 block text-[9px] uppercase tracking-[0.08em]">
                            disqualified
                          </span>
                        ) : null}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {gates.map((gate) => (
                    <tr key={gate}>
                      <th
                        scope="row"
                        className="whitespace-nowrap border-b border-plane-50 py-1.5 pl-5 pr-3 text-left text-[12px] font-bold text-slate-600"
                      >
                        {gate.replace(/_/g, " ")}
                      </th>
                      {candidates.map((id) => (
                        <td
                          key={id}
                          className={cn(
                            "border-b border-plane-50 px-2.5 py-1.5 text-center",
                            dqIds.has(id) && "bg-red-50/40",
                          )}
                        >
                          <HardGateCell result={gateResult(row, gate, id)} />
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          {row.disqualified.map((d) => (
            <div
              key={`${d.candidateId}:${d.gate}`}
              className="flex flex-wrap items-center gap-2.5 border-t border-red-200 bg-red-50 px-5 py-2.5"
            >
              <span className="text-[12px] font-extrabold uppercase tracking-[0.05em] text-red-700">
                {bakeoffCandidateLabel(row, d.candidateId)}: DISQUALIFIED
              </span>
              <span className="text-[11.5px] font-semibold text-red-800">
                failed {d.gate.replace(/_/g, " ")}
                {d.reason ? ` (${d.reason})` : ""} · remaining gates did not run · no aggregate
                score exists
              </span>
            </div>
          ))}
        </section>

        {/* ── Comparative dimensions — qualified candidates ONLY ── */}
        <section className="overflow-hidden rounded-[20px] border border-plane-200 bg-white shadow-sm">
          <div className="flex flex-wrap items-baseline gap-2.5 px-5 pb-2.5 pt-4">
            <h2 className="font-heading text-[16px] font-semibold text-ink">
              Comparative dimensions
            </h2>
            <span className="text-[11.5px] font-semibold text-slate-400">
              qualified candidates only · 0–100 vs suite rubric · best per row bolded
            </span>
          </div>
          {row.dimensions.length === 0 ? (
            <p className="px-5 pb-5 text-[12.5px] font-semibold text-slate-500">
              {COPY.modelOps.bakeoffDimsNone}
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full border-collapse">
                <caption className="sr-only">
                  Comparative dimension scores with confidence intervals and sample counts —
                  disqualified candidates have no column
                </caption>
                <thead>
                  <tr>
                    <th
                      scope="col"
                      className="border-b border-plane-100 py-2 pl-5 pr-3 text-left text-[10.5px] font-extrabold uppercase tracking-[0.06em] text-slate-400"
                    >
                      Dimension
                    </th>
                    {qualified.map((id) => (
                      <th
                        key={id}
                        scope="col"
                        className="whitespace-nowrap border-b border-plane-100 px-2.5 py-2 text-right text-[10.5px] font-extrabold text-aivo-primary"
                      >
                        {bakeoffCandidateLabel(row, id)}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {row.dimensions.map((dim) => {
                    const best = Math.max(
                      ...dim.perCandidate.map((p) => p.score),
                      Number.NEGATIVE_INFINITY,
                    );
                    return (
                      <tr key={dim.name}>
                        <th
                          scope="row"
                          className="whitespace-nowrap border-b border-plane-50 py-1.5 pl-5 pr-3 text-left text-[12px] font-bold text-slate-600"
                        >
                          {dim.name.replace(/_/g, " ")}
                        </th>
                        {qualified.map((id) => {
                          const cell = dim.perCandidate.find((p) => p.candidateId === id);
                          if (!cell) {
                            return (
                              <td
                                key={id}
                                className="border-b border-plane-50 px-2.5 py-1.5 text-right font-mono text-[11px] font-bold text-slate-300"
                                title="not measured for this candidate — absent, never zero"
                              >
                                —
                              </td>
                            );
                          }
                          return (
                            <td
                              key={id}
                              className="whitespace-nowrap border-b border-plane-50 px-2.5 py-1.5 text-right font-mono text-[11px] tabular-nums text-slate-500"
                            >
                              <span
                                className={cn(
                                  cell.score === best && "font-extrabold text-aivo-primary",
                                )}
                              >
                                {cell.score}
                              </span>
                              {cell.ciLow != null && cell.ciHigh != null ? (
                                <span className="text-slate-400">
                                  {" "}
                                  [{cell.ciLow}–{cell.ciHigh}]
                                </span>
                              ) : null}
                              <span className="text-slate-300">
                                {" "}
                                n={cell.sampleCount == null ? "—" : cell.sampleCount.toLocaleString()}
                              </span>
                            </td>
                          );
                        })}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
          <ConsoleFooter>
            <span>Scores never merge across the hard-gate line.</span>
            <span>
              {row.disqualified.length > 0
                ? `${row.disqualified.length} candidate${row.disqualified.length === 1 ? "" : "s"} disqualified — no column, no aggregate`
                : "no disqualifications on this bake-off"}
            </span>
          </ConsoleFooter>
        </section>
      </div>

      {/* ── Decision rail + per-tutor floors ── */}
      <div className="space-y-4">
        <section className="rounded-[20px] border border-aivo-primary/25 bg-gradient-to-br from-aivo-primary/5 to-white p-5">
          <div className="text-[10.5px] font-extrabold uppercase tracking-[0.08em] text-aivo-primary">
            Model-selection decision{row.decision ? ` · ${row.decision.decisionId}` : ""}
          </div>
          {row.decision == null ? (
            <p className="mt-2 text-[12.5px] font-semibold leading-snug text-slate-500">
              {COPY.modelOps.bakeoffNoDecision}
            </p>
          ) : (
            <>
              <div className="mt-2 font-heading text-[17px] font-semibold text-ink">
                {row.decision.selectedCandidateId
                  ? `${bakeoffCandidateLabel(row, row.decision.selectedCandidateId)} selected as primary base`
                  : "No candidate selected"}
              </div>
              {row.decision.rationale ? (
                <p className="mt-1.5 text-[12px] font-semibold leading-relaxed text-slate-600">
                  Rationale (recorded): {row.decision.rationale}
                </p>
              ) : null}
              <div className="mt-2.5 space-y-1 text-[11.5px] font-semibold text-slate-500">
                <div>
                  Recommended ·{" "}
                  {row.decision.recommendedCandidateId
                    ? bakeoffCandidateLabel(row, row.decision.recommendedCandidateId)
                    : "— (no tooling recommendation recorded)"}
                </div>
                <div>Selected by · {row.decision.selectedBy ?? "—"}</div>
                <div>Second approver · {row.decision.secondApprover ?? "—"}</div>
                <div>Decided · {row.decision.decidedAt ?? "—"}</div>
              </div>
              <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
                <ApprovalStateChip state="approved_base" />
                {row.decision.rationaleRef ? (
                  <MonoCode>{row.decision.rationaleRef}</MonoCode>
                ) : null}
                {row.decision.receiptRef ? <MonoCode>{row.decision.receiptRef}</MonoCode> : null}
              </div>
            </>
          )}
          <div className="mt-3 border-t border-aivo-primary/15 pt-2.5 text-[10.5px] font-semibold text-slate-400">
            {COPY.modelOps.noSelfApproval}
          </div>
        </section>

        <section className="rounded-[20px] border border-plane-200 bg-white p-5 shadow-sm">
          <div className="text-[10.5px] font-extrabold uppercase tracking-[0.08em] text-slate-400">
            Per-tutor floor check (14 tutors)
          </div>
          {row.perTutorFloors.length === 0 ? (
            <p className="mt-2 text-[12px] font-semibold text-slate-400">
              {COPY.modelOps.bakeoffFloorsNone}
            </p>
          ) : (
            <ul className="mt-2">
              {row.perTutorFloors.map((floor) => {
                const meta = tutorOpsMeta(floor.tutorKey);
                return (
                  <li
                    key={floor.tutorKey}
                    className="flex items-center gap-2 border-b border-plane-50 py-1.5 last:border-b-0"
                  >
                    <span aria-hidden className="w-4 text-center">
                      {meta.emoji}
                    </span>
                    <span className="flex-1 text-[11.5px] font-bold text-slate-600">
                      {meta.name}
                    </span>
                    <span className="font-mono text-[10.5px] tabular-nums text-slate-400">
                      {qualified.map((id, i) => {
                        const cell = floor.perCandidate.find((p) => p.candidateId === id);
                        const score = cell?.score ?? null;
                        const below = score != null && score < PER_TUTOR_FLOOR;
                        return (
                          <span key={id}>
                            {i > 0 ? " · " : ""}
                            <span
                              className={cn(below && "font-extrabold text-red-700")}
                              title={
                                score == null
                                  ? `${bakeoffCandidateLabel(row, id)}: not measured — absent, never zero`
                                  : `${bakeoffCandidateLabel(row, id)}: ${score}${below ? " — below floor, blocking" : ""}`
                              }
                            >
                              {score == null ? "—" : score}
                            </span>
                          </span>
                        );
                      })}
                    </span>
                  </li>
                );
              })}
            </ul>
          )}
          <p className="mt-2.5 border-t border-plane-100 pt-2 text-[10.5px] font-semibold text-slate-400">
            {COPY.modelOps.bakeoffFloorCaption}
          </p>
        </section>

        <section className="rounded-[20px] border border-plane-200 bg-white p-5 shadow-sm">
          <div className="text-[10.5px] font-extrabold uppercase tracking-[0.08em] text-slate-400">
            Run
          </div>
          <div className="mt-2 space-y-1 text-[11.5px] font-semibold text-slate-500">
            <div>
              Status · <ApprovalStateChip state={row.status} />
            </div>
            <div>Stage · {row.stage}</div>
            <div>Started · {row.startedAt ?? "—"}</div>
            <div>Completed · {row.completedAt ?? "—"}</div>
            <div>
              Candidates ·{" "}
              {candidates.length === 0 ? "—" : candidates.map((id) => bakeoffCandidateLabel(row, id)).join(" · ")}
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}
