"use client";

import { useMemo, useState } from "react";
import { Badge } from "@/components/primitives";
import { AdminDataGrid, type GridColumn, type GridRowAction } from "@/components/ui/AdminDataGrid";
import { ConfirmDialog, type ConfirmConfig } from "@/components/ui/ConfirmDialog";
import { useStepUp, type Operator, type StepUpRun } from "@/components/auth/useStepUp";
import { adaptPage } from "@/lib/platform-api/grid";
import { serializeQuery, type GridFetcher, type GridQueryState } from "@aivo/admin-contracts/grid";
import { requestFocusRelease, setFocusQuarantine } from "@/lib/platform-api";
import type {
  Result,
  FocusOpsSessionRow,
  FocusOpsReleaseRow,
  FocusOpsDeviceRow,
  FocusOpsEntitlementRow,
} from "@/lib/platform-api/types";

/**
 * Focus Ops client island (Phase 19). Four server-cursor queues over the
 * admin-svc focus-ops namespace:
 *   Sessions (Active · Beyond deadline · Stranded · Settled)
 *   Devices (global opaque-id/serial search)
 *   Release rail (In flight · Failed · Timed out · Completed)
 *   Entitlements (Live · Reconciliation · Ended) — read-only billing rows
 *
 * House rules enforced here:
 *  - tenant-scoped drill-down: the sessions/devices queues require an explicit
 *    tenant id (or an opaque device/serial search) — the backend 400s without
 *    one, and the UI says so instead of listing globally;
 *  - PII-safe: opaque learner/device ids only, no names;
 *  - the two mutations are ConfirmDialog(needReason) + useStepUp gated
 *    ("focus.release.crossTenant" / "focus.quarantine"), and a release only
 *    ever claims state 'requested' — progress comes from device evidence.
 */

type QueueKey = "sessions" | "devices" | "releases" | "entitlements";

const str = (v: unknown, d = ""): string => (v == null ? d : String(v));
const numOrNull = (v: unknown): number | null => (v == null ? null : Number(v));
const boolOrNull = (v: unknown): boolean | null => (v == null ? null : Boolean(v));

/** cursorFetcher variant that merges console-level params (tenantId). */
function scopedFetcher<Row>(
  path: string,
  extra: Record<string, string>,
  adaptRow: (wire: unknown) => Row,
): GridFetcher<Row> {
  return async (query: GridQueryState) => {
    const params = serializeQuery(query);
    for (const [k, v] of Object.entries(extra)) if (v) params.set(k, v);
    const search = params.toString();
    const res = await fetch(`/api/bff/${path}${search ? `?${search}` : ""}`, {
      headers: { accept: "application/json" },
      cache: "no-store",
    });
    if (!res.ok) throw new Error(`HTTP_${res.status}`);
    return adaptPage(await res.json(), adaptRow);
  };
}

const adaptSession = (w: unknown): FocusOpsSessionRow => {
  const r = w as Record<string, unknown>;
  return {
    id: str(r.id), tenantId: str(r.tenantId), deviceId: str(r.deviceId), learnerId: str(r.learnerId),
    sessionType: str(r.sessionType), entitlementSource: str(r.entitlementSource),
    requestedCapability: str(r.requestedCapability), verifiedCapability: r.verifiedCapability == null ? null : str(r.verifiedCapability),
    state: str(r.state), outcome: r.outcome == null ? null : str(r.outcome),
    releaseReason: r.releaseReason == null ? null : str(r.releaseReason),
    startedAt: r.startedAt == null ? null : str(r.startedAt),
    localDeadline: r.localDeadline == null ? null : str(r.localDeadline),
    settledAt: r.settledAt == null ? null : str(r.settledAt),
    beyondDeadline: Boolean(r.beyondDeadline),
  };
};

const adaptRelease = (w: unknown): FocusOpsReleaseRow => {
  const r = w as Record<string, unknown>;
  return {
    id: str(r.id), tenantId: str(r.tenantId), deviceId: str(r.deviceId),
    sessionId: r.sessionId == null ? null : str(r.sessionId),
    requestedRole: str(r.requestedRole), state: str(r.state), detail: str(r.detail),
    requestedAt: r.requestedAt == null ? null : str(r.requestedAt),
    deliveredAt: r.deliveredAt == null ? null : str(r.deliveredAt),
    acknowledgedAt: r.acknowledgedAt == null ? null : str(r.acknowledgedAt),
    verifiedAt: r.verifiedAt == null ? null : str(r.verifiedAt),
    completedAt: r.completedAt == null ? null : str(r.completedAt),
    latencyMs: numOrNull(r.latencyMs),
  };
};

