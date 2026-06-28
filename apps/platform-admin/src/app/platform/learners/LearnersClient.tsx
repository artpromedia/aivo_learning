"use client";

import { useState } from "react";
import { Badge } from "@/components/primitives";
import { DataTable, type Column } from "@/components/ui/DataTable";
import { EntityCell } from "@/components/ui/StatStrip";
import { ConfirmDialog, type ConfirmConfig } from "@/components/ui/ConfirmDialog";
import { useStepUp, type Operator } from "@/components/auth/useStepUp";
import { LearnerProfileDrawer } from "./LearnerProfileDrawer";
import type { LearnerRow } from "@/lib/platform-api/types";

const LEVELS: Record<number, { name: string; tone: "ok" | "info" | "neutral" | "warn" | "danger" }> = {
  1: { name: "Standard", tone: "ok" },
  2: { name: "Supported", tone: "info" },
  3: { name: "Modified", tone: "neutral" },
  4: { name: "Foundational", tone: "warn" },
  5: { name: "Pre-symbolic", tone: "danger" },
};

export function LearnersClient({
  rows,
  canImpersonate,
  operator,
}: {
  rows: LearnerRow[];
  canImpersonate: boolean;
  operator: Operator;
}) {
  const [openId, setOpenId] = useState<string | null>(null);
  const [confirm, setConfirm] = useState<ConfirmConfig | null>(null);
  const { run, node } = useStepUp(operator);

  const columns: Column<LearnerRow>[] = [
    { key: "name", label: "Learner", sortValue: (r) => r.name, cell: (r) => <EntityCell name={r.name} mono={r.initials} color={r.color} sub={r.tenant} /> },
    { key: "grade", label: "Grade", sortValue: (r) => r.grade, cell: (r) => <span className="text-slate-600">{r.grade}</span> },
    { key: "level", label: "Level", sortValue: (r) => r.level, cell: (r) => <Badge tone={LEVELS[r.level].tone}>L{r.level} {LEVELS[r.level].name}</Badge> },
    { key: "tutor", label: "Primary tutor", sortValue: (r) => r.primaryTutor, cell: (r) => <span className="text-slate-600">{r.primaryTutor}</span> },
    { key: "status", label: "Status", sortValue: (r) => r.status, cell: (r) => <Badge tone={r.status === "review" ? "warn" : "ok"}>{r.status}</Badge> },
  ];

  return (
    <>
      <DataTable
        heading="All learners"
        rows={rows}
        columns={columns}
        onRowClick={(r) => setOpenId(r.id)}
        tabs={[
          { label: "Active", predicate: (r) => r.status === "active" },
          { label: "Needs review", predicate: (r) => r.status === "review" },
        ]}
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
