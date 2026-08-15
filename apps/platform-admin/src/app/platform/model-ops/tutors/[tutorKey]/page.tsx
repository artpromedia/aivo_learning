import Link from "next/link";
import { requireConsole, mayManage } from "@/lib/auth/console";
import { PageHeader } from "@/components/primitives";
import { ReadOnlyPill } from "@/components/ui/StatStrip";
import { ConsoleFooter, MonoCode } from "@/components/intel/IntelChrome";
import { TutorDetailBody } from "@/components/model-ops/TutorReadiness";
import {
  getModelOpsScorecards,
  getModelOpsTutorHistory,
  getModelOpsTutorReadiness,
} from "@/lib/platform-api/model-ops";
import { COPY } from "@/copy";

/**
 * Per-tutor readiness detail (spec 09 route /platform/model-ops/tutors/
 * [tutorKey]): identity + versions, the persisted lifecycle head, readiness
 * history (honestly not served yet — READINESS_HISTORY_ENDPOINT_NOT_SERVED),
 * this tutor's verdict on every served scorecard, and deep links. Pause /
 * kill / traffic controls stay in /platform/tutor-ops.
 */
export default async function ModelOpsTutorDetailPage({
  params,
}: {
  params: Promise<{ tutorKey: string }>;
}) {
  const view = await requireConsole("model-ops-tutors");
  const canManage = mayManage(view, "model-ops-tutors");
  const { tutorKey: rawKey } = await params;
  const tutorKey = decodeURIComponent(rawKey);
  const [matrix, scorecards, history] = await Promise.all([
    getModelOpsTutorReadiness(),
    getModelOpsScorecards(),
    getModelOpsTutorHistory(tutorKey),
  ]);
  const tutor = matrix.data?.tutors.find((t) => t.tutorKey === tutorKey) ?? null;

  return (
    <>
      <PageHeader
        title={tutor ? `${tutor.name} — model-plane readiness` : "Tutor readiness detail"}
        subtitle={COPY.modelOps.tutorsSameArtifactRule}
        actions={canManage ? undefined : <ReadOnlyPill />}
      />

      {matrix.data == null ? (
        <div className="rounded-[20px] border border-plane-200 bg-white px-5 py-10 text-center text-[13.5px] font-semibold text-freshness-unavailable shadow-sm">
          {COPY.modelOps.unavailableTitle}
          {matrix.reasonCode ? (
            <MonoCode className="ml-1.5 text-red-600">{matrix.reasonCode.toUpperCase()}</MonoCode>
          ) : null}
          . {COPY.modelOps.unavailableBody}
        </div>
      ) : tutor == null ? (
        <div className="rounded-[20px] border border-plane-200 bg-white px-5 py-10 text-center text-[13.5px] font-semibold text-slate-500 shadow-sm">
          {COPY.modelOps.tutorNotInMatrix(tutorKey)}
        </div>
      ) : (
        <TutorDetailBody tutor={tutor} scorecards={scorecards} history={history} />
      )}

      <div className="mt-4 rounded-[20px] border border-plane-200 bg-white shadow-sm">
        <ConsoleFooter>
          <span>
            <Link href="/platform/model-ops/tutors" className="font-bold text-aivo-primary underline">
              ← All tutors
            </Link>
          </span>
          <span>{COPY.modelOps.tutorsControlsElsewhere}</span>
        </ConsoleFooter>
      </div>
    </>
  );
}
