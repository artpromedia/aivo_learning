"use client";

import { TeacherSurface } from "@/components/teacher/ui/TeacherSurface";
import { TeacherPageHeader, TeacherStateFrame } from "@/components/teacher/ui/TeacherPage";
import * as React from "react";
import { Suspense } from "react";
import { useSearchParams } from "next/navigation";
import { useTranslations } from "next-intl";
import { getClassSyncOverview } from "@/lib/api/class-sync";
import { getCurriculumVersion, listAssignableCurriculumTargets } from "@/lib/api";
import { useResult } from "@/lib/api/useResult";
import { Loading } from "@/components/states/Loading";
import { ErrorState } from "@/components/states/ErrorState";
import { EmptyState } from "@/components/states/EmptyState";
import {
  OptionalMatchCorrection,
  type UnitChoice,
} from "@/components/teacher/classroom-sync/OptionalMatchCorrection";

/**
 * D03 — /teacher/classroom-sync/corrections: EXCEPTIONS ONLY. Ambiguous
 * matches are corrected by picking between readable unit labels of the
 * class's own linked syllabus (server-validated, R04/R11); everything else
 * stays synced on its own and never waits here.
 */
function CorrectionsPageInner() {
  const t = useTranslations("teacher.classSync.corrections");
  const params = useSearchParams();
  const requestedClassId = params.get("classId");

  const targets = useResult(() => listAssignableCurriculumTargets(), []);
  const classId =
    requestedClassId ??
    (targets.status === "success" ? (targets.data?.classrooms?.[0]?.id ?? null) : null);

  const overview = useResult(
    () =>
      classId
        ? getClassSyncOverview(classId)
        : Promise.resolve({ status: "success" as const, data: null }),
    [classId],
  );
  const versionId = overview.status === "success" ? (overview.data?.syllabus?.versionId ?? null) : null;
  const version = useResult(
    () =>
      versionId
        ? getCurriculumVersion(versionId)
        : Promise.resolve({ status: "success" as const, data: null }),
    [versionId],
  );

  if (targets.status === "loading" || overview.status === "loading") return <TeacherSurface><TeacherPageHeader title={t("title")} description={t("lead")} /><TeacherStateFrame><Loading label={t("title")} /></TeacherStateFrame></TeacherSurface>;
  if (overview.status === "error") return <TeacherSurface><TeacherPageHeader title={t("title")} description={t("lead")} /><TeacherStateFrame><ErrorState onRetry={overview.reload} /></TeacherStateFrame></TeacherSurface>;
  if (!overview.data) {
    return <TeacherSurface><TeacherPageHeader title={t("title")} description={t("lead")} /><EmptyState title={t("title")} body={t("empty")} variant="compact" /></TeacherSurface>;
  }

  const units: UnitChoice[] =
    version.status === "success" && version.data
      ? version.data.units.map((u) => ({
          id: u.id,
          title: u.title,
          hint: u.pacingStart ? `${u.pacingStart} – ${u.pacingEnd ?? ""}` : null,
        }))
      : [];

  return (
    <TeacherSurface className="max-w-4xl space-y-5">
      <TeacherPageHeader title={t("title")} description={t("lead")} />
      <OptionalMatchCorrection
        exceptions={overview.data.exceptions}
        units={units}
        versionId={versionId}
        onCorrected={() => overview.reload()}
      />
    </TeacherSurface>
  );
}

export default function CorrectionsPage() {
  return (
    <Suspense fallback={null}>
      <CorrectionsPageInner />
    </Suspense>
  );
}
