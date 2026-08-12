import { requireConsole, mayManage } from "@/lib/auth/console";
import { PageHeader } from "@/components/primitives";
import { ReadOnlyPill, StatStrip } from "@/components/ui/StatStrip";
import { ConsoleFooter, IntelBadge, MonoCode } from "@/components/intel/IntelChrome";
import { getIntelBaseModels } from "@/lib/platform-api/intel";

/**
 * Evaluations — qualification gates per registered artifact. Safety gates
 * carry "SAFETY · NO WAIVER": no role can waive them, and qualification is
 * disabled while any gate fails or is still running. Fairness cohorts are
 * functioning levels / IEP status / language groups — never learner
 * identities.
 */
export default async function IntelEvalsPage() {
  const view = await requireConsole("intel-evals");
  const canManage = mayManage(view, "intel-evals");
  const models = await getIntelBaseModels();
  const rows = models.data ?? [];
  const evaluated = rows.filter((m) => m.evaluations.length > 0);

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
