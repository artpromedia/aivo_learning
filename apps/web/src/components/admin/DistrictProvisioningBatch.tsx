"use client";

import * as React from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { useTranslations } from "next-intl";
import * as api from "@/lib/api";
import type { ProvisioningBatchType } from "@/lib/api";
import { useResult } from "@/lib/api/useResult";
import { Loading } from "@/components/states/Loading";
import { ErrorState } from "@/components/states/ErrorState";
import { EmptyState } from "@/components/states/EmptyState";
import { cn } from "@/lib/cn";
import { AdminDataGrid, type AdminGridColumn } from "@/components/admin/ui/AdminDataGrid";
import { AdminPageHeader } from "@/components/admin/ui/AdminPageHeader";
import { AdminStatStrip } from "@/components/admin/ui/AdminStatStrip";
import { gridStateFrom, statValue } from "@/lib/admin-dashboard/grid-state";
import { useLocale } from "next-intl";

const fmt = (n: number) => n.toLocaleString();

const STATUS_TONE: Record<string, string> = {
  completed: "bg-emerald-100 text-emerald-800",
  partial: "bg-amber-100 text-amber-800",
  failed: "bg-red-100 text-red-800",
};

const TYPE_KEY: Record<ProvisioningBatchType, string> = {
  schools_import: "provTypeSchools",
  teachers_import: "provTypeTeachers",
  learners_provision: "provTypeLearners",
};

/** Provisioning batch detail — real GET /api/district/provisioning/batches/:id. */
export function DistrictProvisioningBatch() {
  const params = useParams<{ id: string }>();
  const id = (params?.id as string) ?? "";
  const t = useTranslations("admin.district.pages");
  const tc = useTranslations("common");
  const tcol = useTranslations("admin.cols");
  const locale = useLocale();
  const res = useResult(() => api.getProvisioningBatch(id), [id]);

  const back = (
    <Link
      href="/admin/district/provisioning"
      className="mb-4 inline-flex items-center gap-1.5 text-sm font-bold text-primary hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-action"
    >
      <ArrowLeft className="size-4" aria-hidden /> {tc("actions.back")}
    </Link>
  );

  if (res.status === "loading") return <div>{back}<Loading label={tc("states.loading")} /></div>;
  if (res.status === "error")
    return (
      <div>
        {back}
        <ErrorState onRetry={res.reload} retryLabel={tc("actions.tryAgain")} helpLabel={tc("actions.getHelp")} />
      </div>
    );
  const d = res.data;
  if (!d) return <div>{back}<EmptyState title={t("provBatchNotFound")} /></div>;

  const b = d.batch;
  const numberFormat = new Intl.NumberFormat(locale);
  const rowState = gridStateFrom(res, (data) => ({
    rows: data.rows.map((row, index) => ({ ...row, id: `${row.rowNumber}-${row.field ?? "row"}-${index}` })),
  }));
  const rowColumns: AdminGridColumn<(typeof d.rows)[number] & { id: string }>[] = [
    { key: "rowNumber", label: t("provRowNumber"), cell: (row) => row.rowNumber },
    { key: "field", label: t("provRowField"), cell: (row) => row.field ?? t("notRecorded") },
    {
      key: "level",
      label: tcol("status"),
      cell: (row) => (
        <span className={cn("inline-block rounded-chip px-2 py-0.5 text-xs font-bold", row.level === "warning" ? "bg-amber-100 text-amber-800" : "bg-red-100 text-red-800")}>
          {row.level === "warning" ? t("provLevelWarning") : t("provLevelError")}
        </span>
      ),
      cardRole: "badge",
    },
    { key: "message", label: t("provRowMessage"), cell: (row) => row.message },
  ];

  return (
    <div>
      <AdminPageHeader
        title={t(TYPE_KEY[b.type] ?? "provTypeSchools")}
        actions={<span className={cn("rounded-chip px-2 py-0.5 text-xs font-bold", STATUS_TONE[b.status] ?? STATUS_TONE.completed)}>{t(`provStatus_${b.status}`)}</span>}
        breadcrumbs={[
          { label: t("districtBreadcrumb"), href: "/admin/district/overview" },
          { label: t("provTitle"), href: "/admin/district/provisioning" },
          { label: t(TYPE_KEY[b.type] ?? "provTypeSchools") },
        ]}
      />
      <AdminStatStrip
        sourceId="district-provisioning-batch"
        items={[
          { id: "rows", label: t("provColRows"), value: `${statValue(b.successRows, numberFormat)}/${statValue(b.totalRows, numberFormat)}` },
          { id: "errors", label: t("provColErrors"), value: statValue(b.errorRows, numberFormat), tone: b.errorRows > 0 ? "danger" : "neutral" },
          { id: "blocked", label: t("provSeatsBlockedShort"), value: statValue(b.seatBlocked, numberFormat), tone: b.seatBlocked > 0 ? "warn" : "neutral" },
          { id: "when", label: t("provColWhen"), value: new Date(b.createdAt).toLocaleString(locale) },
        ]}
      />
      <AdminDataGrid
        heading={t("provRowErrorsTitle")}
        columns={rowColumns}
        state={rowState}
        rowName={(row) => `${t("provRowNumber")} ${row.rowNumber}`}
        sourceId="district-provisioning-batch"
        onRetry={res.reload}
        emptyTitle={t("provRowErrorsEmptyTitle")}
        emptyBody={t("provRowErrorsEmptyBody")}
      />
    </div>
  );
}
