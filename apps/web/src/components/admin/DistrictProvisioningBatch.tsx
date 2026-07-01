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
  const res = useResult(() => api.getProvisioningBatch(id), [id]);

  const back = (
    <Link
      href="/admin/district/provisioning"
      className="mb-4 inline-flex items-center gap-1.5 text-[13px] font-bold text-primary hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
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

  return (
    <div>
      {back}
      <div className="mb-5 flex flex-wrap items-center gap-3">
        <h1 className="font-heading text-[28px] font-bold text-ink">
          {t(TYPE_KEY[b.type] ?? "provTypeSchools")}
        </h1>
        <span className={cn("inline-block rounded-full px-2 py-0.5 text-[12px] font-bold", STATUS_TONE[b.status] ?? STATUS_TONE.completed)}>
          {t(`provStatus_${b.status}`)}
        </span>
      </div>

      <div className="mb-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Tile label={t("provColRows")} value={`${fmt(b.successRows)}/${fmt(b.totalRows)}`} />
        <Tile label={t("provColErrors")} value={fmt(b.errorRows)} tone={b.errorRows > 0 ? "text-red-600" : undefined} />
        <Tile label={t("provSeatsBlockedShort")} value={fmt(b.seatBlocked)} tone={b.seatBlocked > 0 ? "text-amber-600" : undefined} />
        <Tile label={t("provColWhen")} value={new Date(b.createdAt).toLocaleString()} />
      </div>

      <div className="rounded-[18px] border border-default bg-card p-5 shadow-card">
        <div className="mb-3 font-heading text-base font-bold text-ink">{t("provRowErrorsTitle")}</div>
        {d.rows.length === 0 ? (
          <EmptyState title={t("provRowErrorsEmptyTitle")} body={t("provRowErrorsEmptyBody")} />
        ) : (
          <div className="overflow-x-auto">
            <div className="grid min-w-[640px] grid-cols-[0.6fr_1fr_0.7fr_2fr] gap-2.5 border-b border-subtle py-2.5 text-[11px] font-extrabold uppercase tracking-wide text-muted-faint">
              <span>{t("provRowNumber")}</span>
              <span>{t("provRowField")}</span>
              <span>{tcol("status")}</span>
              <span>{t("provRowMessage")}</span>
            </div>
            {d.rows.map((r, i) => (
              <div
                key={`${r.rowNumber}-${i}`}
                className="grid min-w-[640px] grid-cols-[0.6fr_1fr_0.7fr_2fr] items-start gap-2.5 border-b border-subtle py-2.5 last:border-0"
              >
                <span className="tabular-nums text-[13px] text-muted-strong">{r.rowNumber}</span>
                <span className="text-[13px] text-muted-strong">{r.field ?? "—"}</span>
                <span
                  className={cn(
                    "inline-block rounded-full px-2 py-0.5 text-[11px] font-bold",
                    r.level === "warning" ? "bg-amber-100 text-amber-800" : "bg-red-100 text-red-800",
                  )}
                >
                  {r.level === "warning" ? t("provLevelWarning") : t("provLevelError")}
                </span>
                <span className="text-[13px] text-ink">{r.message}</span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

function Tile({ label, value, tone }: { label: string; value: string; tone?: string }) {
  return (
    <div className="rounded-[14px] border border-subtle bg-surface p-3.5">
      <div className="text-[11px] font-extrabold uppercase tracking-wide text-muted-faint">{label}</div>
      <div className={`mt-1 text-lg font-bold tabular-nums ${tone ?? "text-ink"}`}>{value}</div>
    </div>
  );
}
