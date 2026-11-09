"use client";

import { useTranslations } from "next-intl";
import { useMemo } from "react";
import { Badge } from "@/components/primitives";
import { AdminDataGrid, type GridColumn } from "@/components/ui/AdminDataGrid";
import { SOURCE_IDS } from "@/lib/platform-api/source-ids";
import { cursorFetcher } from "@/lib/platform-api/grid";
import type { AuditRow } from "@/lib/platform-api/types";

type AuditGridRow = Omit<AuditRow, "outcome"> & { outcome: "success" | "failure" | "unknown" };

// Client-safe port of the server adapter (server.ts is server-only): tolerant
// of audit-svc field names (createdAt/actorEmail/resourceId) and the console's
// own (occurredAt/actor/target); absent outcomes remain unknown.
const str = (v: unknown, d = ""): string => (v == null ? d : String(v));
const iso = (v: unknown): string => (typeof v === "string" ? v : v ? String(v) : "");

const adaptAuditEvent = (wire: unknown): AuditGridRow => {
  const r = wire as Record<string, unknown>;
  return {
    id: str(r?.id),
    occurredAt: iso(r?.createdAt ?? r?.occurredAt),
    actor: str(r?.actorEmail ?? r?.actorId ?? r?.actor),
    action: str(r?.action),
    target: str(r?.resourceId ?? r?.resourceType ?? r?.target),
    outcome: (str(r?.outcome).toLowerCase().startsWith("fail")
      ? "failure"
      : str(r?.outcome).toLowerCase().startsWith("success") ? "success" : "unknown"),
  };
};

/**
 * Global audit trail on the server-cursor grid. The hash-chained log is
 * append-only and unbounded, so the browser holds ONE page and a cursor —
 * the full trail never crosses to the client (D20). The trail is read-only:
 * no row actions, no mutations, nothing to reload after.
 */
export function AuditClient({ canManage }: { canManage: boolean }) {
  const t = useTranslations("platformB.audit");
  const common = useTranslations("platformB.common");
  const fetcher = useMemo(() => cursorFetcher("admin/api/admin-svc/audit-log", adaptAuditEvent), []);
  const outcomes: Record<string, string> = {
    success: t("outcomes.success"),
    failure: t("outcomes.failure"),
    unknown: common("unknown"),
  };

  const columns: GridColumn<AuditGridRow>[] = [
    { key: "occurredAt", label: t("columns.time"), sortable: true, cell: (r) => <span className="text-slate-500">{r.occurredAt}</span> },
    { key: "actor", label: t("columns.actor"), cell: (r) => <span>{r.actor}</span> },
    { key: "action", label: t("columns.action"), cardRole: "title", cell: (r) => <code>{r.action}</code> },
    { key: "target", label: t("columns.target"), cell: (r) => <span>{r.target || common("unavailable")}</span> },
    { key: "outcome", label: t("columns.outcome"), cardRole: "badge", cell: (r) => <Badge tone={r.outcome === "success" ? "ok" : r.outcome === "failure" ? "danger" : "neutral"}>{outcomes[r.outcome] ?? common("unavailable")}</Badge> },
  ];

  return (
    <AdminDataGrid
      sourceId={SOURCE_IDS.auditLog}
      heading={t("gridHeading")}
      columns={columns}
      fetcher={fetcher}
      rowName={(r) => t("rowName", { action: r.action, actor: r.actor })}
      canManage={canManage}
      emptyTitle={t("emptyTitle")}
      emptyBody={t("emptyBody")}
    />
  );
}
