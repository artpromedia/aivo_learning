"use client";

import { useMemo, useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { Badge, Button } from "@/components/primitives";
import { AdminDataGrid, type GridColumn, type GridRowAction } from "@/components/ui/AdminDataGrid";
import { SOURCE_IDS } from "@/lib/platform-api/source-ids";
import { useStepUp, type Operator } from "@/components/auth/useStepUp";
import { cursorFetcher } from "@/lib/platform-api/grid";
import { setTenantSeatLimit } from "@/lib/platform-api";
import type { SeatRow } from "@/lib/platform-api/types";
import { DialogTrap } from "@aivo/overlay-kit";

const FIELD =
  "mt-1 w-full rounded-xl border border-plane-200 px-3.5 py-2.5 text-sm text-ink outline-none focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-action";

/** The grid contract keys rows by `id`; seats are keyed by tenant. */
type SeatGridRow = SeatRow & { id: string };

// Client-safe mirror of server.ts getSeatRows's adapter — this file must not
// import from server.ts ("server-only"), so the small helpers live here.
const str = (v: unknown, d = ""): string => (v == null ? d : String(v));
const num = (v: unknown): number => Number(v ?? 0);

const adaptSeat = (wire: unknown): SeatGridRow => {
  const r = wire as Record<string, unknown>;
  const tenantId = str(r?.tenantId);
  const status = str(r?.status);
  return {
    id: tenantId,
    tenantId,
    name: str(r?.name, "—"),
    type: str(r?.type).toLowerCase(),
    seatLimit: r?.seatLimit == null ? null : num(r.seatLimit),
    used: num(r?.used),
    allocated: r?.allocated == null ? null : num(r.allocated),
    utilizationPct: r?.utilizationPct == null ? null : num(r.utilizationPct),
    status: (["ok", "warn", "over", "unlimited"].includes(status) ? status : "ok") as SeatRow["status"],
  };
};

const statusTone = (s: SeatRow["status"]): "ok" | "warn" | "danger" | "info" =>
  s === "over" ? "danger" : s === "warn" ? "warn" : s === "unlimited" ? "info" : "ok";
export function seatLimitText(seatLimit: number | null, unlimitedLabel: string): string | null {
  return seatLimit == null ? unlimitedLabel : null;
}

/** Inline utilization bar; turns amber ≥90%, red when over capacity. */
function UtilBar({ row }: { row: SeatRow }) {
  const locale = useLocale();
  const t = useTranslations("platformB.common");
  if (row.seatLimit == null) return <span className="text-slate-500">{seatLimitText(row.seatLimit, t("unlimited"))}</span>;
  const pct = row.utilizationPct ?? 0;
  const color = row.status === "over" ? "bg-rose-500" : row.status === "warn" ? "bg-amber-500" : "bg-emerald-500";
  return (
    <div className="flex items-center gap-2">
      <div className="h-2 w-28 overflow-hidden rounded-full bg-plane-100">
        <div className={`h-full ${color}`} style={{ width: `${Math.min(100, pct)}%` }} />
      </div>
      <span className="tabular-nums text-xs text-slate-500">
        {row.used.toLocaleString(locale)}/{row.seatLimit.toLocaleString(locale)} ({pct}%)
      </span>
    </div>
  );
}

function AdjustCapDialog({
  row,
  onCancel,
  onSubmit,
}: {
  row: SeatRow;
  onCancel: () => void;
  onSubmit: (seatLimit: number | null) => Promise<void>;
}) {
  const t = useTranslations("platformB.seats");
  const locale = useLocale();
  const common = useTranslations("platformB.common");
  const [value, setValue] = useState(row.seatLimit == null ? "" : String(row.seatLimit));
  const [unlimited, setUnlimited] = useState(row.seatLimit == null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center bg-slate-900/50 p-6 backdrop-blur-sm" onClick={onCancel}>
      <div role="dialog" aria-modal="true" aria-label={t("dialog.title")} className="w-[min(460px,100%)] rounded-xl bg-white p-6 shadow-2xl" onClick={(e) => e.stopPropagation()}>
        <DialogTrap onClose={onCancel} />
        <h2 className="font-heading text-lg font-semibold text-ink">{t("dialog.heading", { tenant: row.name })}</h2>
        <p className="mt-1.5 text-sm text-slate-500">
          {t("dialog.description", { used: row.used.toLocaleString(locale) })}
        </p>
        <label className="mt-4 flex items-center gap-2 text-sm font-semibold text-slate-600">
          <input type="checkbox" className="h-6 w-6 accent-action" checked={unlimited} onChange={(e) => setUnlimited(e.target.checked)} />
          {t("dialog.unlimited")}
        </label>
        {!unlimited ? (
          <label className="mt-3 block text-xs font-bold text-slate-600">
            {t("dialog.seatCap")}
            <input
              autoFocus
              value={value}
              onChange={(e) => setValue(e.target.value.replace(/[^0-9]/g, ""))}
              inputMode="numeric"
              placeholder={t("dialog.seatCapPlaceholder")}
              className={FIELD}
            />
          </label>
        ) : null}
        {err ? <div className="mt-3 rounded-xl bg-internal-soft px-3 py-2 text-sm font-semibold text-internal">{err}</div> : null}
        <div className="mt-5 flex justify-end gap-2.5">
          <Button variant="ghost" onClick={onCancel}>{common("cancel")}</Button>
          <Button
            disabled={busy}
            onClick={async () => {
              const next = unlimited ? null : Number(value);
              if (!unlimited && (!Number.isInteger(next) || (next as number) < 0)) {
                return setErr(t("dialog.errors.invalidCap"));
              }
              if (!unlimited && (next as number) < row.used) {
                setErr(t("dialog.errors.belowUsage", { used: row.used.toLocaleString(locale), next: (next as number).toLocaleString(locale) }));
              }
              setBusy(true);
              try {
                await onSubmit(next);
              } finally {
                setBusy(false);
              }
            }}
          >
            {busy ? t("dialog.saving") : t("dialog.save")}
          </Button>
        </div>
      </div>
    </div>
  );
}

/**
 * Seat utilization on the server-cursor grid: the browser holds one page and a
 * cursor, never the full tenant list. Tab keys equal the old DataTable tab
 * labels so existing ?tab= deep links keep working.
 */
export function SeatsClient({
  canManage,
  operator,
}: {
  canManage: boolean;
  operator: Operator;
}) {
  const t = useTranslations("platformB.seats");
  const common = useTranslations("platformB.common");
  const locale = useLocale();
  const [editing, setEditing] = useState<SeatGridRow | null>(null);
  // reloadKey: router.refresh() (inside useStepUp) only re-renders the server
  // stat strip; the grid holds its own cursor page and re-fetches when this
  // counter changes.
  const [reload, setReload] = useState(0);
  const { run, node } = useStepUp(operator);

  const fetcher = useMemo(() => cursorFetcher("admin/api/admin-svc/seats", adaptSeat), []);

  const columns: GridColumn<SeatGridRow>[] = [
    { key: "name", label: t("columns.tenant"), sortable: true, cardRole: "title", cell: (r) => (
      <div><div className="font-semibold text-ink">{r.name}</div><span className="text-xs capitalize text-slate-500">{r.type}</span></div>
    ) },
    { key: "utilizationPct", label: t("columns.utilization"), sortable: true, cell: (r) => <UtilBar row={r} /> },
    { key: "used", label: t("columns.inUse"), align: "right", sortable: true, cell: (r) => <span className="tabular-nums text-slate-500">{r.used.toLocaleString(locale)}</span> },
    { key: "status", label: t("columns.status"), sortable: true, cardRole: "badge", cell: (r) => <Badge tone={statusTone(r.status)}>{r.status === "over" ? t("statuses.over") : r.status === "warn" ? t("statuses.nearCapacity") : r.status === "unlimited" ? common("unlimited") : t("statuses.healthy")}</Badge> },
  ];

  const rowActions = (r: SeatGridRow): GridRowAction<SeatGridRow>[] => [
    { label: t("actions.adjustCap"), manage: true, onSelect: () => setEditing(r) },
  ];

  return (
    <>
      <AdminDataGrid
        sourceId={SOURCE_IDS.seats}
        heading={t("gridHeading")}
        columns={columns}
        fetcher={fetcher}
        rowName={(r) => r.name}
        canManage={canManage}
        rowActions={rowActions}
        tabs={[
          { key: "Over capacity", label: t("tabs.overCapacity") },
          { key: "Near capacity", label: t("tabs.nearCapacity") },
          { key: "Healthy", label: t("tabs.healthy") },
        ]}
        reloadKey={reload}
        emptyTitle={t("empty.title")}
        emptyBody={t("empty.body")}
      />
      {editing ? (
        <AdjustCapDialog
          row={editing}
          onCancel={() => setEditing(null)}
          onSubmit={async (seatLimit) => {
            const tenant = editing;
            setEditing(null);
            // The wrapped fn is also what useStepUp retries after elevation, so
            // the grid reloads on the success of either path.
            await run("billing.mutate", t("stepUp.adjustAction", { tenantId: tenant.tenantId }), async (stepUpToken) => {
              const res = await setTenantSeatLimit(tenant.tenantId, seatLimit, stepUpToken);
              if (res.status === "success") setReload((n) => n + 1);
              return res;
            });
          }}
        />
      ) : null}
      {node}
    </>
  );
}
