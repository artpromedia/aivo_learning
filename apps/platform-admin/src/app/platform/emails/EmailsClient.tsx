"use client";

import { useState } from "react";
import { Badge } from "@/components/primitives";
import { DataTable, type Column, type RowAction } from "@/components/ui/DataTable";
import { ConfirmDialog, type ConfirmConfig } from "@/components/ui/ConfirmDialog";
import { useStepUp, type Operator } from "@/components/auth/useStepUp";
import { resendEmail } from "@/lib/platform-api";
import type { EmailEventRow } from "@/lib/platform-api/types";

const FAILED = ["failed", "dead_letter", "bounced", "complained"];

function statusTone(s: EmailEventRow["status"]): "ok" | "warn" | "danger" {
  if (s === "sent") return "ok";
  if (FAILED.includes(s)) return "danger";
  return "warn"; // pending / sending
}

const fmt = (iso: string) => (iso ? iso.slice(0, 19).replace("T", " ") : "—");

export function EmailsClient({
  rows,
  canManage,
  operator,
}: {
  rows: EmailEventRow[];
  canManage: boolean;
  operator: Operator;
}) {
  const [confirm, setConfirm] = useState<ConfirmConfig | null>(null);
  const { run, node } = useStepUp(operator);

  const columns: Column<EmailEventRow>[] = [
    {
      key: "toEmail",
      label: "Recipient",
      sortValue: (r) => r.toEmail,
      cell: (r) => <span className="font-bold text-ink">{r.toEmail}</span>,
    },
    {
      key: "template",
      label: "Template",
      sortValue: (r) => r.template,
      cell: (r) => <code className="text-[12px] text-slate-500">{r.template}</code>,
    },
    {
      key: "status",
      label: "Status",
      sortValue: (r) => r.status,
      cell: (r) => <Badge tone={statusTone(r.status)}>{r.status.replace("_", " ")}</Badge>,
    },
    {
      key: "attempt",
      label: "Attempts",
      align: "right",
      sortValue: (r) => r.attempt,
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
      sortValue: (r) => r.createdAt,
      cell: (r) => <span className="text-slate-400">{fmt(r.createdAt)}</span>,
    },
  ];

  // Only failed emails can be retried (admin-svc rejects retry on any other
  // status), so the action is offered only for that row state.
  const rowActions = (r: EmailEventRow): RowAction<EmailEventRow>[] =>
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
                onConfirm: () => run("emails.resend", () => resendEmail(r.id)),
              }),
          },
        ]
      : [];

  return (
    <>
      <DataTable
        heading="Emails"
        rows={rows}
        columns={columns}
        canManage={canManage}
        rowActions={rowActions}
        tabs={[
          { label: "Sent", predicate: (r) => r.status === "sent" },
          { label: "Failed", predicate: (r) => FAILED.includes(r.status) },
          { label: "Pending", predicate: (r) => r.status === "pending" || r.status === "sending" },
        ]}
      />
      <ConfirmDialog config={confirm} onClose={() => setConfirm(null)} />
      {node}
    </>
  );
}
