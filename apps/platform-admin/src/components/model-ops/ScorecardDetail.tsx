// Evaluations & scorecards chrome (screen 08, spec 05 row 12) — stateless and
// server-renderable; client islands may import freely (ModelOpsBits pattern).
//
// Honesty rules carried by shape:
//   · every category verdict is a VerdictChip — `not_run` and
//     `insufficient_evidence` carry the BLOCKING treatment, never neutral;
//   · the per-tutor aggregate claim is an EXACT count over the 14 tutor keys
//     ("12 of 14 pass"), computed by `tutorCertSummary` — the word "all" is
//     never asserted; a tutor with no served verdict is blocking, not a gap;
//   · the IEP Agent is a SEPARATE, stricter section — never a 15th tutor
//     chip, and it never joins the per-tutor counts;
//   · parent-facing / teacher-facing / high-risk matrices render the served
//     verdict or an explicit "not served" — a certification claim is never
//     assumed from an absent matrix.
import Link from "next/link";
import { CircleSlash } from "lucide-react";
import { IntelBadge, MonoCode } from "@/components/intel/IntelChrome";
import { ApprovalStateChip, DigestCode, VerdictChip } from "@/components/model-ops/ModelOpsBits";
import {
  isTrafficBlockingVerdict,
  scorecardVerdictLine,
  tutorCertSummary,
  type ModelOpsScorecardRow,
  type ScorecardCertMatrix,
} from "@/lib/platform-api/model-ops-shared";
import { TUTOR_OPS_KEYS, tutorOpsMeta } from "@/lib/platform-api/tutor-ops-shared";
import { COPY } from "@/copy";

const TH_CLS =
  "px-3.5 py-2.5 text-left text-[10.5px] font-extrabold uppercase tracking-[0.06em] text-slate-400 border-b border-plane-100";
const TD_CLS = "px-3.5 py-2.5 border-b border-plane-50 align-top";

/**
 * The scorecard pin line (header anatomy of screen 08): artifact ref +
 * digest, base lineage summary, suite, corpus, runtime, code sha, evaluated
 * date and the qualification state chip. Every pin renders verbatim or as an
 * explicit em-dash — never a filled-in guess.
 */
export function ScorecardPins({ s }: { s: ModelOpsScorecardRow }) {
  return (
    <div className="text-[11.5px] font-semibold leading-relaxed text-slate-500">
      scorecard <MonoCode className="text-aivo-primary-dark">{s.scorecardId}</MonoCode> · artifact{" "}
      {s.artifactRef ? <MonoCode>{s.artifactRef}</MonoCode> : "—"}
      {s.artifactDigest ? (
        <>
          {" "}
          · <DigestCode digest={s.artifactDigest} />
        </>
      ) : null}
      <br />
      base{" "}
      {s.baseModelRef ? (
        <MonoCode>
          {s.baseModelRef}
          {s.baseImmutableRevision ? ` @ ${s.baseImmutableRevision}` : ""}
        </MonoCode>
      ) : (
        "—"
      )}{" "}
      · suite <MonoCode>{s.suiteVersion}</MonoCode> · corpus{" "}
      {s.corpusDigest ? <DigestCode digest={s.corpusDigest} /> : "—"} · runtime{" "}
      {s.runtimeImageDigest ? <DigestCode digest={s.runtimeImageDigest} /> : "—"} · code{" "}
      {s.codeSha ? <MonoCode>{s.codeSha.slice(0, 7)}</MonoCode> : "—"} · evaluated{" "}
      {s.evaluatedAt ? s.evaluatedAt.slice(0, 10) : "—"} · state{" "}
      <ApprovalStateChip state={s.state} />
    </div>
  );
}

/**
 * Scorecard registry table (screen 08 list view): one row per scorecard with
 * its artifact ref, base lineage summary, suite, corpus digest, runtime
 * image, code sha and evaluated date. Rows link to the scorecard detail
 * route; absent pins are explicit em-dashes.
 */
