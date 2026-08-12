import { requireConsole, mayManage } from "@/lib/auth/console";
import { PageHeader } from "@/components/primitives";
import { ReadOnlyPill, StatStrip } from "@/components/ui/StatStrip";
import { ConsoleFooter, IntelBadge, MonoCode, type IntelTone } from "@/components/intel/IntelChrome";
import { getIntelDeployments, notServed } from "@/lib/platform-api/intel";

const STAGE_TONE = (stage: string, active: boolean): IntelTone =>
  !active ? "neutral" : stage === "production" ? "ok" : stage === "canary" ? "warn" : "info";

/**
 * Deployments — the binding registry the inference gateway actually enforces
 * (only active canary/production bindings serve). Promote / roll back / kill
 * switch are service-token registry mutations with their own step-up'd
 * automation; this console renders the registry truth and names that
 * constraint on its controls instead of shipping buttons that would 401.
 */
export default async function IntelDeploymentsPage() {
  const view = await requireConsole("intel-deployments");
  const canManage = mayManage(view, "intel-deployments");
  const deployments = await getIntelDeployments();
  const rows = deployments.data ?? [];
  const fallbackShare = notServed<number>("ai-svc · hosted fallback share", "AI_SVC_FEED_NOT_SERVED");

  return (
    <>
      <PageHeader
        title="Deployments"
        subtitle="Model → surface bindings, per stage. The gateway serves only from active canary/production bindings; canary auto-halts route traffic back to the serving artifact — they never widen the canary."
        actions={canManage ? undefined : <ReadOnlyPill />}
      />
      <StatStrip
        items={[
          {
            label: "Production bindings",
            value: deployments.data == null ? null : String(rows.filter((d) => d.active && d.stage === "production").length),
            tone: "ok",
          },
          {
            label: "Canary",
            value: deployments.data == null ? null : String(rows.filter((d) => d.active && d.stage === "canary").length),
            tone: "warn",
          },
          {
            label: "Hosted fallback %",
            value: fallbackShare.data == null ? null : `${fallbackShare.data}%`,
            tone: "neutral",
          },
          {
            label: "Registered total",
            value: deployments.data == null ? null : String(rows.length),
            tone: "neutral",
          },
        ]}
        provenance={{ state: deployments.state, source: deployments.source, readAt: deployments.readAt }}
      />

      {deployments.data == null ? (
        <div className="rounded-[20px] border border-plane-200 bg-white px-5 py-10 text-center text-[13.5px] font-semibold text-freshness-unavailable shadow-sm">
          The deployment registry could not be read
          {deployments.reasonCode ? <MonoCode className="ml-1.5 text-red-600">{deployments.reasonCode.toUpperCase()}</MonoCode> : null}
          . Nothing here is real data.
        </div>
      ) : rows.length === 0 ? (
        <div className="rounded-[20px] border border-plane-200 bg-white px-5 py-10 text-center text-[13.5px] font-semibold text-slate-400 shadow-sm">
          No deployment bindings registered — every learner-facing completion currently serves
          through hosted-provider fallback. That is the honest state of the self-hosted plane:
          bindings appear only when a qualified artifact is promoted through the stage ladder.
        </div>
      ) : (
        <div className="grid gap-4 lg:grid-cols-2">
          {rows.map((d) => (
            <article key={d.id} className="rounded-[20px] border border-plane-200 bg-white p-5 shadow-sm">
              <header className="flex flex-wrap items-center gap-2">
                <span className="font-bold text-ink">{d.surface ?? d.modelId}</span>
                <IntelBadge tone={STAGE_TONE(d.stage, d.active)}>
                  {d.active ? (d.stage === "canary" ? "Canary" : d.stage) : `${d.stage} · inactive`}
                </IntelBadge>
              </header>
              <div className="mt-2">
                <MonoCode>
                  {d.modelId}
                  {d.modelVersion ? ` ${d.modelVersion}` : ""}
                  {d.surface ? ` → ${d.surface}` : ""}
                </MonoCode>
              </div>
              <dl className="mt-3 grid grid-cols-2 gap-3">
                <div>
                  <dt className="text-[10px] font-extrabold uppercase tracking-[0.06em] text-slate-400">Rollback target</dt>
                  <dd className="mt-0.5 text-[12.5px] font-bold text-ink">
                    {d.rollbackTarget ? <MonoCode>{d.rollbackTarget}</MonoCode> : "none recorded"}
                  </dd>
                </div>
                <div>
                  <dt className="text-[10px] font-extrabold uppercase tracking-[0.06em] text-slate-400">Artifact digest</dt>
                  <dd className="mt-0.5 text-[12.5px] font-bold text-ink">
                    {d.artifactDigest ? (
                      <MonoCode title={d.artifactDigest}>{d.artifactDigest.slice(0, 14)}…</MonoCode>
                    ) : (
                      "—"
                    )}
                  </dd>
                </div>
              </dl>
              <div className="mt-3 border-t border-plane-100 pt-2 text-[11px] font-semibold text-slate-400">
                Promote / roll back run through the registry&apos;s service-token automation with the
                stage-ladder gates — recorded with receipts, visible in the audit log.
              </div>
            </article>
          ))}
        </div>
      )}

      {/* Kill switch strip — the control is honest about where the lever lives. */}
      <section className="mt-4 rounded-[20px] border-2 border-red-200 bg-white p-5 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-heading text-sm font-semibold text-red-700">Kill switch</h2>
            <p className="mt-0.5 max-w-[70ch] text-[12.5px] font-semibold leading-snug text-slate-500">
              Routes ALL self-hosted traffic to hosted fallback. Typed confirmation
              (<code className="font-mono font-extrabold text-red-700">KILL SWITCH</code>), a reason,
              and an incident reference are required at the lever — which lives on the
              service-token surface (model-serving registry kill switch), not in this browser
              session. Allowed: Platform Admin, ML Platform Engineer, Responsible AI Reviewer.
            </p>
          </div>
          <span
            title="The kill switch is a registry mutation on the service-token surface — operate it via the model-plane runbook. This console never renders a lever it cannot honestly pull."
            className="inline-flex cursor-not-allowed items-center justify-center rounded-xl bg-red-600/45 px-4 py-2 text-sm font-semibold text-white opacity-45"
          >
            KILL SWITCH — service-token surface
          </span>
        </div>
      </section>

      <div className="mt-4 rounded-[20px] border border-plane-200 bg-white shadow-sm">
        <ConsoleFooter>
          <span>Registry: model-serving-svc deployment bindings (the same rows the gateway enforces)</span>
          <span>
            Auto-halt: sustained fallback/latency breach routes canary traffic to the serving
            artifact — never widens the canary.
          </span>
        </ConsoleFooter>
      </div>
    </>
  );
}
