"use client";

// GPU Capacity & Cost island (spec 11, screen 14). Three planes — training ·
// evaluation · inference — render SEPARATELY; no single utilization number
// exists anywhere in this component. Honest states:
//   · unavailable — names the reason code, offers Retry, never a zero and
//     never an invented pool table (the backend for this read does not exist
//     yet — CAPACITY_TELEMETRY_ENDPOINT_NOT_SERVED is the truthful render);
//   · a plane the wire did not serve renders an explicit absence, never
//     folded into a neighbour;
//   · warnings are conservative chips (7-state vocabulary, warn/danger) and
//     render even while every SLO on the plane is green;
//   · every nullable metric renders an em-dash "not a zero";
//   · self-hosted vs hosted cost renders side by side, never blended;
//   · cost by tenant is aggregate-only at platform scope.
import { useRouter } from "next/navigation";
import { CircleCheck, CircleSlash, OctagonX, TriangleAlert } from "lucide-react";
import { IntelBadge, MonoCode } from "@/components/intel/IntelChrome";
import { SourceLine, UnavailableValue } from "@/components/ui/FreshnessBadge";
import { NotInstrumented } from "@/components/tutor-ops/TutorOpsBits";
import { utcTime } from "@/lib/dashboard/provenance";
import type { OverviewSourceResult } from "@/lib/platform-api/types";
import {
  capacityPlaneFrame,
  capacityWarningMeta,
  type ModelOpsCapacityPool,
  type ModelOpsCapacitySnapshot,
} from "@/lib/platform-api/model-ops-shared";
import { COPY } from "@/copy";

/* ------------------------------ Small bits ------------------------------ */

/** Conservative capacity-warning chip — warn/danger only, never neutral. */
export function CapacityWarningChip({ warning }: { warning: string }) {
  const meta = capacityWarningMeta(warning);
  const Icon = meta.tone === "danger" ? OctagonX : TriangleAlert;
  return (
    <IntelBadge
      tone={meta.tone}
      title={meta.known ? COPY.modelOps.capacityWarnWhileGreen : COPY.modelOps.capacityWarningUnknown(warning)}
    >
      <Icon className="h-3 w-3" aria-hidden />{" "}
      <span className="uppercase tracking-[0.04em]">{meta.word}</span>
    </IntelBadge>
  );
}

/** Pool state chip — ready / degraded / unavailable, dot + word. */
function PoolStateChip({ state }: { state: string }) {
  if (state === "ready") {
    return (
      <IntelBadge tone="ok">
        <CircleCheck className="h-3 w-3" aria-hidden /> ready
      </IntelBadge>
    );
  }
  if (state === "degraded") {
    return (
      <IntelBadge tone="warn">
        <TriangleAlert className="h-3 w-3" aria-hidden /> degraded
      </IntelBadge>
    );
  }
  return (
    <IntelBadge tone="danger">
      <CircleSlash className="h-3 w-3" aria-hidden /> {state.replace(/_/g, " ")}
    </IntelBadge>
  );
}

/** Nullable metric: value or the honest em-dash — never zero. */
function Metric({ v, unit }: { v: number | null; unit?: string }) {
  if (v == null) return <NotInstrumented label={COPY.modelOps.capacityPoolMetricAbsent} />;
  return (
    <span className="tabular-nums">
      {v.toLocaleString("en-US")}
      {unit ? ` ${unit}` : ""}
    </span>
  );
}

function MetricRow({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex items-baseline justify-between gap-3 border-b border-plane-50 py-1.5 last:border-b-0">
      <span className="text-[11.5px] font-bold text-slate-500">{label}</span>
      <span className="text-[12.5px] font-extrabold text-ink">{children}</span>
    </div>
  );
}

/* ------------------------------ Pool table ------------------------------ */

