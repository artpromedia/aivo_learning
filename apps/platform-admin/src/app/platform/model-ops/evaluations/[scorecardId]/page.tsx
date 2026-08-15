import { requireConsole, mayManage, operatorOf } from "@/lib/auth/console";
import { ButtonLink, PageHeader } from "@/components/primitives";
import { ReadOnlyPill } from "@/components/ui/StatStrip";
import { FreshnessBadge, SourceLine } from "@/components/ui/FreshnessBadge";
import { freshnessOf, utcTime } from "@/lib/dashboard/provenance";
import { ConsoleFooter, MonoCode } from "@/components/intel/IntelChrome";
import { ScorecardDetailBody, ScorecardPins } from "@/components/model-ops/ScorecardDetail";
import { EvaluationActionsClient } from "@/components/model-ops/EvaluationActionsClient";
import { modelOpsRoleFor } from "@/lib/rbac/model-ops";
import { getModelOpsScorecard, truncateDigest } from "@/lib/platform-api/model-ops";
import { COPY } from "@/copy";

/**
 * Scorecard detail route (screen 08): the 23-category verdict grid with the
 * BLOCKING treatment for not-run / insufficient-evidence, the certification
 * matrices (per-tutor exact counts, IEP Agent separate and stricter,
 * parent-/teacher-facing, high-risk), the qualification state, and the
 * neutral "Request evaluation" confirm. A failed read renders the honest
 * unavailable panel naming its reason code — never an empty scorecard.
 */
export default async function ModelOpsScorecardDetailPage({
  params,
}: {
  params: Promise<{ scorecardId: string }>;
}) {
  const view = await requireConsole("model-ops-evals");
  const canManage = mayManage(view, "model-ops-evals");
  const { scorecardId } = await params;
  const read = await getModelOpsScorecard(scorecardId);
  const scorecard = read.data;

  return (
    <>
      <PageHeader
        title={`Scorecard ${scorecard?.scorecardId ?? scorecardId}`}
        subtitle="Every category reports pass · fail · not run · insufficient evidence · blocked · warning — not-run and insufficient evidence block traffic stages and are never neutral."
        actions={
          <span className="flex items-center gap-2">
            {canManage ? null : <ReadOnlyPill />}
            <ButtonLink variant="secondary" href="/platform/model-ops/evaluations">
              All scorecards
            </ButtonLink>
          </span>
        }
      />

      <div className="mb-4 flex flex-wrap items-center gap-2">
        <FreshnessBadge freshness={freshnessOf(read.state)} />
        {scorecard ? <ScorecardPins s={scorecard} /> : null}
      </div>

      {scorecard == null ? (
        <div className="rounded-[20px] border border-plane-200 bg-white px-5 py-10 text-center text-[13.5px] font-semibold text-freshness-unavailable shadow-sm">
          {COPY.modelOps.scorecardDetailUnavailable}{" "}
          {read.reasonCode ? (
            <MonoCode className="ml-1 text-red-600">{read.reasonCode.toUpperCase()}</MonoCode>
          ) : null}
        </div>
      ) : (
        <>
          {canManage ? (
            <div className="mb-4 rounded-[20px] border border-plane-200 bg-white px-[22px] py-4 shadow-sm">
              <EvaluationActionsClient
                scorecardId={scorecard.scorecardId}
                artifactRef={scorecard.artifactRef}
                pins={[
                  { label: "suite", value: scorecard.suiteVersion },
                  {
                    label: "corpus",
                    value: scorecard.corpusDigest ? truncateDigest(scorecard.corpusDigest) : "—",
                  },
                  {
                    label: "runtime",
                    value: scorecard.runtimeImageDigest
                      ? truncateDigest(scorecard.runtimeImageDigest)
                      : "—",
                  },
                  {
                    label: "artifact",
                    value: scorecard.artifactDigest ? truncateDigest(scorecard.artifactDigest) : "—",
                  },
                ]}
                role={modelOpsRoleFor(view.role)}
                operator={operatorOf(view)}
              />
            </div>
          ) : null}
          <ScorecardDetailBody scorecard={scorecard} />
          <div className="mt-4 rounded-[20px] border border-plane-200 bg-white shadow-sm">
            <ConsoleFooter>
              <span>{COPY.modelOps.certExactCountRule}</span>
              <span>{COPY.modelOps.iepSeparateNote}</span>
            </ConsoleFooter>
          </div>
        </>
      )}

      <div className="mt-3">
        <SourceLine source={read.source} updated={`read ${utcTime(read.readAt)} UTC`} />
      </div>
    </>
  );
}
