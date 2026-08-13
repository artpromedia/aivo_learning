import { requireConsole, mayManage } from "@/lib/auth/console";
import { PageHeader } from "@/components/primitives";
import { ReadOnlyPill } from "@/components/ui/StatStrip";
import { MonoCode } from "@/components/intel/IntelChrome";
import {
  getTutorOpsIncidents,
  getTutorOpsReadiness,
  getTutorOpsTraces,
} from "@/lib/platform-api/tutor-ops";
import { TUTOR_OPS_KEYS, tutorOpsMeta } from "@/lib/platform-api/tutor-ops-shared";
import { TutorDetailClient } from "./TutorDetailClient";

/**
 * Per-tutor operations detail: profile & policy, sanitised decision traces,
 * controls & audit — plus HONEST empty sections for tabs the backend cannot
 * feed yet (outcome aggregates), which are named, never silently omitted.
 * Design: Tutor Agent Operations console (design program Phase 5, honest MVP).
 * Backend: tutor-svc agentOps.ts readiness row + per-tutor traces list.
 */
export default async function TutorOpsDetailPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const view = await requireConsole("tutor-ops");
  const canManage = mayManage(view, "tutor-ops");

  if (!(TUTOR_OPS_KEYS as readonly string[]).includes(slug)) {
    return (
      <>
        <PageHeader title="Tutor operations" subtitle="Unknown tutor" />
        <div className="rounded-2xl border border-plane-200 bg-white px-5 py-8 text-center text-[13.5px] font-semibold text-freshness-unavailable">
          &quot;{slug}&quot; is not one of the 14 canonical tutors — there is no ops surface for it.
        </div>
      </>
    );
  }

  const [readiness, traces, incidents] = await Promise.all([
    getTutorOpsReadiness(),
    getTutorOpsTraces(slug, 50),
    getTutorOpsIncidents(slug),
  ]);
  const row = readiness.data?.tutors.find((t) => t.tutorKey === slug) ?? null;
  const meta = tutorOpsMeta(slug);

  if (row == null) {
    return (
      <>
        <PageHeader title={`${meta.emoji} ${meta.name}`} subtitle="Tutor agent operations" />
        <div className="rounded-2xl border border-plane-200 bg-white px-5 py-8 text-center text-[13.5px] font-semibold text-freshness-unavailable">
          The readiness row for {meta.name} could not be read
          {readiness.reasonCode ? (
            <MonoCode className="ml-1.5 text-red-600">{readiness.reasonCode.toUpperCase()}</MonoCode>
          ) : null}
          . Nothing here is real data — control switches are NOT known to be off.
        </div>
      </>
    );
  }

  return (
    <>
      <PageHeader
        title={`${meta.emoji} ${meta.name}`}
        subtitle={`${meta.subject} tutor agent — profile, controls, and sanitised decision traces from tutor-svc.`}
        actions={canManage ? undefined : <ReadOnlyPill />}
      />
      <TutorDetailClient
        row={row}
        traces={traces.data}
        tracesState={traces.state}
        tracesReasonCode={traces.reasonCode ?? null}
        incidents={incidents.state === "empty" ? [] : incidents.data}
        incidentsState={incidents.state}
        readinessProvenance={{ source: readiness.source, readAt: readiness.readAt }}
        canManage={canManage}
        operatorName={view.name}
        operatorEmail={view.email}
      />
    </>
  );
}
