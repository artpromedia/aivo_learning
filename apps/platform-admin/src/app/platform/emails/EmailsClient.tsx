"use client";

import { useMemo, useState } from "react";
import { Badge } from "@/components/primitives";
import { AdminDataGrid, type GridColumn, type GridRowAction } from "@/components/ui/AdminDataGrid";
import { SOURCE_IDS } from "@/lib/platform-api/source-ids";
import { ConfirmDialog, outcomeFromResult, type ConfirmConfig } from "@/components/ui/ConfirmDialog";
import { useLocale, useTranslations } from "next-intl";
import type { Operator } from "@/components/auth/useStepUp";
import { cursorFetcher } from "@/lib/platform-api/grid";
import { resendEmail } from "@/lib/platform-api";
import type { EmailEventRow } from "@/lib/platform-api/types";

const FAILED = ["failed", "dead_letter", "bounced", "complained"];
const EMAIL_STATUSES = ["pending", "sending", "sent", "failed", "dead_letter", "bounced", "complained", "superseded"];

function statusTone(s: string): "ok" | "warn" | "danger" | "neutral" {
  if (s === "sent") return "ok";
  if (FAILED.includes(s)) return "danger";
  if (s === "superseded") return "neutral";
  return "warn"; // pending / sending — accepted for delivery, not delivered
}

const fmt = (iso: string, locale: string, unavailable: string) => {
  const date = new Date(iso);
  return iso && Number.isFinite(date.getTime())
    ? new Intl.DateTimeFormat(locale, { dateStyle: "medium", timeStyle: "short" }).format(date)
    : unavailable;
};

// Client-safe mirror of the server getter's row adapter (server.ts
// getEmailEvents): same field fallbacks, same status normalisation, no
// server-only imports.
const str = (v: unknown, d = ""): string => (v == null ? d : String(v));
const iso8601 = (v: unknown): string => (typeof v === "string" ? v : v ? String(v) : "");

