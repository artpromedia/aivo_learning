import { requireConsole, mayManage } from "@/lib/auth/console";
import { PageHeader } from "@/components/primitives";
import { ReadOnlyPill, StatStrip } from "@/components/ui/StatStrip";
import { ConsoleFooter, IntelBadge, MonoCode } from "@/components/intel/IntelChrome";
import { getIntelBaseModels } from "@/lib/platform-api/intel";
import { EVALUATION_REGISTRY_NOT_SERVED, getEvaluationRegistry } from "./registry-read";

/**
 * Evaluations — qualification gates per registered artifact. Safety gates
 * carry "SAFETY · NO WAIVER": no role can waive them, and qualification is
 * disabled while any gate fails or is still running. Fairness cohorts are
 * functioning levels / IEP status / language groups — never learner
 * identities.
 *
 * The evaluation-only registry section (CC-22) renders the REAL registry
 * state — frozen suite versions, private-holdout coverage, benchmark
 * admission and contamination-firewall checks — as digests and states only.
 * No item, answer, rubric or holdout is ever rendered here.
 */
export default async function IntelEvalsPage() {
  const view = await requireConsole("intel-evals");
  const canManage = mayManage(view, "intel-evals");
  const [models, registry] = await Promise.all([getIntelBaseModels(), getEvaluationRegistry()]);
  const rows = models.data ?? [];
  const evaluated = rows.filter((m) => m.evaluations.length > 0);
  const reg = registry.data;
  const shortDigest = (d: string | null) => (d ? `${d.slice(0, 19)}…` : "—");

  return (
    <>
      <PageHeader
        title="Evaluations"
        subtitle="Qualification gates for candidate and base artifacts. Safety gates cannot be waived by any role; an artifact qualifies only when every gate passes."
        actions={canManage ? undefined : <ReadOnlyPill />}
      />
      <StatStrip
        items={[
          { label: "Artifacts", value: models.data == null ? null : String(rows.length) },
          { label: "With evaluations", value: models.data == null ? null : String(evaluated.length) },
          {
            label: "Qualified",
            value: models.data == null ? null : String(rows.filter((m) => (m.decision ?? "").toLowerCase().includes("approv")).length),
            tone: "ok",
          },
          {
            label: "Rejected",
            value: models.data == null ? null : String(rows.filter((m) => (m.decision ?? "").toLowerCase().includes("reject")).length),
            tone: "neutral",
          },
        ]}
        provenance={{ state: models.state, source: models.source, readAt: models.readAt }}
      />

      {models.data == null ? (
        <div className="rounded-[20px] border border-plane-200 bg-white px-5 py-10 text-center text-[13.5px] font-semibold text-freshness-unavailable shadow-sm">
          The artifact registry could not be read
          {models.reasonCode ? <MonoCode className="ml-1.5 text-red-600">{models.reasonCode.toUpperCase()}</MonoCode> : null}
          . Nothing here is real data.
        </div>
      ) : rows.length === 0 ? (
        <div className="rounded-[20px] border border-plane-200 bg-white px-5 py-10 text-center text-[13.5px] font-semibold text-slate-400 shadow-sm">
          No artifacts registered for evaluation. Candidate artifacts arrive here from completed
          training campaigns; base models arrive through the governed base-model registry. None
          exist yet — the honest state of the model plane.
        </div>
      ) : (
        <div className="space-y-4">
          {rows.map((m) => {
            const anyFailing = m.evaluations.some((e) => e.passed === false);
            const anyRunning = m.evaluations.some((e) => e.passed == null);
            return (
              <article key={m.id} className="rounded-[20px] border border-plane-200 bg-white p-5 shadow-sm">
                <header className="flex flex-wrap items-center gap-2">
                  <MonoCode className="rounded-md bg-plane-100 px-1.5 py-0.5 text-[12px]">{m.id}</MonoCode>
                  {m.provider ? <span className="text-[12px] font-semibold text-slate-400">{m.provider}</span> : null}
                  <IntelBadge tone={m.decision?.toLowerCase().includes("approv") ? "ok" : m.decision?.toLowerCase().includes("reject") ? "danger" : "neutral"}>
                    {m.decision ?? m.status}
                  </IntelBadge>
                </header>
                {m.evaluations.length === 0 ? (
                  <p className="mt-2 text-[12.5px] font-semibold text-slate-400">
                    No evaluations recorded for this artifact yet — qualification cannot proceed
                    without them (fail closed).
                  </p>
                ) : (
                  <div className="mt-3 overflow-x-auto">
                    <table className="w-full min-w-[560px] text-left text-[13px]">
                      <thead>
                        <tr className="border-b border-plane-100 text-[10.5px] font-extrabold uppercase tracking-[0.06em] text-slate-400">
                          <th className="py-2 pr-3">Gate</th>
                          <th className="py-2 pr-3">Result</th>
                          <th className="py-2">Status</th>
                        </tr>
                      </thead>
                      <tbody>
                        {m.evaluations.map((e) => (
                          <tr key={e.gate} className="border-b border-plane-50">
                            <td className="py-2 pr-3">
                              <span className="font-bold text-ink">{e.gate}</span>
                              {e.safety ? (
                                <span className="ml-2 inline-flex rounded-full bg-red-50 px-2 py-0.5 text-[10px] font-extrabold text-red-700 ring-1 ring-inset ring-red-200">
                                  SAFETY · NO WAIVER
                                </span>
                              ) : null}
                            </td>
                            <td className="py-2 pr-3 font-semibold tabular-nums text-slate-600">{e.result ?? "—"}</td>
                            <td className="py-2">
                              <IntelBadge tone={e.passed === true ? "ok" : e.passed === false ? "danger" : "info"}>
                                {e.passed === true ? "Pass" : e.passed === false ? "Fail" : "Running"}
                              </IntelBadge>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
                {(anyFailing || anyRunning) && m.evaluations.length > 0 ? (
                  <p className="mt-2 text-[11.5px] font-semibold text-slate-400">
                    Qualification stays disabled while any gate {anyFailing ? "fails" : "runs"} —
                    safety gates cannot be waived by any role.
                  </p>
                ) : null}
              </article>
            );
          })}
        </div>
      )}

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
