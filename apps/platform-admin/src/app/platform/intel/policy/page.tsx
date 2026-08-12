import { requireConsole, mayManage } from "@/lib/auth/console";
import { PageHeader } from "@/components/primitives";
import { ReadOnlyPill } from "@/components/ui/StatStrip";
import { FreshnessBadge, SourceLine, UnavailableValue } from "@/components/ui/FreshnessBadge";
import { freshnessOf, utcTime } from "@/lib/dashboard/provenance";
import { ConsoleFooter, IntelBadge, MonoCode } from "@/components/intel/IntelChrome";
import { notServed } from "@/lib/platform-api/intel";

/**
 * Adaptive Policy — the two policy surfaces (lesson planner, difficulty
 * ranker) and the guardrail clamps that bound ANY policy version. No service
 * exposes a policy read model yet, so every live metric slot renders
 * Unavailable with the reason code — never invented serving/shadow numbers.
 * The GUARDRAIL table is different in kind: those rows are the platform's
 * contract statements (each enforced in the runtime and tested there), not
 * live measurements, and the table says so.
 */
export default async function IntelPolicyPage() {
  const view = await requireConsole("intel-policy");
  const canManage = mayManage(view, "intel-policy");
  const read = notServed<never>("adaptive policy read model", "ADAPTIVE_POLICY_ENDPOINT_NOT_SERVED");

  const guardrails = [
    {
      name: "Difficulty step limit",
      rule: "max +1 level per session",
      why: "A policy that jumps difficulty faster than one level per session can manufacture frustration to mine engagement signal.",
    },
    {
      name: "Frustration circuit-breaker",
      rule: "3 consecutive fails → scaffold",
      why: "No ranking objective may override the runtime's own de-escalation; the breaker fires below the policy layer.",
    },
    {
      name: "Session length clamp",
      rule: "IEP value wins",
      why: "An accommodation is a floor set by a human document — a policy cannot trade it against completion metrics.",
    },
    {
      name: "Accommodation floor",
      rule: "policies rank within accommodated candidates only",
      why: "Candidates are filtered for access supports BEFORE ranking, so no score can surface an inaccessible item.",
    },
    {
      name: "Novel-content gate",
      rule: "unreviewed content never served",
      why: "The serve path requires reviewed/approved content regardless of what any policy proposes.",
    },
  ];

  return (
    <>
      <PageHeader
        title="Adaptive Policy"
        subtitle="Policy changes ship like models — versioned, evaluated, canaried — never as config edits. The learned ranker runs in shadow and influences no learner until it passes the promotion workflow."
        actions={canManage ? undefined : <ReadOnlyPill />}
      />

      <div className="grid gap-4 lg:grid-cols-2">
        <section className="rounded-[20px] border border-plane-200 bg-white p-5 shadow-sm">
          <header className="flex items-center gap-2">
            <h2 className="font-heading text-sm font-semibold text-ink">Lesson planner</h2>
            <IntelBadge tone="ok">Serving · deterministic</IntelBadge>
          </header>
          <p className="mt-1.5 text-[12.5px] font-semibold leading-relaxed text-slate-500">
            The deterministic adaptive planner (adaptive-planner/1) is the serving policy —
            CurriculumTarget × AccessPlan × mastery state with typed decision records.
          </p>
          <div className="mt-3 rounded-xl border border-plane-100 bg-plane-50/60 p-3">
            <div className="text-[10.5px] font-extrabold uppercase tracking-[0.06em] text-slate-400">
              Live serving metrics
            </div>
            <div className="mt-1.5 flex items-center gap-2">
              <UnavailableValue />
              <MonoCode className="text-red-600">{read.reasonCode?.toUpperCase()}</MonoCode>
            </div>
            <p className="mt-1 text-[11px] font-semibold text-slate-400">
              No service exposes planner completion/frustration aggregates to this plane yet — the
              slots stay Unavailable rather than restating stale documents as live numbers.
            </p>
          </div>
        </section>

        <section className="rounded-[20px] border-2 border-aivo-primary/25 bg-white p-5 shadow-sm">
          <header className="flex items-center gap-2">
            <h2 className="font-heading text-sm font-semibold text-ink">Difficulty ranker</h2>
            <IntelBadge tone="violet">Shadow mode</IntelBadge>
          </header>
          <p className="mt-1.5 text-[12.5px] font-semibold leading-relaxed text-slate-500">
            The shadow ranker scores the SAME candidates the deterministic sequencer evaluates and
            serves nothing — no code path lets it change a decision. Promotion beyond shadow
            requires the ranker promotion workflow (dataset pin, temporal holdout, tenant safety,
            uplift, calibration, agreement) whose verdict tops out at canary eligibility.
          </p>
          <div className="mt-3 rounded-xl border border-plane-100 bg-plane-50/60 p-3">
            <div className="text-[10.5px] font-extrabold uppercase tracking-[0.06em] text-slate-400">
              Shadow agreement metrics
            </div>
            <div className="mt-1.5 flex items-center gap-2">
              <UnavailableValue />
              <MonoCode className="text-red-600">{read.reasonCode?.toUpperCase()}</MonoCode>
            </div>
            <p className="mt-1 text-[11px] font-semibold text-slate-400">
              Shadow-vs-served agreement is persisted beside decisions but not yet aggregated into a
              read model this console can serve.
            </p>
          </div>
        </section>
      </div>

      <section className="mt-4 rounded-[20px] border border-plane-200 bg-white shadow-sm">
        <div className="px-5 pt-4">
          <h2 className="font-heading text-sm font-semibold text-ink">Guardrails on any policy version</h2>
          <p className="mt-0.5 text-[12px] font-semibold text-slate-400">
            Contract statements, not live metrics: each clamp is enforced in the learning runtime
            and pinned by its own tests — no policy version can relax them.
          </p>
        </div>
        <div className="mt-3 overflow-x-auto">
          <table className="w-full min-w-[720px] text-left text-[13px]">
            <thead>
              <tr className="border-b border-plane-100 text-[10.5px] font-extrabold uppercase tracking-[0.06em] text-slate-400">
                <th className="py-2.5 pl-5 pr-3">Guardrail</th>
                <th className="py-2.5 pr-3">Clamp</th>
                <th className="py-2.5 pr-5">Why it exists</th>
              </tr>
            </thead>
            <tbody>
              {guardrails.map((g) => (
                <tr key={g.name} className="border-b border-plane-50 align-top">
                  <td className="py-3 pl-5 pr-3 font-bold text-ink">{g.name}</td>
                  <td className="py-3 pr-3">
                    <MonoCode>{g.rule}</MonoCode>
                  </td>
                  <td className="max-w-[420px] py-3 pr-5 text-[12.5px] font-semibold leading-relaxed text-slate-500">
                    {g.why}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <ConsoleFooter>
          <span className="flex items-center gap-2">
            <FreshnessBadge freshness={freshnessOf(read.state)} />
            <SourceLine source={read.source} updated={`read ${utcTime(read.readAt)} UTC`} />
          </span>
          <span>Policy promotion: ML Platform Engineer proposes · Responsible AI Reviewer signs off</span>
        </ConsoleFooter>
      </section>
    </>
  );
}
