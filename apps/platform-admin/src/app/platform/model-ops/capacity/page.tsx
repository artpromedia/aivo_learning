import { requireConsole, mayManage } from "@/lib/auth/console";
import { PageHeader } from "@/components/primitives";
import { ReadOnlyPill, StatStrip } from "@/components/ui/StatStrip";
import { ConsoleFooter, MonoCode } from "@/components/intel/IntelChrome";
import { CapacityClient } from "@/components/model-ops/CapacityClient";
import { getModelOpsCapacity, CAPACITY_WARNING_WORDS } from "@/lib/platform-api/model-ops";
import { COPY } from "@/copy";

/**
 * GPU Capacity & Cost (spec 11, screen 14). Training, evaluation and
 * inference capacity are SEPARATE planes — no single utilization number
 * exists on this console. Warning states are conservative (7-state
 * vocabulary, warn/danger) and render even while every SLO is green.
 *
 * The admin-svc telemetry backend DOES NOT EXIST yet — the read resolves to
 * the honest `unavailable` (CAPACITY_TELEMETRY_ENDPOINT_NOT_SERVED): every
 * figure renders Unavailable with a Retry, never zero and never an invented
 * pool table (the intel/policy pattern). The components are built and
 * tested against the typed ModelCapacitySnapshot wire shape so the console
 * lights up the day the endpoint ships.
 */
export default async function ModelOpsCapacityPage() {
  const view = await requireConsole("model-ops-capacity");
  const canManage = mayManage(view, "model-ops-capacity");
  const read = await getModelOpsCapacity();

  return (
    <>
      <PageHeader
        title="GPU capacity & cost"
        subtitle={`${COPY.modelOps.capacityPlanesRule} ${COPY.modelOps.capacityWarnWhileGreen}`}
        actions={canManage ? undefined : <ReadOnlyPill />}
      />
      <StatStrip
        items={[
          {
            label: "Training plane",
            value:
              read.data == null
                ? null
                : String(read.data.filter((s) => s.plane === "training").length),
            foot: "snapshots in this read",
          },
          {
            label: "Evaluation plane",
            value:
              read.data == null
                ? null
                : String(read.data.filter((s) => s.plane === "evaluation").length),
            foot: "snapshots in this read",
          },
          {
            label: "Inference plane",
            value:
              read.data == null
                ? null
                : String(read.data.filter((s) => s.plane === "inference").length),
            foot: "snapshots in this read",
          },
          {
            // Budget/spend is not part of the snapshot wire shape — an
            // absence, not zero spend, even once telemetry ships.
            label: "MTD spend",
            value: null,
            foot: COPY.modelOps.capacityBudgetNotServed,
          },
        ]}
        provenance={{ state: read.state, source: read.source, readAt: read.readAt }}
      />

      <CapacityClient read={read} />

      <section className="mt-4 rounded-[20px] border border-plane-200 bg-white p-5 shadow-sm">
        <h2 className="text-[12.5px] font-extrabold uppercase tracking-[0.06em] text-slate-500">
          Conservative warning vocabulary — the contract, not live data
        </h2>
        <p className="mt-1.5 text-[12.5px] font-semibold text-slate-500">
          {COPY.modelOps.capacityWarnWhileGreen}
        </p>
        <div className="mt-2 flex flex-wrap gap-1.5">
          {CAPACITY_WARNING_WORDS.map((w) => (
            <MonoCode key={w} className="rounded-md bg-plane-100 px-1.5 py-0.5">
              {w}
            </MonoCode>
          ))}
        </div>
      </section>

      <div className="mt-4 rounded-[20px] border border-plane-200 bg-white shadow-sm">
        <ConsoleFooter>
          <span>Cost guardrails: FinOps Reviewer + Platform Super Admin · reservations: ML Platform.</span>
          <span>
            {COPY.modelOps.capacityEstimatesRule} {COPY.modelOps.costByTenantAggregateOnly}
          </span>
        </ConsoleFooter>
      </div>
    </>
  );
}