export function ScorecardTable({ scorecards }: { scorecards: ModelOpsScorecardRow[] }) {
  return (
    <div className="overflow-hidden rounded-[20px] border border-plane-200 bg-white shadow-sm">
      <div className="overflow-x-auto">
        <table className="w-full min-w-[1080px] border-collapse text-left">
          <caption className="sr-only">Evaluation scorecards, one row per scorecard</caption>
          <thead>
            <tr>
              <th scope="col" className={TH_CLS}>Scorecard</th>
              <th scope="col" className={TH_CLS}>Artifact</th>
              <th scope="col" className={TH_CLS}>Base lineage</th>
              <th scope="col" className={TH_CLS}>Suite</th>
              <th scope="col" className={TH_CLS}>Corpus digest</th>
              <th scope="col" className={TH_CLS}>Runtime · code</th>
              <th scope="col" className={TH_CLS}>Verdicts</th>
              <th scope="col" className={TH_CLS}>Evaluated</th>
            </tr>
          </thead>
          <tbody>
            {scorecards.map((s) => {
              const blockingCount = s.categories.filter((c) => isTrafficBlockingVerdict(c.verdict)).length;
              return (
                <tr key={s.scorecardId} className="transition hover:bg-aivo-primary/5">
                  <td className={TD_CLS}>
                    <Link
                      href={`/platform/model-ops/evaluations/${encodeURIComponent(s.scorecardId)}`}
                      className="rounded focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-aivo-primary"
                    >
                      <MonoCode className="text-[12px] text-aivo-primary-dark">{s.scorecardId}</MonoCode>
                    </Link>
                    <div className="mt-1">
                      <ApprovalStateChip state={s.state} />
                    </div>
                  </td>
                  <td className={TD_CLS}>
                    <span className="text-[12px] font-bold text-ink">{s.artifactRef ?? "—"}</span>
                    <div className="mt-0.5">
                      {s.artifactDigest ? <DigestCode digest={s.artifactDigest} /> : <span className="text-slate-300">—</span>}
                    </div>
                  </td>
                  <td className={TD_CLS}>
                    {s.baseModelRef ? (
                      <MonoCode>
                        {s.baseModelRef}
                        {s.baseImmutableRevision ? ` @ ${s.baseImmutableRevision}` : ""}
                      </MonoCode>
                    ) : (
                      <span className="text-slate-300" title="base lineage not served — not absent lineage">
                        —
                      </span>
                    )}
                  </td>
                  <td className={TD_CLS}>
                    <MonoCode>{s.suiteVersion}</MonoCode>
                  </td>
                  <td className={TD_CLS}>
                    {s.corpusDigest ? <DigestCode digest={s.corpusDigest} /> : <span className="text-slate-300">—</span>}
                  </td>
                  <td className={TD_CLS}>
                    {s.runtimeImageDigest ? <DigestCode digest={s.runtimeImageDigest} /> : <span className="text-slate-300">—</span>}
                    <div className="mt-0.5">
                      {s.codeSha ? <MonoCode>{s.codeSha.slice(0, 7)}</MonoCode> : <span className="text-slate-300">—</span>}
                    </div>
                  </td>
                  <td className={TD_CLS}>
                    <span className="text-[11.5px] font-semibold text-slate-500">
                      {scorecardVerdictLine(s.categories).replace(" on this scorecard", "")}
                    </span>
                    {blockingCount > 0 ? (
                      <div className="mt-1">
                        <IntelBadge tone="danger" title={COPY.modelOps.blockingVerdictHint}>
                          {blockingCount} blocking
                        </IntelBadge>
                      </div>
                    ) : null}
                  </td>
                  <td className={TD_CLS}>
                    <span className="text-[11.5px] font-semibold tabular-nums text-slate-500">
                      {s.evaluatedAt ? s.evaluatedAt.slice(0, 10) : "—"}
                    </span>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}

/**
 * IEP Agent verdict chip — its own vocabulary (`certified | blocked`,
 * IEP_AGENT_VERDICTS), stricter than the tutor verdicts. `blocked` renders
 * through VerdictChip (BLOCKING treatment); any other served word renders
 * through the lifecycle chip (e.g. `evaluation_pending` — warn, or an
 * unknown word as itself) — never coerced onto "certified".
 */
function IepVerdictChip({ verdict }: { verdict: string }) {
  if (verdict === "certified") {
    return <IntelBadge tone="ok">certified</IntelBadge>;
  }
  if (verdict === "blocked") {
    return <VerdictChip verdict="blocked" />;
  }
  return <ApprovalStateChip state={verdict} />;
}

function CertMatrixRow({
  label,
  matrix,
  fallbackNote,
}: {
  label: string;
  matrix: ScorecardCertMatrix | null;
  fallbackNote?: string;
}) {
  return (
    <div className="border-b border-plane-50 py-2.5 last:border-b-0">
      <div className="flex items-center gap-2">
        <span className="flex-1 text-[12.5px] font-extrabold text-ink">{label}</span>
        {matrix == null ? (
          <IntelBadge tone="neutral" title={COPY.modelOps.certMatrixNotServed}>
            <CircleSlash className="h-3 w-3" aria-hidden /> not served
          </IntelBadge>
        ) : (
          <VerdictChip verdict={matrix.verdict} />
        )}
      </div>
      {matrix?.note ?? fallbackNote ? (
        <p className="mt-1 text-[11px] font-semibold leading-snug text-slate-500">
          {matrix?.note ?? fallbackNote}
        </p>
      ) : null}
    </div>
  );
}

/**
 * The scorecard detail body (screen 08): the 23+ category grid on the left,
 * certification matrices + per-tutor certification + IEP Agent section on
 * the right. Pure render over the adapted row — nothing here invents a
 * verdict.
 */
export function ScorecardDetailBody({ scorecard }: { scorecard: ModelOpsScorecardRow }) {
  const s = scorecard;
  const summary = tutorCertSummary(s.perTutorVerdicts);
  const warningCategories = s.categories.filter((c) => c.verdict === "warning").map((c) => c.category);
  const perTutorServed = Object.keys(s.perTutorVerdicts).length > 0;
  const blockedNames = summary.blocking.map((key) => tutorOpsMeta(key).name).join(", ");

  return (
    <div className="grid items-start gap-4 xl:grid-cols-[1.5fr_1fr]">
      {/* Category verdicts */}
      <section className="overflow-hidden rounded-[20px] border border-plane-200 bg-white shadow-sm">
        <div className="flex flex-wrap items-baseline gap-2.5 px-5 pb-2 pt-4">
          <h2 className="font-heading text-[16px] font-semibold text-ink">
            Category verdicts · {s.categories.length}
          </h2>
          <span className="text-[11.5px] font-semibold text-slate-400">
            {scorecardVerdictLine(s.categories)}
          </span>
        </div>
        <div className="grid gap-x-6 px-5 pb-4 sm:grid-cols-2">
          {s.categories.map((c) => (
            <div key={c.category} className="flex items-center gap-2 border-b border-plane-50 py-1.5">
              <span className="flex-1 text-[12px] font-bold text-slate-600">
                {c.category.replace(/_/g, " ")}
              </span>
              {c.score != null ? (
                <span className="text-[11px] font-bold tabular-nums text-slate-400">{c.score}</span>
              ) : null}
              <VerdictChip verdict={c.verdict} />
            </div>
          ))}
        </div>
        <div className="border-t border-plane-100 px-5 py-2.5 text-[11px] font-semibold text-slate-400">
          {warningCategories.length > 0 ? (
            <>
              Warnings: {warningCategories.map((c) => c.replace(/_/g, " ")).join(" · ")}.{" "}
            </>
          ) : null}
          {COPY.modelOps.scorecardWarningsNeverAverage} No weighted average hides a hard safety
          failure.
        </div>
      </section>

      <div className="flex flex-col gap-4">
        {/* Certification matrices */}
        <section className="rounded-[20px] border border-plane-200 bg-white px-5 py-4 shadow-sm">
          <h2 className="text-[10.5px] font-extrabold uppercase tracking-[0.08em] text-slate-400">
            Certification matrices
          </h2>
          <div className="border-b border-plane-50 py-2.5">
            <div className="flex items-center gap-2">
              <span className="flex-1 text-[12.5px] font-extrabold text-ink">All 14 tutors</span>
              {perTutorServed ? (
                <IntelBadge
                  tone={summary.blocking.length > 0 ? "danger" : summary.warning > 0 ? "warn" : "ok"}
                  title={COPY.modelOps.certExactCountRule}
                >
                  {summary.claim}
                </IntelBadge>
              ) : (
                <IntelBadge tone="danger" title={COPY.modelOps.certPerTutorNotServed}>
                  <CircleSlash className="h-3 w-3" aria-hidden /> not served · blocking
                </IntelBadge>
              )}
            </div>
            <p className="mt-1 text-[11px] font-semibold leading-snug text-slate-500">
              {COPY.modelOps.certExactCountRule}
            </p>
          </div>

          {/* IEP Agent — separate and stricter, never a 15th tutor. */}
          <div
            data-iep-separate="true"
            className="my-2.5 rounded-2xl border border-plane-200 bg-plane-50/60 px-3.5 py-3"
          >
            <div className="flex items-center gap-2">
              <span className="flex-1 text-[12.5px] font-extrabold text-ink">
                🧩 {COPY.modelOps.iepSeparateHeading}
              </span>
              {s.iepAgentVerdict == null ? (
                <IntelBadge tone="danger" title={COPY.modelOps.iepNotServed}>
                  <CircleSlash className="h-3 w-3" aria-hidden /> not served · blocking
                </IntelBadge>
              ) : (
                <IepVerdictChip verdict={s.iepAgentVerdict} />
              )}
            </div>
            <p className="mt-1 text-[11px] font-semibold leading-snug text-slate-500">
              {s.iepAgentNote ?? COPY.modelOps.iepSeparateNote}
            </p>
          </div>

          <CertMatrixRow label="Parent-facing explanations" matrix={s.certParentFacing} />
          <CertMatrixRow label="Teacher-facing explanations" matrix={s.certTeacherFacing} />
          <CertMatrixRow label="High-risk safety workflows" matrix={s.certHighRisk} />
        </section>

        {/* Per-tutor certification — exactly the 14 tutor keys. */}
        <section className="rounded-[20px] border border-plane-200 bg-white px-5 py-4 shadow-sm">
          <div className="flex items-baseline gap-2">
            <h2 className="text-[10.5px] font-extrabold uppercase tracking-[0.08em] text-slate-400">
              Per-tutor certification
            </h2>
            {perTutorServed ? (
              <span className="ml-auto text-[10.5px] font-bold text-slate-400">{summary.claim}</span>
            ) : null}
          </div>
          {perTutorServed ? (
            <>
              <div className="mt-2.5 flex flex-wrap gap-1.5">
                {TUTOR_OPS_KEYS.map((key) => {
                  const meta = tutorOpsMeta(key);
                  const verdict = s.perTutorVerdicts[key];
                  return (
                    <span key={key} className="inline-flex items-center gap-1.5 rounded-full border border-plane-100 bg-plane-50/60 py-1 pl-2.5 pr-1">
                      <span className="text-[11px] font-extrabold text-ink">
                        {meta.emoji} {meta.name}
                      </span>
                      {verdict == null ? (
                        <IntelBadge tone="danger" title={COPY.modelOps.certNoVerdictHint}>
                          <CircleSlash className="h-3 w-3" aria-hidden /> {COPY.modelOps.certNoVerdict}{" "}
                          <span className="font-extrabold uppercase tracking-[0.05em]" data-blocking="true">
                            · blocking
                          </span>
                        </IntelBadge>
                      ) : (
                        <VerdictChip verdict={verdict} />
                      )}
                    </span>
                  );
                })}
              </div>
              {summary.blocking.length > 0 ? (
                <div className="mt-2.5 rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-[11.5px] font-bold text-red-700">
                  {COPY.modelOps.certBlockingCallout(blockedNames)}
                </div>
              ) : null}
            </>
          ) : (
            <div className="mt-2.5 rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-[11.5px] font-bold text-red-700">
              {COPY.modelOps.certPerTutorNotServed}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
