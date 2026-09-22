// Server-renderable, stateless.
import Link from "next/link";
import { IntelBadge, MonoCode } from "@/components/intel/IntelChrome";
import type { CampaignDetailRow } from "@/lib/platform-api/operator-status";
import { CommandBlock, DigestChip, ExecutionPanel, Fact, UnknownValue } from "./IdentityPanel";
import { OPERATOR_CLI_NOTES, OPERATOR_RUNBOOK, isTrafficStage, operatorCliCommand, stageRank, stageTone } from "./tokens";

export interface LiveBindingView {
  deploymentId: string | null;
  stage: string | null;
  active: boolean;
  artifactDigest: string | null;
  receiptStatus: string | null;
  rollbackDeploymentId: string | null;
}

/** The ACTIVE binding at the highest stage, or null. Typed comparison only. */
export function liveBinding(detail: Pick<CampaignDetailRow, "pool">): LiveBindingView | null {
  const active = detail.pool.bindings.filter((b) => b.active);
  if (active.length === 0) return null;
  return active.reduce((best, b) => ((stageRank(b.stage) ?? -1) > (stageRank(best.stage) ?? -1) ? b : best));
}

/**
 * Live binding, eligible capacity and the rollback target — or the explicit
 * fail-closed path. `pool.bindings` are the registry rows for this
 * family/version; `rollback` is the producer's resolved block. Capacity is
 * NOT a field of campaign-detail/1: it renders as unknown with its
 * provenance (the balancer readback the CLI `promote` step records) instead
 * of a number this console cannot measure.
 */
