import { requireConsole, mayManage, operatorOf } from "@/lib/auth/console";
import { ButtonLink, PageHeader } from "@/components/primitives";
import { ReadOnlyPill } from "@/components/ui/StatStrip";
import { FreshnessBadge, SourceLine } from "@/components/ui/FreshnessBadge";
import { freshnessOf, utcTime } from "@/lib/dashboard/provenance";
import { ConsoleFooter, MonoCode } from "@/components/intel/IntelChrome";
import { ApprovalStateChip } from "@/components/model-ops/ModelOpsBits";
import { CandidateDetailBody } from "@/components/model-ops/CandidateDetail";
import { CandidateDecisionActions } from "@/components/model-ops/ModelOpsActions";
import { modelOpsRoleFor } from "@/lib/rbac/model-ops";
import { getModelOpsCandidate } from "@/lib/platform-api/model-ops";
import { COPY } from "@/copy";

/**
 * Foundation-candidate detail route (screen 02 drawer content as a full
 * page — deep-linkable). Same adapted document, same body component as the
 * drawer; a failed read renders the honest unavailable panel naming its
 * reason code, never an empty-but-plausible record.
 */
export default async function ModelOpsCandidateDetailPage({
  params,
}: {
  params: Promise<{ candidateId: string }>;
}) {
  const view = await requireConsole("model-ops-candidates");
  const canManage = mayManage(view, "model-ops-candidates");
  const { candidateId } = await params;
  const read = await getModelOpsCandidate(candidateId);
  const detail = read.data;

  return (
    <>
      <PageHeader
        title={detail?.displayName ?? candidateId}
        subtitle="Foundation candidate under governance review — identity, terms, security, compatibility and the insert-only human decision history."
        actions={
          <span className="flex items-center gap-2">
            {canManage ? null : <ReadOnlyPill />}
            <ButtonLink variant="secondary" href="/platform/model-ops/candidates">
              All candidates
            </ButtonLink>
          </span>
        }
      />

      <div className="mb-4 flex flex-wrap items-center gap-2">
        <MonoCode className="rounded-md bg-plane-100 px-1.5 py-0.5 text-[12px]">{candidateId}</MonoCode>
        {detail ? <ApprovalStateChip state={detail.approvalState} /> : null}
        <FreshnessBadge freshness={freshnessOf(read.state)} />
      </div>

      {detail == null ? (
        <div className="rounded-[20px] border border-plane-200 bg-white px-5 py-10 text-center text-[13.5px] font-semibold text-freshness-unavailable shadow-sm">
          {COPY.modelOps.candidateDetailUnavailable}{" "}
          {read.reasonCode ? (
            <MonoCode className="ml-1 text-red-600">{read.reasonCode.toUpperCase()}</MonoCode>
          ) : null}
        </div>
      ) : (
        <div className="rounded-[20px] border border-plane-200 bg-white shadow-sm">
          {canManage ? (
            <div className="border-b border-plane-100 px-[22px] py-4">
              <CandidateDecisionActions
                candidateId={candidateId}
                displayName={detail.displayName}
                role={modelOpsRoleFor(view.role)}
                operator={operatorOf(view)}
              />
            </div>
          ) : null}
          <CandidateDetailBody detail={detail} />
          <ConsoleFooter>
            <span>
              Approve base / reject / revoke are guarded actions — reason + step-up + audit
              receipt.
            </span>
            <span>{COPY.modelOps.candidateNoDeploy}</span>
          </ConsoleFooter>
        </div>
      )}

      <div className="mt-3">
        <SourceLine source={read.source} updated={`read ${utcTime(read.readAt)} UTC`} />
      </div>
    </>
  );
}
