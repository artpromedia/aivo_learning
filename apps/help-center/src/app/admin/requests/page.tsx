import * as React from "react";
import { ShieldAlert, ShieldCheck, ShieldX, ShieldQuestion, Download, Inbox } from "lucide-react";
import { getSession } from "@/lib/auth";
import { hasHelpPermission } from "@/lib/admin/permissions";
import { listSupportRequestsAdmin } from "@/lib/admin/metrics";
import { listAttachmentsForRequest, type SupportAttachmentRecord } from "@/lib/attachments/service";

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

function ScanBadge({ status }: { status: string }) {
  if (status === "clean") {
    return (
      <span className="inline-flex items-center gap-1 rounded-pill bg-[#F1FBF6] px-2 py-0.5 text-[11.5px] font-bold text-[#15803D]">
        <ShieldCheck className="size-3" aria-hidden /> Clean
      </span>
    );
  }
  if (status === "infected") {
    return (
      <span className="inline-flex items-center gap-1 rounded-pill bg-[#FEF2F2] px-2 py-0.5 text-[11.5px] font-bold text-error" title="Malware detected — the stored file was destroyed. No download exists.">
        <ShieldX className="size-3" aria-hidden /> Infected
      </span>
    );
  }
  if (status === "scan_failed") {
    return (
      <span className="inline-flex items-center gap-1 rounded-pill bg-[#FEF2F2] px-2 py-0.5 text-[11.5px] font-bold text-[#B45309]" title="Malware scanning could not complete after repeated attempts. The file stays quarantined — no download.">
        <ShieldAlert className="size-3" aria-hidden /> Scan failed
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 rounded-pill bg-[#FFF8EE] px-2 py-0.5 text-[11.5px] font-bold text-[#B45309]" title="Awaiting a malware-scan verdict. The file stays quarantined — no download until it scans clean.">
      <ShieldQuestion className="size-3" aria-hidden /> Scan pending
    </span>
  );
}

function humanSize(bytes: number): string {
  if (bytes >= 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  if (bytes >= 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${bytes} B`;
}

export default async function AdminRequestsPage() {
  const session = await getSession();
  if (!session || !hasHelpPermission(session.role, "help.support.read")) {
    return (
      <div className="rounded-[14px] border border-[#FBD5D5] bg-[#FEF2F2] px-5 py-4 text-sm font-semibold text-error" role="alert">
        Support-request triage is limited to platform administrators and support staff.
      </div>
    );
  }

  const requests = await listSupportRequestsAdmin(100);
  const attachmentsByRequest = new Map<string, SupportAttachmentRecord[]>();
  for (const r of requests) {
    attachmentsByRequest.set(r.requestId, await listAttachmentsForRequest(r.requestId));
  }

  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="font-heading text-2xl font-bold text-[#1C1733]">Support requests</h1>
        <p className="mt-1 text-[15px] text-[#5B5470]">
          Latest {requests.length} request(s). Attachment downloads are available only after a clean malware verdict — quarantined, failed, and infected files show state only.
        </p>
      </div>

      {requests.length === 0 ? (
        <div className="flex items-center gap-2 rounded-[14px] border border-[#EFEAF8] bg-white px-5 py-4 text-[15px] text-[#5B5470]">
          <Inbox className="size-5" aria-hidden /> No support requests yet.
        </div>
      ) : (
        <div className="overflow-x-auto rounded-[14px] border border-[#EFEAF8] bg-white">
          <table className="w-full text-left text-[14px]">
            <thead className="border-b border-[#EFEAF8] bg-[#FBFAFE] text-[12px] uppercase tracking-wide text-[#6B6485]">
              <tr>
                <th className="px-4 py-2.5">Request</th>
                <th className="px-4 py-2.5">Subject</th>
                <th className="px-4 py-2.5">From</th>
                <th className="px-4 py-2.5">Status</th>
                <th className="px-4 py-2.5">Attachments</th>
              </tr>
            </thead>
            <tbody>
              {requests.map((r) => {
                const attachments = attachmentsByRequest.get(r.requestId) ?? [];
                return (
                  <tr key={r.requestId} className="border-b border-[#F3F0FA] align-top last:border-0">
                    <td className="px-4 py-2.5 font-mono text-[13px] text-[#5B5470]">
                      {r.requestId}
                      <div className="mt-0.5 text-[12px] text-[#6B6485]">{r.createdAt.slice(0, 10)}</div>
                    </td>
                    <td className="px-4 py-2.5 text-[#1C1733]">
                      <div className="font-semibold">{r.subject}</div>
                      <div className="mt-0.5 text-[12px] text-[#6B6485]">{r.topic}</div>
                    </td>
                    <td className="px-4 py-2.5 text-[#5B5470]">
                      {r.name}
                      <div className="mt-0.5 text-[12px] text-[#6B6485]">{r.email}</div>
                    </td>
                    <td className="px-4 py-2.5 text-[#5B5470]">{r.status === "ticket_created" ? `Ticket ${r.ticketId ?? ""}`.trim() : "Received"}</td>
                    <td className="px-4 py-2.5">
                      {attachments.length === 0 ? (
                        <span className="text-[13px] text-[#6B6485]">None</span>
                      ) : (
                        <ul className="flex flex-col gap-1.5">
                          {attachments.map((a) => (
                            <li key={a.id} className="flex flex-wrap items-center gap-2">
                              <span className="max-w-[220px] truncate text-[13px] font-semibold text-[#1C1733]" title={a.name}>{a.name}</span>
                              <span className="text-[12px] text-[#6B6485]">{humanSize(a.sizeBytes)}</span>
                              <ScanBadge status={a.scanStatus} />
                              {a.scanStatus === "clean" ? (
                                <a
                                  href={`/api/support/attachments/${a.id}/download`}
                                  className="inline-flex items-center gap-1 rounded-pill border border-[#EFEAF8] px-2 py-0.5 text-[12px] font-bold text-primary hover:bg-[#F3EEFE]"
                                >
                                  <Download className="size-3" aria-hidden /> Download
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
