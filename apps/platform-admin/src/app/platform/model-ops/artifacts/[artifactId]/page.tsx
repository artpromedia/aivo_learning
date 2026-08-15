import { requireConsole, mayManage, operatorOf } from "@/lib/auth/console";
import { ButtonLink, PageHeader } from "@/components/primitives";
import { ReadOnlyPill } from "@/components/ui/StatStrip";
import { FreshnessBadge, SourceLine } from "@/components/ui/FreshnessBadge";
import { freshnessOf, utcTime } from "@/lib/dashboard/provenance";
import { ConsoleFooter, MonoCode } from "@/components/intel/IntelChrome";
import { ApprovalStateChip, DigestCode } from "@/components/model-ops/ModelOpsBits";
import { ArtifactDetailBody } from "@/components/model-ops/ArtifactRegistry";
import { ArtifactActionsClient } from "@/components/model-ops/ArtifactActionsClient";
import { modelOpsRoleFor } from "@/lib/rbac/model-ops";
import {
  artifactServingStage,
  getModelOpsArtifact,
  getModelOpsDeployments,
} from "@/lib/platform-api/model-ops";
import { COPY } from "@/copy";

/**
 * Artifact detail route (screen 09): the digest set, the registry record and
 * the LINEAGE panel — the 6-step chain (base → data → campaign → artifact →
 * scorecard → deployment) rendered twice per the accessibility spec
 * (aria-hidden visual chain + a real table). Retire / revoke are guarded
 * confirms; revoke arms with the typed phrase `REVOKE <ID>`.
 */
export default async function ModelOpsArtifactDetailPage({
  params,
}: {
  params: Promise<{ artifactId: string }>;
}) {
  const view = await requireConsole("model-ops-artifacts");
  const canManage = mayManage(view, "model-ops-artifacts");
  const { artifactId } = await params;
  const [read, deploymentsRead] = await Promise.all([
    getModelOpsArtifact(artifactId),
    getModelOpsDeployments(),
  ]);
  const artifact = read.data;
  const serving = artifact ? artifactServingStage(artifact, deploymentsRead.data) : null;
  const servingLine =
    serving == null || serving.kind === "unread"
      ? "unknown — serving read unavailable"
      : serving.kind === "not_deployed"
        ? "not deployed"
        : `${serving.deploymentId} · ${serving.stage}${serving.rolloutPercent == null ? "" : ` @ ${serving.rolloutPercent}%`}`;

  return (
    <>
      <PageHeader
        title={artifact ? `${artifact.familyMember} ${artifact.modelVersion}` : artifactId}
        subtitle="Registered AIVO EduCore artifact — its exact foundation lineage, every digest it is attributable by, and its serving stage."
        actions={
          <span className="flex items-center gap-2">
            {canManage ? null : <ReadOnlyPill />}
            <ButtonLink variant="secondary" href="/platform/model-ops/artifacts">
              All artifacts
            </ButtonLink>
          </span>
        }
      />

      <div className="mb-4 flex flex-wrap items-center gap-2">
        <MonoCode className="rounded-md bg-plane-100 px-1.5 py-0.5 text-[12px]">{artifactId}</MonoCode>
        {artifact ? <ApprovalStateChip state={artifact.retirementState} /> : null}
        {artifact ? <DigestCode digest={artifact.artifactDigest} /> : null}
        <FreshnessBadge freshness={freshnessOf(read.state)} />
      </div>

      {artifact == null || serving == null ? (
        <div className="rounded-[20px] border border-plane-200 bg-white px-5 py-10 text-center text-[13.5px] font-semibold text-freshness-unavailable shadow-sm">
          {COPY.modelOps.artifactDetailUnavailable}{" "}
          {read.reasonCode ? (
            <MonoCode className="ml-1 text-red-600">{read.reasonCode.toUpperCase()}</MonoCode>
          ) : null}
        </div>
      ) : (
        <>
          {canManage ? (
            <div className="mb-4 rounded-[20px] border border-plane-200 bg-white px-[22px] py-4 shadow-sm">
              <ArtifactActionsClient
                artifactId={artifact.artifactId}
                displayName={`${artifact.familyMember} ${artifact.modelVersion}`}
                artifactDigest={artifact.artifactDigest}
                campaignId={artifact.campaignId}
                servingLine={servingLine}
                role={modelOpsRoleFor(view.role)}
                operator={operatorOf(view)}
              />
            </div>
          ) : null}
          <ArtifactDetailBody artifact={artifact} serving={serving} />
          <div className="mt-4 rounded-[20px] border border-plane-200 bg-white shadow-sm">
            <ConsoleFooter>
              <span>Revoke and retire are guarded — campaign/deployment impact shown before the confirm.</span>
              <span>{COPY.modelOps.lineageFailClosed}</span>
            </ConsoleFooter>
          </div>
        </>
      )}

      <div className="mt-3 space-y-1">
        <SourceLine source={read.source} updated={`read ${utcTime(read.readAt)} UTC`} />
        <SourceLine
          source={deploymentsRead.source}
          updated={`read ${utcTime(deploymentsRead.readAt)} UTC${
            deploymentsRead.data == null
              ? ` · failed (${(deploymentsRead.reasonCode ?? "unavailable").toUpperCase()}) — ${COPY.modelOps.artifactStageUnread}`
              : ""
          }`}
        />
      </div>
    </>
  );
}
