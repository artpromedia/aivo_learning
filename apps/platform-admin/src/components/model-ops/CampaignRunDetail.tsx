// Campaign run-detail card body (screen 05 right panel) — stateless, usable
// from the campaigns island and the [campaignId] detail route alike.
// Honesty rules: every metric renders the orchestrator's LAST REPORTED value
// or an explicit "not reported — not a zero" em-dash; the pills mark
// unreported stages did-not-run (never implied success); costs are measured
// or absent; the pins line renders only real references.
import { MonoCode } from "@/components/intel/IntelChrome";
import {
  ApprovalStateChip,
  CampaignStagePills,
  DigestCode,
} from "@/components/model-ops/ModelOpsBits";
import type { ModelOpsCampaignRow } from "@/lib/platform-api/model-ops-shared";
import { COPY } from "@/copy";

function Metric({ k, v }: { k: string; v: React.ReactNode | null }) {
  return (
    <div className="bg-white px-5 py-2">
      <div className="text-[10px] font-extrabold uppercase tracking-[0.06em] text-slate-400">{k}</div>
      <div className="mt-0.5 font-mono text-[12.5px] font-bold text-slate-700">
        {v ?? (
          <span
            className="font-sans font-semibold text-slate-300"
            title={COPY.modelOps.campaignMetricNotReported}
            aria-label={COPY.modelOps.campaignMetricNotReported}
          >
            —
          </span>
        )}
      </div>
    </div>
  );
}

export function CampaignRunDetail({ campaign }: { campaign: ModelOpsCampaignRow }) {
  const run = campaign.run;
  return (
    <div>
      <div className="px-5 pt-3.5">
        <div className="flex flex-wrap items-baseline gap-2.5">
          <span className="font-heading text-base font-semibold text-ink">
            Run detail ·{" "}
            <MonoCode className="text-[13px] text-aivo-primary-dark">{campaign.campaignId}</MonoCode>
          </span>
          <ApprovalStateChip state={campaign.status} />
          {campaign.purpose ? (
            <span className="text-[11.5px] font-bold text-slate-500">{campaign.purpose}</span>
          ) : null}
        </div>
        <div className="mt-3">
          <CampaignStagePills campaign={campaign} />
        </div>
      </div>

      {run == null ? (
        <div className="mx-5 mt-3 rounded-xl border border-plane-100 bg-plane-50/60 px-3.5 py-2.5 text-[11.5px] font-semibold text-slate-500">
          {COPY.modelOps.campaignRunNotServed}
        </div>
      ) : (
        <div className="mt-3 grid grid-cols-1 gap-px border-t border-plane-100 bg-plane-50 sm:grid-cols-2">
          <Metric
            k="GPU profile"
            v={campaign.gpuProfileId ? <MonoCode>{campaign.gpuProfileId}</MonoCode> : null}
          />
          <Metric k="World size" v={run.worldSize} />
          <Metric
            k="Step"
            v={
              run.step == null
                ? null
                : `${run.step.toLocaleString()}${run.totalSteps == null ? "" : ` / ${run.totalSteps.toLocaleString()}`}`
            }
          />
          <Metric
            k={run.lossKind ? `Loss (${run.lossKind})` : "Loss"}
            v={run.loss == null ? null : String(run.loss)}
          />
          <Metric k="Tokens processed" v={run.tokensProcessed} />
          <Metric k="Throughput" v={run.throughput} />
          <Metric
            k="Latest checkpoint"
            v={
              run.latestCheckpoint == null
                ? null
                : `${run.latestCheckpoint}${run.latestCheckpointAt == null ? "" : ` · ${run.latestCheckpointAt}`}`
            }
          />
          <Metric
            k="Peak GPU memory"
            v={
              run.peakGpuMemoryGb == null
                ? null
                : `${run.peakGpuMemoryGb}${run.gpuMemoryTotalGb == null ? " GB" : ` / ${run.gpuMemoryTotalGb} GB`}`
            }
          />
          <Metric k="Data cursor" v={run.dataCursor} />
          <Metric
            k="Correlation id"
            v={campaign.correlationId ? <MonoCode>{campaign.correlationId}</MonoCode> : null}
          />
        </div>
      )}

      {campaign.warnings.length > 0 ? (
        <div className="mx-5 mt-2.5 rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2 text-[11.5px] font-bold text-amber-700">
          {campaign.warnings.map((w) => (
            <div key={w}>⚠ {w}</div>
          ))}
        </div>
      ) : null}
      {campaign.failureReason || campaign.reasonCodes.length > 0 ? (
        <div className="mx-5 mt-2.5 rounded-xl border border-red-200 bg-red-50 px-3.5 py-2 text-[11.5px] font-bold text-red-700">
          {campaign.failureReason ? <MonoCode className="text-red-700">{campaign.failureReason}</MonoCode> : null}
          {campaign.reasonCodes.map((c) => (
            <MonoCode key={c} className="ml-2 text-red-700">
              {c}
            </MonoCode>
          ))}
        </div>
      ) : null}

      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 px-5 py-3.5 text-[10.5px] font-semibold text-slate-400">
        <span>
          Cost:{" "}
          {campaign.costUsd == null ? (
            <span title={COPY.modelOps.campaignMetricNotReported}>— (not measured)</span>
          ) : (
            `$${campaign.costUsd.toLocaleString()}`
          )}
          {campaign.costCapUsd == null ? "" : ` / cap $${campaign.costCapUsd.toLocaleString()}`}
        </span>
        <span>
          Approvals: {campaign.approvals.length} of 2
          {campaign.approvals.length < 2 ? " — awaiting human approval" : ""}
        </span>
        <span className="ml-auto">
          pins:{" "}
          {campaign.baseWeightsDigest ? (
            <>
              base <DigestCode digest={campaign.baseWeightsDigest} />
            </>
          ) : (
            "base —"
          )}{" "}
          · data{" "}
          {campaign.manifestIds.length > 0
            ? `${campaign.manifestIds.length} manifest${campaign.manifestIds.length === 1 ? "" : "s"}`
            : "—"}
        </span>
      </div>
    </div>
  );
}
