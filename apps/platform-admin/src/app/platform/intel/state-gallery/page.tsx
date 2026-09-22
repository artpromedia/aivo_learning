import { requireConsole } from "@/lib/auth/console";
import { PageHeader } from "@/components/primitives";
import { ReadOnlyPill } from "@/components/ui/StatStrip";
import { StateGallery } from "@/components/adaptive-intel/StateGallery";
import { IntelBadge, MonoCode } from "@/components/intel/IntelChrome";
import { INTEL_ROLE_LABELS } from "@/lib/rbac/intel";
import { ReadinessLadder } from "@/components/intel/execution/ReadinessLadder";
import { LiveStatePanel } from "@/components/intel/execution/LiveStatePanel";
import { IdentityPanel } from "@/components/intel/execution/IdentityPanel";
import { EnvironmentBudgetPanel } from "@/components/intel/execution/EnvironmentBudgetPanel";
import { CheckpointPanel } from "@/components/intel/execution/CheckpointPanel";
import { CandidatePanel } from "@/components/intel/execution/CandidatePanel";
import { BindingPanel } from "@/components/intel/execution/BindingPanel";
import { PrerequisitesPanel } from "@/components/intel/execution/PrerequisitesPanel";
import { ExecutionActions, IDLE_OUTCOME, OUTCOME_COPY, deriveExecutionActions } from "@/components/intel/execution/ExecutionActions";
import { EXECUTION_FIXTURES, EXECUTION_OUTCOME_FIXTURES, fixtureById } from "@/components/intel/execution/fixtures";

/**
 * Adaptive Intelligence Operations — State Gallery (ADMIN-GALLERY-11;
 * doc 03: "Rendered live in the prototype: Platform Admin → State Gallery").
 *
 * The COMPLETE Day-One state vocabulary — data states, workflow states,
 * learner-state language, token mapping — as a living reference. Static
 * vocabulary rendering is legitimate here BY DESIGN: this page documents the
 * design system's closed vocabularies; it makes no claim about any runtime.
 * The one deliberately jarring tile is `mock` — red, internal-only,
 * impossible in production builds, exactly per doc 03.
 */
export default async function StateGalleryPage() {
  await requireConsole("intel-overview");
  return (
    <>
      <PageHeader
        title="State Gallery"
        subtitle="The complete Day-One state vocabulary (doc 03) — a design-system reference, not a runtime status board. Nothing on this page reflects live system state."
        actions={<ReadOnlyPill />}
      />
      <StateGallery />
      <ExecutionStateGallery />
    </>
  );
}

/**
 * Execution detail states (D01) — every campaign state the pack names,
 * rendered from the SYNTHETIC `campaign-detail/1` fixtures
 * (components/intel/execution/fixtures.ts) in preview mode: nothing is
 * wired, no read hits a service, ids and digests are visibly synthetic.
 * The first article is the full eight-panel composition; the rest show the
 * ladder, the live state, the prerequisites and the actions the fixture's
 * seat would see; the last table is the closed response-outcome vocabulary.
 */
