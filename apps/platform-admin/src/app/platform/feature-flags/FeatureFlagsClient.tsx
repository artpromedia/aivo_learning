"use client";

import { useMemo, useState } from "react";
import { useTranslations } from "next-intl";
import { Badge } from "@/components/primitives";
import { AdminDataGrid, type GridColumn, type GridRowAction } from "@/components/ui/AdminDataGrid";
import { SOURCE_IDS } from "@/lib/platform-api/source-ids";
import { ConfirmDialog, type ConfirmConfig } from "@/components/ui/ConfirmDialog";
import { useStepUp, type Operator } from "@/components/auth/useStepUp";
import { cursorFetcher } from "@/lib/platform-api/grid";
import { toggleFlag } from "@/lib/platform-api";
import type { FeatureFlagRow } from "@/lib/platform-api/types";

type FlagRow = FeatureFlagRow & { id: string };

// Client-safe mirror of the server getter's row adapter (server.ts
// getFeatureFlags): same field fallbacks, same rollout/scope derivation, no
// server-only imports. `id` is the flag key — the wire carries no separate id.
const adaptFlag = (wire: unknown): FlagRow => {
  const r = wire as Record<string, unknown>;
  const key = String(r?.key ?? r?.envVar ?? "");
  const enabled = Boolean(r?.active ?? r?.enabled);
  return {
    id: key,
    key,
    description: String(r?.label ?? r?.description ?? r?.name ?? ""),
    enabled,
    rollout: enabled ? 100 : 0,
    scope: "global",
  };
};

/**
 * Feature flags on the server-cursor grid: search, tabs, sort and paging
 * round-trip through the BFF; the browser holds one page, never the full flag
 * list (D20). Tab keys equal the old DataTable tab labels so existing ?tab=
 * deep links keep resolving. Toggling stays step-up-gated; the useStepUp
 * router.refresh() only reaches the server-rendered stat strip now, so
 * reloadKey re-fetches the grid page after a successful toggle.
 */
export function FeatureFlagsClient({
  canManage,
  operator,
}: {
  canManage: boolean;
  operator: Operator;
}) {
  const t = useTranslations("platformB.common.featureFlags");
  const [confirm, setConfirm] = useState<ConfirmConfig | null>(null);
  const [reload, setReload] = useState(0);
  const { run, node } = useStepUp(operator);

  const fetcher = useMemo(() => cursorFetcher("admin/api/admin-svc/feature-flags", adaptFlag), []);

  const columns: GridColumn<FlagRow>[] = [
    { key: "key", label: t("key"), sortable: true, cardRole: "title", cell: (r) => <code>{r.key}</code> },
    { key: "description", label: t("description"), sortable: true, cell: (r) => <span className="text-slate-700">{r.description}</span> },
    { key: "scope", label: t("scope"), sortable: true, cardRole: "badge", cell: (r) => <Badge tone="neutral">{r.scope === "global" ? t("global") : r.scope}</Badge> },
    { key: "rollout", label: t("rollout"), align: "right", sortable: true, cell: (r) => <span className="tabular-nums text-slate-700">{`${r.rollout}%`}</span> },
    { key: "state", label: t("state"), sortable: true, cardRole: "badge", cell: (r) => <Badge tone={r.enabled ? "ok" : "neutral"}>{r.enabled ? t("on") : t("off")}</Badge> },
  ];

  const rowActions = (r: FlagRow): GridRowAction<FlagRow>[] => [
    {
      label: r.enabled ? t("disableFlag") : t("enableFlag"), manage: true, danger: r.enabled,
      onSelect: () =>
        setConfirm({
          operationKey: `feature-flag.toggle:${r.key}`,
          title: t(r.enabled ? "disableTitle" : "enableTitle", { key: r.key }),
          confirmLabel: r.enabled ? t("disable") : t("enable"),
          tone: r.enabled ? "danger" : "neutral", needReason: true,
          // reload bumps only once the mutation lands — including the step-up
          // retry path, where `run` re-invokes this fn after elevation.
          onConfirm: (reason) =>
            run("feature_flags.write", t(r.enabled ? "disableOperation" : "enableOperation", { key: r.key }), async (stepUpToken) => {
              const res = await toggleFlag(r.key, !r.enabled, reason!, stepUpToken);
              if (res.status === "success") setReload((n) => n + 1);
              return res;
            }),
        }),
    },
  ];

  return (
    <>
      <AdminDataGrid
        sourceId={SOURCE_IDS.featureFlags}
        heading={t("heading")}
        columns={columns}
        fetcher={fetcher}
        rowName={(r) => r.key}
        canManage={canManage}
        rowActions={rowActions}
        reloadKey={reload}
        tabs={[
          { key: "On", label: t("on") },
          { key: "Off", label: t("off") },
        ]}
        emptyTitle={t("emptyTitle")}
        emptyBody={t("emptyBody")}
      />
      <ConfirmDialog config={confirm} onClose={() => setConfirm(null)} />
      {node}
    </>
  );
}
