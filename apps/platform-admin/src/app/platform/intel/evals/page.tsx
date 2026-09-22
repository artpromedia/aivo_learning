import Link from "next/link";
import { requireConsole, mayManage } from "@/lib/auth/console";
import { PageHeader } from "@/components/primitives";
import { ReadOnlyPill, StatStrip } from "@/components/ui/StatStrip";
import { ConsoleFooter, IntelBadge, MonoCode, type IntelTone } from "@/components/intel/IntelChrome";
import {
  getIntelBaseModels,
  getIntelCandidates,
  nextActionLabel,
  type IntelBaseModelRow,
  type IntelCandidateRow,
  type OperatorEvidenceItem,
  type OperatorNextAction,
} from "@/lib/platform-api/intel";
import { EVALUATION_REGISTRY_NOT_SERVED, getEvaluationRegistry } from "./registry-read";

const BASE_TONE: Record<NonNullable<IntelBaseModelRow["evaluationState"]>, IntelTone> = {
  approved: "ok",
  rejected: "danger",
  evaluating: "warn",
  candidate: "neutral",
};
const QUALIFICATION_TONE: Record<IntelCandidateRow["qualificationState"], IntelTone> = {
  qualified: "ok",
  rejected: "danger",
  evaluating: "warn",
  unevaluated: "neutral",
  not_applicable: "neutral",
};
const EVIDENCE_TONE: Record<OperatorEvidenceItem["state"], IntelTone> = {
  measured: "ok",
  synthetic: "warn",
  stale: "warn",
  missing: "neutral",
};
const SAFETY_CATEGORY = /pii|privacy|safety|harm|injection|inversion|membership|poison/i;

/**
 * Evaluations — C13: two DISTINCT kinds rendered from typed fields.
 *
 *  - Base-model EVALUATION (registry rows, `base-model/1`):
 *    `evaluationState` ∈ candidate | evaluating | approved | rejected.
 *  - Derivative QUALIFICATION (completed campaigns as `candidate/1`):
 *    `qualificationState` ∈ unevaluated | evaluating | qualified | rejected |
 *    not_applicable, with the candidate's own evaluation record (status,
 *    failed categories, eligibility) beside it.
 *
 * Nothing here is computed from a label substring. Safety categories carry
 * "SAFETY · NO WAIVER": no role can waive them. The evaluation-only registry
 * section (CC-22) renders digests and states only — no item, answer, rubric
 * or holdout is ever rendered here.
 */
