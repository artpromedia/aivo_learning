"use client";

import { useMemo, useState } from "react";
import { useTranslations } from "next-intl";
import { Badge } from "@/components/primitives";
import { AdminDataGrid, type GridColumn } from "@/components/ui/AdminDataGrid";
import { SOURCE_IDS } from "@/lib/platform-api/source-ids";
import { ConfirmDialog, type ConfirmConfig } from "@/components/ui/ConfirmDialog";
import { useStepUp, type Operator } from "@/components/auth/useStepUp";
import { cursorFetcher } from "@/lib/platform-api/grid";
import { endImpersonationSession } from "@/lib/platform-api";
import type { ImpersonationRow } from "@/lib/platform-api/types";
import { wireValueLabel } from "@/i18n/wire-value-label";

const statusTone = (s: ImpersonationRow["status"]) => (s === "active" ? "warn" : "neutral");

// Client-safe mirrors of server.ts's defensive coercions — this file must not
// import "server-only" code.
const str = (v: unknown, d = ""): string => (v == null ? d : String(v));
const iso = (v: unknown): string => (typeof v === "string" ? v : v ? String(v) : "");

// Wire → row adapter for identity-svc GET /api/impersonation/history; the
// session is "active" precisely while it has no endedAt.
const adaptSession = (wire: unknown): ImpersonationRow => {
  const r = wire as Record<string, unknown>;
  return {
    id: str(r?.id),
    actor: str(r?.actorId ?? r?.actorEmail ?? r?.act),
    subject: str(r?.subjectId ?? r?.subjectEmail ?? r?.sub),
    reason: str(r?.reason ?? r?.justificationTicketId, "—"),
    startedAt: iso(r?.startedAt),
    endedAt: r?.endedAt ? iso(r.endedAt) : undefined,
    status: (r?.endedAt ? "ended" : "active") as ImpersonationRow["status"],
  };
};

/**
 * Client island for the impersonation audit table on the server-cursor grid.
 * Active rows carry the F21 kill switch: an audited, step-up-gated, reason-
 * required "End session" (impersonation manage only) that revokes a
 * stuck-active session remotely and leaves a visible receipt. Tab keys equal
 * the old DataTable labels so ?tab= deep links keep working.
 */
export function ImpersonationClient({ canManage, operator }: { canManage: boolean; operator: Operator }) {
  const t = useTranslations("platformB.impersonation.client");
  const common = useTranslations("platformB.common");
  const fetcher = useMemo(() => cursorFetcher("identity/api/impersonation/history", adaptSession), []);
  const stepUp = useStepUp(operator);
  const [confirm, setConfirm] = useState<ConfirmConfig | null>(null);
  const [receipt, setReceipt] = useState<{ tone: "ok" | "error"; text: string } | null>(null);
  const [reloadKey, setReloadKey] = useState(0);

  const endSession = (row: ImpersonationRow) =>
    setConfirm({
      operationKey: `impersonation.end:${row.id}`,
      title: t("endImpersonationSession"),
      body: t("endBody", { actor: row.actor, subject: row.subject }),
      tone: "danger",
      needReason: true,
      reasonPlaceholder: t("reasonPlaceholder"),
      confirmLabel: t("endSession"),
      onConfirm: async (reason) =>
        stepUp.run("impersonation.remote_end", t("endAction", { actor: row.actor, subject: row.subject }), async (stepUpToken) => {
          const res = await endImpersonationSession(row.id, reason ?? "", stepUpToken);
          if (res.status === "success") {
            setReceipt({ tone: "ok", text: t(res.data.alreadyEnded ? "alreadyEndedReceipt" : "endedReceipt", { id: res.data.sessionId }) });
            setReloadKey((k) => k + 1);
          } else if (res.status === "error" && res.error !== "step_up_required") {
            setReceipt({ tone: "error", text: t("endFailure", { id: row.id, error: res.error }) });
          }
          return res;
        }),
    });

  const columns: GridColumn<ImpersonationRow>[] = [
    { key: "actor", label: t("actor"), sortable: true, cardRole: "title", cell: (r) => <span className="font-bold text-ink">{r.actor}</span> },
    { key: "subject", label: t("subject"), sortable: true, cell: (r) => <span className="text-slate-700">{r.subject}</span> },
    { key: "reason", label: t("reason"), sortable: true, cell: (r) => <span className="text-slate-700">{r.reason}</span> },
    { key: "startedAt", label: t("started"), sortable: true, cell: (r) => <span className="text-slate-500">{r.startedAt}</span> },
    { key: "status", label: t("status"), sortable: true, cardRole: "badge", cell: (r) => <Badge tone={statusTone(r.status)}>{wireValueLabel(r.status, (key) => common(key as never))}</Badge> },
  ];

  return (
    <>
      {receipt ? (
        <p
          role={receipt.tone === "error" ? "alert" : "status"}
          className={`mb-3 rounded-lg px-3 py-2 text-xs font-bold ${receipt.tone === "error" ? "bg-danger-wash text-audit-failed" : "bg-emerald-50 text-emerald-700"}`}
        >
          {receipt.text}
        </p>
      ) : null}
      <AdminDataGrid
        sourceId={SOURCE_IDS.impersonation}
        heading={t("allSessions")}
        columns={columns}
        fetcher={fetcher}
        rowName={(r) => `${r.actor} → ${r.subject}`}
        canManage={canManage}
        reloadKey={reloadKey}
        rowActions={(r) =>
          r.status === "active"
            ? [{ label: t("endSession"), danger: true, manage: true, onSelect: endSession }]
            : []
        }
        tabs={[
          { key: "Active", label: t("active") },
          { key: "Ended", label: t("ended") },
        ]}
        emptyTitle={t("noImpersonationSessions")}
        emptyBody={t("emptySessionsDescription")}
      />
      <ConfirmDialog config={confirm} onClose={() => setConfirm(null)} />
      {stepUp.node}
    </>
  );
}
