// Server-renderable, stateless.
import { IntelBadge, MonoCode } from "@/components/intel/IntelChrome";
import type { CampaignDetailRow } from "@/lib/platform-api/operator-status";
import { ExecutionPanel, Fact, UnknownValue } from "./IdentityPanel";
import { stageRank } from "./tokens";

/** The runner topology named by the typed `jobKind` — the pack's rule that
 *  Kubernetes Jobs and Docker-managed RunPod Pods are never confused. */
export function runnerTopology(jobKind: string | null): { label: string; note: string } {
  if (jobKind === "qlora-adaptation") {
    return {
      label: "RunPod Secure Cloud Pod (Docker-managed)",
      note: "Provisioned by the operator CLI `train` step under the budget ledger + watchdog lease; the runner executes ON the Pod under the service lease.",
    };
  }
  if (jobKind) {
    return {
      label: `${jobKind} (Kubernetes Job)`,
      note: "Track-B jobs run as infra/k8s/training-campaign-job.yaml Jobs, not as RunPod Pods.",
    };
  }
  return { label: "unknown", note: "jobKind not carried by the DTO (pre-migration row)." };
}

/**
 * Environment and budget: pool + signed ceiling, the data classes the ceiling
 * admits versus the classes the dataset actually carries (a typed set
 * comparison), the runner topology, the GPU profile the candidate was
 * exported on, and the spend figures the DTO measured. Nothing here is a
 * price quote or a forecast: `estimatedUsd` / `requestedUsd` are the
 * campaign row's own numbers and a missing key renders as unknown.
 */
export function EnvironmentBudgetPanel({ detail }: { detail: CampaignDetailRow }) {
  const ceiling = detail.pool.ceiling;
  const admitted = ceiling?.allowedDataClasses ?? null;
  const origins = detail.dataset.dataOrigins;
  const disallowed = admitted ? origins.filter((o) => !admitted.includes(o)) : [];
  const topology = runnerTopology(detail.jobKind);
  const spend = detail.spend;
  const requested = spend?.requestedUsd ?? null;
  const estimated = spend?.estimatedUsd ?? null;
  const atCap = requested != null && estimated != null && estimated >= requested;
  const ceilingRank = stageRank(ceiling?.maxStage ?? null);
  return (
    <ExecutionPanel
      id="environment"
      title="Environment · budget"
      subtitle="Pool, signed serving ceiling, admitted data classes, runner topology and measured spend."
      badges={
        ceiling ? (
          <IntelBadge tone="warn" title={`Signed ceiling ${ceiling.name}: max stage ${ceiling.maxStage}`}>
            ceiling · {ceiling.name} ≤ {ceiling.maxStage}
          </IntelBadge>
        ) : (
          <IntelBadge tone="neutral" title="No signed ceiling block in the DTO: nothing is admitted above offline by default.">
            ceiling · unknown
          </IntelBadge>
        )
      }
    >
      <dl className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <Fact label="Pool" value={detail.pool.pool} mono unknownNote="no pool mapped for this family" />
        <Fact
          label="Highest stage bound"
          value={detail.pool.highestStage ?? "none"}
          title="Highest deployment stage with a binding for this family/version"
        />
        <Fact
          label="Ceiling max stage"
          value={ceiling ? `${ceiling.maxStage}${ceilingRank != null && ceilingRank < 3 ? " (below traffic)" : ""}` : null}
          unknownNote="no ceiling block"
        />
        <Fact
          label="Admitted data classes"
          value={
            admitted ? (
              <span className="inline-flex flex-wrap gap-1">
                {admitted.map((cls) => (
                  <IntelBadge key={cls} tone="info">
                    {cls}
                  </IntelBadge>
                ))}
                {disallowed.length ? (
                  <IntelBadge tone="danger" title="Dataset classes the ceiling does not admit">
                    outside ceiling · {disallowed.join(", ")}
                  </IntelBadge>
                ) : origins.length ? (
                  <IntelBadge tone="ok" title="Every dataset class is admitted by the ceiling">
                    dataset within ceiling
                  </IntelBadge>
                ) : null}
              </span>
            ) : null
          }
          unknownNote="ceiling absent — data-class admission cannot be judged here"
        />
        <Fact label="Runner topology" value={topology.label} title={topology.note} />
        <Fact
          label="GPU profile"
          value={detail.candidate?.gpuProfile ?? null}
          mono
          unknownNote="measured at candidate export; the plan's profile lives in the operator plan document"
        />
      </dl>
      <p className="mt-2 text-[11.5px] font-semibold text-slate-400">{topology.note}</p>

      <h3 className="mt-4 text-[10.5px] font-extrabold uppercase tracking-[0.08em] text-slate-400">Spend (measured by the campaign row)</h3>
      {spend == null ? (
        <p className="mt-1.5 text-[12.5px] font-semibold text-slate-400">
          <UnknownValue note="no spend block in the DTO — the budget ledger lives in the operator CLI state dir" />
        </p>
      ) : (
        <dl className="mt-1.5 grid grid-cols-1 gap-3 sm:grid-cols-3">
          {Object.entries(spend).map(([key, value]) => (
            <Fact
              key={key}
              label={key.replace(/Usd$/, " (USD)")}
              value={value == null ? null : <span className="tabular-nums">{value.toLocaleString("en-US", { minimumFractionDigits: 2 })}</span>}
              unknownNote="not measured"
            />
          ))}
        </dl>
      )}
      {atCap ? (
        <div
          role="note"
          data-execution-state="cost-limit"
          className="mt-2 rounded-xl border border-amber-200 bg-amber-50 p-3 text-[12px] font-bold text-amber-800"
        >
          Estimated spend has reached the requested cap (<MonoCode className="text-amber-800">estimatedUsd ≥ requestedUsd</MonoCode>). The
          C04 budget ledger refuses further reservations at the cap; the CLI reports it as{" "}
          <MonoCode className="text-amber-800">cost-limit</MonoCode> and nothing here raises a cap.
        </div>
      ) : null}
    </ExecutionPanel>
  );
}
