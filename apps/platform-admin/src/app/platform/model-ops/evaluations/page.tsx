import { requireConsole, mayManage } from "@/lib/auth/console";
import { PageHeader } from "@/components/primitives";
import { ReadOnlyPill, StatStrip } from "@/components/ui/StatStrip";
import { ConsoleFooter } from "@/components/intel/IntelChrome";
import { ModelOpsReadPanel } from "@/components/model-ops/ModelOpsBits";
import { ScorecardTable } from "@/components/model-ops/ScorecardDetail";
import { getModelOpsScorecards, isTrafficBlockingVerdict } from "@/lib/platform-api/model-ops";

/**
 * Evaluations & Scorecards (screen 08; absorbs the intel Evaluations
 * console). Every category reports pass · fail · not run · insufficient
 * evidence · blocked · warning. Not-run is a blocker for traffic stages.
 * No weighted average hides a hard safety failure. Rows link to the
 * scorecard detail route (category grid, certification matrices, per-tutor
 * verdicts, IEP Agent section).
 */
export default async function ModelOpsEvaluationsPage() {
  const view = await requireConsole("model-ops-evals");
  const canManage = mayManage(view, "model-ops-evals");
  const read = await getModelOpsScorecards();
  const rows = read.data ?? [];

  return (
    <>
      <PageHeader
        title="Evaluations & scorecards"
        subtitle="Every category reports pass · fail · not run · insufficient evidence · blocked · warning. Not-run is a blocker for traffic stages. No weighted average hides a hard safety failure."
        actions={canManage ? undefined : <ReadOnlyPill />}
      />
      <StatStrip
        items={[
          { label: "Scorecards", value: read.data == null ? null : String(rows.length) },
          {
            label: "Qualified",
            value: read.data == null ? null : String(rows.filter((s) => s.state === "qualified").length),
            tone: "ok",
          },
          {
            label: "With blocking verdicts",
            value:
              read.data == null
                ? null
                : String(rows.filter((s) => s.categories.some((c) => isTrafficBlockingVerdict(c.verdict))).length),
            tone: "danger",
            foot: read.data == null ? undefined : "not-run and insufficient evidence block traffic",
          },
          {
            label: "Evaluation failed",
            value: read.data == null ? null : String(rows.filter((s) => s.state === "evaluation_failed").length),
            tone: "danger",
          },
        ]}
        provenance={{ state: read.state, source: read.source, readAt: read.readAt }}
      />

      <ModelOpsReadPanel
        read={read}
        emptyText="No scorecards recorded. A scorecard pins its artifact digest, suite, corpus and runtime before any category verdict exists."
      >
        {(scorecards) => <ScorecardTable scorecards={scorecards} />}
      </ModelOpsReadPanel>

      <div className="mt-4 rounded-[20px] border border-plane-200 bg-white shadow-sm">
        <ConsoleFooter>
          <span>Sign-off: Responsible AI Reviewer · evaluation requests: ML Platform, Responsible AI — reason recorded on the run.</span>
          <span>Warnings carry remediation owners and never average away.</span>
        </ConsoleFooter>
      </div>
    </>
  );
}
