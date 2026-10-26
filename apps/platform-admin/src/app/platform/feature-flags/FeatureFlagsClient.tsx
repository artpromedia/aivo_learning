"use client";

import { useMemo, useState } from "react";
import { Badge } from "@/components/primitives";
import { AdminDataGrid, type GridColumn, type GridRowAction } from "@/components/ui/AdminDataGrid";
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
  const [confirm, setConfirm] = useState<ConfirmConfig | null>(null);
  const [reload, setReload] = useState(0);
  const { run, node } = useStepUp(operator);

  const fetcher = useMemo(() => cursorFetcher("admin/api/admin-svc/feature-flags", adaptFlag), []);

  const columns: GridColumn<FlagRow>[] = [
    { key: "key", label: "Key", sortable: true, cardRole: "title", cell: (r) => <code>{r.key}</code> },
    { key: "description", label: "Description", sortable: true, cell: (r) => <span className="text-slate-700">{r.description}</span> },
    { key: "scope", label: "Scope", sortable: true, cardRole: "badge", cell: (r) => <Badge tone="neutral">{r.scope}</Badge> },
    { key: "rollout", label: "Rollout", align: "right", sortable: true, cell: (r) => <span className="tabular-nums text-slate-700">{`${r.rollout}%`}</span> },
    { key: "state", label: "State", sortable: true, cardRole: "badge", cell: (r) => <Badge tone={r.enabled ? "ok" : "neutral"}>{r.enabled ? "on" : "off"}</Badge> },
  ];

  const rowActions = (r: FlagRow): GridRowAction<FlagRow>[] => [
    {
      label: r.enabled ? "Disable flag" : "Enable flag", manage: true, danger: r.enabled,
      onSelect: () =>
        setConfirm({
          operationKey: `feature-flag.toggle:${r.key}`,
          title: `${r.enabled ? "Disable" : "Enable"} ${r.key}?`,
          confirmLabel: r.enabled ? "Disable" : "Enable",
          tone: r.enabled ? "danger" : "neutral", needReason: true,
          // reload bumps only once the mutation lands — including the step-up
          // retry path, where `run` re-invokes this fn after elevation.
          onConfirm: (reason) =>
            run("feature_flags.write", `${r.enabled ? "Disable" : "Enable"} flag ${r.key}`, async (stepUpToken) => {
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
        heading="Feature flags"
        columns={columns}
        fetcher={fetcher}
        rowName={(r) => r.key}
        canManage={canManage}
        rowActions={rowActions}
        reloadKey={reload}
        tabs={[
          { key: "On", label: "On" },
          { key: "Off", label: "Off" },
        ]}
        emptyTitle="No feature flags"
        emptyBody="Flags registered in admin-svc appear here."
      />
      <ConfirmDialog config={confirm} onClose={() => setConfirm(null)} />
      {node}
    </>
  );
}