const adaptDevice = (w: unknown): FocusOpsDeviceRow => {
  const r = w as Record<string, unknown>;
  return {
    id: str(r.id), tenantId: str(r.tenantId), name: str(r.name), serial: str(r.serial),
    status: str(r.status), platform: str(r.platform), deviceClass: str(r.deviceClass),
    managementMode: str(r.managementMode), mdmProvider: str(r.mdmProvider),
    capability: str(r.capability), capabilityStatus: str(r.capabilityStatus),
    needsAttentionReason: r.needsAttentionReason == null ? null : str(r.needsAttentionReason),
    entitlementSource: str(r.entitlementSource),
    lastFocusTestAt: r.lastFocusTestAt == null ? null : str(r.lastFocusTestAt),
    lastFocusTestPassed: boolOrNull(r.lastFocusTestPassed),
    quarantined: Boolean(r.quarantined),
    lastSeenAt: r.lastSeenAt == null ? null : str(r.lastSeenAt),
  };
};

const adaptEntitlement = (w: unknown): FocusOpsEntitlementRow => {
  const r = w as Record<string, unknown>;
  return {
    id: str(r.id), tenantId: str(r.tenantId), learnerId: str(r.learnerId), addOnId: str(r.addOnId),
    origin: str(r.origin), status: str(r.status),
    currentPeriodEnd: r.currentPeriodEnd == null ? null : str(r.currentPeriodEnd),
    graceExpiresAt: r.graceExpiresAt == null ? null : str(r.graceExpiresAt),
    cancelAtPeriodEnd: Boolean(r.cancelAtPeriodEnd),
    pendingPurchase: Boolean(r.pendingPurchase),
    ackState: r.ackState == null ? null : str(r.ackState),
    replacedTransaction: r.replacedTransaction == null ? null : str(r.replacedTransaction),
    updatedAt: r.updatedAt == null ? null : str(r.updatedAt),
  };
};

const stateTone = (state: string): "ok" | "warn" | "danger" | "info" | "neutral" => {
  if (["completed", "platform_release_verified", "verified", "active"].includes(state)) return "ok";
  if (["failed", "timed_out", "revoked", "refunded"].includes(state)) return "danger";
  if (["grace", "billing_retry", "on_hold", "retrying", "degraded"].includes(state)) return "warn";
  if (["requested", "delivered", "device_acknowledged", "pending"].includes(state)) return "info";
  return "neutral";
};

const when = (iso: string | null): string => (iso ? new Date(iso).toLocaleString() : "—");
const mono = (v: string) => <span className="font-mono text-[12px] text-slate-500">{v || "—"}</span>;

const QUEUES: { key: QueueKey; label: string }[] = [
  { key: "sessions", label: "Sessions" },
  { key: "devices", label: "Devices" },
  { key: "releases", label: "Release rail" },
  { key: "entitlements", label: "Entitlements" },
];