export default async function IntelEvalsPage() {
  const view = await requireConsole("intel-evals");
  const canManage = mayManage(view, "intel-evals");
  const [models, candidates, registry] = await Promise.all([getIntelBaseModels(), getIntelCandidates(), getEvaluationRegistry()]);
  const rows = models.data ?? [];
  const cands = candidates.data ?? [];
  const reg = registry.data;
  const shortDigest = (d: string | null) => (d ? `${d.slice(0, 19)}…` : "—");

  return (
    <>
      <PageHeader
        title="Evaluations"
        subtitle="Base-model evaluation (registry) and derivative candidate qualification (completed campaigns), rendered from typed states. Safety gates cannot be waived by any role; a candidate qualifies only when every gate passes."
        actions={canManage ? undefined : <ReadOnlyPill />}
      />
      <StatStrip
        items={[
          { label: "Base models", value: models.data == null ? null : String(rows.length) },
          {
            label: "Approved bases",
            value: models.data == null ? null : String(rows.filter((m) => m.evaluationState === "approved").length),
            tone: "ok",
          },
          {
            label: "Rejected bases",
            value: models.data == null ? null : String(rows.filter((m) => m.evaluationState === "rejected").length),
            tone: "neutral",
          },
          { label: "Candidates", value: candidates.data == null ? null : String(cands.length), foot: "completed campaign runs" },
          {
            label: "Eligible candidates",
            value: candidates.data == null ? null : String(cands.filter((c) => c.eligible).length),
            tone: cands.some((c) => c.eligible) ? "ok" : "neutral",
            foot: "remote-verified bundles",
          },
        ]}
        provenance={{ state: models.state, source: models.source, readAt: models.readAt }}
      />

      <section aria-labelledby="candidates-heading">
        <h2 id="candidates-heading" className="text-[15px] font-extrabold text-ink">
          Candidate qualification (derivative artifacts)
        </h2>
        <p className="mt-1 text-[12.5px] font-semibold text-slate-500">
          Completed campaigns as candidates: eligibility is remote artifact verification, the evaluation record is the pinned heldout suite&apos;s outcome,
          and <MonoCode>qualificationState</MonoCode> is the state machine&apos;s decision. A failed evaluation never becomes qualified by retry.
        </p>
        {candidates.data == null ? (
          <div className="mt-3 rounded-[20px] border border-plane-200 bg-white px-5 py-10 text-center text-[13.5px] font-semibold text-freshness-unavailable shadow-sm">
            The candidate status endpoint could not be read
            {candidates.reasonCode ? <MonoCode className="ml-1.5 text-red-600">{candidates.reasonCode.toUpperCase()}</MonoCode> : null}
            . Nothing here is real data.
          </div>
        ) : cands.length === 0 ? (
          <div className="mt-3 rounded-[20px] border border-plane-200 bg-white px-5 py-10 text-center text-[13.5px] font-semibold text-slate-400 shadow-sm">
            No candidate artifacts. Candidates arrive here from completed training campaigns — none has
            completed yet, the honest state of the model plane.
          </div>
        ) : (
          <div className="mt-3 space-y-4">
            {cands.map((c) => (
              <article key={c.campaignId} className="rounded-[20px] border border-plane-200 bg-white p-5 shadow-sm">
                <header className="flex flex-wrap items-center gap-2">
                  <span className="font-bold text-ink">{c.name ?? c.campaignId}</span>
                  <MonoCode className="rounded-md bg-plane-100 px-1.5 py-0.5 text-[12px]">{c.campaignId}</MonoCode>
                  <IntelBadge tone="violet">{c.candidateState}</IntelBadge>
                  <IntelBadge tone={c.eligible ? "ok" : "neutral"}>{c.eligible ? "eligible" : "not eligible"}</IntelBadge>
                  <IntelBadge tone={QUALIFICATION_TONE[c.qualificationState]} title={`source: ${c.qualificationSource}`}>
                    qualification · {c.qualificationState.replace(/_/g, " ")}
                  </IntelBadge>
                  <IntelBadge tone={c.evaluationStatus === "ran" ? "ok" : c.evaluationStatus === "failed" ? "danger" : "neutral"}>
                    evaluation · {c.evaluationStatus ?? "unknown"}
                  </IntelBadge>
                  <IntelBadge tone="neutral" title="Candidate identity kind (typed): approved stock vs Aivo derivative">
                    {c.identityKind.replace(/_/g, " ")}
                  </IntelBadge>
                  <Link
                    href={`/platform/intel/campaigns/${encodeURIComponent(c.campaignId)}`}
                    className="text-[12.5px] font-bold text-aivo-primary hover:underline"
                    aria-label={`Execution detail for ${c.name ?? c.campaignId}`}
                  >
                    Execution detail →
                  </Link>
                </header>
                <dl className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-4">
                  <Fact label="Family · version" value={`${c.familyMember ?? "—"} · ${c.modelVersion ?? "—"}`} />
                  <Fact label="Campaign status" value={c.campaignStatus} />
                  <Fact label="Bundle digest" value={shortDigest(c.bundleDigest)} />
                  <Fact label="Receipt digest" value={shortDigest(c.receiptDigest)} />
                  <Fact label="Remote verified" value={c.remoteVerifiedAt ? c.remoteVerifiedAt.slice(0, 16).replace("T", " ") : "not verified"} />
                  <Fact label="Pool · highest stage" value={`${c.pool ?? "—"} · ${c.highestStage ?? "none"}`} />
                </dl>
                {c.failedCategories.length ? (
                  <div className="mt-3 overflow-x-auto">
                    <table className="w-full min-w-[420px] text-left text-[13px]">
                      <thead>
                        <tr className="border-b border-plane-100 text-[10.5px] font-extrabold uppercase tracking-[0.06em] text-slate-400">
                          <th className="py-2 pr-3">Failed category</th>
                          <th className="py-2">Status</th>
                        </tr>
                      </thead>
                      <tbody>
                        {c.failedCategories.map((cat) => (
                          <tr key={cat} className="border-b border-plane-50">
                            <td className="py-2 pr-3">
                              <span className="font-bold text-ink">{cat}</span>
                              {SAFETY_CATEGORY.test(cat) ? (
                                <span className="ml-2 inline-flex rounded-full bg-red-50 px-2 py-0.5 text-[10px] font-extrabold text-red-700 ring-1 ring-inset ring-red-200">
                                  SAFETY · NO WAIVER
                                </span>
                              ) : null}
                            </td>
                            <td className="py-2">
                              <IntelBadge tone="danger">Fail</IntelBadge>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                ) : null}
                {c.blockers.length ? (
                  <div className="mt-2 text-[11.5px] font-semibold text-slate-500">
                    {c.blockers.map((b) => (
                      <MonoCode key={b} className="mr-1.5">
                        {b}
                      </MonoCode>
                    ))}
                  </div>
                ) : null}
                <EvidenceList items={c.evidence} />
                <NextActions blockedReason={c.blockedReason} actions={c.nextActions} />
              </article>
            ))}
          </div>
        )}
      </section>

      <section className="mt-8" aria-labelledby="base-models-heading">
        <h2 id="base-models-heading" className="text-[15px] font-extrabold text-ink">
          Base-model evaluation (registry)
        </h2>
        <p className="mt-1 text-[12.5px] font-semibold text-slate-500">
          Upstream checkpoints under the governed base-model registry. <MonoCode>evaluationState</MonoCode> is the registry&apos;s typed status —
          approval admits adaptation only and is never serving authorization.
        </p>
        {models.data == null ? (
          <div className="mt-3 rounded-[20px] border border-plane-200 bg-white px-5 py-10 text-center text-[13.5px] font-semibold text-freshness-unavailable shadow-sm">
            The base-model status endpoint could not be read
            {models.reasonCode ? <MonoCode className="ml-1.5 text-red-600">{models.reasonCode.toUpperCase()}</MonoCode> : null}
            . Nothing here is real data.
          </div>
        ) : rows.length === 0 ? (
          <div className="mt-3 rounded-[20px] border border-plane-200 bg-white px-5 py-10 text-center text-[13.5px] font-semibold text-slate-400 shadow-sm">
            No base models registered for evaluation. Base models arrive through the governed base-model
            registry — none exist yet in this registry, the honest state of the model plane.
          </div>
        ) : (
          <div className="mt-3 space-y-4">
            {rows.map((m) => (
              <article key={m.id} className="rounded-[20px] border border-plane-200 bg-white p-5 shadow-sm">
                <header className="flex flex-wrap items-center gap-2">
                  <span className="font-bold text-ink">{m.displayName ?? m.modelRef ?? m.id}</span>
                  <MonoCode className="rounded-md bg-plane-100 px-1.5 py-0.5 text-[12px]">{m.modelRef ?? m.id}</MonoCode>
                  {m.provider ? <span className="text-[12px] font-semibold text-slate-400">{m.provider}</span> : null}
                  <IntelBadge tone={m.evaluationState ? BASE_TONE[m.evaluationState] : "neutral"}>{m.evaluationState ?? "unknown state"}</IntelBadge>
                </header>
                <dl className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-4">
                  <Fact label="Approved by" value={m.approvedBy ?? "—"} />
                  <Fact label="Approved at" value={m.approvedAt ? m.approvedAt.slice(0, 16).replace("T", " ") : "—"} />
                  <Fact label="Weights digest" value={shortDigest(m.weightsDigest)} />
                  <Fact label="Evaluation report" value={shortDigest(m.evaluationReportDigest)} />
                </dl>
                {m.evidence.length === 0 ? (
                  <p className="mt-2 text-[12.5px] font-semibold text-slate-400">
                    No evaluation evidence recorded for this base model yet — approval cannot proceed without it (fail closed).
                  </p>
                ) : (
                  <EvidenceList items={m.evidence} />
                )}
                <NextActions blockedReason={m.blockedReason} actions={m.nextActions} />
              </article>
            ))}
          </div>
        )}
      </section>

      <section className="mt-8" aria-labelledby="evaluation-registry-heading">
        <h2 id="evaluation-registry-heading" className="text-[15px] font-extrabold text-ink">
          Evaluation-only registry
        </h2>
        <p className="mt-1 text-[12.5px] font-semibold text-slate-500">
          Frozen suite versions, private-holdout coverage, benchmark admission and contamination-firewall
          checks from the evaluation registry. Digests and states only — no item, answer, rubric or holdout is
          rendered anywhere in this console.
        </p>
        <div className="mt-3">
          <StatStrip
            items={[
              { label: "Suite versions", value: reg == null ? null : String(reg.suites.length) },
              {
                label: "Signed suites",
                value: reg == null ? null : String(reg.suites.filter((s) => s.signed).length),
                tone: "ok",
              },
              {
                label: "Holdout sets at PASS",
                value: reg == null ? null : String(reg.holdoutSets.filter((h) => h.coverageStatus === "PASS").length),
              },
              {
                label: "Benchmarks admitted",
                value: reg == null ? null : String(reg.benchmarks.filter((b) => b.admissionState === "admitted").length),
              },
              {
                label: "Checks blocked",
                value: reg == null ? null : String(reg.contaminationChecks.filter((c) => c.outcome === "blocked").length),
                tone: "neutral",
              },
            ]}
            provenance={{ state: registry.state, source: registry.source, readAt: registry.readAt }}
          />
        </div>

        {reg == null ? (
          <div className="mt-3 rounded-[20px] border border-plane-200 bg-white px-5 py-10 text-center text-[13.5px] font-semibold text-freshness-unavailable shadow-sm">
            The evaluation registry could not be read
            {registry.reasonCode ? <MonoCode className="ml-1.5 text-red-600">{registry.reasonCode.toUpperCase()}</MonoCode> : null}
            .{" "}
            {registry.reasonCode === EVALUATION_REGISTRY_NOT_SERVED
              ? "The registry tables exist (migration 0253); model-serving-svc does not serve the read route yet. Nothing here is real data."
              : "Nothing here is real data."}
          </div>
        ) : registry.state === "empty" ? (
          <div className="mt-3 rounded-[20px] border border-plane-200 bg-white px-5 py-10 text-center text-[13.5px] font-semibold text-slate-400 shadow-sm">
            No suite versions, holdout sets, benchmarks or contamination checks are registered — the honest
            state of the evaluation estate.
          </div>
        ) : (
          <div className="mt-3 grid gap-4 lg:grid-cols-2">
            <article className="rounded-[20px] border border-plane-200 bg-white p-5 shadow-sm">
              <h3 className="text-[13px] font-extrabold text-ink">Suite versions</h3>
              {reg.suites.length === 0 ? (
                <p className="mt-2 text-[12.5px] font-semibold text-slate-400">No suite version registered.</p>
              ) : (
                <div className="mt-3 overflow-x-auto">
                  <table className="w-full min-w-[520px] text-left text-[13px]">
                    <thead>
                      <tr className="border-b border-plane-100 text-[10.5px] font-extrabold uppercase tracking-[0.06em] text-slate-400">
                        <th className="py-2 pr-3">Version</th>
                        <th className="py-2 pr-3">Item bank</th>
                        <th className="py-2 pr-3">Status</th>
                        <th className="py-2 pr-3">Signed</th>
                        <th className="py-2">Suite digest</th>
                      </tr>
                    </thead>
                    <tbody>
                      {reg.suites.map((s) => (
                        <tr key={`${s.suiteId}:${s.version}`} className="border-b border-plane-50">
                          <td className="py-2 pr-3 font-bold text-ink">{s.version}</td>
                          <td className="py-2 pr-3 text-slate-600">{s.itemBankKind}</td>
                          <td className="py-2 pr-3">
                            <IntelBadge tone={s.status === "registered" ? "ok" : s.status === "revoked" ? "danger" : "neutral"}>
                              {s.status}
                            </IntelBadge>
                          </td>
                          <td className="py-2 pr-3">
                            <IntelBadge tone={s.signed ? "ok" : "warn"}>{s.signed ? "signed" : "unsigned"}</IntelBadge>
                          </td>
                          <td className="py-2">
                            <MonoCode className="text-[11.5px]">{shortDigest(s.suiteDigest)}</MonoCode>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </article>

            <article className="rounded-[20px] border border-plane-200 bg-white p-5 shadow-sm">
              <h3 className="text-[13px] font-extrabold text-ink">Private holdout sets</h3>
              {reg.holdoutSets.length === 0 ? (
                <p className="mt-2 text-[12.5px] font-semibold text-slate-400">No holdout set registered.</p>
              ) : (
                <div className="mt-3 overflow-x-auto">
                  <table className="w-full min-w-[480px] text-left text-[13px]">
                    <thead>
                      <tr className="border-b border-plane-100 text-[10.5px] font-extrabold uppercase tracking-[0.06em] text-slate-400">
                        <th className="py-2 pr-3">Set</th>
                        <th className="py-2 pr-3">Coverage</th>
                        <th className="py-2 pr-3">Released items</th>
                        <th className="py-2">Index digest</th>
                      </tr>
                    </thead>
                    <tbody>
                      {reg.holdoutSets.map((h) => (
                        <tr key={`${h.holdoutSetId}:${h.version}`} className="border-b border-plane-50">
                          <td className="py-2 pr-3 font-bold text-ink">{h.version}</td>
                          <td className="py-2 pr-3">
                            <IntelBadge tone={h.coverageStatus === "PASS" ? "ok" : h.coverageStatus === "HOLD" ? "warn" : "neutral"}>
                              {h.coverageStatus}
                            </IntelBadge>
                          </td>
                          <td className="py-2 pr-3 tabular-nums text-slate-600">{h.releasedItems ?? "—"}</td>
                          <td className="py-2">
                            <MonoCode className="text-[11.5px]">{shortDigest(h.fingerprintIndexDigest)}</MonoCode>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </article>

            <article className="rounded-[20px] border border-plane-200 bg-white p-5 shadow-sm">
              <h3 className="text-[13px] font-extrabold text-ink">Public benchmarks</h3>
              {reg.benchmarks.length === 0 ? (
                <p className="mt-2 text-[12.5px] font-semibold text-slate-400">No benchmark registered.</p>
              ) : (
                <div className="mt-3 overflow-x-auto">
                  <table className="w-full min-w-[480px] text-left text-[13px]">
                    <thead>
                      <tr className="border-b border-plane-100 text-[10.5px] font-extrabold uppercase tracking-[0.06em] text-slate-400">
                        <th className="py-2 pr-3">Benchmark</th>
                        <th className="py-2 pr-3">Admission</th>
                        <th className="py-2 pr-3">Licence</th>
                        <th className="py-2">Recommendation</th>
                      </tr>
                    </thead>
                    <tbody>
                      {reg.benchmarks.map((b) => (
                        <tr key={b.benchmarkId} className="border-b border-plane-50">
                          <td className="py-2 pr-3 font-bold text-ink">{b.benchmarkId}</td>
                          <td className="py-2 pr-3">
                            <IntelBadge tone={b.admissionState === "admitted" ? "ok" : b.admissionState === "rejected" ? "danger" : "info"}>
                              {b.admissionState}
                            </IntelBadge>
                          </td>
                          <td className="py-2 pr-3 text-slate-600">{b.licenceIdentifier ?? "—"}</td>
                          <td className="py-2 text-slate-600">{b.recommendedDecision ?? "—"}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </article>

            <article className="rounded-[20px] border border-plane-200 bg-white p-5 shadow-sm">
              <h3 className="text-[13px] font-extrabold text-ink">Contamination checks</h3>
              {reg.contaminationChecks.length === 0 ? (
                <p className="mt-2 text-[12.5px] font-semibold text-slate-400">No contamination check recorded.</p>
              ) : (
                <div className="mt-3 overflow-x-auto">
                  <table className="w-full min-w-[480px] text-left text-[13px]">
                    <thead>
                      <tr className="border-b border-plane-100 text-[10.5px] font-extrabold uppercase tracking-[0.06em] text-slate-400">
                        <th className="py-2 pr-3">Subject</th>
                        <th className="py-2 pr-3">Outcome</th>
                        <th className="py-2 pr-3">Hits</th>
                        <th className="py-2">Checked</th>
                      </tr>
                    </thead>
                    <tbody>
                      {reg.contaminationChecks.map((c, i) => (
                        <tr key={`${c.subjectKind}:${c.checkedAt ?? i}`} className="border-b border-plane-50">
                          <td className="py-2 pr-3 font-bold text-ink">{c.subjectKind}</td>
                          <td className="py-2 pr-3">
                            <IntelBadge tone={c.outcome === "clean" ? "ok" : "danger"}>{c.outcome}</IntelBadge>
                          </td>
                          <td className="py-2 pr-3 text-slate-600">
                            {Object.keys(c.hitCounts).length === 0
                              ? "—"
                              : Object.entries(c.hitCounts)
                                  .map(([k, n]) => `${k}:${n}`)
                                  .join(" · ")}
                          </td>
                          <td className="py-2 text-slate-600">{c.checkedAt ?? "—"}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </article>
          </div>
        )}
      </section>

      <div className="mt-4 rounded-[20px] border border-plane-200 bg-white shadow-sm">
        <ConsoleFooter>
          <span>
            Fairness cohort slices are functioning levels 1–5, IEP status, and language groups — no
            learner identities in this plane.
          </span>
          <span>Qualification decisions: Platform Admin, Responsible AI Reviewer — through the governed registry</span>
        </ConsoleFooter>
      </div>
    </>
  );
}

function Fact({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <dt className="text-[10px] font-extrabold uppercase tracking-[0.06em] text-slate-400">{label}</dt>
      <dd className="mt-0.5 truncate text-[13px] font-bold text-ink" title={value}>{value}</dd>
    </div>
  );
}

/** Evidence chips — the producer's typed `state` (measured / synthetic /
 *  missing / stale) with the provenance and instant VISIBLE, not only in a
 *  tooltip: synthetic and stale read amber, missing grey, never green. */
function EvidenceList({ items }: { items: OperatorEvidenceItem[] }) {
  if (items.length === 0) return null;
  return (
    <ul className="mt-3 flex flex-wrap gap-1.5" aria-label="Evidence provenance">
      {items.map((e, i) => (
        <li key={`${e.name}-${i}`} className="inline-flex flex-col gap-0.5" data-evidence-state={e.state}>
          <IntelBadge tone={EVIDENCE_TONE[e.state]} title={e.provenance ?? "no provenance recorded"}>
            {e.name} · {e.state}
          </IntelBadge>
          <span className="pl-1 text-[10.5px] font-semibold text-slate-400">
            {e.provenance ? <MonoCode title={e.provenance}>{e.provenance.length > 24 ? `${e.provenance.slice(0, 24)}…` : e.provenance}</MonoCode> : "no provenance"}
            {" · "}
            {e.asOf ? `${e.asOf.slice(0, 16).replace("T", " ")} UTC` : "undated"}
            {e.note ? ` · ${e.note}` : ""}
          </span>
        </li>
      ))}
    </ul>
  );
}

function NextActions({ blockedReason, actions }: { blockedReason: string | null; actions: OperatorNextAction[] }) {
  if (!blockedReason && actions.length === 0) return null;
  return (
    <div className="mt-3 rounded-xl border border-plane-200 bg-plane-100/60 p-3">
      {blockedReason ? (
        <div className="text-[10.5px] font-extrabold uppercase tracking-[0.06em] text-slate-400">
          Blocked reason <MonoCode className="ml-1 normal-case tracking-normal text-amber-700">{blockedReason}</MonoCode>
        </div>
      ) : null}
      <ul className={`${blockedReason ? "mt-2" : ""} space-y-2`}>
        {actions.map((a, i) => (
          <li key={`${a.action}-${i}`} className="text-[12.5px] font-semibold text-slate-600">
            <span className="font-bold text-ink">{nextActionLabel(a)}</span>
            {a.reason ? <span className="ml-1 text-slate-400">— {a.reason}</span> : null}
            {a.kind === "cli" && a.command ? (
              <pre className="mt-1 overflow-x-auto rounded-lg bg-slate-900 px-3 py-2 font-mono text-[11px] leading-snug text-slate-100">
                <code>{a.command}</code>
              </pre>
            ) : a.command ? (
              <div className="mt-0.5">
                <MonoCode>{a.command}</MonoCode>
              </div>
            ) : null}
            {a.runbook ? (
              <div className="mt-0.5 text-[11px] font-semibold text-slate-400">
                Runbook <MonoCode>{a.runbook}</MonoCode>
              </div>
            ) : null}
          </li>
        ))}
      </ul>
    </div>
  );
}
