"use client";

import * as React from "react";
import Link from "next/link";
import {
  Send,
  Building2,
  GraduationCap,
  Users,
  UserCog,
  AlertTriangle,
  ChevronRight,
} from "lucide-react";
import { useTranslations } from "next-intl";
import * as api from "@/lib/api";
import type { ProvisioningBatchType } from "@/lib/api";
import { useResult } from "@/lib/api/useResult";
import { Loading } from "@/components/states/Loading";
import { ErrorState } from "@/components/states/ErrorState";
import { EmptyState } from "@/components/states/EmptyState";
import { cn } from "@/lib/cn";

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

  return (
    <div>
      <div className="mb-5">
        <h1 className="flex items-center gap-3 font-heading text-[28px] font-bold text-ink">
          <Send className="size-7 text-primary" aria-hidden />
          {t("provTitle")}
        </h1>
        <p className="max-w-3xl text-sm text-muted-faint">{t("provSub")}</p>
      </div>

      {/* Seat enforcement gauge */}
      <div className="mb-5 rounded-[18px] border border-default bg-card p-5 shadow-card">
        <div className="mb-2 flex items-center justify-between">
          <div className="font-heading text-base font-bold text-ink">{t("provSeatsTitle")}</div>
          <Link
            href="/admin/district/usage"
            className="text-[13px] font-bold text-primary hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
          >
            {t("provRequestSeats")} →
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
                <span className="text-2xl font-bold tabular-nums text-ink">{fmt(seats.used)}</span>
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
              <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-default/30">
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
              <div className="mt-3 flex items-start gap-2 rounded-[11px] border border-red-200 bg-red-50 p-3 text-xs text-red-800">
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

      {/* Batch history */}
      <div className="rounded-[18px] border border-default bg-card p-5 shadow-card">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div className="font-heading text-base font-bold text-ink">{t("provHistoryTitle")}</div>
          <select
            value={typeFilter}
            onChange={(e) => {
              setTypeFilter(e.target.value);
              setPage(1);
            }}
            aria-label={t("provHistoryFilter")}
            className="rounded-[11px] border border-default bg-card px-3 py-2 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
          >
            <option value="">{t("provHistoryAll")}</option>
            <option value="schools_import">{t("provTypeSchools")}</option>
            <option value="teachers_import">{t("provTypeTeachers")}</option>
            <option value="learners_provision">{t("provTypeLearners")}</option>
          </select>
        </div>
        {batches.status === "loading" && <Loading label={tc("states.loading")} card={false} />}
        {batches.status === "error" && (
          <ErrorState onRetry={batches.reload} retryLabel={tc("actions.tryAgain")} />
        )}
        {batches.status === "success" &&
          (batchRows.length === 0 ? (
            <EmptyState title={t("provHistoryEmptyTitle")} body={t("provHistoryEmptyBody")} />
          ) : (
            <div className="overflow-x-auto">
              <div className="grid min-w-[720px] grid-cols-[1.3fr_1fr_1.2fr_0.9fr_1.1fr_auto] gap-2.5 border-b border-subtle py-2.5 text-[11px] font-extrabold uppercase tracking-wide text-muted-faint">
                <span>{tcol("type")}</span>
                <span>{tcol("status")}</span>
                <span>{t("provColRows")}</span>
                <span>{t("provColErrors")}</span>
                <span>{t("provColWhen")}</span>
                <span aria-hidden="true"> </span>
              </div>
              {batchRows.map((b) => (
                <Link
                  key={b.id}
                  href={`/admin/district/provisioning/batches/${b.id}`}
                  className="grid min-w-[720px] grid-cols-[1.3fr_1fr_1.2fr_0.9fr_1.1fr_auto] items-center gap-2.5 border-b border-subtle py-3 last:border-0 hover:bg-surface focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                >
                  <span className="text-[13px] font-bold text-ink">{t(TYPE_KEY[b.type] ?? "provTypeSchools")}</span>
                  <span>
                    <span className={cn("inline-block rounded-full px-2 py-0.5 text-[11px] font-bold", STATUS_TONE[b.status] ?? STATUS_TONE.completed)}>
                      {t(`provStatus_${b.status}`)}
                    </span>
                  </span>
                  <span className="text-[13px] tabular-nums text-muted-strong">
                    {fmt(b.successRows)}/{fmt(b.totalRows)}
                  </span>
                  <span className={cn("text-[13px] tabular-nums", b.errorRows > 0 ? "text-red-600" : "text-muted-faint")}>
                    {fmt(b.errorRows)}
                  </span>
                  <span className="text-[12.5px] tabular-nums text-muted-faint">{formatShortDate(b.createdAt)}</span>
                  <ChevronRight className="size-4 text-muted-faint" aria-hidden />
                </Link>
              ))}
              {totalPages > 1 && (
                <div className="mt-3 flex items-center justify-between text-[13px]">
                  <button
                    type="button"
                    disabled={page <= 1}
                    onClick={() => setPage((p) => p - 1)}
                    className="rounded-lg px-3 py-1.5 font-bold text-primary disabled:opacity-40"
                  >
                    {tc("actions.prev")}
                  </button>
                  <span className="text-muted-faint">{t("provPageOf", { page, totalPages })}</span>
                  <button
                    type="button"
                    disabled={page >= totalPages}
                    onClick={() => setPage((p) => p + 1)}
                    className="rounded-lg px-3 py-1.5 font-bold text-primary disabled:opacity-40"
                  >
                    {tc("actions.next")}
                  </button>
                </div>
              )}
            </div>
          ))}
      </div>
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
        className="cursor-not-allowed rounded-[16px] border border-subtle bg-surface p-4 opacity-60"
        title={disabledReason}
        aria-disabled="true"
      >
        <div className="mb-2 flex items-center gap-2 text-muted-strong">
          {icon}
          <span className="font-bold text-ink">{title}</span>
        </div>
        <p className="text-[12.5px] text-muted-faint">{desc}</p>
        {disabledReason && <p className="mt-1 text-[11px] font-bold text-red-600">{disabledReason}</p>}
      </div>
    );
  }
  return (
    <Link
      href={href}
      className="rounded-[16px] border border-default bg-card p-4 transition-colors hover:border-primary hover:bg-surface focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
    >
      <div className="mb-2 flex items-center gap-2 text-primary">
        {icon}
        <span className="font-bold text-ink">{title}</span>
      </div>
      <p className="text-[12.5px] text-muted-faint">{desc}</p>
    </Link>
  );
}

function formatShortDate(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" });
}
