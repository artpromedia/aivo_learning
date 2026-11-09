"use client";

import * as React from "react";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import {
  Send,
  Building2,
  GraduationCap,
  Users,
  UserCog,
  AlertTriangle,
} from "lucide-react";
import { useTranslations } from "next-intl";
import * as api from "@/lib/api";
import type { ProvisioningBatchType } from "@/lib/api";
import { useResult } from "@/lib/api/useResult";
import { Loading } from "@/components/states/Loading";
import { ErrorState } from "@/components/states/ErrorState";
import { cn } from "@/lib/cn";
import { AdminDataGrid, type AdminGridColumn } from "@/components/admin/ui/AdminDataGrid";
import { AdminPageHeader } from "@/components/admin/ui/AdminPageHeader";
import { gridStateFrom } from "@/lib/admin-dashboard/grid-state";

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

/**
 * District provisioning hub (DoD §17). Real seat state + pending seat requests
 * from GET /api/district/provisioning/summary; real batch history with row-level
 * errors from GET /api/district/provisioning/batches. Action cards link to the
 * existing (real, audited) import/provision/invite flows. Seat-consuming actions
 * are disabled with a specific reason when the hard seat cap is reached — never
 * a no-op. No mock data.
 */
export function DistrictProvisioning() {
  const t = useTranslations("admin.district.pages");
  const tc = useTranslations("common");
  const tcol = useTranslations("admin.cols");

  const summary = useResult(() => api.getProvisioningSummary(), []);
  const [typeFilter, setTypeFilter] = React.useState<string>("");
  const [page, setPage] = React.useState(1);
  const batches = useResult(
    () => api.listProvisioningBatches({ type: typeFilter || undefined, page, pageSize: 10 }),
    [typeFilter, page],
  );

  const s = summary.status === "success" ? summary.data : undefined;
  const seats = s?.seats;
  const hardBlock = !!seats?.hardBlock;

  const batchRows = batches.status === "success" && batches.data ? batches.data.items : [];
  const total = batches.status === "success" && batches.data ? batches.data.total : 0;
  const totalPages = Math.max(1, Math.ceil(total / 10));
  const batchState = gridStateFrom(batches, (data) => ({ rows: data.items, total: data.total }));
  const batchColumns: AdminGridColumn<(typeof batchRows)[number]>[] = [
    { key: "type", label: tcol("type"), cell: (batch) => t(TYPE_KEY[batch.type] ?? "provTypeSchools"), cardRole: "title" },
    {
      key: "status",
      label: tcol("status"),
      cell: (batch) => (
        <span className={cn("inline-block rounded-chip px-2 py-0.5 text-xs font-bold", STATUS_TONE[batch.status] ?? STATUS_TONE.completed)}>
          {t(`provStatus_${batch.status}`)}
        </span>
      ),
      cardRole: "badge",
    },
    { key: "rows", label: t("provColRows"), cell: (batch) => `${fmt(batch.successRows)}/${fmt(batch.totalRows)}` },
    { key: "errors", label: t("provColErrors"), cell: (batch) => fmt(batch.errorRows) },
    { key: "createdAt", label: t("provColWhen"), cell: (batch) => formatShortDate(batch.createdAt) },
  ];

  return (
    <div>
      <AdminPageHeader title={t("provTitle")} description={t("provSub")} />

      {/* Seat enforcement gauge */}
      <div className="mb-5 rounded-lg border border-default bg-card p-5 ">
        <div className="mb-2 flex items-center justify-between">
          <div className="font-heading text-base font-bold text-ink">{t("provSeatsTitle")}</div>
          <Link
            href="/admin/district/usage"
            className="text-sm font-bold text-primary hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-action"
          >
            {t("provRequestSeats")} <ArrowRight className="ms-1 inline size-4" aria-hidden="true" />
          </Link>
        </div>
        {summary.status === "loading" && <Loading label={tc("states.loading")} card={false} />}
        {summary.status === "error" && (
          <ErrorState onRetry={summary.reload} retryLabel={tc("actions.tryAgain")} />
        )}
        {seats && (
          <>
            <div className="flex flex-wrap items-baseline gap-x-6 gap-y-1">
              <div>
                <span className="text-xl font-bold tabular-nums text-ink">{fmt(seats.used)}</span>
                <span className="text-sm text-muted-faint">
                  {" / "}
                  {seats.total > 0 ? fmt(seats.total) : "∞"}
                </span>
                <span className="ml-2 text-xs text-muted-faint">{t("provSeatsUsed")}</span>
              </div>
              {seats.remaining !== null && (
                <div className="text-sm text-muted-strong">
                  {t("provSeatsRemaining", { n: fmt(seats.remaining) })}
                </div>
              )}
              {s && s.pendingSeatRequests > 0 && (
                <div className="text-sm text-amber-700">
                  {t("provPendingRequests", { n: s.pendingSeatRequests })}
                </div>
              )}
            </div>
            {seats.total > 0 && (
              <div className="mt-2 h-2 w-full overflow-hidden rounded-chip bg-default/30">
                <div
                  className={cn(
                    "h-full",
                    seats.utilizationPct >= 90 ? "bg-red-500" : seats.utilizationPct >= 75 ? "bg-amber-500" : "bg-emerald-500",
                  )}
                  style={{ width: `${seats.utilizationPct}%` }}
                  aria-hidden
                />
              </div>
            )}
            {hardBlock && (
              <div className="mt-3 flex items-start gap-2 rounded-md border border-red-200 bg-red-50 p-3 text-xs text-red-800">
                <AlertTriangle className="size-4 shrink-0" aria-hidden />
                <span>{t("provSeatsBlocked")}</span>
              </div>
            )}
          </>
        )}
      </div>

      {/* Action cards → real existing flows */}
      <div className="mb-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        <ActionCard
          href="/admin/district/learners/provision"
          icon={<GraduationCap className="size-5" aria-hidden />}
          title={t("provActionLearner")}
          desc={t("provActionLearnerDesc")}
          disabled={hardBlock}
          disabledReason={t("provSeatsBlockedShort")}
        />
        <ActionCard
          href="/admin/district/schools/import"
          icon={<Building2 className="size-5" aria-hidden />}
          title={t("provActionSchools")}
          desc={t("provActionSchoolsDesc")}
        />
        <ActionCard
          href="/admin/district/teachers/import"
          icon={<Users className="size-5" aria-hidden />}
          title={t("provActionTeachers")}
          desc={t("provActionTeachersDesc")}
          disabled={hardBlock}
          disabledReason={t("provSeatsBlockedShort")}
        />
        <ActionCard
          href="/admin/district/admins"
          icon={<UserCog className="size-5" aria-hidden />}
          title={t("provActionSchoolAdmin")}
          desc={t("provActionSchoolAdminDesc")}
        />
        <ActionCard
          href="/admin/district/staff"
          icon={<Users className="size-5" aria-hidden />}
          title={t("provActionStaff")}
          desc={t("provActionStaffDesc")}
        />
        <ActionCard
          href="/admin/district/curriculum"
          icon={<Send className="size-5" aria-hidden />}
          title={t("provActionCurriculum")}
          desc={t("provActionCurriculumDesc")}
        />
      </div>

      <AdminDataGrid
        heading={t("provHistoryTitle")}
        columns={batchColumns}
        state={batchState}
        rowName={(batch) => t(TYPE_KEY[batch.type] ?? "provTypeSchools")}
        rowHref={(batch) => `/admin/district/provisioning/batches/${batch.id}`}
        sourceId="district-provisioning-batches"
        onRetry={batches.reload}
        emptyTitle={t("provHistoryEmptyTitle")}
        emptyBody={t("provHistoryEmptyBody")}
        toolbar={
          <select
            value={typeFilter}
            onChange={(e) => {
              setTypeFilter(e.target.value);
              setPage(1);
            }}
            aria-label={t("provHistoryFilter")}
            className="rounded-sm border border-default bg-card px-3 py-2 text-sm focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-action"
          >
            <option value="">{t("provHistoryAll")}</option>
            <option value="schools_import">{t("provTypeSchools")}</option>
            <option value="teachers_import">{t("provTypeTeachers")}</option>
            <option value="learners_provision">{t("provTypeLearners")}</option>
          </select>
        }
        footer={totalPages > 1 ? (
          <div className="flex items-center justify-between px-3.5 py-2.5 text-sm">
            <button type="button" disabled={page <= 1} onClick={() => setPage((p) => p - 1)} className="rounded-sm px-3 py-1.5 font-bold text-primary disabled:opacity-40">
              {tc("actions.prev")}
            </button>
            <span className="text-muted-faint">{t("provPageOf", { page, totalPages })}</span>
            <button type="button" disabled={page >= totalPages} onClick={() => setPage((p) => p + 1)} className="rounded-sm px-3 py-1.5 font-bold text-primary disabled:opacity-40">
              {tc("actions.next")}
            </button>
          </div>
        ) : null}
      />
    </div>
  );
}

function ActionCard({
  href,
  icon,
  title,
  desc,
  disabled,
  disabledReason,
}: {
  href: string;
  icon: React.ReactNode;
  title: string;
  desc: string;
  disabled?: boolean;
  disabledReason?: string;
}) {
  if (disabled) {
    return (
      <div
        className="cursor-not-allowed rounded-lg border border-subtle bg-surface p-4 opacity-60"
        title={disabledReason}
        aria-disabled="true"
      >
        <div className="mb-2 flex items-center gap-2 text-muted-strong">
          {icon}
          <span className="font-bold text-ink">{title}</span>
        </div>
        <p className="text-xs text-muted-faint">{desc}</p>
        {disabledReason && <p className="mt-1 text-xs font-bold text-red-600">{disabledReason}</p>}
      </div>
    );
  }
  return (
    <Link
      href={href}
      className="rounded-lg border border-default bg-card p-4 transition-colors hover:border-primary hover:bg-surface focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-action"
    >
      <div className="mb-2 flex items-center gap-2 text-primary">
        {icon}
        <span className="font-bold text-ink">{title}</span>
      </div>
      <p className="text-xs text-muted-faint">{desc}</p>
    </Link>
  );
}

function formatShortDate(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" });
}