export function FocusOpsClient({ canManage, operator }: { canManage: boolean; operator: Operator }) {
  const [queue, setQueue] = useState<QueueKey>("sessions");
  // Explicit tenant context for cross-tenant drill-down AND for any action.
  const [tenantId, setTenantId] = useState("");
  const [confirm, setConfirm] = useState<ConfirmConfig | null>(null);
  const [reload, setReload] = useState(0);
  const { run, node } = useStepUp(operator);

  const runReload: StepUpRun = (operation, actionLabel, fn) =>
    run(operation, actionLabel, async (stepUpToken) => {
      const res = await fn(stepUpToken);
      if (res.status === "success") setReload((n) => n + 1);
      return res;
    });

  const confirmRelease = (row: { tenantId: string; deviceId: string; label: string }) =>
    setConfirm({
      operationKey: `focus.release:${row.tenantId}:${row.deviceId}`,
      title: `Release Focus on ${row.label}?`,
      body:
        "Requests a remote release through the evidence-gated rail. The command is REQUESTED only — it completes when the device acknowledges and the native release is verified. The learner's session ends safely; nothing is force-killed.",
      confirmLabel: "Request release",
      tone: "danger",
      needReason: true,
      reasonPlaceholder: "Ticket / reason (recorded in the audit log)",
      onConfirm: (reason) =>
        runReload("focus.release.crossTenant", `Release Focus on ${row.label}`, (stepUpToken) =>
          requestFocusRelease(row.tenantId, row.deviceId, reason!, stepUpToken),
        ),
    });

  const confirmQuarantine = (row: FocusOpsDeviceRow) =>
    setConfirm({
      operationKey: `focus.quarantine:${row.tenantId}:${row.id}`,
      title: row.quarantined ? `Lift quarantine on ${row.serial}?` : `Quarantine ${row.serial}?`,
      body: row.quarantined
        ? "Restores Focus eligibility. The device must pass a protection re-verification before any verified tier is claimed again."
        : "Suspends Focus protection claims for this device until it re-verifies. Active sessions release safely via the normal rail.",
      confirmLabel: row.quarantined ? "Lift quarantine" : "Quarantine device",
      tone: "danger",
      needReason: true,
      onConfirm: (reason) =>
        runReload("focus.quarantine", `${row.quarantined ? "Lift quarantine on" : "Quarantine"} ${row.serial}`, (stepUpToken) =>
          setFocusQuarantine(row.tenantId, row.id, !row.quarantined, reason!, stepUpToken),
        ),
    });

  const sessionsFetcher = useMemo(
    () => scopedFetcher("admin/api/admin-svc/focus-ops/sessions", { tenantId }, adaptSession),
    [tenantId],
  );
  const devicesFetcher = useMemo(
    () => scopedFetcher("admin/api/admin-svc/focus-ops/devices", { tenantId }, adaptDevice),
    [tenantId],
  );
  const releasesFetcher = useMemo(
    () => scopedFetcher("admin/api/admin-svc/focus-ops/releases", { tenantId }, adaptRelease),
    [tenantId],
  );
  const entitlementsFetcher = useMemo(
    () => scopedFetcher("admin/api/admin-svc/focus-ops/entitlements", { tenantId }, adaptEntitlement),
    [tenantId],
  );

  const sessionColumns: GridColumn<FocusOpsSessionRow>[] = [
    { key: "learnerId", label: "Learner (opaque)", cardRole: "title", cell: (r) => mono(r.learnerId) },
    { key: "deviceId", label: "Device (opaque)", cell: (r) => mono(r.deviceId) },
    { key: "tenantId", label: "Tenant", cell: (r) => mono(r.tenantId) },
    { key: "sessionType", label: "Type", cell: (r) => <Badge tone="info">{r.sessionType}</Badge> },
    {
      key: "verifiedCapability", label: "Verified capability", cardRole: "badge",
      cell: (r) => <Badge tone={r.verifiedCapability ? "ok" : "neutral"}>{r.verifiedCapability ?? "unverified"}</Badge>,
    },
    {
      key: "state", label: "State", cardRole: "badge",
      cell: (r) => (
        <span className="inline-flex items-center gap-1.5">
          <Badge tone={stateTone(r.state)}>{r.state}</Badge>
          {r.beyondDeadline ? <Badge tone="danger">beyond deadline</Badge> : null}
        </span>
      ),
    },
    { key: "startedAt", label: "Started", sortable: true, cell: (r) => <span className="text-slate-400">{when(r.startedAt)}</span> },
    { key: "localDeadline", label: "Deadline", cell: (r) => <span className="text-slate-400">{when(r.localDeadline)}</span> },
    { key: "outcome", label: "Outcome", cell: (r) => (r.outcome ? <Badge tone={stateTone(r.outcome)}>{r.outcome}</Badge> : <span className="text-slate-300">—</span>) },
  ];

  const deviceColumns: GridColumn<FocusOpsDeviceRow>[] = [
    { key: "serial", label: "Serial", sortable: true, cardRole: "title", cell: (r) => mono(r.serial) },
    { key: "name", label: "Device", cell: (r) => <span className="font-bold text-ink">{r.name}</span> },
    { key: "tenantId", label: "Tenant", cell: (r) => mono(r.tenantId) },
    { key: "platform", label: "Platform", cell: (r) => <span className="text-slate-500">{r.platform} · {r.managementMode}</span> },
    {
      key: "capability", label: "Capability", cardRole: "badge",
      cell: (r) => (
        <Badge tone={r.capabilityStatus === "verified" ? "ok" : r.capabilityStatus === "needs_attention" ? "warn" : "neutral"}>
          {r.capabilityStatus === "verified" ? r.capability : r.capabilityStatus}
        </Badge>
      ),
    },
    {
      key: "lastFocusTestPassed", label: "Last test",
      cell: (r) =>
        r.lastFocusTestAt ? (
          <span className="inline-flex items-center gap-1.5">
            <Badge tone={r.lastFocusTestPassed ? "ok" : "danger"}>{r.lastFocusTestPassed ? "passed" : "failed"}</Badge>
            <span className="text-slate-400">{when(r.lastFocusTestAt)}</span>
          </span>
        ) : (
          <span className="text-slate-300">never</span>
        ),
    },
    { key: "status", label: "Status", sortable: true, cardRole: "badge", cell: (r) => (
      <span className="inline-flex items-center gap-1.5">
        <Badge tone={stateTone(r.status)}>{r.status}</Badge>
        {r.quarantined ? <Badge tone="danger">quarantined</Badge> : null}
      </span>
    ) },
    { key: "entitlementSource", label: "Entitlement", cell: (r) => <span className="text-slate-500">{r.entitlementSource}</span> },
  ];

  const releaseColumns: GridColumn<FocusOpsReleaseRow>[] = [
    { key: "deviceId", label: "Device (opaque)", cardRole: "title", cell: (r) => mono(r.deviceId) },
    { key: "tenantId", label: "Tenant", cell: (r) => mono(r.tenantId) },
    { key: "requestedRole", label: "Requested by", cell: (r) => <Badge tone="info">{r.requestedRole}</Badge> },
    { key: "state", label: "State", cardRole: "badge", cell: (r) => <Badge tone={stateTone(r.state)}>{r.state}</Badge> },
    { key: "requestedAt", label: "Requested", sortable: true, cell: (r) => <span className="text-slate-400">{when(r.requestedAt)}</span> },
    { key: "verifiedAt", label: "Natively verified", cell: (r) => <span className="text-slate-400">{when(r.verifiedAt)}</span> },
    {
      key: "latencyMs", label: "Latency", align: "right",
      cell: (r) => (r.latencyMs == null ? <span className="text-slate-300">—</span> : <span className="tabular-nums text-ink">{r.latencyMs >= 1000 ? `${(r.latencyMs / 1000).toFixed(1)}s` : `${r.latencyMs}ms`}</span>),
    },
    { key: "detail", label: "Detail", cell: (r) => <span className="text-slate-400">{r.detail || "—"}</span> },
  ];

  const entitlementColumns: GridColumn<FocusOpsEntitlementRow>[] = [
    { key: "learnerId", label: "Learner (opaque)", cardRole: "title", cell: (r) => mono(r.learnerId) },
    { key: "tenantId", label: "Tenant", cell: (r) => mono(r.tenantId) },
    { key: "origin", label: "Origin", cell: (r) => <Badge tone="info">{r.origin}</Badge> },
    { key: "status", label: "Status", sortable: true, cardRole: "badge", cell: (r) => (
      <span className="inline-flex items-center gap-1.5">
        <Badge tone={stateTone(r.status)}>{r.status}</Badge>
        {r.cancelAtPeriodEnd ? <Badge tone="warn">cancels at period end</Badge> : null}
      </span>
    ) },
    { key: "currentPeriodEnd", label: "Period end", cell: (r) => <span className="text-slate-400">{when(r.currentPeriodEnd)}</span> },
    {
      key: "pendingPurchase", label: "Reconciliation",
      cell: (r) => (
        <span className="inline-flex items-center gap-1.5">
          {r.pendingPurchase ? <Badge tone="warn">pending purchase</Badge> : null}
          {r.ackState === "exhausted" ? <Badge tone="danger">ack exhausted</Badge> : null}
          {r.replacedTransaction ? <Badge tone="neutral">replaced txn</Badge> : null}
          {!r.pendingPurchase && r.ackState !== "exhausted" && !r.replacedTransaction ? <span className="text-slate-300">—</span> : null}
        </span>
      ),
    },
    { key: "updatedAt", label: "Updated", sortable: true, cell: (r) => <span className="text-slate-400">{when(r.updatedAt)}</span> },
  ];

  const sessionActions = (r: FocusOpsSessionRow): GridRowAction<FocusOpsSessionRow>[] => [
    {
      label: "Request remote release", manage: true, danger: true,
      onSelect: () => confirmRelease({ tenantId: r.tenantId, deviceId: r.deviceId, label: `device ${r.deviceId}` }),
    },
  ];
  const deviceActions = (r: FocusOpsDeviceRow): GridRowAction<FocusOpsDeviceRow>[] => [
    {
      label: "Request remote release", manage: true, danger: true,
      onSelect: () => confirmRelease({ tenantId: r.tenantId, deviceId: r.id, label: r.serial }),
    },
    {
      label: r.quarantined ? "Lift quarantine" : "Quarantine device", manage: true, danger: true,
      onSelect: () => confirmQuarantine(r),
    },
  ];

  return (
    <>
      <div className="mb-[14px] flex flex-wrap items-end gap-3">
        <div className="flex gap-1.5" role="tablist" aria-label="Focus Ops queues">
          {QUEUES.map((q) => (
            <button
              key={q.key}
              role="tab"
              aria-selected={queue === q.key}
              onClick={() => setQueue(q.key)}
              className={`rounded-xl px-3.5 py-2 text-[13px] font-bold ${
                queue === q.key ? "bg-ink text-white" : "border border-plane-200 bg-white text-slate-500 hover:text-ink"
              }`}
            >
              {q.label}
            </button>
          ))}
        </div>
        <label className="ml-auto block text-xs font-bold text-slate-600">
          Tenant scope (required for session/device drill-down)
          <input
            value={tenantId}
            onChange={(e) => setTenantId(e.target.value.trim())}
            placeholder="tenant id (opaque)"
            className="mt-1 w-[260px] rounded-xl border border-plane-200 px-3.5 py-2 text-[13px] text-ink outline-none focus:border-aivo-primary-light focus:ring-[3px] focus:ring-aivo-primary/20"
          />
        </label>
      </div>

      {queue === "sessions" ? (
        <AdminDataGrid
          heading="Focus sessions"
          columns={sessionColumns}
          fetcher={sessionsFetcher}
          rowName={(r) => `session ${r.id}`}
          canManage={canManage}
          rowActions={sessionActions}
          reloadKey={reload}
          tabs={[
            { key: "Active", label: "Active" },
            { key: "Beyond deadline", label: "Beyond deadline" },
            { key: "Stranded", label: "Stranded" },
            { key: "Settled", label: "Settled" },
          ]}
          emptyTitle={tenantId ? "No sessions in this queue" : "Pick a tenant scope"}
          emptyBody={
            tenantId
              ? "Nothing matches this queue for the selected tenant."
              : "Cross-tenant listing is deliberately blocked: enter a tenant id, or search by opaque device id."
          }
        />
      ) : null}

      {queue === "devices" ? (
        <AdminDataGrid
          heading="Focus devices"
          columns={deviceColumns}
          fetcher={devicesFetcher}
          rowName={(r) => r.serial}
          canManage={canManage}
          rowActions={deviceActions}
          reloadKey={reload}
          emptyTitle={tenantId ? "No devices found" : "Pick a tenant scope or search"}
          emptyBody={
            tenantId
              ? "No devices match for the selected tenant."
              : "Enter a tenant id above, or use the grid search with a serial / opaque device id."
          }
        />
      ) : null}

      {queue === "releases" ? (
        <AdminDataGrid
          heading="Release rail"
          columns={releaseColumns}
          fetcher={releasesFetcher}
          rowName={(r) => `release ${r.id}`}
          canManage={canManage}
          reloadKey={reload}
          tabs={[
            { key: "In flight", label: "In flight" },
            { key: "Failed", label: "Failed" },
            { key: "Timed out", label: "Timed out" },
            { key: "Completed", label: "Completed" },
          ]}
          emptyTitle="No release commands"
          emptyBody="Remote releases appear here with their full evidence lifecycle — requested → delivered → acknowledged → natively verified."
        />
      ) : null}

      {queue === "entitlements" ? (
        <AdminDataGrid
          heading="Focus add-on entitlements (read-only)"
          columns={entitlementColumns}
          fetcher={entitlementsFetcher}
          rowName={(r) => `entitlement ${r.id}`}
          canManage={false /* read-only surface by design */}
          reloadKey={reload}
          tabs={[
            { key: "Live", label: "Live" },
            { key: "Reconciliation", label: "Reconciliation" },
            { key: "Ended", label: "Ended" },
          ]}
          emptyTitle="No entitlements"
          emptyBody="Per-learner Focus add-on subscriptions from the billing rails (Stripe / Apple / Google / contract)."
        />
      ) : null}

      <ConfirmDialog config={confirm} onClose={() => setConfirm(null)} />
      {node}
    </>
  );
}
