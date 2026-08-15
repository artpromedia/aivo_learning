import Link from "next/link";
import { requireConsole, mayManage } from "@/lib/auth/console";
import { PageHeader } from "@/components/primitives";
import { ReadOnlyPill } from "@/components/ui/StatStrip";
import { FreshnessBadge, SourceLine, UnavailableValue } from "@/components/ui/FreshnessBadge";
import { freshnessOf, utcTime } from "@/lib/dashboard/provenance";
import { ConsoleFooter, MonoCode } from "@/components/intel/IntelChrome";
import { IncidentRecord } from "@/components/model-ops/IncidentRecord";
import { getModelOpsIncident } from "@/lib/platform-api/model-ops";
import { COPY } from "@/copy";

/**
 * Incident record page (spec 12, screen 15) — the full-width owner of one
 * incident: timeline (system vs operator, UTC), operator actions with
 * receipt refs, kill-switch state, rollback lineage, evidence, resolution
 * and the post-incident-review requirement. Until the incident feed exists
 * the read is honestly Unavailable — the record is unknown, not empty.
 */
export default async function ModelOpsIncidentDetailPage({
  params,
}: {
  params: Promise<{ incidentId: string }>;
}) {
  const view = await requireConsole("model-ops-incidents");
  const canManage = mayManage(view, "model-ops-incidents");
  const { incidentId } = await params;
  const read = await getModelOpsIncident(incidentId);

  return (
    <>
      <PageHeader
        title={`Incident ${incidentId}`}
        subtitle="Timeline, operator actions with receipt refs, kill-switch state, rollback lineage, evidence and resolution — the record says exactly what degraded; learner-facing continuity is preserved by fallbacks."
        actions={canManage ? undefined : <ReadOnlyPill />}
      />

      <div className="mb-3">
        <Link
          href="/platform/model-ops/incidents"
          className="text-[12.5px] font-bold text-aivo-primary hover:text-aivo-primary-dark"
        >
          ← All incidents
        </Link>
      </div>

      <div className="rounded-[20px] border border-plane-200 bg-white p-6 shadow-sm">
        <div className="mb-4 flex items-center justify-between gap-2 border-b border-plane-100 pb-3">
          <SourceLine source={read.source} updated={`read ${utcTime(read.readAt)} UTC`} />
          <FreshnessBadge freshness={freshnessOf(read.state)} />
        </div>

        {read.data == null ? (
          <div className="py-8 text-center">
            <div className="text-[13.5px] font-semibold text-freshness-unavailable">
              {COPY.modelOps.unavailableTitle}
              {read.reasonCode ? (
                <MonoCode className="ml-1.5 text-red-600">{read.reasonCode.toUpperCase()}</MonoCode>
              ) : null}
              . {COPY.modelOps.unavailableBody}
            </div>
            <div className="mt-3 flex justify-center">
              <UnavailableValue />
            </div>
            <p className="mx-auto mt-3 max-w-[560px] text-[12px] font-semibold text-slate-500">
              {COPY.modelOps.notServedIncidents}
            </p>
          </div>
        ) : (
          <IncidentRecord incident={read.data} />
        )}
      </div>

      <div className="mt-4 rounded-[20px] border border-plane-200 bg-white shadow-sm">
        <ConsoleFooter>
          <span>Open / mitigate / resolve: Security Reviewer, Release Approver, Platform Super Admin.</span>
          <span>{COPY.modelOps.incidentPirRule}</span>
        </ConsoleFooter>
      </div>
    </>
  );
}
