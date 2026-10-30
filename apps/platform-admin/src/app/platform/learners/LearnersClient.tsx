"use client";

import { useMemo, useState } from "react";
import { Badge } from "@/components/primitives";
import { AdminDataGrid, type GridColumn } from "@/components/ui/AdminDataGrid";
import { EntityCell } from "@/components/ui/StatStrip";
import { ConfirmDialog, type ConfirmConfig } from "@/components/ui/ConfirmDialog";
import { useStepUp, type Operator } from "@/components/auth/useStepUp";
import { cursorFetcher } from "@/lib/platform-api/grid";
import { LearnerProfileDrawer } from "./LearnerProfileDrawer";
import type { LearnerRow } from "@/lib/platform-api/types";

const LEVELS: Record<number, { name: string; tone: "ok" | "info" | "neutral" | "warn" | "danger" }> = {
  1: { name: "Standard", tone: "ok" },
  2: { name: "Supported", tone: "info" },
  3: { name: "Modified", tone: "neutral" },
  4: { name: "Foundational", tone: "warn" },
  5: { name: "Pre-symbolic", tone: "danger" },
};

const adaptLearner = (wire: unknown): LearnerRow => {
  const r = wire as Record<string, unknown>;
  const name = String(r?.displayName ?? r?.name ?? "Learner");
  const lvl = Number(r?.functioningLevel ?? r?.level ?? 1);
  return {
    id: String(r?.id ?? r?.learnerId ?? ""),
    name,
    initials: name.split(/\s+/).map((w) => w[0]).filter(Boolean).join("").slice(0, 2).toUpperCase() || "··",
    color: typeof r?.color === "string" ? r.color: "var(--brand-600)",
    tenant: String(r?.tenantName ?? r?.tenant ?? "—"),
    grade: String(r?.grade ?? "Ungraded"),
    level: (lvl >= 1 && lvl <= 5 ? lvl : 1) as LearnerRow["level"],
    primaryTutor: String(r?.primaryTutor ?? "Nova"),
    status: (r?.flagged || r?.status === "review" ? "review" : "active") as LearnerRow["status"],
  };
};

/**
 * Cross-tenant learner directory on the server-cursor grid — the first console
 * migrated off ui/DataTable.tsx, because this list is the D20 poster child: at
 * district scale it is tens of thousands of rows, all of which the old
 * client-array table shipped to the browser to show six. Search, tabs, sort
 * and paging now round-trip through admin-svc; the browser holds one page.
 */
export function LearnersClient({
  canImpersonate,
  operator,
}: {
  canImpersonate: boolean;
  operator: Operator;
}) {
  const [openId, setOpenId] = useState<string | null>(null);
  const [confirm, setConfirm] = useState<ConfirmConfig | null>(null);
  const { run, node } = useStepUp(operator);

  const fetcher = useMemo(() => cursorFetcher("admin/api/admin-svc/learners", adaptLearner), []);

  const columns: GridColumn<LearnerRow>[] = [
    { key: "name", label: "Learner", sortable: true, cardRole: "title", cell: (r) => <EntityCell name={r.name} mono={r.initials} color={r.color} sub={r.tenant} /> },
    { key: "grade", label: "Grade", sortable: true, cell: (r) => <span className="text-slate-600">{r.grade}</span> },
    { key: "level", label: "Level", sortable: true, cardRole: "badge", cell: (r) => <Badge tone={LEVELS[r.level].tone}>L{r.level} {LEVELS[r.level].name}</Badge> },
    { key: "tutor", label: "Primary tutor", cell: (r) => <span className="text-slate-600">{r.primaryTutor}</span> },
    { key: "status", label: "Status", sortable: true, cardRole: "badge", cell: (r) => <Badge tone={r.status === "review" ? "warn" : "ok"}>{r.status}</Badge> },
  ];

  return (
    <>
      <AdminDataGrid
        heading="All learners"
        columns={columns}
        fetcher={fetcher}
        rowName={(r) => r.name}
        onRowClick={(r) => setOpenId(r.id)}
        tabs={[
          // Tab KEYS equal the old DataTable labels — ?tab= deep links (e.g. the
          // dashboard's /platform/learners?tab=Needs%20review KPI card) carry them.
          { key: "Active", label: "Active" },
          { key: "Needs review", label: "Needs review" },
        ]}
        emptyTitle="No learners yet"
        emptyBody="Learners appear here as tenants provision them."
      />
      {openId ? (
        <LearnerProfileDrawer
          id={openId}
          canImpersonate={canImpersonate}
          onClose={() => setOpenId(null)}
          onConfirm={setConfirm}
          run={run}
        />
      ) : null}
      <ConfirmDialog config={confirm} onClose={() => setConfirm(null)} />
      {node}
    </>
  );
}
