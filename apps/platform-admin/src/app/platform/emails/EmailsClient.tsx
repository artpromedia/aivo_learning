"use client";

import { useMemo, useState } from "react";
import { Badge } from "@/components/primitives";
import { AdminDataGrid, type GridColumn, type GridRowAction } from "@/components/ui/AdminDataGrid";
import { ConfirmDialog, type ConfirmConfig } from "@/components/ui/ConfirmDialog";
import { useStepUp, type Operator } from "@/components/auth/useStepUp";
import { cursorFetcher } from "@/lib/platform-api/grid";
import { resendEmail } from "@/lib/platform-api";
import type { EmailEventRow } from "@/lib/platform-api/types";

const FAILED = ["failed", "dead_letter", "bounced", "complained"];
const EMAIL_STATUSES = ["pending", "sending", "sent", "failed", "dead_letter", "bounced", "complained"];

function statusTone(s: EmailEventRow["status"]): "ok" | "warn" | "danger" {
  if (s === "sent") return "ok";
  if (FAILED.includes(s)) return "danger";
  return "warn"; // pending / sending
}

const fmt = (iso: string) => (iso ? iso.slice(0, 19).replace("T", " ") : "—");

// Client-safe mirror of the server getter's row adapter (server.ts
// getEmailEvents): same field fallbacks, same status normalisation, no
// server-only imports.
const str = (v: unknown, d = ""): string => (v == null ? d : String(v));
const iso8601 = (v: unknown): string => (typeof v === "string" ? v : v ? String(v) : "");

const adaptEmailEvent = (wire: unknown): EmailEventRow => {
  const r = wire as Record<string, unknown>;
  const s = str(r?.status).toLowerCase();
  return {
    id: str(r?.id),
    toEmail: str(r?.toEmail ?? r?.to, "—"),
    subject: str(r?.subject ?? r?.templateAlias ?? r?.tag, "—"),
    template: str(r?.templateAlias ?? r?.sendKind ?? r?.tag, "—"),
    status: (EMAIL_STATUSES.includes(s) ? s : "pending") as EmailEventRow["status"],
    attempt: Number(r?.attempt ?? 0),
    maxAttempts: Number(r?.maxAttempts ?? 0),
    lastError: str(r?.lastError),
    providerMessageId: str(r?.providerMessageId),
    createdAt: iso8601(r?.createdAt),
    sentAt: iso8601(r?.sentAt),
    failedAt: iso8601(r?.failedAt),
  };
};

/**
 * Email outbox on the server-cursor grid: search, tabs, sort and paging
 * round-trip through the BFF; the browser holds one page, never the full
 * outbox (D20). Tab keys equal the old DataTable tab labels so existing
 * ?tab= deep links (e.g. ?tab=Failed) keep resolving. Resend stays
 * step-up-gated; the useStepUp router.refresh() only reaches the
 * server-rendered stat strip now, so reloadKey re-fetches the grid page
 * after a successful resend.
 */
export function EmailsClient({
  canManage,
  operator,
}: {
  canManage: boolean;
  operator: Operator;
}) {
  const [confirm, setConfirm] = useState<ConfirmConfig | null>(null);
  const [reload, setReload] = useState(0);
  const { run, node } = useStepUp(operator);

  const fetcher = useMemo(() => cursorFetcher("admin/api/admin-svc/settings/emails", adaptEmailEvent), []);

  const columns: GridColumn<EmailEventRow>[] = [
    {
      key: "toEmail",
      label: "Recipient",
      sortable: true,
      cardRole: "title",
      cell: (r) => <span className="font-bold text-ink">{r.toEmail}</span>,
    },
    {
      key: "template",
      label: "Template",
      sortable: true,
      cell: (r) => <code className="text-[12px] text-slate-500">{r.template}</code>,
    },
    {
      key: "status",
      label: "Status",
      sortable: true,
      cardRole: "badge",
      cell: (r) => <Badge tone={statusTone(r.status)}>{r.status.replace("_", " ")}</Badge>,
    },
    {
      key: "attempt",
      label: "Attempts",
      align: "right",
      sortable: true,
      cell: (r) => (
        <span className="text-slate-400">
          {r.attempt}
          {r.maxAttempts ? `/${r.maxAttempts}` : ""}
        </span>
      ),
    },
    {
      key: "lastError",
      label: "Last error",
      cell: (r) =>
        r.lastError ? (
          <span className="text-[12px] text-red-600" title={r.lastError}>
            {r.lastError.length > 60 ? `${r.lastError.slice(0, 60)}…` : r.lastError}
          </span>
        ) : (
          <span className="text-slate-300">—</span>
        ),
    },
    {
      key: "createdAt",
      label: "Created",
      sortable: true,
      cell: (r) => <span className="text-slate-400">{fmt(r.createdAt)}</span>,
    },
  ];

  // Only failed emails can be retried (admin-svc rejects retry on any other
  // status), so the action is offered only for that row state.
  const rowActions = (r: EmailEventRow): GridRowAction<EmailEventRow>[] =>
    r.status === "failed"
      ? [
          {
            label: "Resend",
            manage: true,
            onSelect: () =>
              setConfirm({
                title: `Resend email to ${r.toEmail}?`,
                body: "Re-queues this failed email for delivery; the comms outbox worker will re-attempt it.",
                confirmLabel: "Resend",
                tone: "neutral",
                needReason: false,
                // reload bumps only once the mutation lands — including the
                // step-up retry path, where `run` re-invokes this fn after
                // elevation.
                onConfirm: () =>
                  run("emails.resend", async () => {
                    const res = await resendEmail(r.id);
                    if (res.status === "success") setReload((n) => n + 1);
                    return res;
                  }),
              }),
          },
        ]
      : [];

  return (
    <>
      <AdminDataGrid
        heading="Emails"
        columns={columns}
        fetcher={fetcher}
        rowName={(r) => r.toEmail}
        canManage={canManage}
        rowActions={rowActions}
        reloadKey={reload}
        tabs={[
          { key: "Sent", label: "Sent" },
          { key: "Failed", label: "Failed" },
          { key: "Pending", label: "Pending" },
        ]}
        emptyTitle="No email events"
        emptyBody="Transactional sends appear here as the comms-svc outbox processes them."
      />
      <ConfirmDialog config={confirm} onClose={() => setConfirm(null)} />
      {node}
    </>
  );
}
