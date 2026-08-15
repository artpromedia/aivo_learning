import Link from "next/link";
import { requireConsole, mayManage, operatorOf } from "@/lib/auth/console";
import { PageHeader } from "@/components/primitives";
import { ReadOnlyPill } from "@/components/ui/StatStrip";
import { ConsoleFooter, MonoCode } from "@/components/intel/IntelChrome";
import { DeploymentDetailClient } from "@/components/model-ops/DeploymentsClient";
import { modelOpsRoleFor } from "@/lib/rbac/model-ops";
import {
  getModelOpsDeploymentLadder,
  getModelOpsPromotionGates,
} from "@/lib/platform-api/model-ops";
import { COPY } from "@/copy";

/**
 * Single-deployment detail (spec 08). The row comes from the SAME registry
 * read as the ladder; a deployment absent from a successful read is a
 * truthful "not in the registry", while a failed read renders unavailable —
 * unknown is never "not deployed". Gates are read server-side for the panel
 * AND re-fetched live when a promotion confirm opens.
 */
export default async function ModelOpsDeploymentDetailPage({
  params,
}: {
  params: Promise<{ deploymentId: string }>;
}) {
  const { deploymentId } = await params;
  const view = await requireConsole("model-ops-deployments");
  const canManage = mayManage(view, "model-ops-deployments");
  const [read, gates] = await Promise.all([
    getModelOpsDeploymentLadder(),
    getModelOpsPromotionGates(deploymentId),
  ]);
  const row = read.data?.deployments.find((d) => d.deploymentId === deploymentId) ?? null;

  return (
    <>
      <PageHeader
        title={row ? `${row.modelId}${row.modelVersion ? ` ${row.modelVersion}` : ""}` : "Deployment"}
        subtitle={`Deployment ${deploymentId} — registry row, live metrics on the 15-second poll, promotion gates and the guarded stage actions. Kill and roll back are never behind a promotion gate.`}
        actions={canManage ? undefined : <ReadOnlyPill />}
      />

      <p className="mb-3 text-[12px] font-semibold text-slate-400">
        <Link href="/platform/model-ops/deployments" className="text-aivo-primary-dark hover:underline">
          ← Deployment ladder
        </Link>
      </p>

      {read.data == null ? (
        <div className="rounded-[20px] border border-plane-200 bg-white px-5 py-10 text-center text-[13.5px] font-semibold text-freshness-unavailable shadow-sm">
          {COPY.modelOps.unavailableTitle}
          {read.reasonCode ? (
            <MonoCode className="ml-1.5 text-red-600">{read.reasonCode.toUpperCase()}</MonoCode>
          ) : null}
          . {COPY.modelOps.unavailableBody} The stage of{" "}
          <MonoCode>{deploymentId}</MonoCode> is unknown — not “not deployed”.
        </div>
      ) : row == null ? (
        <div className="rounded-[20px] border border-plane-200 bg-white px-5 py-10 text-center text-[13.5px] font-semibold text-slate-400 shadow-sm">
          <MonoCode>{deploymentId}</MonoCode> is not in the registry read — a truthful absence from
          the serving plane, not a failed read.
        </div>
      ) : (
        <DeploymentDetailClient
          row={row}
          gates={gates}
          canManage={canManage}
          role={modelOpsRoleFor(view.role)}
          operator={operatorOf(view)}
        />
      )}

      <div className="mt-4 rounded-[20px] border border-plane-200 bg-white shadow-sm">
        <ConsoleFooter>
          <span>
            Promote / raise traffic / halt / pause: Release Approver + Platform Super Admin. Kill:
            ML Platform + Release Approver + Platform Super Admin.
          </span>
          <span>{COPY.modelOps.ladderKillRollbackRule}</span>
        </ConsoleFooter>
      </div>
    </>
  );
}
