"use client";

import * as React from "react";
import { useLocale, useTranslations } from "next-intl";
import * as api from "@/lib/api";
import type { DistrictClassroomRow } from "@/lib/api";
import { useResult } from "@/lib/api/useResult";
import { AdminDataGrid, type AdminGridColumn } from "@/components/admin/ui/AdminDataGrid";
import { AdminPageHeader } from "@/components/admin/ui/AdminPageHeader";
import { gridStateFrom } from "@/lib/admin-dashboard/grid-state";

/**
 * District classrooms — real, tenant-scoped GET /api/district/classrooms.
 * The optional ?schoolId= filter is enforced server-side.
 */
export default function DistrictClassroomsPage() {
  const t = useTranslations("admin.district.pages");
  const locale = useLocale();
  const [schoolFilter, setSchoolFilter] = React.useState("");
  const res = useResult(() => api.listDistrictClassrooms(schoolFilter || undefined), [schoolFilter]);
  const allRes = useResult(() => api.listDistrictClassrooms(undefined), []);
  const state = gridStateFrom(res, (rows) => ({ rows }));
  const schoolOptions = React.useMemo(() => {
    const seen = new Map<string, string>();
    const allClassrooms = allRes.status === "success" && allRes.data ? allRes.data : [];
    for (const classroom of allClassrooms) {
      if (classroom.schoolName && !seen.has(classroom.schoolId)) {
        seen.set(classroom.schoolId, classroom.schoolName);
      }
    }
    return [...seen.entries()].map(([id, name]) => ({ id, name }));
  }, [allRes.status, allRes.data]);

  const columns: AdminGridColumn<DistrictClassroomRow>[] = [
    { key: "name", label: t("classroomsColName"), cell: (row) => row.name, cardRole: "title" },
    {
      key: "school",
      label: t("classroomsColSchool"),
      cell: (row) => row.schoolName ?? t("notRecorded"),
    },
    {
      key: "grade",
      label: t("classroomsColGrade"),
      cell: (row) => row.gradeLevel ?? t("notRecorded"),
    },
    {
      key: "subject",
      label: t("classroomsColSubject"),
      cell: (row) => row.subject ?? t("notRecorded"),
    },
    {
      key: "capacity",
      label: t("classroomsColCapacity"),
      align: "end",
      cell: (row) => row.capacity == null
        ? t("notRecorded")
        : new Intl.NumberFormat(locale).format(row.capacity),
    },
    {
      key: "teacher",
      label: t("classroomsColTeacher"),
      cell: (row) => row.teacherId ?? t("notRecorded"),
    },
  ];

  return (
    <div>
      <AdminPageHeader title={t("classroomsTitle")} description={t("classroomsSub")} />
      <AdminDataGrid
        heading={t("classroomsTitle")}
        columns={columns}
        state={state}
        rowName={(row) => row.name}
        onRetry={res.reload}
        emptyTitle={t("classroomsEmpty")}
        toolbar={schoolOptions.length > 0 ? (
          <select
            value={schoolFilter}
            onChange={(event) => setSchoolFilter(event.target.value)}
            aria-label={t("classroomsColSchool")}
            className="rounded-sm border border-default bg-card px-3 py-2.5 text-sm focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-action"
          >
            <option value="">{t("classroomsAllSchools")}</option>
            {schoolOptions.map((school) => (
              <option key={school.id} value={school.id}>{school.name}</option>
            ))}
          </select>
        ) : undefined}
      />
    </div>
  );
}
