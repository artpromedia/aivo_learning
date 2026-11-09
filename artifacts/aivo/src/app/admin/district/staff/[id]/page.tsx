"use client";

import * as React from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useTranslations } from "next-intl";
import * as api from "@/lib/api";
import { useResult } from "@/lib/api/useResult";
import { AdminDataGrid, type AdminGridColumn } from "@/components/admin/ui/AdminDataGrid";
import { AdminPageHeader } from "@/components/admin/ui/AdminPageHeader";
import { AdminEmptyPanel, AdminUnavailablePanel } from "@/components/admin/ui/AdminStatePanels";
import { AccessMutationDialog } from "@/components/admin/AccessMutationDialog";
import { MutationReceiptPanel } from "@/components/admin/MutationReceiptPanel";
import { Button } from "@/components/primitives/Button";
import type { MutationReceipt } from "@/lib/api/mutation-receipt";

const roleLabel = (r: string) =>
  r.toLowerCase().replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());

function fmtDate(s: string | null, missingValue: string): string {
  if (!s) return missingValue;
  const d = new Date(s);
  return isNaN(d.getTime()) ? missingValue : d.toLocaleDateString();
}

/** District → staff member detail. Real GET /api/district/staff/:id (tenant-scoped). */
export default function DistrictStaffDetailPage() {
  const params = useParams<{ id: string }>();
  const id = (params?.id as string) ?? "";
  const t = useTranslations("admin.district.pages");
  const tcol = useTranslations("admin.cols");
  const tc = useTranslations("common");
  const tm = useTranslations("accessMutations");
  const [deactivate, setDeactivate] = React.useState(false);
  const [receipt, setReceipt] = React.useState<{ value: MutationReceipt | null } | null>(null);
  const receiptPanel = receipt ? <MutationReceiptPanel receipt={receipt.value} /> : null;
  const res = useResult(() => api.getDistrictStaffMember(id), [id]);

  const breadcrumbs = [{ label: t("districtBreadcrumb"), href: "/admin/district" }, { label: t("staffTitle"), href: "/admin/district/staff" }];
  if (res.status === "loading") return <div><AdminPageHeader title={t("staffTitle")} breadcrumbs={breadcrumbs} />{receiptPanel}<AdminDataGrid<{ id: string }> heading={t("staffTitle")} columns={[]} state={{ status: "loading" }} rowName={() => t("staffTitle")} emptyTitle={t("staffTitle")} /></div>;
  if (res.status === "error")
    return (
      <div>
        <AdminPageHeader title={t("staffTitle")} breadcrumbs={breadcrumbs} />
        {receiptPanel}
        <AdminUnavailablePanel onRetry={res.reload} />
      </div>
    );
  const d = res.data;
  if (!d) return <div><AdminPageHeader title={t("staffTitle")} breadcrumbs={breadcrumbs} />{receiptPanel}<AdminEmptyPanel title={t("staffNotFound")} /></div>;

  const status = d.user.deactivatedAt ? t("deactivated") : t("active");
  const assignmentColumns: AdminGridColumn<(typeof d.schoolAssignments)[number] & { id: string }>[] = [
    {
      key: "schoolName",
      label: t("schoolCol"),
      cell: (assignment) => (
        <Link href={`/admin/district/schools/${assignment.schoolId}`} className="font-extrabold text-primary hover:underline">
          {assignment.schoolName}
        </Link>
      ),
      cardRole: "title",
    },
    { key: "roleAtSchool", label: t("roleAtSchool"), cell: (assignment) => assignment.roleAtSchool ? roleLabel(assignment.roleAtSchool) : t("notRecorded") },
    { key: "assignedAt", label: t("assignedAt"), cell: (assignment) => fmtDate(assignment.assignedAt, t("notRecorded")) },
  ];

  return (
    <div>
      <AdminPageHeader
        title={d.user.name}
        description={roleLabel(d.user.role)}
        breadcrumbs={[...breadcrumbs, { label: d.user.name }]}
        actions={
          <Button variant="danger" disabled={!!d.user.deactivatedAt} onClick={() => setDeactivate(true)}>
            {tm("deactivate")}
          </Button>
        }
      />
      {receiptPanel}
      {deactivate ? (
        <AccessMutationDialog
          id={id}
          kind="district"
          onClose={() => setDeactivate(false)}
          onSuccess={(value) => {
            setReceipt({ value });
            res.reload();
          }}
        />
      ) : null}

      <div className="mb-5 rounded-lg border border-default bg-card p-5 ">
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          <Field label={t("email")} value={d.user.email} emptyValue={t("notRecorded")} />
          <Field label={tcol("role")} value={roleLabel(d.user.role)} emptyValue={t("notRecorded")} />
          <Field label={t("lastLogin")} value={fmtDate(d.user.lastLoginAt, t("notRecorded"))} emptyValue={t("notRecorded")} />
          <Field label={tcol("status")} value={status} emptyValue={t("notRecorded")} />
        </div>
      </div>

      <AdminDataGrid
        heading={t("schoolAssignments")}
        columns={assignmentColumns}
        state={{ status: "ready", rows: d.schoolAssignments.map((assignment) => ({ ...assignment, id: assignment.schoolId })) }}
        rowName={(assignment) => assignment.schoolName}
        sourceId="district-staff-detail"
        emptyTitle={t("schoolAssignments")}
        emptyBody={t("noneRecorded")}
      />
    </div>
  );
}

function Field({ label, value, emptyValue }: { label: string; value: string | null; emptyValue: string }) {
  return (
    <div>
      <div className="text-xs font-extrabold text-muted">{label}</div>
      <div className="text-sm font-bold text-ink">{value || emptyValue}</div>
    </div>
  );
}
