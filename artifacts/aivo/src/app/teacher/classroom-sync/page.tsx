"use client";

import { TeacherSurface } from "@/components/teacher/ui/TeacherSurface";
import { TeacherPageHeader, TeacherStateFrame } from "@/components/teacher/ui/TeacherPage";
import * as React from "react";
import { Suspense } from "react";
import { useSearchParams } from "next/navigation";
import { useTranslations } from "next-intl";
import Link from "next/link";
import { isClassroomSyncDisabled } from "@/lib/api/classroom-sync";
import { getClassSyncOverview } from "@/lib/api/class-sync";
import { listAssignableCurriculumTargets } from "@/lib/api";
import { useResult } from "@/lib/api/useResult";
import { cn } from "@/lib/cn";
import { ErrorState } from "@/components/states/ErrorState";
import { Loading } from "@/components/states/Loading";
import { EmptyState } from "@/components/states/EmptyState";
import { ClassSyncOverview } from "@/components/teacher/classroom-sync/ClassSyncOverview";
import { EffectiveLessonPreview } from "@/components/teacher/classroom-sync/EffectiveLessonPreview";

/**
 * ★Teacher Class Sync (D03, 2026-09-17 handoff — replaces the T1–T9
 * split-pane approval inbox as the PRIMARY journey).
 *
 * There is no approval queue: once a syllabus is linked, Aivo aligns
 * classwork automatically and the teacher steps in only for genuinely
 * ambiguous items (the corrections screen). This page is the overview —
 * current planned focus, upcoming classwork with match chips, sync health,
 * and the per-learner effective-lesson preview that uses the SAME resolved
 * target as delivery (R07). The alignment review mutations remain
 * class-scope-authorized server-side (R04); hidden buttons were never the
 * authorization.
 */
function TeacherClassSyncPageInner() {
  const t = useTranslations("teacher.classSync");
  const tw = useTranslations("teacher.weekly");
  const params = useSearchParams();
  const targets = useResult(() => listAssignableCurriculumTargets(), []);
  const [classId, setClassId] = React.useState<string | null>(params.get("classId"));

  const classrooms = targets.status === "success" ? (targets.data?.classrooms ?? []) : [];
  const effectiveClassId = classId ?? classrooms[0]?.id ?? null;
  const overview = useResult(
    () =>
      effectiveClassId
        ? getClassSyncOverview(effectiveClassId)
        : Promise.resolve({ status: "success" as const, data: null }),
    [effectiveClassId],
  );

  if (targets.status === "loading") return <TeacherSurface><TeacherPageHeader title={t("title")} /><TeacherStateFrame><Loading label={t("title")} /></TeacherStateFrame></TeacherSurface>;
  if (targets.status === "error") {
    return (
      <TeacherSurface>
        <TeacherPageHeader title={t("title")} />
        <div className="mt-6 max-w-xl">
          <ErrorState onRetry={targets.reload} />
        </div>
      </TeacherSurface>
    );
  }

  if (classrooms.length === 0) {
    return (
      <TeacherSurface className="max-w-3xl space-y-5 py-6">
        <TeacherPageHeader title={t("title")} />
        <EmptyState title={t("noClassesTitle")} body={t("noClassesBody")} />
        {/* No classes is exactly the direct operating mode's audience —
            weekly learning needs no class or LMS at all (D07). */}
        <p className="mt-4 text-center">
          <Link href="/teacher/weekly" className="text-sm font-bold text-ink underline underline-offset-2 hover:underline">
            {tw("title")} →
          </Link>
        </p>
      </TeacherSurface>
    );
  }

  return (
    <TeacherSurface className="space-y-5">
      {classrooms.length > 1 && (
        <nav aria-label={t("classPicker")} className="flex flex-wrap gap-2">
          {classrooms.map((c) => (
            <button
              key={c.id}
              type="button"
              aria-pressed={effectiveClassId === c.id}
              onClick={() => setClassId(c.id)}
              className={cn(
                "min-h-[44px] rounded-sm border px-4 text-sm font-bold focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-action",
                effectiveClassId === c.id
                  ? "border-action bg-action text-action-fg"
                  : "border-default bg-card text-ink hover:bg-slate-50",
              )}
            >
              {c.name}
            </button>
          ))}
        </nav>
      )}

      {overview.status === "loading" && <Loading label={t("title")} />}
      {overview.status === "error" &&
        (isClassroomSyncDisabled(overview) ? (
          <div className="mx-auto max-w-xl py-8">
            <EmptyState title={t("disabledTitle")} body={t("disabledBody")} />
          </div>
        ) : (
          <div className="max-w-xl">
            <ErrorState onRetry={overview.reload} />
          </div>
        ))}
      {overview.status === "success" && overview.data && (
        <>
          <ClassSyncOverview overview={overview.data} />
          <EffectiveLessonPreview
            classId={overview.data.classroom.id}
            subject={overview.data.syllabus?.subject ?? overview.data.classroom.subject ?? "math"}
            learners={targets.data?.learners ?? []}
          />
          <p className="text-xs leading-5 text-muted-faint">
            {t("noApprovalsBody")}{" "}
            <Link href="/teacher/classroom-sync/corrections" className="font-bold text-sky-800 hover:underline">
              {t("corrections.title")}
            </Link>
            {" · "}
            <Link href="/teacher/weekly" className="font-bold text-sky-800 hover:underline">
              {tw("title")}
            </Link>
          </p>
        </>
      )}
    </TeacherSurface>
  );
}

export default function TeacherClassSyncPage() {
  return (
    <Suspense fallback={null}>
      <TeacherClassSyncPageInner />
    </Suspense>
  );
}
