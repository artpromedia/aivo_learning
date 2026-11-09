import { requireConsole, mayManage } from "@/lib/auth/console";
import { PageHeader } from "@/components/primitives";
import { ReadOnlyPill } from "@/components/ui/StatStrip";
import {
  getTutorOpsIncidents,
  getTutorOpsReadiness,
  getTutorOpsTraces,
} from "@/lib/platform-api/tutor-ops";
import { TUTOR_OPS_KEYS, tutorOpsMeta } from "@/lib/platform-api/tutor-ops-shared";
import { TutorDetailClient } from "./TutorDetailClient";
import { getTranslations } from "next-intl/server";
import { ReadFailure } from "@/components/platform-admin-b/ReadFailure";

/**
 * Per-tutor operations detail: profile & policy, sanitised decision traces,
 * controls & audit. Outcome aggregates and the lifecycle audit history come
 * from tutor-svc reads (CrossServiceRead); a failed read renders its own
 * typed state, never an empty section.
 * Design: Tutor Agent Operations console (design program Phase 5, honest MVP).
 * Backend: tutor-svc agentOps.ts readiness row + per-tutor traces list.
 */
export default async function TutorOpsDetailPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const t = await getTranslations("platformB.tutorDetail");
  const view = await requireConsole("tutor-ops");
  const canManage = mayManage(view, "tutor-ops");

  if (!(TUTOR_OPS_KEYS as readonly string[]).includes(slug)) {
    return (
      <>
        <PageHeader title={t("title")} subtitle={t("subtitle")} />
        <div className="rounded-xl border border-plane-200 bg-white px-5 py-8 text-center text-sm font-semibold text-freshness-unavailable">
          {t("unknownTutor")}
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
        <PageHeader title={meta.name} subtitle={t("subtitle")} />
        <ReadFailure reason={`${t("subtitle")}${readiness.reasonCode ? ` (${readiness.reasonCode})` : ""}`} />
      </>
    );
  }

  return (
    <>
      <PageHeader
        title={meta.name}
        subtitle={t("subtitle")}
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
