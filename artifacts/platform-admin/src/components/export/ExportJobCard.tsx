"use client";

import { useLocale, useTranslations } from "next-intl";
import {
  BadgeCheck, CircleAlert, Clock3, Download, FileArchive, Hourglass, RotateCw, XCircle,
} from "lucide-react";
import type { AdminStateId } from "@aivo/state-contract";
import { DOWNLOAD_LINK_TTL_MINUTES, type ExportJob } from "@aivo/admin-contracts/export-policy";
import { cn } from "@/lib/cn";

/**
 * ExportJobCard (doc 10). One card per export job, carrying its full
 * lifecycle: queued → generating (cancellable) → ready (row count, size,
 * checksum, expiry) │ failed (error class + retry) │ expired (re-request
 * only) │ cancelled │ awaiting-review. The download button mints a signed
 * link that lives ≤15 minutes, and every download lands back on the card —
 * a quiet export is not a thing this system has.
 */
export function ExportJobCard({
  job,
  onDownload,
  onCancel,
  onRetry,
  onReRequest,
  className,
}: {
  job: ExportJob;
  onDownload?: (job: ExportJob) => void;
  onCancel?: (job: ExportJob) => void;
  onRetry?: (job: ExportJob) => void;
  onReRequest?: (job: ExportJob) => void;
  className?: string;
}) {
  const t = useTranslations("platformB.exportJob");
  const locale = useLocale();
  const datasetLabel = t(`datasets.${job.dataset.replaceAll(".", "_")}`);
  const statusLabel = t.has(`statuses.${job.status}`) ? t(`statuses.${job.status}`) : t("statuses.unknown");
  const formatDate = (value: string) => {
    const date = new Date(value);
    return value && Number.isFinite(date.getTime())
      ? new Intl.DateTimeFormat(locale, { dateStyle: "medium", timeStyle: "short" }).format(date)
      : t("unknown");
  };
  return (
    <article
      aria-label={t("jobLabel", { dataset: datasetLabel, status: statusLabel })}
      className={cn("rounded-xl border border-plane-200 bg-white p-4", className)}
    >
      <div className="flex flex-wrap items-center gap-2">
        <FileArchive className="h-4 w-4 shrink-0 text-slate-500" aria-hidden />
        <span className="text-sm font-extrabold text-ink">{datasetLabel}</span>
        <StatusChip status={job.status} />
        {job.auditRef ? (
          <span className="font-mono text-xs font-bold text-slate-500">{job.auditRef}</span>
        ) : null}
        <span className="ml-auto text-xs font-semibold text-slate-500">{job.requestedAt}</span>
      </div>

      <p className="mt-1.5 text-xs text-slate-500">
        <span className="font-bold">{job.scopeSummary}</span> · {job.requestedBy} · {job.reason}
        {job.reference ? <span className="font-mono"> · {job.reference}</span> : null}
      </p>

      {job.status === "ready" ? (
        <div className="mt-2.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-600">
          {job.rowCount != null ? <span>{t("rows", { count: new Intl.NumberFormat(locale).format(job.rowCount) })}</span> : null}
          {job.sizeBytes != null ? <span>{formatBytes(job.sizeBytes, locale)}</span> : null}
          {job.checksum ? <span className="font-mono text-xs text-slate-500">{job.checksum}</span> : null}
          {job.expiresAt ? (
            <span className="inline-flex items-center gap-1 text-freshness-stale">
              <Hourglass className="h-3 w-3" aria-hidden /> {t("expires", { date: formatDate(job.expiresAt) })}
            </span>
          ) : null}
        </div>
      ) : null}

      {job.status === "failed" && job.errorClass ? (
        <p className="mt-2 rounded-lg bg-danger-wash px-3 py-1.5 font-mono text-xs font-bold text-audit-failed">
          {job.errorClass}
        </p>
      ) : null}

      {job.downloads.length > 0 ? (
        <ul className="mt-2 space-y-0.5 border-t border-plane-100 pt-2 text-xs text-slate-500">
          {job.downloads.map((d, i) => (
            <li key={i}>{t("downloadedBy", { at: formatDate(d.at), by: d.by })}</li>
          ))}
        </ul>
      ) : null}

      <div className="mt-3 flex flex-wrap items-center gap-2">
        {job.status === "ready" && onDownload ? (
          <button
            type="button"
            onClick={() => onDownload(job)}
            title={`${t("downloadExpires", { minutes: new Intl.NumberFormat(locale).format(DOWNLOAD_LINK_TTL_MINUTES) })} · ${t("downloadAudited")}`}
            className="inline-flex items-center gap-1.5 rounded-md bg-aivo-primary px-3.5 py-1.5 text-xs font-bold text-white hover:bg-aivo-primary-dark"
          >
            <Download className="h-3.5 w-3.5" aria-hidden /> {t("download")}
          </button>
        ) : null}
        {(job.status === "queued" || job.status === "generating") && onCancel ? (
          <button
            type="button"
            onClick={() => onCancel(job)}
            className="inline-flex items-center gap-1.5 rounded-full border border-plane-200 px-3 py-1.5 text-xs font-bold text-slate-600 hover:bg-plane-50"
          >
            <XCircle className="h-3.5 w-3.5" aria-hidden /> {t("cancel")}
          </button>
        ) : null}
        {job.status === "failed" && onRetry ? (
          <button
            type="button"
            onClick={() => onRetry(job)}
            className="inline-flex items-center gap-1.5 rounded-full border border-plane-200 px-3 py-1.5 text-xs font-bold text-slate-600 hover:bg-plane-50"
          >
            <RotateCw className="h-3.5 w-3.5" aria-hidden /> {t("retry")}
          </button>
        ) : null}
        {job.status === "expired" && onReRequest ? (
          <button
            type="button"
            onClick={() => onReRequest(job)}
            className="inline-flex items-center gap-1.5 rounded-full border border-plane-200 px-3 py-1.5 text-xs font-bold text-slate-600 hover:bg-plane-50"
          >
            <RotateCw className="h-3.5 w-3.5" aria-hidden /> {t("requestAgain")}
          </button>
        ) : null}
      </div>
    </article>
  );
}