export function BindingPanel({ detail }: { detail: CampaignDetailRow }) {
  const live = liveBinding(detail);
  const rb = detail.rollback;
  const target = rb.rollbackTarget;
  const traffic = live ? isTrafficStage(live.stage) : false;
  return (
    <ExecutionPanel
      id="binding"
      title="Binding · capacity · rollback"
      subtitle="Registry bindings for this family/version, eligible capacity, and the rollback target or the recorded fail-closed path."
      badges={
        live ? (
          <IntelBadge tone={stageTone(live.stage, live.active)} title={live.deploymentId ?? undefined}>
            live · {live.stage ?? "stage unknown"}
            {traffic ? " (traffic)" : " (evaluation)"}
          </IntelBadge>
        ) : (
          <IntelBadge tone="neutral">no active binding</IntelBadge>
        )
      }
    >
      {detail.pool.bindings.length === 0 ? (
        <p className="text-[12.5px] font-semibold text-slate-500" data-execution-state="no-binding">
          No deployment binding registered for <MonoCode>{detail.familyMember ?? "family"}</MonoCode>@
          <MonoCode>{detail.modelVersion ?? "version"}</MonoCode>. The gateway answers the unavailable envelope; nothing serves. Bindings are
          registered through <MonoCode>binding.register</MonoCode> (workload scope) — the operator CLI <MonoCode>deploy-evaluation</MonoCode>{" "}
          step, never this console.
        </p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[520px] text-left text-[12.5px]">
            <thead>
              <tr className="border-b border-plane-100 text-[10.5px] font-extrabold uppercase tracking-[0.06em] text-slate-400">
                <th className="py-1.5 pr-3">Deployment</th>
                <th className="py-1.5 pr-3">Stage</th>
                <th className="py-1.5 pr-3">Artifact</th>
                <th className="py-1.5 pr-3">Receipt</th>
                <th className="py-1.5">Rollback ptr</th>
              </tr>
            </thead>
            <tbody>
              {detail.pool.bindings.map((b, i) => (
                <tr key={`${b.deploymentId ?? i}`} className="border-b border-plane-50">
                  <td className="py-1.5 pr-3">
                    <MonoCode className="text-ink">{b.deploymentId ?? "id unknown"}</MonoCode>
                  </td>
                  <td className="py-1.5 pr-3">
                    <IntelBadge tone={stageTone(b.stage, b.active)}>
                      {b.stage ?? "unknown"}
                      {b.active ? "" : " · inactive"}
                    </IntelBadge>
                  </td>
                  <td className="py-1.5 pr-3">
                    <DigestChip digest={b.artifactDigest} label="artifact" />
                  </td>
                  <td className="py-1.5 pr-3">{b.receiptStatus ?? <UnknownValue note="no receipt status" />}</td>
                  <td className="py-1.5">{b.rollbackDeploymentId ? <MonoCode>{b.rollbackDeploymentId}</MonoCode> : <span className="text-slate-400">none</span>}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <dl className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
        <Fact
          label="Eligible capacity"
          value={null}
          unknownNote="not a field of campaign-detail/1; the balancer readback the CLI `promote` step records (two-replica capacity + failover proof) is the source"
        />
        <Fact label="Highest stage bound" value={detail.pool.highestStage ?? "none"} />
        <Fact
          label="Rollback target"
          value={
            rb.rollbackDeploymentId ? (
              <span className="inline-flex flex-wrap items-center gap-1.5">
                <MonoCode className="text-ink">{rb.rollbackDeploymentId}</MonoCode>
                <IntelBadge tone={rb.rollbackAvailable ? "ok" : "danger"} title={rb.reason ?? undefined}>
                  {rb.rollbackAvailable ? "available" : `unavailable · ${rb.reason ?? "reason unknown"}`}
                </IntelBadge>
              </span>
            ) : null
          }
          unknownNote={`none recorded · ${rb.reason ?? "no reason given"}`}
        />
        <Fact
          label="Target identity"
          value={
            target ? (
              <span className="inline-flex flex-wrap items-center gap-1.5">
                <span>
                  {target.modelId ?? "model unknown"} {target.modelVersion ?? ""} · {target.stage ?? "stage unknown"}
                </span>
                <IntelBadge tone={target.active ? "info" : "neutral"}>{target.active ? "active" : "inactive"}</IntelBadge>
                <DigestChip digest={target.artifactDigest} label="target artifact" />
              </span>
            ) : null
          }
          unknownNote="no resolved target"
        />
      </dl>

      <h3 className="mt-4 text-[10.5px] font-extrabold uppercase tracking-[0.08em] text-slate-400">Recovery path</h3>
      {rb.rollbackAvailable && target ? (
        <p className="mt-1.5 text-[12.5px] font-semibold text-slate-600" data-execution-state="rollback-target">
          Rollback returns traffic to the QUALIFIED deployment <MonoCode className="text-ink">{target.deploymentId ?? rb.rollbackDeploymentId}</MonoCode>{" "}
          — recorded on the binding, not chosen at incident time. The lever is the operator CLI <MonoCode>rollback</MonoCode> step
          (workload scope <MonoCode>model-serving:rollback</MonoCode>; never proxied by this console).
        </p>
      ) : (
        <p className="mt-1.5 text-[12.5px] font-semibold text-slate-600" data-execution-state="fail-closed-path">
          No qualified rollback target. The recorded fail-closed path is the kill switch for{" "}
          <MonoCode className="text-ink">{detail.familyMember ?? "this model"}</MonoCode>: the gateway refuses invokes with the unavailable
          envelope — never an unqualified old model, never a hosted provider. Traffic cannot be authorized until a target or this path is
          recorded (<MonoCode>rollback-target-missing</MonoCode>).
        </p>
      )}
      <CommandBlock command={operatorCliCommand("rollback")} runbook={OPERATOR_RUNBOOK} label="operator CLI rollback" />
      <p className="mt-1 text-[11px] font-semibold text-slate-400">{OPERATOR_CLI_NOTES.rollback}</p>
      <p className="mt-2 text-[11.5px] font-semibold text-slate-400">
        Registry rows for every model:{" "}
        <Link href="/platform/intel/deployments" className="font-bold text-aivo-primary hover:underline">
          Deployments console →
        </Link>
      </p>
    </ExecutionPanel>
  );
}