function PoolTable({ pools }: { pools: ModelOpsCapacityPool[] }) {
  if (pools.length === 0) {
    return (
      <p className="text-[12px] font-semibold text-slate-400">
        No pools served on this plane — a truthful zero from the telemetry read.
      </p>
    );
  }
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[560px] border-collapse text-left">
        <caption className="sr-only">GPU pools on this plane</caption>
        <thead>
          <tr className="text-[10.5px] font-extrabold uppercase tracking-[0.06em] text-slate-400">
            <th scope="col" className="py-2 pr-3">Pool</th>
            <th scope="col" className="py-2 pr-3">GPUs</th>
            <th scope="col" className="py-2 pr-3">State</th>
            <th scope="col" className="py-2 pr-3">Queued</th>
            <th scope="col" className="py-2 pr-3">Utilization</th>
            <th scope="col" className="py-2 pr-3">GPU memory</th>
            <th scope="col" className="py-2">Cost MTD</th>
          </tr>
        </thead>
        <tbody>
          {pools.map((p) => (
            <tr key={p.pool} className="border-t border-plane-100 text-[12px] font-semibold text-slate-600">
              <td className="py-2 pr-3">
                <MonoCode>{p.pool}</MonoCode>
              </td>
              <td className="py-2 pr-3 tabular-nums">
                {p.gpuCount}× {p.gpuType ?? "—"}
              </td>
              <td className="py-2 pr-3">
                <PoolStateChip state={p.state} />
              </td>
              <td className="py-2 pr-3"><Metric v={p.queuedJobs} /></td>
              <td className="py-2 pr-3">
                {p.utilizationPct == null ? (
                  <NotInstrumented label={COPY.modelOps.capacityPoolMetricAbsent} />
                ) : (
                  <span className="tabular-nums">{p.utilizationPct}%</span>
                )}
              </td>
              <td className="py-2 pr-3">
                {p.gpuMemoryUsedPct == null ? (
                  <NotInstrumented label={COPY.modelOps.capacityPoolMetricAbsent} />
                ) : (
                  <span className="tabular-nums">{p.gpuMemoryUsedPct}%</span>
                )}
              </td>
              <td className="py-2">
                {p.costMonthToDateUsd == null ? (
                  <NotInstrumented label={COPY.modelOps.capacityPoolMetricAbsent} />
                ) : (
                  <span className="tabular-nums">${p.costMonthToDateUsd.toLocaleString("en-US")}</span>
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/* ------------------------------ Plane card ------------------------------ */

function PlaneCard({
  plane,
  snapshot,
}: {
  plane: string;
  snapshot: ModelOpsCapacitySnapshot | null;
}) {
  return (
    <article
      data-capacity-plane={plane}
      className="rounded-[20px] border border-plane-200 bg-white p-5 shadow-sm"
    >
      <header className="flex flex-wrap items-center gap-2">
        <h2 className="font-heading text-[16px] font-semibold capitalize text-ink">{plane} plane</h2>
        {snapshot?.capturedAt ? (
          <span className="text-[11px] font-semibold tabular-nums text-slate-400">
            captured {utcTime(snapshot.capturedAt)} UTC
          </span>
        ) : null}
        <span className="ml-auto flex flex-wrap gap-1.5">
          {snapshot == null ? null : snapshot.warnings.length === 0 ? (
            <span className="text-[10.5px] font-bold text-slate-400" title={COPY.modelOps.capacityWarnWhileGreen}>
              {COPY.modelOps.capacityNoWarnings}
            </span>
          ) : (
            snapshot.warnings.map((w) => <CapacityWarningChip key={w} warning={w} />)
          )}
        </span>
      </header>

      {snapshot == null ? (
        <p className="mt-3 text-[12.5px] font-semibold text-slate-400">
          {COPY.modelOps.capacityPlaneNotServed(plane)}
        </p>
      ) : (
        <>
          <div className="mt-3">
            <PoolTable pools={snapshot.pools} />
          </div>

          {snapshot.inference != null ? (
            <div className="mt-4 grid gap-x-8 border-t border-plane-100 pt-3 sm:grid-cols-2">
              <div>
                <MetricRow label="Replicas"><Metric v={snapshot.inference.replicas} /></MetricRow>
                <MetricRow label="KV-cache utilization">
                  {snapshot.inference.kvCacheUtilizationPct == null ? (
                    <NotInstrumented label={COPY.modelOps.capacityPoolMetricAbsent} />
                  ) : (
                    <span className="tabular-nums">{snapshot.inference.kvCacheUtilizationPct}%</span>
                  )}
                </MetricRow>
                <MetricRow label="Queue depth p95"><Metric v={snapshot.inference.queueDepthP95} /></MetricRow>
                <MetricRow label="Time to first token">
                  <Metric v={snapshot.inference.timeToFirstTokenMs} unit="ms" />
                </MetricRow>
                <MetricRow label="Inter-token latency">
                  <Metric v={snapshot.inference.interTokenLatencyMs} unit="ms" />
                </MetricRow>
              </div>
              <div>
                <MetricRow label="Tokens / second"><Metric v={snapshot.inference.tokensPerSecond} /></MetricRow>
                <MetricRow label="Concurrent requests"><Metric v={snapshot.inference.concurrentRequests} /></MetricRow>
                <MetricRow label="Fallback rate">
                  {snapshot.inference.fallbackRatePct == null ? (
                    <NotInstrumented label={COPY.modelOps.capacityPoolMetricAbsent} />
                  ) : (
                    <span className="tabular-nums">{snapshot.inference.fallbackRatePct}%</span>
                  )}
                </MetricRow>
                {/* Cost per 1,000 tokens — SIDE BY SIDE, never blended. */}
                <div
                  data-cost-side-by-side="true"
                  className="mt-2 rounded-2xl border border-plane-100 bg-plane-50/60 px-3 py-2"
                >
                  <div className="text-[10.5px] font-extrabold uppercase tracking-[0.06em] text-slate-400">
                    Cost per 1,000 tokens · {COPY.modelOps.capacityCostSideBySide}
                  </div>
                  <div className="mt-1.5 grid grid-cols-2 gap-3">
                    <div>
                      <div className="text-[11px] font-bold text-slate-500">Self-hosted</div>
                      <div className="text-[14px] font-extrabold tabular-nums text-ink">
                        {snapshot.inference.costPer1kTokensSelfHostedUsd == null ? (
                          <NotInstrumented label={COPY.modelOps.capacityPoolMetricAbsent} />
                        ) : (
                          `$${snapshot.inference.costPer1kTokensSelfHostedUsd}`
                        )}
                      </div>
                    </div>
                    <div>
                      <div className="text-[11px] font-bold text-slate-500">Hosted</div>
                      <div className="text-[14px] font-extrabold tabular-nums text-ink">
                        {snapshot.inference.costPer1kTokensHostedUsd == null ? (
                          <NotInstrumented label={COPY.modelOps.capacityPoolMetricAbsent} />
                        ) : (
                          `$${snapshot.inference.costPer1kTokensHostedUsd}`
                        )}
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          ) : null}
        </>
      )}
    </article>
  );
}

/* ------------------------------- Console -------------------------------- */

export function CapacityClient({
  read,
}: {
  read: OverviewSourceResult<ModelOpsCapacitySnapshot[]>;
}) {
  const router = useRouter();

  if (read.data == null) {
    return (
      <div className="rounded-[20px] border border-plane-200 bg-white px-5 py-10 text-center shadow-sm">
        <div className="text-[13.5px] font-semibold text-freshness-unavailable">
          {COPY.modelOps.unavailableTitle}
          {read.reasonCode ? (
            <MonoCode className="ml-1.5 text-red-600">{read.reasonCode.toUpperCase()}</MonoCode>
          ) : null}
          . {COPY.modelOps.unavailableBody}
        </div>
        <p className="mx-auto mt-1.5 max-w-[560px] text-[12px] font-semibold text-slate-500">
          {COPY.modelOps.notServedCapacity}
        </p>
        <div className="mt-3 flex justify-center">
          <UnavailableValue onRetry={() => router.refresh()} />
        </div>
      </div>
    );
  }

  const frame = capacityPlaneFrame(read.data);
  const allWarnings = read.data.flatMap((s) => s.warnings.map((w) => ({ plane: s.plane, warning: w })));

  return (
    <div>
      {/* Conservative warning banner list — renders even while SLOs are green. */}
      {allWarnings.length > 0 ? (
        <div className="mb-4 space-y-2" data-capacity-warnings="true">
          {allWarnings.map(({ plane, warning }) => (
            <div
              key={`${plane}:${warning}`}
              className={`flex flex-wrap items-center gap-2 rounded-2xl border px-3.5 py-2 ${
                capacityWarningMeta(warning).tone === "danger"
                  ? "border-red-200 bg-red-50"
                  : "border-amber-200 bg-amber-50"
              }`}
            >
              <CapacityWarningChip warning={warning} />
              <span className="text-[12px] font-bold text-slate-600">
                {plane} plane · {COPY.modelOps.capacityWarnWhileGreen}
              </span>
            </div>
          ))}
        </div>
      ) : null}

      {/* Three planes, SEPARATE — one card each, in fixed order. */}
      <div className="space-y-4">
        {frame.map(({ plane, snapshot }) => (
          <PlaneCard key={plane} plane={plane} snapshot={snapshot} />
        ))}
      </div>

      {/* Cost by tutor / by tenant — not served by any backend yet. */}
      <div className="mt-4 grid gap-4 lg:grid-cols-2">
        <section className="rounded-[20px] border border-plane-200 bg-white p-5 shadow-sm">
          <h2 className="text-[10.5px] font-extrabold uppercase tracking-[0.08em] text-slate-400">
            Inference cost by tutor
          </h2>
          <div className="mt-2 flex items-center gap-2">
            <NotInstrumented label={COPY.modelOps.costByTutorNotServed} />
            <span className="text-[12px] font-semibold text-slate-500">
              {COPY.modelOps.costByTutorNotServed}
            </span>
          </div>
        </section>
        <section className="rounded-[20px] border border-plane-200 bg-white p-5 shadow-sm">
          <h2 className="text-[10.5px] font-extrabold uppercase tracking-[0.08em] text-slate-400">
            Inference cost by tenant
          </h2>
          <div className="mt-2 flex items-center gap-2">
            <NotInstrumented label={COPY.modelOps.costByTenantNotServed} />
            <span className="text-[12px] font-semibold text-slate-500">
              {COPY.modelOps.costByTenantNotServed}
            </span>
          </div>
          <p className="mt-1.5 text-[11px] font-semibold text-slate-400">
            {COPY.modelOps.costByTenantAggregateOnly}
          </p>
        </section>
      </div>

      <div className="mt-4 rounded-[20px] border border-plane-200 bg-white px-5 py-2.5 shadow-sm">
        <SourceLine source={read.source} updated={`read ${utcTime(read.readAt)} UTC`} />
      </div>
    </div>
  );
}