const STATE_FOR: Record<ExportJob["status"], AdminStateId> = {
  queued: "job.queued",
  generating: "job.running",
  ready: "job.ready",
  failed: "job.failed",
  expired: "job.expired",
  cancelled: "job.cancelled",
  "awaiting-review": "job.awaitingReview",
};

function StatusChip({ status }: { status: ExportJob["status"] }) {
  const t = useTranslations("platformB.exportJob");
  const statusLabel = t.has(`statuses.${status}`) ? t(`statuses.${status}`) : t("statuses.unknown");
  const spec = {
    queued: { icon: Clock3, cls: "bg-plane-100 text-slate-600" },
    generating: { icon: Hourglass, cls: "bg-aivo-primary/10 text-aivo-primary-dark" },
    ready: { icon: BadgeCheck, cls: "bg-audit-confirmed/10 text-audit-confirmed" },
    failed: { icon: CircleAlert, cls: "bg-danger-wash text-audit-failed" },
    expired: { icon: Clock3, cls: "bg-plane-100 text-slate-500" },
    cancelled: { icon: XCircle, cls: "bg-plane-100 text-slate-500" },
    "awaiting-review": { icon: Hourglass, cls: "bg-freshness-partial/10 text-freshness-partial" },
  }[status];
  const Icon = spec?.icon ?? CircleAlert;
  return (
    <span
      {...(STATE_FOR[status] ? { "data-state-id": STATE_FOR[status] } : {})}
      className={cn("inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-extrabold", spec?.cls ?? "bg-plane-100 text-slate-500")}
      {...(status === "generating" ? { role: "progressbar", "aria-label": statusLabel } : {})}
    >
      <Icon className="h-3 w-3 shrink-0" aria-hidden />
      {statusLabel}
    </span>
  );
}

function formatBytes(bytes: number, locale: string): string {
  const number = new Intl.NumberFormat(locale, { maximumFractionDigits: bytes >= 1024 ** 3 ? 2 : 1 });
  if (bytes < 1024) return `${number.format(bytes)} B`;
  if (bytes < 1024 * 1024) return `${number.format(bytes / 1024)} KB`;
  if (bytes < 1024 * 1024 * 1024) return `${number.format(bytes / (1024 * 1024))} MB`;
  return `${number.format(bytes / (1024 * 1024 * 1024))} GB`;
}
