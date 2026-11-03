import * as React from "react";
import { getLocale, getTranslations } from "next-intl/server";
import { ShieldAlert, ShieldCheck, ShieldX, ShieldQuestion, Download, Inbox } from "lucide-react";
import { getSession } from "@/lib/auth";
import { hasHelpPermission } from "@/lib/admin/permissions";
import { listSupportRequestsAdmin } from "@/lib/admin/metrics";
import { listAttachmentsForRequest, type SupportAttachmentRecord } from "@/lib/attachments/service";
import { formatBytes, formatDate } from "@/lib/admin/format";
import { AdminPageHeader, Banner } from "@/components/page-kit";

export const dynamic = "force-dynamic";

/**
 * Support-request triage view (WS8). Operators see every request with its
 * attachments' SCAN STATE — but bytes are reachable only for `clean`
 * attachments: quarantined (pending_scan), scan_failed, and infected rows
 * render a state badge and deliberately NO download link (the download route
 * enforces the same clean-only gate server-side; this page never offers a
 * link that policy would refuse). Gated to help.support.read (platform admin
 * + support staff — marketing content editors never see requester data).
 */

type RequestsTranslator = (key: string) => string;

function ScanBadge({ status, t }: { status: string; t: RequestsTranslator }) {
  if (status === "clean") {
    return (
      <span className="inline-flex items-center gap-1 rounded-pill bg-[var(--status-ok-bg)] px-2 py-0.5 text-xs font-bold text-[var(--status-ok-fg)]">
        <ShieldCheck className="size-3" aria-hidden /> {t("scanClean")}
      </span>
    );
  }
  if (status === "infected") {
    return (
      <span className="inline-flex items-center gap-1 rounded-pill bg-[var(--status-watch-bg)] px-2 py-0.5 text-xs font-bold text-error" title={t("scanInfectedTip")}>
        <ShieldX className="size-3" aria-hidden /> {t("scanInfected")}
      </span>
    );
  }
  if (status === "scan_failed") {
    return (
      <span className="inline-flex items-center gap-1 rounded-pill bg-[var(--status-watch-bg)] px-2 py-0.5 text-xs font-bold text-[var(--status-warn-fg)]" title={t("scanFailedTip")}>
        <ShieldAlert className="size-3" aria-hidden /> {t("scanFailed")}
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 rounded-pill bg-[var(--status-warn-bg)] px-2 py-0.5 text-xs font-bold text-[var(--status-warn-fg)]" title={t("scanPendingTip")}>
      <ShieldQuestion className="size-3" aria-hidden /> {t("scanPending")}
    </span>
  );
}

export default async function AdminRequestsPage() {
  const t = await getTranslations("admin.requests");
  const locale = await getLocale();
  const session = await getSession();
  if (!session || !hasHelpPermission(session.role, "help.support.read")) {
    return (
      <Banner tone="danger" role="alert">{t("accessDenied")}</Banner>
    );
  }

  const requests = await listSupportRequestsAdmin(100);
  const attachmentsByRequest = new Map<string, SupportAttachmentRecord[]>();
  for (const r of requests) {
    attachmentsByRequest.set(r.requestId, await listAttachmentsForRequest(r.requestId));
  }

  return (
    <div className="flex flex-col gap-6">
      <AdminPageHeader title={t("title")} description={t("intro", { count: requests.length })} />

      {requests.length === 0 ? (
        <div className="flex items-center gap-2 rounded-lg border border-default bg-canvas px-5 py-4 text-base text-muted">
          <Inbox className="size-5" aria-hidden /> {t("empty")}
        </div>
      ) : (
        <div className="overflow-x-auto rounded-md border border-default bg-canvas focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary" role="region" aria-label={t("title")} tabIndex={0}>
          <table className="w-full min-w-[1050px] table-fixed text-start text-sm">
            <thead className="border-b border-default bg-surface text-xs font-semibold text-muted">
              <tr>
                <th className="w-[180px] px-4 py-2.5 text-start">{t("colRequest")}</th>
                <th className="w-[260px] px-4 py-2.5 text-start">{t("colSubject")}</th>
                <th className="w-[220px] px-4 py-2.5 text-start">{t("colFrom")}</th>
                <th className="w-[140px] px-4 py-2.5 text-start">{t("colStatus")}</th>
                <th className="w-[250px] px-4 py-2.5 text-start">{t("colAttachments")}</th>
              </tr>
            </thead>
            <tbody>
              {requests.map((r) => {
                const attachments = attachmentsByRequest.get(r.requestId) ?? [];
                return (
                  <tr key={r.requestId} className="border-b border-surface-hover align-top last:border-0">
                    <td className="px-4 py-2.5 font-mono text-sm text-muted" dir="ltr">
                      {r.requestId}
                      <div className="mt-0.5 text-xs text-muted">{formatDate(locale, r.createdAt)}</div>
                    </td>
                    <td className="px-4 py-2.5 text-ink">
                      <div className="font-semibold">{r.subject}</div>
                      <div className="mt-0.5 text-xs text-muted">{r.topic}</div>
                    </td>
                    <td className="break-words px-4 py-2.5 text-muted">
                      {r.name}
                      <div className="mt-0.5 break-words text-xs text-muted">{r.email}</div>
                    </td>
                    <td className="px-4 py-2.5 text-muted">{r.status === "ticket_created" ? t("ticket", { id: r.ticketId ?? "" }).trim() : t("received")}</td>
                    <td className="px-4 py-2.5">
                      {attachments.length === 0 ? (
                        <span className="text-sm text-muted">{t("none")}</span>
                      ) : (
                        <ul className="flex flex-col gap-1.5">
                          {attachments.map((a) => (
                            <li key={a.id} className="flex flex-wrap items-center gap-2">
                              <span className="max-w-[220px] truncate text-sm font-semibold text-ink" title={a.name}>{a.name}</span>
                              <span className="text-xs text-muted">{formatBytes(locale, a.sizeBytes)}</span>
                              <ScanBadge status={a.scanStatus} t={t} />
                              {a.scanStatus === "clean" ? (
                                <a
                                  href={`/api/support/attachments/${a.id}/download`}
                                  className="inline-flex items-center gap-1 rounded-pill border border-default px-2 py-0.5 text-xs font-bold text-primary hover:bg-surface-hover"
                                >
                                  <Download className="size-3" aria-hidden /> {t("download")}
                                </a>
                              ) : null}
                            </li>
                          ))}
                        </ul>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
