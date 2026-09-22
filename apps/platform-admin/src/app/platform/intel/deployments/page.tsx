import { requireConsole, mayManage } from "@/lib/auth/console";
import { PageHeader } from "@/components/primitives";
import { ReadOnlyPill, StatStrip } from "@/components/ui/StatStrip";
import { ConsoleFooter, IntelBadge, MonoCode, type IntelTone } from "@/components/intel/IntelChrome";
import { getIntelDeployments, nextActionLabel, type OperatorNextAction } from "@/lib/platform-api/intel";

const STAGE_TONE = (stage: string, active: boolean): IntelTone =>
  !active ? "neutral" : stage === "production" ? "ok" : stage === "canary" ? "warn" : "info";

/**
 * Deployments — C13: rendered from the VERSIONED deployment/1 documents.
 * The rollback pointer the old adapter dropped (`rollback_deployment_id`)
 * now arrives as the producer's `rollback` block — id, availability and the
 * resolved target — beside the scorecard authority's serve-time verdict
 * (`servable` / reason codes, the signed ceiling) and the verbatim blocked
 * reason + next actions. Promote / roll back / kill switch stay on the
 * service-token surface; this console names that instead of shipping
 * buttons that would 401.
 */
export default async function IntelDeploymentsPage() {
  const view = await requireConsole("intel-deployments");
  const canManage = mayManage(view, "intel-deployments");
  const deployments = await getIntelDeployments();
  const rows = deployments.data ?? [];

  return (
    <>
      <PageHeader
        title="Deployments"
        subtitle="Model → surface bindings, per stage. The gateway serves only from active canary/production bindings the scorecard authority accepts; a canary halt returns the cohort to the rollback target — it never widens the canary."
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
            label: "Servable (authority verdict)",
            value: deployments.data == null ? null : String(rows.filter((d) => d.servable === true).length),
            tone: rows.some((d) => d.servable === true) ? "ok" : "neutral",
            foot: "the invoke route's own verdict, derived",
          },
          {
            label: "Rollback available",
            value: deployments.data == null ? null : String(rows.filter((d) => d.active && d.rollbackAvailable).length),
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
          The deployment status endpoint could not be read
          {deployments.reasonCode ? <MonoCode className="ml-1.5 text-red-600">{deployments.reasonCode.toUpperCase()}</MonoCode> : null}
          . Nothing here is real data.
        </div>
      ) : rows.length === 0 ? (
        <div className="rounded-[20px] border border-plane-200 bg-white px-5 py-10 text-center text-[13.5px] font-semibold text-slate-400 shadow-sm">
          No deployment bindings registered — the gateway answers the truthful unavailable envelope for
          every model; the application&apos;s availability behaviour (ai-svc) covers learner-facing
          surfaces and is not a model-plane route. Bindings appear only when a qualified artifact is
          registered through the stage ladder.
        </div>
      ) : (
        <div className="grid gap-4 lg:grid-cols-2">
          {rows.map((d) => (
            <article key={d.id} className="rounded-[20px] border border-plane-200 bg-white p-5 shadow-sm">
              <header className="flex flex-wrap items-center gap-2">
                <span className="font-bold text-ink">{d.modelId}</span>
                <IntelBadge tone={STAGE_TONE(d.stage, d.active)}>
                  {d.active ? (d.stage === "canary" ? "Canary" : d.stage) : `${d.stage} · inactive`}
                </IntelBadge>
                <IntelBadge tone="neutral">{d.identityKind}</IntelBadge>
                {d.servable === true ? (
                  <IntelBadge tone="ok">servable</IntelBadge>
                ) : d.servable === null ? (
                  <IntelBadge tone="warn" title="The scorecard ledger is unavailable; the authority cannot answer, so nothing serves.">servable · unknown</IntelBadge>
                ) : (
                  <IntelBadge tone="neutral">not servable</IntelBadge>
                )}
                {d.ceilingName ? (
                  <IntelBadge tone="warn" title={`Signed serving ceiling: max stage ${d.ceilingMaxStage}`}>
                    ceiling · {d.ceilingName} ≤ {d.ceilingMaxStage}
                  </IntelBadge>
                ) : null}
              </header>
              <div className="mt-2">
                <MonoCode>
                  {d.id}
                  {d.modelVersion ? ` · ${d.modelVersion}` : ""}
                  {d.surface ? ` → ${d.surface}` : ""}
                </MonoCode>
              </div>
              <dl className="mt-3 grid grid-cols-2 gap-3">
                <div>
                  <dt className="text-[10px] font-extrabold uppercase tracking-[0.06em] text-slate-400">Pool · stage</dt>
                  <dd className="mt-0.5 text-[12.5px] font-bold text-ink" title="pool and stage from deployment/1 — typed fields, never derived from the route label">
                    <MonoCode className="text-ink">{d.pool ?? "no pool mapped"}</MonoCode> · {d.stage}
                    {d.active ? "" : " (inactive)"}
                  </dd>
                </div>
                <div>
                  <dt className="text-[10px] font-extrabold uppercase tracking-[0.06em] text-slate-400">Rollback target</dt>
                  <dd className="mt-0.5 text-[12.5px] font-bold text-ink">
                    {d.rollbackDeploymentId ? (
                      <>
                        <MonoCode>{d.rollbackDeploymentId}</MonoCode>
                        <span className={`ml-2 text-[11px] font-extrabold ${d.rollbackAvailable ? "text-emerald-700" : "text-red-700"}`}>
                          {d.rollbackAvailable ? `available · ${d.rollbackTargetStage ?? "?"} ${d.rollbackTargetVersion ?? ""}` : (d.rollbackReason ?? "unavailable")}
                        </span>
                      </>
                    ) : (
                      "none recorded"
                    )}
                  </dd>
                </div>
                <div>
                  <dt className="text-[10px] font-extrabold uppercase tracking-[0.06em] text-slate-400">Artifact digest</dt>
                  <dd className="mt-0.5 text-[12.5px] font-bold text-ink">
                    {d.artifactDigest ? <MonoCode title={d.artifactDigest}>{d.artifactDigest.slice(0, 14)}…</MonoCode> : "—"}
                  </dd>
                </div>
                <div>
                  <dt className="text-[10px] font-extrabold uppercase tracking-[0.06em] text-slate-400">Receipt · scorecard</dt>
                  <dd className="mt-0.5 text-[12.5px] font-bold text-ink">
                    {d.receiptStatus ?? "—"} · {d.scorecardId ?? "no scorecard"}
                    {d.scorecardDataOrigin ? ` (${d.scorecardDataOrigin})` : ""}
                  </dd>
                </div>
                <div>
                  <dt className="text-[10px] font-extrabold uppercase tracking-[0.06em] text-slate-400">Activated</dt>
                  <dd className="mt-0.5 text-[12.5px] font-bold text-ink">{d.createdAt ? d.createdAt.slice(0, 16).replace("T", " ") : "—"}</dd>
                </div>
              </dl>
              {d.reasonCodes.length ? (
                <div className="mt-2 text-[11.5px] font-semibold text-slate-500">
                  {d.reasonCodes.map((code) => (
                    <MonoCode key={code} className="mr-1.5">
                      {code}
                    </MonoCode>
                  ))}
                </div>
              ) : null}
              <NextActions blockedReason={d.blockedReason} actions={d.nextActions} />
              <div className="mt-3 border-t border-plane-100 pt-2 text-[11px] font-semibold text-slate-400">
                Promote / roll back run through the registry&apos;s workload-identity scopes with the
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
              The gateway refuses invokes for the model with the unavailable envelope. The
              application&apos;s availability behaviour (ai-svc) is a separate, application-level
              decision — not a model-plane route — and a guardrail refusal stays terminal, never
              retried on a hosted provider. Typed confirmation
              (<code className="font-mono font-extrabold text-red-700">KILL SWITCH</code>), a reason,
              and an incident reference are required at the lever, which lives on the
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
          <span>
            Source: <MonoCode>GET /api/model-serving/model-program/status/deployments</MonoCode> (deployment/1) — the same rows the gateway
            enforces, with the authority&apos;s verdict and the resolved rollback target.
          </span>
          <span>
            Auto-halt: a sustained SLO breach returns canary traffic to the rollback target — never widens the canary.
          </span>
        </ConsoleFooter>
      </div>
    </>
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
