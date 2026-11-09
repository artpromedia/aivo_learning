"use client";

import * as React from "react";
import { useLocale, useTranslations } from "next-intl";
import * as api from "@/lib/api";
import type { SchoolClassroomRow } from "@/lib/api";
import type { Result } from "@/lib/contracts/types";
import { useResult } from "@/lib/api/useResult";
import { AdminPageHeader } from "@/components/admin/ui/AdminPageHeader";
import { AdminStatStrip } from "@/components/admin/ui/AdminStatStrip";
import { AdminDataGrid, type AdminGridColumn, type AdminGridState } from "@/components/admin/ui/AdminDataGrid";

const SOURCE = "school-classes";

/**
 * School classes — real, school-scoped GET /admin/schools/:id/classrooms
 * (admin-svc). The backend pins a SCHOOL_ADMIN to their own school. Counts in
 * the stat strip are derived only from a successful read of the full list;
 * a failed read blanks them (shared `sourceId` with the grid).
 */
export function SchoolClasses({ schoolId }: { schoolId: string | null }) {
  const t = useTranslations("admin.school.pages");
  const tcol = useTranslations("admin.cols");
  const ts = useTranslations("admin.schoolConsole");
  const locale = useLocale();
  const fmt = React.useMemo(() => new Intl.NumberFormat(locale), [locale]);

  const res = useResult<SchoolClassroomRow[]>(
    () =>
      schoolId
        ? api.listSchoolClassrooms(schoolId)
        : Promise.resolve({
            status: "error",
            error: { code: "NO_TENANT", message: "No school context", ref: "AIVO-NO-TENANT" },
          } satisfies Result<SchoolClassroomRow[]>),
    [schoolId],
  );
  const rows = res.status === "success" ? (res.data ?? []) : null;

  const state: AdminGridState<SchoolClassroomRow> =
    res.status === "loading"
      ? { status: "loading" }
      : res.status === "error"
        ? { status: "error", reference: res.error?.ref }
        : { status: "ready", rows: rows ?? [], total: rows?.length ?? 0 };

  const learnerTotal = rows ? new Set(rows.flatMap((c) => c.learnerIds ?? [])).size : null;
  const teacherTotal = rows
    ? new Set(rows.flatMap((c) => [...(c.teacherIds ?? []), ...(c.coTeacherIds ?? [])])).size
    : null;
  const withoutTeacher = rows
    ? rows.filter((c) => (c.teacherIds?.length ?? 0) + (c.coTeacherIds?.length ?? 0) === 0).length
    : null;

  const columns: AdminGridColumn<SchoolClassroomRow>[] = [
    { key: "name", label: tcol("classCol"), cell: (c) => c.name, cardRole: "title" },
    { key: "grade", label: t("grade"), cell: (c) => c.grade ?? ts("notRecorded") },
    {
      key: "teachers",
      label: t("teachers"),
      align: "end",
      cell: (c) => fmt.format((c.teacherIds?.length ?? 0) + (c.coTeacherIds?.length ?? 0)),
    },
    { key: "learners", label: tcol("learners"), align: "end", cell: (c) => fmt.format(c.learnerIds?.length ?? 0) },
  ];

  return (
    <div className="flex flex-col gap-4">
      <AdminPageHeader title={t("classesTitle")} lede={t("classesSub")} className="mb-0" />
      <AdminStatStrip
        sourceId={SOURCE}
        label={ts("classes.summaryLabel")}
        items={[
          { id: "classes", label: t("classesTitle"), value: rows ? fmt.format(rows.length) : null },
          { id: "learners", label: ts("classes.learnersRostered"), value: learnerTotal == null ? null : fmt.format(learnerTotal) },
          { id: "teachers", label: ts("classes.teachersAssigned"), value: teacherTotal == null ? null : fmt.format(teacherTotal) },
          {
            id: "noTeacher",
            label: ts("classes.withoutTeacher"),
            value: withoutTeacher == null ? null : fmt.format(withoutTeacher),
            tone: withoutTeacher ? "warn" : "neutral",
          },
        ]}
      />
      <AdminDataGrid
        heading={t("classesTitle")}
        columns={columns}
        state={state}
        sourceId={SOURCE}
        onRetry={res.reload}
        rowName={(c) => c.name}
        rowHref={(c) => `/admin/school/classes/${encodeURIComponent(c.id)}`}
        emptyTitle={ts("classes.emptyTitle")}
        emptyBody={ts("classes.emptyBody")}
      />
    </div>
  );
}
