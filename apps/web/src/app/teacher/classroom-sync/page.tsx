"use client";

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

  if (targets.status === "loading") return <Loading label={t("title")} />;
  if (targets.status === "error") {
    return (
      <div>
        <h1 className="font-heading text-[28px] font-bold text-ink">{t("title")}</h1>
        <div className="mt-6 max-w-xl">
          <ErrorState onRetry={targets.reload} />
        </div>
      </div>
    );
  }

  if (classrooms.length === 0) {
    return (
      <div className="mx-auto max-w-xl py-8">
        <EmptyState title={t("noClassesTitle")} body={t("noClassesBody")} />
        {/* No classes is exactly the direct operating mode's audience —
            weekly learning needs no class or LMS at all (D07). */}
        <p className="mt-4 text-center">
          <Link href="/teacher/weekly" className="text-[13px] font-bold text-sky-800 hover:underline">
            {tw("title")} →
          </Link>
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {classrooms.length > 1 && (
        <nav aria-label={t("classPicker")} className="flex flex-wrap gap-2">
          {classrooms.map((c) => (
            <button
              key={c.id}
              type="button"
              aria-pressed={effectiveClassId === c.id}
              onClick={() => setClassId(c.id)}
              className={cn(
                "min-h-[44px] rounded-pill border px-4 text-[13px] font-bold",
                effectiveClassId === c.id
                  ? "border-sky-400 bg-sky-50 text-sky-900"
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
          <p className="text-[12px] leading-5 text-muted-faint">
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
    </div>
  );
}

export default function TeacherClassSyncPage() {
  return (
    <Suspense fallback={null}>
      <TeacherClassSyncPageInner />
    </Suspense>
  );
}
