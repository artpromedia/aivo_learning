"use client";

import * as React from "react";
import Link from "next/link";
import { useParams, useSearchParams } from "next/navigation";
import { useLocale, useTranslations } from "next-intl";
import { readReturnParam } from "@aivo/admin-contracts";
import { CUSTOMER_RETURN_PREFIXES } from "@/lib/admin-dashboard/navigation";
import * as api from "@/lib/api";
import { useResult } from "@/lib/api/useResult";
import { AdminDataGrid, type AdminGridColumn } from "@/components/admin/ui/AdminDataGrid";
import { AdminPageHeader } from "@/components/admin/ui/AdminPageHeader";
import { AdminEmptyPanel, AdminUnavailablePanel } from "@/components/admin/ui/AdminStatePanels";
import { AdminStatStrip } from "@/components/admin/ui/AdminStatStrip";
import { statValue } from "@/lib/admin-dashboard/grid-state";

const fmt = (n: number) => n.toLocaleString();
const roleLabel = (r: string) =>
  r.toLowerCase().replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());

/** District → school detail. Real GET /api/district/schools/:id (tenant-scoped). */
export default function DistrictSchoolDetailPage() {
  const params = useParams<{ id: string }>();
  const id = (params?.id as string) ?? "";
  const searchParams = useSearchParams();
  const locale = useLocale();
  const numberFormat = new Intl.NumberFormat(locale);
  const t = useTranslations("admin.district.pages");
  const tcol = useTranslations("admin.cols");
  const tc = useTranslations("common");
  const returnHref = readReturnParam(searchParams, CUSTOMER_RETURN_PREFIXES);
  const res = useResult(() => api.getDistrictSchool(id), [id]);

  const breadcrumbs = [{ label: t("districtBreadcrumb"), href: "/admin/district" }, { label: t("schoolsTitle"), href: "/admin/district/schools" }];
  if (res.status === "loading") return <div><AdminPageHeader title={t("schoolsTitle")} breadcrumbs={breadcrumbs} /><AdminDataGrid<{ id: string }> heading={t("schoolsTitle")} columns={[]} state={{ status: "loading" }} rowName={() => t("schoolsTitle")} emptyTitle={t("schoolsTitle")} /></div>;
  if (res.status === "error")
    return (
      <div>
        <AdminPageHeader title={t("schoolsTitle")} breadcrumbs={breadcrumbs} />
        <AdminUnavailablePanel onRetry={res.reload} />
      </div>
    );
  const d = res.data;
  if (!d) return <div><AdminPageHeader title={t("schoolsTitle")} breadcrumbs={breadcrumbs} /><AdminEmptyPanel title={t("schoolNotFound")} /></div>;

  const location = [d.school.address, d.school.city, d.school.state, d.school.zip].filter(Boolean).join(", ");
  const learnerColumns: AdminGridColumn<(typeof d.learners)[number]>[] = [
    { key: "name", label: t("name"), cell: (row) => row.name || t("notRecorded"), cardRole: "title" },
    { key: "functioningLevel", label: tcol("level"), cell: (row) => row.functioningLevel ?? t("notRecorded") },
    { key: "gradeLevel", label: t("grade"), cell: (row) => row.gradeLevel ?? t("notRecorded") },
  ];
  const staffColumns: AdminGridColumn<(typeof d.staff)[number]>[] = [
    { key: "name", label: t("name"), cell: (row) => row.name || t("notRecorded"), cardRole: "title" },
    { key: "email", label: t("email"), cell: (row) => row.email || t("notRecorded") },
    { key: "role", label: tcol("role"), cell: (row) => roleLabel(row.role) },
  ];
  const classroomColumns: AdminGridColumn<(typeof d.classrooms)[number]>[] = [
    { key: "name", label: tcol("classCol"), cell: (row) => row.name, cardRole: "title" },
    { key: "gradeLevel", label: t("grade"), cell: (row) => row.gradeLevel ?? t("notRecorded") },
    { key: "subject", label: t("subject"), cell: (row) => row.subject ?? t("notRecorded") },
  ];

  return (
    <div>
      <AdminPageHeader
        title={d.school.name}
        description={location || t("notRecorded")}
        breadcrumbs={[...breadcrumbs, { label: d.school.name }]}
        actions={returnHref ? <Link href={returnHref} className="text-sm font-bold text-primary hover:underline">{tc("actions.backToDashboard")}</Link> : undefined}
      />

      {/* info + stats */}
      <AdminStatStrip
        sourceId="district-school-detail"
        items={[
          { id: "learners", label: tcol("learners"), value: statValue(d.learnerCount, numberFormat) },
          { id: "staff", label: t("staffCol"), value: statValue(d.staff.length, numberFormat) },
          { id: "classes", label: t("classes"), value: statValue(d.classrooms.length, numberFormat) },
        ]}
      />

      <div className="mb-5 rounded-lg border border-default bg-card p-5">
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label={t("principal")} value={d.school.principalName} sub={d.school.principalEmail} emptyValue={t("notRecorded")} />
          <Field label={t("capacity")} value={d.school.enrollmentCapacity != null ? fmt(d.school.enrollmentCapacity) : null} emptyValue={t("notRecorded")} />
        </div>
      </div>

      {/* learners */}
      <AdminDataGrid
        heading={t("learnersTitle")}
        columns={learnerColumns}
        state={{ status: "ready", rows: d.learners }}
        rowName={(row) => row.name || t("notRecorded")}
        sourceId="district-school-detail"
        emptyTitle={t("learnersTitle")}
        emptyBody={t("learnersSub")}
      />

      {/* staff */}
      <AdminDataGrid
        heading={t("staffTitle")}
        columns={staffColumns}
        state={{ status: "ready", rows: d.staff }}
        rowName={(row) => row.name || t("notRecorded")}
        sourceId="district-school-detail"
        emptyTitle={t("staffTitle")}
        emptyBody={t("staffSub")}
      />

      {/* classes */}
      <AdminDataGrid
        heading={t("classes")}
        columns={classroomColumns}
        state={{ status: "ready", rows: d.classrooms }}
        rowName={(row) => row.name}
        sourceId="district-school-detail"
        emptyTitle={t("classes")}
      />
    </div>
  );
}

function Field({ label, value, sub, emptyValue }: { label: string; value: string | null; sub?: string | null; emptyValue: string }) {
  return (
    <div>
      <div className="text-xs font-extrabold text-muted">{label}</div>
      <div className="text-sm font-bold text-ink">{value || emptyValue}</div>
      {sub ? <div className="text-xs text-muted-faint">{sub}</div> : null}
    </div>
  );
}
