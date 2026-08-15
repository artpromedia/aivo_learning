import Link from "next/link";
import { requireConsole, mayManage } from "@/lib/auth/console";
import { PageHeader } from "@/components/primitives";
import { ReadOnlyPill, StatStrip } from "@/components/ui/StatStrip";
import { ConsoleFooter } from "@/components/intel/IntelChrome";
import { ModelOpsReadPanel } from "@/components/model-ops/ModelOpsBits";
import {
  IepAgentSection,
  TutorReadinessMatrix,
} from "@/components/model-ops/TutorReadiness";
import {
  getModelOpsCoverage,
  getModelOpsDeployments,
  getModelOpsRoutingPolicies,
  getModelOpsScorecards,
  getModelOpsTutorReadiness,
  educoreServingScorecard,
  tutorBlockEvidence,
  tutorDatasetCell,
  tutorReadyCount,
  tutorScorecardCell,
} from "@/lib/platform-api/model-ops";
import { COPY } from "@/copy";

/**
 * Tutor Readiness (spec 09, screen 12). The 14-row matrix rides the EXISTING
 * tutor-svc readiness feed (the tutor-ops adapter, lifted with model-plane
 * extras) and joins the coverage / scorecards / deployments / routing reads
 * per cell — each join is tri-state, and a failed sibling read renders
 * "unknown", never a pass. The aggregate claim is computed from EXACT
 * per-tutor states — 12 of 14 renders as "12 of 14", never "all ready".
 * Pause / kill switches live in Tutor operations (deep link per row, never
 * duplicated here). The IEP Agent renders as a SEPARATE section below the
 * matrix — never a 15th row.
 */
export default async function ModelOpsTutorsPage() {
  const view = await requireConsole("model-ops-tutors");
  const canManage = mayManage(view, "model-ops-tutors");
  const [matrix, coverage, scorecards, deployments, routing] = await Promise.all([
    getModelOpsTutorReadiness(),
    getModelOpsCoverage(),
    getModelOpsScorecards(),
    getModelOpsDeployments(),
    getModelOpsRoutingPolicies(),
  ]);
  const tutors = matrix.data?.tutors ?? [];
  const { ready, total } = tutorReadyCount(tutors);
  const servingScorecard = educoreServingScorecard(scorecards.data, deployments.data);
  const blockedCount = tutors.filter(
    (t) =>
      tutorBlockEvidence(
        t,
        tutorScorecardCell(servingScorecard, t.tutorKey),
        tutorDatasetCell(coverage.data, t.tutorKey),
      ).length > 0,
  ).length;

  return (
    <>
      <PageHeader
        title="Tutor readiness"
        subtitle={`${COPY.modelOps.tutorsSameArtifactRule} ${COPY.modelOps.tutorsExactRule} Pause / kill switches live in Tutor operations.`}
        actions={canManage ? undefined : <ReadOnlyPill />}
      />
      <StatStrip
        items={[
          { label: "Tutors", value: matrix.data == null ? null : String(tutors.length) },
          {
            label: "Production-ready",
            value: matrix.data == null ? null : COPY.modelOps.tutorsReady(ready, total),
            tone: matrix.data != null && ready === total ? "ok" : "warn",
            foot: matrix.data == null ? undefined : COPY.modelOps.tutorsNotAllSuffix,
          },
          {
            label: "Blocked rows",
            value: matrix.data == null ? null : String(blockedCount),
            tone: blockedCount > 0 ? "danger" : "ok",
            foot: matrix.data == null ? undefined : "each names its blocking evidence",
          },
          {
            label: "Kill switch engaged",
            value:
              matrix.data == null
                ? null
                : String(tutors.filter((t) => t.control.killSwitch).length),
            tone: tutors.some((t) => t.control.killSwitch) ? "danger" : "ok",
          },
        ]}
        provenance={{ state: matrix.state, source: matrix.source, readAt: matrix.readAt }}
      />

      <ModelOpsReadPanel
        read={{ data: matrix.data == null ? null : tutors, reasonCode: matrix.reasonCode }}
        emptyText="The readiness matrix returned no tutors — a truthful zero from tutor-svc."
      >
        {() => (
          <TutorReadinessMatrix
            reads={{ matrix, coverage, scorecards, deployments, routing }}
          />
        )}
      </ModelOpsReadPanel>

      {/* IEP Agent — separate, stricter; renders regardless of the matrix
          read (its own feeds report independently). Never a 15th row. */}
      <IepAgentSection scorecards={scorecards} deployments={deployments} />

      <div className="mt-4 rounded-[20px] border border-plane-200 bg-white shadow-sm">
        <ConsoleFooter>
          <span>
            {COPY.modelOps.tutorsControlsElsewhere}{" "}
            <Link href="/platform/tutor-ops" className="font-bold text-aivo-primary underline">
              Tutor operations console
            </Link>
          </span>
          <span>{COPY.modelOps.iepNeverFifteenthRow}</span>
        </ConsoleFooter>
      </div>
    </>
  );
}