function ExecutionStateGallery() {
  const full = fixtureById("canary-traffic-authorized");
  return (
    <section aria-labelledby="execution-gallery-heading" className="mt-6 space-y-4">
      <div className="rounded-[20px] border border-plane-200 bg-white p-5 shadow-sm">
        <h2 id="execution-gallery-heading" className="font-heading text-sm font-semibold text-ink">
          Execution detail states (D01)
        </h2>
        <p className="mt-0.5 text-[12px] font-semibold text-slate-400">
          {EXECUTION_FIXTURES.length} campaign states from synthetic <MonoCode>campaign-detail/1</MonoCode> documents (ids{" "}
          <MonoCode>00000000-0000-4000-8000-…</MonoCode>, digests <MonoCode>sha256:aaaa…</MonoCode>) — a design reference in preview mode. Nothing
          here is live, nothing is wired, no secret value exists to show.
        </p>
      </div>

      <article data-execution-fixture={`${full.id}:full`} className="rounded-[20px] border border-plane-200 bg-white p-5 shadow-sm">
        <header className="flex flex-wrap items-center gap-2">
          <h3 className="font-heading text-sm font-semibold text-ink">Full composition · {full.title}</h3>
          <IntelBadge tone="warn">preview</IntelBadge>
        </header>
        <p className="mt-0.5 text-[12px] font-semibold text-slate-400">{full.note}</p>
        <div className="mt-3 space-y-4">
          <ReadinessLadder detail={full.detail} />
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <IdentityPanel detail={full.detail} />
            <EnvironmentBudgetPanel detail={full.detail} />
            <LiveStatePanel detail={full.detail} />
            <CheckpointPanel detail={full.detail} />
            <CandidatePanel detail={full.detail} />
            <BindingPanel detail={full.detail} />
          </div>
          <PrerequisitesPanel detail={full.detail} />
          <ExecutionActions detail={full.detail} actions={deriveExecutionActions(full.detail, { role: full.role, canManage: full.role !== "auditor" })} outcome={IDLE_OUTCOME} preview />
        </div>
      </article>

      {EXECUTION_FIXTURES.filter((f) => f.id !== full.id).map((f) => (
        <article key={f.id} data-execution-fixture={f.id} className="rounded-[20px] border border-plane-200 bg-white p-5 shadow-sm">
          <header className="flex flex-wrap items-center gap-2">
            <h3 className="font-heading text-sm font-semibold text-ink">{f.title}</h3>
            <IntelBadge tone="neutral">seat · {INTEL_ROLE_LABELS[f.role]}</IntelBadge>
            <IntelBadge tone="warn">preview</IntelBadge>
          </header>
          <p className="mt-0.5 text-[12px] font-semibold text-slate-400">{f.note}</p>
          <div className="mt-3 space-y-4">
            <ReadinessLadder detail={f.detail} />
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              <LiveStatePanel detail={f.detail} />
              <PrerequisitesPanel detail={f.detail} />
            </div>
            <ExecutionActions detail={f.detail} actions={deriveExecutionActions(f.detail, { role: f.role, canManage: f.role !== "auditor" })} outcome={IDLE_OUTCOME} preview />
          </div>
        </article>
      ))}

      <article className="rounded-[20px] border border-plane-200 bg-white p-5 shadow-sm" aria-labelledby="execution-outcomes-heading">
        <h3 id="execution-outcomes-heading" className="font-heading text-sm font-semibold text-ink">
          Response outcomes (pending / error / retry contracts)
        </h3>
        <p className="mt-0.5 text-[12px] font-semibold text-slate-400">
          The closed outcome vocabulary a console action can land in, each classified from the wire body the BFF or model-serving-svc emits.
        </p>
        <div className="mt-3 overflow-x-auto">
          <table className="w-full min-w-[720px] text-left text-[12.5px]">
            <thead>
              <tr className="border-b border-plane-100 text-[10.5px] font-extrabold uppercase tracking-[0.06em] text-slate-400">
                <th className="py-2 pr-3">Outcome</th>
                <th className="py-2 pr-3">Wire</th>
                <th className="py-2 pr-3">HTTP · code</th>
                <th className="py-2 pr-3">Next</th>
                <th className="py-2">Retryable</th>
              </tr>
            </thead>
            <tbody>
              {EXECUTION_OUTCOME_FIXTURES.map((f) => (
                <tr key={f.id} className="border-b border-plane-50" data-execution-outcome-fixture={f.id}>
                  <td className="py-2 pr-3">
                    <IntelBadge tone={OUTCOME_COPY[f.outcome.kind].tone}>{OUTCOME_COPY[f.outcome.kind].title}</IntelBadge>
                  </td>
                  <td className="py-2 pr-3 text-slate-600">{f.note}</td>
                  <td className="py-2 pr-3">
                    <MonoCode>
                      {f.outcome.httpStatus ?? "—"}
                      {f.outcome.code ? ` · ${f.outcome.code}` : ""}
                    </MonoCode>
                  </td>
                  <td className="py-2 pr-3 text-slate-600">{f.outcome.next}</td>
                  <td className="py-2 text-slate-600">{f.outcome.retryable ? "yes" : "no"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </article>
    </section>
  );
}
