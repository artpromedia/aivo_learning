import { requireConsole, mayManage } from "@/lib/auth/console";
import { PageHeader } from "@/components/primitives";
import { ReadOnlyPill, StatStrip } from "@/components/ui/StatStrip";
import { ConsoleFooter } from "@/components/intel/IntelChrome";
import { IncidentsClient } from "@/components/model-ops/IncidentsClient";
import { getModelOpsIncidents } from "@/lib/platform-api/model-ops";
import { COPY } from "@/copy";

/**
 * Incidents (spec 12, screen 15). Model, GPU, safety and integrity incidents
 * with operator actions (each with its receipt ref), kill-switch state and
 * rollback lineage; rows open the 600px record drawer, full records own
 * /incidents/[incidentId]. The model-ops incident feed DOES NOT EXIST yet —
 * this console reports that honestly (Unavailable + reason + Retry) instead
 * of rendering an empty-but-plausible "all clear".
 */
export default async function ModelOpsIncidentsPage() {
  const view = await requireConsole("model-ops-incidents");
  const canManage = mayManage(view, "model-ops-incidents");
  const read = await getModelOpsIncidents();
  const rows = read.data ?? [];

  return (
    <>
      <PageHeader
        title="Incidents"
        subtitle="Model, GPU, safety and integrity incidents with operator actions, kill-switch state and rollback lineage. Learner-facing continuity is preserved by fallbacks; the incident record says exactly what degraded."
        actions={canManage ? undefined : <ReadOnlyPill />}
      />
      <StatStrip
        items={[
          {
            label: "Open incidents",
            value: read.data == null ? null : String(rows.filter((i) => i.state === "open").length),
            tone: rows.some((i) => i.state === "open") ? "danger" : "ok",
          },
          {
            label: "Mitigated",
            value: read.data == null ? null : String(rows.filter((i) => i.state === "mitigated").length),
            tone: "warn",
          },
          {
            label: "Resolved",
            value: read.data == null ? null : String(rows.filter((i) => i.state === "resolved").length),
            tone: "ok",
          },
          {
            label: "Kill switch engaged",
            value: read.data == null ? null : String(rows.filter((i) => i.killSwitchEngaged).length),
            tone: rows.some((i) => i.killSwitchEngaged) ? "danger" : "ok",
          },
        ]}
        provenance={{ state: read.state, source: read.source, readAt: read.readAt }}
      />

      <IncidentsClient read={read} />

      {read.data == null ? (
        <p className="mt-3 text-[12px] font-semibold text-slate-500">
          {COPY.modelOps.notServedIncidents}
        </p>
      ) : null}

      <div className="mt-4 rounded-[20px] border border-plane-200 bg-white shadow-sm">
        <ConsoleFooter>
          <span>Open / mitigate / resolve: Security Reviewer, Release Approver, Platform Super Admin.</span>
          <span>{COPY.modelOps.incidentPirRule}</span>
        </ConsoleFooter>
      </div>
    </>
  );
}
