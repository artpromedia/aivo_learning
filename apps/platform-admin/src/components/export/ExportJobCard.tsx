"use client";

import {
  BadgeCheck, CircleAlert, Clock3, Download, FileArchive, Hourglass, RotateCw, XCircle,
} from "lucide-react";
import type { AdminStateId } from "@aivo/state-contract";
import { DOWNLOAD_LINK_TTL_MINUTES, type ExportJob } from "@aivo/admin-contracts/export-policy";
import { COPY } from "@/copy";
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
  return (
    <article
      aria-label={`Export ${job.dataset} — ${job.status}`}
      className={cn("rounded-2xl border border-plane-200 bg-white p-4 shadow-sm", className)}
    >
      <div className="flex flex-wrap items-center gap-2">
        <FileArchive className="h-4 w-4 shrink-0 text-slate-400" aria-hidden />
        <span className="text-[13px] font-extrabold text-ink">{job.dataset}</span>
        <StatusChip status={job.status} />
        {job.auditRef ? (
          <span className="font-mono text-[10.5px] font-bold text-slate-400">{job.auditRef}</span>
        ) : null}
        <span className="ml-auto text-[11.5px] font-semibold text-slate-400">{job.requestedAt}</span>
      </div>

      <p className="mt-1.5 text-[12px] text-slate-500">
        <span className="font-bold">{job.scopeSummary}</span> · {job.requestedBy} · {job.reason}
        {job.reference ? <span className="font-mono"> · {job.reference}</span> : null}
      </p>

      {job.status === "ready" ? (
        <div className="mt-2.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-[12px] text-slate-600">
          {job.rowCount != null ? <span><b>{job.rowCount.toLocaleString()}</b> rows</span> : null}
          {job.sizeBytes != null ? <span>{formatBytes(job.sizeBytes)}</span> : null}
          {job.checksum ? <span className="font-mono text-[10.5px] text-slate-400">{job.checksum}</span> : null}
          {job.expiresAt ? (
            <span className="inline-flex items-center gap-1 text-freshness-stale">
              <Hourglass className="h-3 w-3" aria-hidden /> expires {job.expiresAt}
            </span>
          ) : null}
        </div>
      ) : null}

      {job.status === "failed" && job.errorClass ? (
        <p className="mt-2 rounded-lg bg-danger-wash px-3 py-1.5 font-mono text-[11.5px] font-bold text-audit-failed">
          {job.errorClass}
        </p>
      ) : null}

      {job.downloads.length > 0 ? (
        <ul className="mt-2 space-y-0.5 border-t border-plane-100 pt-2 text-[11px] text-slate-400">
          {job.downloads.map((d, i) => (
            <li key={i}>Downloaded {d.at} by {d.by}</li>
          ))}
        </ul>
      ) : null}

      <div className="mt-3 flex flex-wrap items-center gap-2">
        {job.status === "ready" && onDownload ? (
          <button
            type="button"
            onClick={() => onDownload(job)}
            title={`${COPY.export.downloadExpires(DOWNLOAD_LINK_TTL_MINUTES)} · ${COPY.export.downloadAudited}`}
            className="inline-flex items-center gap-1.5 rounded-full bg-aivo-primary px-3.5 py-1.5 text-[12px] font-bold text-white shadow-purple hover:bg-aivo-primary-dark"
          >
            <Download className="h-3.5 w-3.5" aria-hidden /> Download
          </button>
        ) : null}
        {(job.status === "queued" || job.status === "generating") && onCancel ? (
          <button
            type="button"
            onClick={() => onCancel(job)}
            className="inline-flex items-center gap-1.5 rounded-full border border-plane-200 px-3 py-1.5 text-[12px] font-bold text-slate-600 hover:bg-plane-50"
          >
            <XCircle className="h-3.5 w-3.5" aria-hidden /> Cancel
          </button>
        ) : null}
        {job.status === "failed" && onRetry ? (
          <button
            type="button"
            onClick={() => onRetry(job)}
            className="inline-flex items-center gap-1.5 rounded-full border border-plane-200 px-3 py-1.5 text-[12px] font-bold text-slate-600 hover:bg-plane-50"
          >
            <RotateCw className="h-3.5 w-3.5" aria-hidden /> Retry
          </button>
        ) : null}
        {job.status === "expired" && onReRequest ? (
          <button
            type="button"
            onClick={() => onReRequest(job)}
            className="inline-flex items-center gap-1.5 rounded-full border border-plane-200 px-3 py-1.5 text-[12px] font-bold text-slate-600 hover:bg-plane-50"
          >
            <RotateCw className="h-3.5 w-3.5" aria-hidden /> {COPY.export.reRequest}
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
  const spec = {
    queued: { icon: Clock3, cls: "bg-plane-100 text-slate-600", label: COPY.export.jobQueued },
    generating: { icon: Hourglass, cls: "bg-aivo-primary/10 text-aivo-primary-dark", label: COPY.export.jobGenerating },
    ready: { icon: BadgeCheck, cls: "bg-audit-confirmed/10 text-audit-confirmed", label: COPY.export.jobReady },
    failed: { icon: CircleAlert, cls: "bg-danger-wash text-audit-failed", label: COPY.export.jobFailed },
    expired: { icon: Clock3, cls: "bg-plane-100 text-slate-400", label: COPY.export.jobExpired },
    cancelled: { icon: XCircle, cls: "bg-plane-100 text-slate-400", label: COPY.export.jobCancelled },
    "awaiting-review": { icon: Hourglass, cls: "bg-freshness-partial/10 text-freshness-partial", label: COPY.export.jobAwaitingReview },
  }[status];
  const Icon = spec.icon;
  return (
    <span
      data-state-id={STATE_FOR[status]}
      className={cn("inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10.5px] font-extrabold", spec.cls)}
      {...(status === "generating" ? { role: "progressbar", "aria-label": COPY.export.jobGenerating } : {})}
    >
      <Icon className="h-3 w-3 shrink-0" aria-hidden />
      {spec.label}
    </span>
  );
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  if (bytes < 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  return `${(bytes / (1024 * 1024 * 1024)).toFixed(2)} GB`;
}
