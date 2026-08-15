import { requireConsole, mayManage, operatorOf } from "@/lib/auth/console";
import { PageHeader } from "@/components/primitives";
import { ReadOnlyPill, StatStrip } from "@/components/ui/StatStrip";
import { ConsoleFooter } from "@/components/intel/IntelChrome";
import { DeploymentsClient } from "@/components/model-ops/DeploymentsClient";
import { modelOpsRoleFor } from "@/lib/rbac/model-ops";
import { getModelOpsDeploymentLadder } from "@/lib/platform-api/model-ops";
import { COPY } from "@/copy";

/**
 * Deployment Ladder (spec 08, screens 10/11; absorbs the intel Deployments
 * console). Registered → Shadow → Staging → Canary → Production — one column
 * per stage, an empty stage renders an EXPLICIT empty card. Promotion shows
 * unmet gates before it shows a button; every stage keeps a named rollback
 * target and a kill switch. Kill and roll back are reachable in ≤2 clicks
 * from this console root and are NEVER behind a promotion gate.
 *
 * RSC shell: gate + one server read (stat strip provenance + the island's
 * initial data). The island owns the 15-second metric poll, the guarded
 * stage actions and the 12-field promotion modal.
 */
export default async function ModelOpsDeploymentsPage() {
  const view = await requireConsole("model-ops-deployments");
  const canManage = mayManage(view, "model-ops-deployments");
  const read = await getModelOpsDeploymentLadder();
  const rows = read.data?.deployments ?? [];

  return (
    <>
      <PageHeader
        title="Deployment ladder"
        subtitle="Registered → Shadow → Staging → Canary → Production. Promotion shows unmet gates before it shows a button; every stage keeps a named rollback target and a kill switch."
        actions={canManage ? undefined : <ReadOnlyPill />}
      />
      <StatStrip
        items={[
          { label: "Deployments", value: read.data == null ? null : String(rows.length) },
          {
            label: "Production",
            value:
              read.data == null
                ? null
                : String(rows.filter((d) => d.stage === "production" && d.active).length),
            tone: "ok",
          },
          {
            label: "Canary",
            value:
              read.data == null
                ? null
                : String(rows.filter((d) => d.stage === "canary" && d.active).length),
            tone: "info",
          },
          {
            label: "Kill switch engaged",
            value: read.data == null ? null : String(rows.filter((d) => d.killSwitchEngaged).length),
            tone: rows.some((d) => d.killSwitchEngaged) ? "danger" : "ok",
          },
        ]}
        provenance={{ state: read.state, source: read.source, readAt: read.readAt }}
      />

      <DeploymentsClient
        initial={read}
        canManage={canManage}
        role={modelOpsRoleFor(view.role)}
        operator={operatorOf(view)}
      />

      <div className="mt-4 rounded-[20px] border border-plane-200 bg-white shadow-sm">
        <ConsoleFooter>
          <span>
            Promote / raise traffic / halt / pause: Release Approver + Platform Super Admin —
            step-up gated, second distinct approver, unmet gates listed first. Kill: ML Platform +
            Release Approver + Platform Super Admin.
          </span>
          <span>{COPY.modelOps.ladderKillRollbackRule} The server refuses regardless.</span>
        </ConsoleFooter>
      </div>
    </>
  );
}