type EmailGridRow = Omit<EmailEventRow, "status"> & { status: string };
const adaptEmailEvent = (wire: unknown): EmailGridRow => {
  const r = wire as Record<string, unknown>;
  if (!r || !Number.isFinite(r.attempt) || !Number.isFinite(r.maxAttempts) || !r.id || !(r.toEmail ?? r.to) || !(r.subject ?? r.templateAlias ?? r.tag)) throw new Error("INVALID_EMAIL_ROW");
  const s = str(r?.status).toLowerCase();
  return {
    id: str(r?.id),
    toEmail: str(r?.toEmail ?? r?.to),
    subject: str(r?.subject ?? r?.templateAlias ?? r?.tag),
    template: str(r?.templateAlias ?? r?.sendKind ?? r?.tag),
    status: EMAIL_STATUSES.includes(s) ? s : "unknown",
    attempt: Number(r.attempt),
    maxAttempts: Number(r.maxAttempts),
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
 * ?tab= deep links (e.g. ?tab=Failed) keep resolving. Resend is confirm-
 * gated but deliberately NOT step-up wrapped (round 10): admin-svc's retry
 * route re-queues an already-composed failed email to its original
 * recipient under requirePlatformAdmin with no step-up gate — the old
 * "emails.resend" wrapper claimed a protection the backend never enforced
 * (and, being unregistered, would have 400'd the exchange had it ever
 * fired). reloadKey re-fetches the grid page after a successful resend.
 */
export function EmailsClient({
  canManage,
  operator,
}: {
  canManage: boolean;
  operator: Operator;
}) {
  const locale = useLocale();
  const confirmT = useTranslations("confirmDialog");
  const t = useTranslations("platformB.emails");
  const common = useTranslations("platformB.common");
  const [confirm, setConfirm] = useState<ConfirmConfig | null>(null);
  const [reload, setReload] = useState(0);

  const fetcher = useMemo(() => cursorFetcher("admin/api/admin-svc/settings/emails", adaptEmailEvent), []);

  const statuses: Record<string, string> = {
    pending: t("statuses.pending"),
    sending: t("statuses.sending"),
    sent: t("statuses.sent"),
    failed: t("statuses.failed"),
    dead_letter: t("statuses.deadLetter"),
    bounced: t("statuses.bounced"),
    complained: t("statuses.complained"),
    superseded: t("statuses.superseded"),
    unknown: common("unavailable"),
  };

  const columns: GridColumn<EmailGridRow>[] = [
    {
      key: "toEmail",
      label: t("columns.recipient"),
      sortable: true,
      cardRole: "title",
      cell: (r) => <span className="font-bold text-ink">{r.toEmail}</span>,
    },
    {
      key: "template",
      label: t("columns.template"),
      cell: (r) => <code className="text-xs text-slate-500">{r.template || common("unavailable")}</code>,
    },
    {
      key: "status",
      label: t("columns.status"),
      sortable: true,
      cardRole: "badge",
      cell: (r) => <Badge tone={statusTone(r.status)}>{statuses[r.status] ?? common("unavailable")}</Badge>,
    },
    {
      key: "providerMessageId",
      label: t("columns.providerId"),
      cell: (r) =>
        r.providerMessageId ? (
          <code className="text-xs text-slate-500" title={r.providerMessageId}>
            {r.providerMessageId.length > 24 ? `${r.providerMessageId.slice(0, 24)}…` : r.providerMessageId}
          </code>
        ) : (
          <span className="text-slate-500">—</span>
        ),
    },
    {
      key: "attempt",
      label: t("columns.attempts"),
      align: "right",
      sortable: true,
      cell: (r) => (
        <span className="text-slate-500">
          {new Intl.NumberFormat(locale).format(r.attempt)}
          {r.maxAttempts ? `/${r.maxAttempts}` : ""}
        </span>
      ),
    },
    {
      key: "lastError",
      label: t("columns.lastError"),
      cell: (r) =>
        r.lastError ? (
          <span className="text-xs text-audit-failed" title={r.lastError}>
            {r.lastError.length > 60 ? `${r.lastError.slice(0, 60)}…` : r.lastError}
          </span>
        ) : (
          <span className="text-slate-500">—</span>
        ),
    },
    {
      key: "createdAt",
      label: t("columns.created"),
      sortable: true,
      cell: (r) => <span className="text-slate-500">{fmt(r.createdAt, locale, common("unavailable"))}</span>,
    },
  ];

  // Only failed emails can be retried (admin-svc rejects retry on any other
  // status), so the action is offered only for that row state.
  const rowActions = (r: EmailGridRow): GridRowAction<EmailGridRow>[] =>
    r.status === "failed"
      ? [
          {
            label: t("resend"),
            manage: true,
            onSelect: () =>
              setConfirm({
                operationKey: `email.resend:${r.id}`,
                title: t("resendTitle", { email: r.toEmail }),
                body: t("resendBody"),
                confirmLabel: t("resend"),
                tone: "neutral",
                needReason: false,
                // reload bumps only once the mutation lands.
                onConfirm: async () => {
                  const res = await resendEmail(r.id);
                  if (res.status === "success") setReload((n) => n + 1);
                  return outcomeFromResult(res, confirmT("failedFallback"), (requestId) => confirmT("supportReference", { requestId }));
                },
              }),
          },
        ]
      : [];

  return (
    <>
      <AdminDataGrid
        sourceId={SOURCE_IDS.emailOutbox}
        heading={t("gridHeading")}
        columns={columns}
        fetcher={fetcher}
        rowName={(r) => r.toEmail}
        canManage={canManage}
        rowActions={rowActions}
        reloadKey={reload}
        tabs={[
          { key: "Sent", label: t("tabs.sent") },
          { key: "Failed", label: t("tabs.failed") },
          { key: "Pending", label: t("tabs.pending") },
          { key: "Dead letter", label: t("tabs.deadLetter") },
          { key: "Superseded", label: t("tabs.superseded") },
        ]}
        emptyTitle={t("emptyTitle")}
        emptyBody={t("emptyBody")}
      />
      <ConfirmDialog config={confirm} onClose={() => setConfirm(null)} />
    </>
  );
}
