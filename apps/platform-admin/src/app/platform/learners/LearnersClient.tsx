"use client";

import { useMemo, useState } from "react";
import { useTranslations } from "next-intl";
import { Badge } from "@/components/primitives";
import { AdminDataGrid, type GridColumn } from "@/components/ui/AdminDataGrid";
import { SOURCE_IDS } from "@/lib/platform-api/source-ids";
import { EntityCell } from "@/components/ui/StatStrip";
import { ConfirmDialog, type ConfirmConfig } from "@/components/ui/ConfirmDialog";
import { useStepUp, type Operator } from "@/components/auth/useStepUp";
import { cursorFetcher } from "@/lib/platform-api/grid";
import { LearnerProfileDrawer } from "./LearnerProfileDrawer";
import type { LearnerRow } from "@/lib/platform-api/types";
import { wireValueLabel } from "@/i18n/wire-value-label";

const LEVELS: Record<number, { labelKey: string; tone: "ok" | "info" | "neutral" | "warn" | "danger" }> = {
  1: { labelKey: "levels.standard", tone: "ok" },
  2: { labelKey: "levels.supported", tone: "info" },
  3: { labelKey: "levels.modified", tone: "neutral" },
  4: { labelKey: "levels.foundational", tone: "warn" },
  5: { labelKey: "levels.preSymbolic", tone: "danger" },
};

const adaptLearner = (wire: unknown, fallback: { name: string; grade: string }): LearnerRow => {
  const r = wire as Record<string, unknown>;
  const name = String(r?.displayName ?? r?.name ?? fallback.name);
  const lvl = Number(r?.functioningLevel ?? r?.level ?? 1);
  return {
    id: String(r?.id ?? r?.learnerId ?? ""),
    name,
    initials: name.split(/\s+/).map((w) => w[0]).filter(Boolean).join("").slice(0, 2).toUpperCase() || "··",
    color: typeof r?.color === "string" ? r.color: "var(--brand-600)",
    tenant: String(r?.tenantName ?? r?.tenant ?? "—"),
    grade: String(r?.grade ?? fallback.grade),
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
  canReviewProfile = false,
  operator,
}: {
  canImpersonate: boolean;
  canReviewProfile?: boolean;
  operator: Operator;
}) {
  const common = useTranslations("platformB.common");
  const t = useTranslations("platformB.common.learners");
  const [openId, setOpenId] = useState<string | null>(null);
  const [confirm, setConfirm] = useState<ConfirmConfig | null>(null);
  const { run, node } = useStepUp(operator);

  const fetcher = useMemo(() => cursorFetcher("admin/api/admin-svc/learners", (wire) => adaptLearner(wire, { name: t("learner"), grade: t("ungraded") })), [t]);

  const columns: GridColumn<LearnerRow>[] = [
    { key: "name", label: t("learner"), sortable: true, cardRole: "title", cell: (r) => <EntityCell name={r.name} mono={r.initials} color={r.color} sub={r.tenant} /> },
    { key: "grade", label: t("grade"), sortable: true, cell: (r) => <span className="text-slate-600">{r.grade}</span> },
    { key: "level", label: t("level"), sortable: true, cardRole: "badge", cell: (r) => <Badge tone={LEVELS[r.level].tone}>{t("levelDisplay", { level: r.level, name: t(LEVELS[r.level].labelKey) })}</Badge> },
    { key: "tutor", label: t("primaryTutor"), cell: (r) => <span className="text-slate-600">{r.primaryTutor}</span> },
    { key: "status", label: t("status"), sortable: true, cardRole: "badge", cell: (r) => <Badge tone={r.status === "review" ? "warn" : "ok"}>{wireValueLabel(r.status, (key) => common(key as never))}</Badge> },
  ];

  return (
    <>
      <AdminDataGrid
        sourceId={SOURCE_IDS.learners}
        heading={t("heading")}
        columns={columns}
        fetcher={fetcher}
        rowName={(r) => r.name}
        onRowClick={(r) => setOpenId(r.id)}
        tabs={[
          // Tab KEYS equal the old DataTable labels — ?tab= deep links (e.g. the
          // dashboard's /platform/learners?tab=Needs%20review KPI card) carry them.
          { key: "Active", label: common("statuses.active") },
          { key: "Needs review", label: common("statuses.needsReview") },
        ]}
        emptyTitle={t("emptyTitle")}
        emptyBody={t("emptyBody")}
      />
      {openId ? (
        <LearnerProfileDrawer
          id={openId}
          canImpersonate={canImpersonate}
          canReviewProfile={canReviewProfile}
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
