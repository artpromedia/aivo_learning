"use client";
import { useTranslations } from "next-intl";
import { wireValueLabel } from "@/i18n/wire-value-label";

import { useMemo, useState } from "react";
import { Badge } from "@/components/primitives";
import { AdminDataGrid, type GridColumn, type GridRowAction } from "@/components/ui/AdminDataGrid";
import { FOCUS_SOURCE_IDS } from "@/lib/platform-api/source-ids";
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
    const wire = await res.json();
    if (!wire || !Array.isArray(wire.rows) || wire.webFocusAvailable === false) throw new Error("SOURCE_UNAVAILABLE");
    return { ...adaptPage(wire, adaptRow), asOf: typeof wire.asOf === "string" ? wire.asOf : "" };
  };
}

const adaptSession = (w: unknown): FocusOpsSessionRow => {
  const r = w as Record<string, unknown>;
  requireRow(r, ["id", "tenantId", "deviceId", "learnerId", "state"]);
  if (typeof r.beyondDeadline !== "boolean") throw new Error("INVALID_SESSION");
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
  requireRow(r, ["id", "tenantId", "serial", "status"]);
  if (typeof r.quarantined !== "boolean") throw new Error("INVALID_DEVICE");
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
  requireRow(r, ["id", "tenantId", "learnerId", "status"]);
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

function requireRow(row: Record<string, unknown>, fields: string[]) {
  if (!row || fields.some((field) => typeof row[field] !== "string" || !(row[field] as string).trim())) throw new Error("INVALID_FOCUS_ROW");
}



export function FocusOpsClient({ canManage, operator }: { canManage: boolean; operator: Operator }) {
  const copy = useTranslations("paA.focusOps");
  const common = useTranslations("platformB.common");
const QUEUES: { key: QueueKey; label: string }[] = [
  { key: "sessions", label: copy("sessions") },
  { key: "devices", label: copy("devices") },
  { key: "releases", label: copy("releaseRail") },
  { key: "entitlements", label: copy("entitlements") },
];

  const when = (iso: string | null): string => iso ? new Date(iso).toLocaleString() : copy("unavailable");
  const mono = (value: string) => <span className="font-mono text-xs text-slate-500">{value || copy("unavailable")}</span>;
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
      title: copy("releaseFocusOnValue0", { value0: String(row.label) }),
      body: `${row.tenantId} · ${row.deviceId} · ${copy("requestsARemoteReleaseThroughTheEvidence")}`,
      confirmLabel: copy("requestRelease"),
      tone: "danger",
      needReason: true,
      reasonPlaceholder: copy("ticketReasonRecordedInTheAuditLog"),
      onConfirm: (reason) =>
        runReload("focus.release.crossTenant", copy("releaseFocusOnValue0", { value0: row.label }), (stepUpToken) =>
          requestFocusRelease(row.tenantId, row.deviceId, reason!, stepUpToken),
        ),
    });

  const confirmQuarantine = (row: FocusOpsDeviceRow) =>
    setConfirm({
      operationKey: `focus.quarantine:${row.tenantId}:${row.id}`,
      title: row.quarantined ? copy("liftQuarantineOnValue0", { value0: String(row.serial) }) : copy("quarantineValue0", { value0: String(row.serial) }),
      body: `${row.tenantId} · ${row.id} · ${row.quarantined ? copy("restoresFocusEligibilityTheDeviceMustPass") : copy("suspendsFocusProtectionClaimsForThisDevice")}`,
      confirmLabel: row.quarantined ? copy("liftQuarantine") : copy("quarantineDevice"),
      tone: "danger",
      needReason: true,
      onConfirm: (reason) =>
        runReload("focus.quarantine", row.quarantined ? copy("liftQuarantineOnValue0", { value0: row.serial }) : copy("quarantineValue0", { value0: row.serial }), (stepUpToken) =>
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
    { key: "learnerId", label: copy("learnerOpaque"), cardRole: "title", cell: (r) => mono(r.learnerId) },
    { key: "deviceId", label: copy("deviceOpaque"), cell: (r) => mono(r.deviceId) },
    { key: "tenantId", label: copy("tenant"), cell: (r) => mono(r.tenantId) },
    { key: "sessionType", label: copy("type"), cell: (r) => <Badge tone="info">{wireValueLabel(r.sessionType, (key) => common(key as never))}</Badge> },
    {
      key: "verifiedCapability", label: copy("verifiedCapability"), cardRole: "badge",
      cell: (r) => <Badge tone={r.verifiedCapability ? "ok" : "neutral"}>{wireValueLabel(r.verifiedCapability, (key) => common(key as never))}</Badge>,
    },
    {
      key: "state", label: copy("state"), cardRole: "badge",
      cell: (r) => (
        <span className="inline-flex items-center gap-1.5">
          <Badge tone={stateTone(r.state)}>{wireValueLabel(r.state, (key) => common(key as never))}</Badge>
          {r.beyondDeadline ? <Badge tone="danger">{copy("beyondDeadline")}</Badge> : null}
        </span>
      ),
    },
    { key: "startedAt", label: copy("started"), sortable: true, cell: (r) => <span className="text-slate-500">{when(r.startedAt)}</span> },
    { key: "localDeadline", label: copy("deadline"), cell: (r) => <span className="text-slate-500">{when(r.localDeadline)}</span> },
    { key: "outcome", label: copy("outcome"), cell: (r) => <Badge tone={r.outcome ? stateTone(r.outcome) : "neutral"}>{wireValueLabel(r.outcome, (key) => common(key as never))}</Badge> },
  ];

  const deviceColumns: GridColumn<FocusOpsDeviceRow>[] = [
    { key: "serial", label: copy("serial"), sortable: true, cardRole: "title", cell: (r) => mono(r.serial) },
    { key: "name", label: copy("device"), cell: (r) => <span className="font-bold text-ink">{r.name}</span> },
    { key: "tenantId", label: copy("tenant"), cell: (r) => mono(r.tenantId) },
    { key: "platform", label: copy("platform"), cell: (r) => <span className="text-slate-500">{r.platform} · {r.managementMode}</span> },
    {
      key: "capability", label: copy("capability"), cardRole: "badge",
      cell: (r) => (
        <Badge tone={r.capabilityStatus === "verified" ? "ok" : r.capabilityStatus === "needs_attention" ? "warn" : "neutral"}>
          {r.capabilityStatus === "verified"
            ? wireValueLabel(r.capability, (key) => common(key as never))
            : wireValueLabel(r.capabilityStatus, (key) => common(key as never))}
        </Badge>
      ),
    },
    {
      key: "lastFocusTestPassed", label: copy("lastTest"),
      cell: (r) =>
        r.lastFocusTestAt ? (
          <span className="inline-flex items-center gap-1.5">
            <Badge tone={r.lastFocusTestPassed == null ? "neutral" : r.lastFocusTestPassed ? "ok" : "danger"}>{r.lastFocusTestPassed == null ? copy("unavailable") : r.lastFocusTestPassed ? copy("passed") : copy("failed")}</Badge>
            <span className="text-slate-500">{when(r.lastFocusTestAt)}</span>
          </span>
        ) : (
          <span className="text-slate-600">{copy("unavailable")}</span>
        ),
    },
    { key: "status", label: copy("status"), sortable: true, cardRole: "badge", cell: (r) => (
      <span className="inline-flex items-center gap-1.5">
        <Badge tone={stateTone(r.status)}>{wireValueLabel(r.status, (key) => common(key as never))}</Badge>
        {r.quarantined ? <Badge tone="danger">{copy("quarantined")}</Badge> : null}
      </span>
    ) },
    { key: "entitlementSource", label: copy("entitlement"), cell: (r) => <span className="text-slate-500">{r.entitlementSource}</span> },
  ];

  const releaseColumns: GridColumn<FocusOpsReleaseRow>[] = [
    { key: "deviceId", label: copy("deviceOpaque"), cardRole: "title", cell: (r) => mono(r.deviceId) },
    { key: "tenantId", label: copy("tenant"), cell: (r) => mono(r.tenantId) },
    { key: "requestedRole", label: copy("requestedBy"), cell: (r) => <Badge tone="info">{wireValueLabel(r.requestedRole, (key) => common(key as never))}</Badge> },
    { key: "state", label: copy("state"), cardRole: "badge", cell: (r) => <Badge tone={stateTone(r.state)}>{wireValueLabel(r.state, (key) => common(key as never))}</Badge> },
    { key: "requestedAt", label: copy("requested"), sortable: true, cell: (r) => <span className="text-slate-500">{when(r.requestedAt)}</span> },
    { key: "verifiedAt", label: copy("nativelyVerified"), cell: (r) => <span className="text-slate-500">{when(r.verifiedAt)}</span> },
    {
      key: "latencyMs", label: copy("latency"), align: "right",
      cell: (r) => (r.latencyMs == null ? <span className="text-slate-600">{copy("unavailable")}</span> : <span className="tabular-nums text-ink">{r.latencyMs >= 1000 ? copy("value0S", { value0: String((r.latencyMs / 1000).toFixed(1)) }) : copy("value0Ms", { value0: String(r.latencyMs) })}</span>),
    },
    { key: "detail", label: copy("detail"), cell: (r) => <span className="text-slate-500">{r.detail || copy("unavailable")}</span> },
  ];

  const entitlementColumns: GridColumn<FocusOpsEntitlementRow>[] = [
    { key: "learnerId", label: copy("learnerOpaque"), cardRole: "title", cell: (r) => mono(r.learnerId) },
    { key: "tenantId", label: copy("tenant"), cell: (r) => mono(r.tenantId) },
    { key: "origin", label: copy("origin"), cell: (r) => <Badge tone="info">{wireValueLabel(r.origin, (key) => common(key as never))}</Badge> },
    { key: "status", label: copy("status"), sortable: true, cardRole: "badge", cell: (r) => (
      <span className="inline-flex items-center gap-1.5">
        <Badge tone={stateTone(r.status)}>{wireValueLabel(r.status, (key) => common(key as never))}</Badge>
        {r.cancelAtPeriodEnd ? <Badge tone="warn">{copy("cancelsAtPeriodEnd")}</Badge> : null}
      </span>
    ) },
    { key: "currentPeriodEnd", label: copy("periodEnd"), cell: (r) => <span className="text-slate-500">{when(r.currentPeriodEnd)}</span> },
    {
      key: "pendingPurchase", label: copy("reconciliation"),
      cell: (r) => (
        <span className="inline-flex items-center gap-1.5">
          {r.pendingPurchase ? <Badge tone="warn">{copy("pendingPurchase")}</Badge> : null}
          {r.ackState === "exhausted" ? <Badge tone="danger">{copy("ackExhausted")}</Badge> : null}
          {r.replacedTransaction ? <Badge tone="neutral">{copy("replacedTxn")}</Badge> : null}
          {!r.pendingPurchase && r.ackState !== "exhausted" && !r.replacedTransaction ? <span className="text-slate-500">{copy("noReconciliationFlagsReported")}</span> : null}
        </span>
      ),
    },
    { key: "updatedAt", label: copy("updated"), sortable: true, cell: (r) => <span className="text-slate-500">{when(r.updatedAt)}</span> },
  ];

  const sessionActions = (r: FocusOpsSessionRow): GridRowAction<FocusOpsSessionRow>[] => [
    {
      label: copy("requestRemoteRelease"), manage: true, danger: true,
      onSelect: () => confirmRelease({ tenantId: r.tenantId, deviceId: r.deviceId, label: copy("deviceValue0", { value0: String(r.deviceId) }) }),
    },
  ];
  const deviceActions = (r: FocusOpsDeviceRow): GridRowAction<FocusOpsDeviceRow>[] => [
    {
      label: copy("requestRemoteRelease"), manage: true, danger: true,
      onSelect: () => confirmRelease({ tenantId: r.tenantId, deviceId: r.id, label: r.serial }),
    },
    {
      label: r.quarantined ? copy("liftQuarantine") : copy("quarantineDevice"), manage: true, danger: true,
      onSelect: () => confirmQuarantine(r),
    },
  ];

  return (
    <>
      <div className="mb-[14px] flex flex-wrap items-end gap-3">
        <div className="flex gap-1.5" role="tablist" aria-label={copy("focusOpsQueues")}>
          {QUEUES.map((q) => (
            <button
              key={q.key}
              role="tab"
              aria-selected={queue === q.key}
              onClick={() => setQueue(q.key)}
              className={`rounded-xl px-3.5 py-2 text-sm font-bold ${
                queue === q.key ? "bg-ink text-white" : "border border-plane-200 bg-white text-slate-500 hover:text-ink"
              }`}
            >
              {q.label}
            </button>
          ))}
        </div>
        <label className="ml-auto block text-xs font-bold text-slate-600">
          {" "}{copy("tenantScopeRequiredForSessionDeviceDrill")}{" "}<input
            value={tenantId}
            onChange={(e) => setTenantId(e.target.value.trim())}
            placeholder={copy("tenantIdOpaque")}
            className="mt-1 w-[260px] rounded-xl border border-plane-200 px-3.5 py-2 text-sm text-ink outline-none focus:border-aivo-primary-light focus:ring-[3px] focus:ring-aivo-primary/20"
          />
        </label>
      </div>

      {queue === "sessions" ? (
        <AdminDataGrid
          sourceId={FOCUS_SOURCE_IDS.sessions}
          heading={copy("focusSessions")}
          columns={sessionColumns}
          fetcher={sessionsFetcher}
          rowName={(r) => copy("sessionRow", { id: r.id })}
          canManage={canManage}
          rowActions={sessionActions}
          reloadKey={reload}
          tabs={[
            { key: "Active", label: copy("active") },
            { key: "Beyond deadline", label: copy("beyondDeadline2") },
            { key: "Stranded", label: copy("stranded") },
            { key: "Settled", label: copy("settled") },
          ]}
          emptyTitle={tenantId ? copy("noSessionsInThisQueue") : copy("pickATenantScope")}
          emptyBody={
            tenantId
              ? copy("nothingMatchesThisQueueForTheSelected")
              : copy("crossTenantListingIsDeliberatelyBlockedEnter")
          }
        />
      ) : null}

      {queue === "devices" ? (
        <AdminDataGrid
          sourceId={FOCUS_SOURCE_IDS.devices}
          heading={copy("focusDevices")}
          columns={deviceColumns}
          fetcher={devicesFetcher}
          rowName={(r) => r.serial}
          canManage={canManage}
          rowActions={deviceActions}
          reloadKey={reload}
          emptyTitle={tenantId ? copy("noDevicesFound") : copy("pickATenantScopeOrSearch")}
          emptyBody={
            tenantId
              ? copy("noDevicesMatchForTheSelectedTenant")
              : copy("enterATenantIdAboveOrUse")
          }
        />
      ) : null}

      {queue === "releases" ? (
        <AdminDataGrid
          sourceId={FOCUS_SOURCE_IDS.releases}
          heading={copy("releaseRail")}
          columns={releaseColumns}
          fetcher={releasesFetcher}
          rowName={(r) => copy("releaseRow", { id: r.id })}
          canManage={canManage}
          reloadKey={reload}
          tabs={[
            { key: "In flight", label: copy("inFlight") },
            { key: "Failed", label: copy("failed2") },
            { key: "Timed out", label: copy("timedOut") },
            { key: "Completed", label: copy("completed") },
          ]}
          emptyTitle={copy("noReleaseCommands")}
          emptyBody={copy("remoteReleasesAppearHereWithTheirFull")}
        />
      ) : null}

      {queue === "entitlements" ? (
        <AdminDataGrid
          sourceId={FOCUS_SOURCE_IDS.entitlements}
          heading={copy("focusAddOnEntitlementsReadOnly")}
          columns={entitlementColumns}
          fetcher={entitlementsFetcher}
          rowName={(r) => copy("entitlementRow", { id: r.id })}
          canManage={false /* read-only surface by design */}
          reloadKey={reload}
          tabs={[
            { key: "Live", label: copy("live") },
            { key: "Reconciliation", label: copy("reconciliation") },
            { key: "Ended", label: copy("ended") },
          ]}
          emptyTitle={copy("noEntitlements")}
          emptyBody={copy("perLearnerFocusAddOnSubscriptionsFrom")}
        />
      ) : null}

      <ConfirmDialog config={confirm} onClose={() => setConfirm(null)} />
      {node}
    </>
  );
}
