"use client";

import * as React from "react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { ArrowRight, BadgeCheck, Circle, CircleAlert, CircleDot, Link2, RefreshCcw, Search } from "lucide-react";
import * as api from "@/lib/api";
// Classroom Sync calls ride their own module (the admin-scim pattern): the
// prod-surface-contract checker classifies api.* call sites against defs
// written in lib/api/index.ts itself, so split-module functions are imported
// directly rather than through the barrel.
import {
  bulkAcceptCourseMappings,
  confirmCourseMapping,
  deleteImportedClassroomData,
  discoverClassroomCourses,
  getClassroomCourses,
  getClassroomSyncProviders,
  getConnectionCapabilities,
  getConnectionHealth,
  getIntegrationConnection,
  ignoreCourseMapping,
  isClassroomSyncDisabled,
  isProviderPolicyBlocked,
  saveClassroomSyncPolicy,
  triggerClassroomSync,
  type ClassroomProvider,
  type ClassroomSyncPolicy,
  type ConnectionHealth,
  type ExternalCourse,
} from "@/lib/api/classroom-sync";
import type { RosterConnection } from "@/lib/contracts/types";
import { useResult } from "@/lib/api/useResult";
import { cn } from "@/lib/cn";
import { useToast } from "@/components/primitives/Toast";
import { DestructiveDialog } from "@/components/primitives/DestructiveDialog";
import { EmptyState } from "@/components/states/EmptyState";
import { StaleChip } from "@/components/states/SyncStates";
import {
  CapabilityChip, ConfidenceBar, MappingStatusChip, ProviderChip, providerLabel,
} from "@/components/classroom-sync/bits";
import { CanvasConnectDialog } from "@/components/classroom-sync/CanvasConnectDialog";
import { CleverRosterRow, type CleverActionOutcome } from "@/components/classroom-sync/CleverRosterRow";
import { LtiSetupSection } from "./LtiSetupSection";
import { AdminDataGrid } from "@/components/admin/ui/AdminDataGrid";
import { AdminPageHeader } from "@/components/admin/ui/AdminPageHeader";
import { AdminNotConfiguredPanel, AdminUnavailablePanel } from "@/components/admin/ui/AdminStatePanels";
import { AdminStatStrip } from "@/components/admin/ui/AdminStatStrip";
import { statValue } from "@/lib/admin-dashboard/grid-state";

/**
 * ★District Classroom Sync console (design handoff D1–D15, ADR 0044).
 *
 * Provider catalog (existing getIntegrations read + the classroom-sync
 * capability catalog) → per-connection panel: Overview (health tiles,
 * capability truth, reauth banner), Courses (discovery + mapping review),
 * Policy (sync mode + review floor), History (runs), Data (typed-confirm
 * imported-data deletion). "Connected" copy requires a live grant AND ≥1
 * confirmed mapping — anything less renders "Connected — finish setup".
 * Reconnect (new OAuth grant) and Retry sync (existing grant) are distinct
 * controls everywhere.
 */

const INSTRUCTIONAL_TABS = ["overview", "courses", "policy", "history", "data"] as const;
type PanelTab = (typeof INSTRUCTIONAL_TABS)[number];

export default function DistrictIntegrationsPage() {
  const t = useTranslations("admin.integrations.classroomSync");
  const tr = useTranslations("admin.readiness");
  const tc = useTranslations("common");
  const { toast } = useToast();

  const integrations = useResult(() => api.getIntegrations(), []);
  const providers = useResult(() => getClassroomSyncProviders(), []);

  const [selectedId, setSelectedId] = React.useState<string | null>(null);
  /** mappedCourses per canonical connection id — drives the "finish setup" copy. */
  const [mapped, setMapped] = React.useState<Record<string, number>>({});
  const [featureDisabled, setFeatureDisabled] = React.useState(false);
  /** Canvas needs district-supplied instance + credentials before connect. */
  const [canvasRow, setCanvasRow] = React.useState<RosterConnection | null>(null);
  const [readinessEnabled, setReadinessEnabled] = React.useState(false);

  React.useEffect(() => {
    let alive = true;
    void fetch("/api/bff/identity/api/users/me/flags", {
      method: "GET",
      credentials: "include",
    })
      .then((r) => (r.ok ? r.json() : null))
      .then((body: { flags?: Record<string, unknown> } | null) => {
        if (!alive) return;
        setReadinessEnabled(body?.flags?.districtReadinessCenter === true);
      })
      .catch(() => {
        if (alive) setReadinessEnabled(false);
      });
    return () => {
      alive = false;
    };
  }, []);

  // OAuth return + deep-link handling (?connected= / ?error= / ?connection=).
  React.useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const connected = params.get("connected");
    const error = params.get("error");
    const connection = params.get("connection");
    if (connected) {
      toast(t("oauthConnected"), { tone: "success" });
      setSelectedId(connected);
    }
    if (connection) setSelectedId(connection);
    if (error) toast(t("oauthError"), { tone: "error" });
    if (connected || error) {
      params.delete("connected");
      params.delete("error");
      const qs = params.toString();
      window.history.replaceState(null, "", `${window.location.pathname}${qs ? `?${qs}` : ""}`);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const rows = integrations.data?.rostering ?? [];
  const instructionalIds = React.useMemo(
    () => new Set((providers.data ?? []).filter((p) => p.instructional).map((p) => p.id)),
    [providers.data],
  );
  const classroomRows = rows.filter((r) => r.provider && instructionalIds.has(r.provider));
  const rosterRows = rows.filter((r) => !r.provider || !instructionalIds.has(r.provider));

  // Mapped-course counts for connected instructional rows (the "Connected"
  // vs "Connected — finish setup" rule needs ≥1 confirmed mapping).
  React.useEffect(() => {
    let alive = true;
    for (const row of classroomRows) {
      const id = row.remoteConnectionId;
      if (!row.connected || !id || mapped[id] !== undefined) continue;
      void getConnectionHealth(id).then((res) => {
        if (!alive) return;
        if (res.status === "success" && res.data) {
          setMapped((prev) => ({ ...prev, [id]: res.data!.mappedCourses }));
        } else if (isClassroomSyncDisabled(res)) {
          setFeatureDisabled(true);
        }
      });
    }
    return () => { alive = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [classroomRows.map((r) => `${r.id}:${r.connected}`).join(",")]);

  if (integrations.status === "loading" || providers.status === "loading") {
    return (
      <div>
        <AdminPageHeader title={t("title")} />
        <AdminDataGrid<{ id: string }>
          heading={t("title")}
          columns={[]}
          state={{ status: "loading" }}
          rowName={() => t("title")}
          emptyTitle={t("title")}
        />
      </div>
    );
  }
  if (integrations.status === "error") {
    return (
      <div>
        <AdminPageHeader title={t("title")} />
        <div className="mt-6 max-w-xl"><AdminUnavailablePanel onRetry={integrations.reload} /></div>
      </div>
    );
  }

  const selectedRow =
    classroomRows.find((r) => r.remoteConnectionId === selectedId || r.id === selectedId) ?? null;

  const submitConnect = async (
    row: RosterConnection,
    input?: api.ConnectIntegrationInput,
  ): Promise<string | null> => {
    const res = await api.connectIntegration(row.id, input);
    if (res.status === "success" && res.data) {
      if (res.data.authorizationUrl) {
        window.location.href = res.data.authorizationUrl;
        return null;
      }
      if (res.data.connected) {
        toast(t("oauthConnected"), { tone: "success" });
        integrations.reload();
        return null;
      }
    }
    return res.error?.message || t("connectFailed");
  };

  const connect = async (row: RosterConnection) => {
    if (row.provider === "canvas_lms" || row.provider === "canvas") {
      setCanvasRow(row);
      return;
    }
    const error = await submitConnect(row);
    if (error) toast(error, { tone: "error" });
  };

  const connectClever = async (row: RosterConnection): Promise<CleverActionOutcome> => {
    const res = await api.connectIntegration(row.id);
    if (res.status === "success" && res.data) {
      if (res.data.authorizationUrl) {
        return { ok: true, authorizationUrl: res.data.authorizationUrl };
      }
      if (res.data.connected) {
        toast(t("oauthConnected"), { tone: "success" });
        return { ok: true, connected: true };
      }
    }
    const errorMessage = res.error?.message || t("connectFailed");
    toast(errorMessage, { tone: "error" });
    return { ok: false, errorCode: res.error?.code, errorMessage };
  };

  const syncClever = async (row: RosterConnection): Promise<CleverActionOutcome> => {
    const res = await api.runRosterSync(row.id);
    if (res.status === "success" && res.data?.accepted) {
      toast(t("clever.syncStarted"), { tone: "success" });
      return { ok: true, accepted: true };
    }
    const errorMessage = res.error?.message || t("syncFailed");
    toast(errorMessage, { tone: "error" });
    return { ok: false, errorCode: res.error?.code, errorMessage };
  };

  return (
    <div>
      <AdminPageHeader
        title={t("title")}
        description={t("subtitle")}
        actions={
          readinessEnabled ? (
            <Link
              href="/admin/district/readiness"
              className="inline-flex min-h-[40px] items-center rounded-input border border-default bg-card px-4 text-sm font-extrabold text-muted-strong hover:bg-surface"
            >
              {tr("title")} <ArrowRight className="ms-1 inline size-4" aria-hidden="true" />
            </Link>
          ) : undefined
        }
      />

      {featureDisabled ? (
        <div className="mt-5 max-w-xl">
          <AdminNotConfiguredPanel title={t("disabledTitle")} body={t("disabledBody")} />
        </div>
      ) : null}

      {/* ── Provider catalog ──────────────────────────────────────────── */}
      <h2 className="mt-6 text-base font-extrabold text-ink">{t("catalogTitle")}</h2>
      <p className="mt-0.5 text-xs text-muted">{t("catalogSub")}</p>
      {classroomRows.length === 0 && (providers.data ?? []).length === 0 ? (
        <div className="mt-3 max-w-xl">
          <AdminNotConfiguredPanel title={t("noProviders")} body={t("catalogSub")} />
        </div>
      ) : (
        <div className="mt-3 grid gap-3 lg:grid-cols-2 xl:grid-cols-3">
          {(providers.data ?? []).filter((p) => p.instructional).map((provider) => {
            const row = classroomRows.find((r) => r.provider === provider.id) ?? null;
            return (
              <ProviderCard
                key={provider.id}
                t={t}
                provider={provider}
                row={row}
                mappedCourses={row?.remoteConnectionId ? mapped[row.remoteConnectionId] : undefined}
                selected={row !== null && selectedRow?.id === row.id}
                onConnect={() => row && void connect(row)}
                onManage={() => {
                  if (!row) return;
                  const id = row.remoteConnectionId ?? row.id;
                  setSelectedId(id);
                  const params = new URLSearchParams(window.location.search);
                  params.set("connection", id);
                  window.history.replaceState(null, "", `${window.location.pathname}?${params.toString()}`);
                }}
              />
            );
          })}
        </div>
      )}

      {/* ── Roster / SIS section (OneRoster CSV/REST, Clever/ClassLink/SSO — distinct from Classroom Sync & LTI 1.3) ── */}
      {rosterRows.length > 0 ? (
        <>
          <h2 className="mt-7 text-base font-extrabold text-ink">{t("rosterTitle")}</h2>
          <p className="mt-0.5 text-xs text-muted">
            {t.has("rosterSub") ? t("rosterSub") : "SIS rostering (OneRoster CSV / REST, Clever, ClassLink) and single sign-on directory connections."}
          </p>
          <div className="mt-2 grid gap-2 lg:grid-cols-2 xl:grid-cols-3">
            {rosterRows.map((row) =>
              row.provider === "clever" || row.id === "clever" ? (
                <CleverRosterRow
                  key={row.id}
                  row={row}
                  onConnect={connectClever}
                  onSync={syncClever}
                  onReload={integrations.reload}
                />
              ) : (
                <div key={row.id} className="flex items-center gap-3 rounded-card border border-default bg-card px-4 py-3">
                  <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-surface text-sm font-extrabold text-muted-strong" aria-hidden>
                    {row.mark || row.name.charAt(0)}
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-sm font-extrabold text-ink">{row.name}</div>
                    <div className="truncate text-xs text-muted">{row.detail}</div>
                  </div>
                  <span className={cn(
                    "rounded-chip px-2.5 py-1 text-xs font-extrabold",
                    row.connected ? "bg-emerald-50 text-emerald-700"
                      : row.phase === "authorized" ? "bg-amber-50 text-amber-700"
                      : "bg-surface text-muted",
                  )}>
                    {row.connected ? <><BadgeCheck className="me-1 inline size-3.5" aria-hidden="true" />{t("statusConnected")}</>
                      : row.phase === "authorized" ? <><CircleDot className="me-1 inline size-3.5" aria-hidden="true" />{t("statusAuthorized")}</>
                      : <><Circle className="me-1 inline size-3.5" aria-hidden="true" />{t("statusNotConnected")}</>}
                  </span>
                </div>
              ),
            )}
          </div>
        </>
      ) : null}

      <CanvasConnectDialog
        open={canvasRow !== null}
        onClose={() => setCanvasRow(null)}
        onSubmit={async (input) => {
          if (!canvasRow) return null;
          const error = await submitConnect(canvasRow, input);
          if (!error) setCanvasRow(null);
          return error;
        }}
      />

      {/* ── Connection panel ──────────────────────────────────────────── */}
      {selectedRow ? (
        selectedRow.remoteConnectionId ? (
          <ConnectionPanel
            key={selectedRow.remoteConnectionId}
            row={selectedRow}
            connectionId={selectedRow.remoteConnectionId}
            onReconnect={() => void connect(selectedRow)}
            onFeatureDisabled={() => setFeatureDisabled(true)}
          />
        ) : (
          <div className="mt-6 max-w-xl">
            <EmptyState
              variant="compact"
              title={t("notLinkedTitle")}
              body={t("notLinkedBody")}
              action={
                <button type="button" onClick={() => void connect(selectedRow)}
                  className="rounded-sm bg-action px-4 py-2 text-sm font-extrabold text-action-fg hover:bg-action-hover">
                  {t("connect")}
                </button>
              }
            />
          </div>
        )
      ) : null}

      {/* ── LTI 1.3 LMS installation, registration & verification (separate from Classroom Sync) ── */}
      <LtiSetupSection />
    </div>
  );
}

// ── Provider catalog card ───────────────────────────────────────────────────

function ProviderCard({
  t, provider, row, mappedCourses, selected, onConnect, onManage,
}: {
  t: ReturnType<typeof useTranslations>;
  provider: ClassroomProvider;
  row: RosterConnection | null;
  mappedCourses: number | undefined;
  selected: boolean;
  onConnect: () => void;
  onManage: () => void;
}) {
  const name = provider.name || providerLabel(provider.id);
  // "Connected" requires live grant AND ≥1 confirmed mapping. B02: a grant
  // whose import hasn't run yet is `authorized` — a usable next-step state
  // (continue setup), never rendered as disconnected.
  const status: "connected" | "finishSetup" | "authorized" | "notConnected" | "unavailable" =
    !row ? "unavailable"
    : row.phase === "authorized" ? "authorized"
    : !row.connected ? "notConnected"
    : (mappedCourses ?? 0) >= 1 ? "connected"
    : "finishSetup";
  return (
    <article
      className={cn(
        "rounded-card border bg-card p-4 ",
        selected ? "border-primary" : "border-default",
        status === "connected" && "bg-emerald-50/40",
        status === "unavailable" && "opacity-60",
      )}
      aria-label={name}
    >
      <div className="flex items-center gap-2.5">
        <ProviderChip provider={provider.id} className="size-9 text-base" />
        <div className="min-w-0 flex-1">
          <div className="truncate text-sm font-extrabold text-ink">{name}</div>
          <div className="text-xs font-bold text-muted">
            {status === "connected" ? <><BadgeCheck className="me-1 inline size-3.5" aria-hidden="true" />{t("statusConnected")}</>
              : status === "finishSetup" ? <><BadgeCheck className="me-1 inline size-3.5" aria-hidden="true" />{t("statusFinishSetup")}</>
              : status === "authorized" ? <><CircleDot className="me-1 inline size-3.5" aria-hidden="true" />{t("statusAuthorized")}</>
              : status === "notConnected" ? <><Circle className="me-1 inline size-3.5" aria-hidden="true" />{t("statusNotConnected")}</>
              : <><CircleAlert className="me-1 inline size-3.5" aria-hidden="true" />{t("statusUnavailable")}</>}
          </div>
        </div>
      </div>
      <div className="mt-3 flex flex-wrap gap-1">
        {provider.capabilities.map((c) => (
          <CapabilityChip key={c.capability} capability={c.capability} status={c.status} />
        ))}
      </div>
      <div className="mt-3.5 flex gap-2">
        {/* Authorized: the grant exists — the next step is discovery/mapping
            in the panel, not a second OAuth round. */}
        {status === "authorized" ? (
          <button type="button" onClick={onManage} aria-pressed={selected}
            className="rounded-sm bg-action px-3.5 py-1.5 text-xs font-extrabold text-action-fg hover:bg-action-hover">
            {t("continueSetup")}
          </button>
        ) : row && !row.connected ? (
          <button type="button" onClick={onConnect}
            className="rounded-sm bg-action px-3.5 py-1.5 text-xs font-extrabold text-action-fg hover:bg-action-hover">
            {t("connect")}
          </button>
        ) : null}
        {row && status !== "authorized" ? (
          <button type="button" onClick={onManage} aria-pressed={selected}
            className="rounded-sm border border-default px-3.5 py-1.5 text-xs font-extrabold text-ink-2 hover:bg-surface">
            {t("manage")}
          </button>
        ) : !row ? (
          <span className="text-xs font-bold text-muted">{t("notConnectable")}</span>
        ) : null}
      </div>
    </article>
  );
}

// ── Per-connection management panel ─────────────────────────────────────────

function ConnectionPanel({
  row, connectionId, onReconnect, onFeatureDisabled,
}: {
  row: RosterConnection;
  connectionId: string;
  onReconnect: () => void;
  onFeatureDisabled: () => void;
}) {
  const t = useTranslations("admin.integrations.classroomSync");
  const tc = useTranslations("common");
  const { toast } = useToast();
  const [tab, setTab] = React.useState<PanelTab>("overview");

  const health = useResult(() => getConnectionHealth(connectionId), [connectionId]);
  const capabilities = useResult(() => getConnectionCapabilities(connectionId), [connectionId]);

  const disabled = isClassroomSyncDisabled(health) || isClassroomSyncDisabled(capabilities);
  React.useEffect(() => {
    if (disabled) onFeatureDisabled();
  }, [disabled, onFeatureDisabled]);

  const runSync = async (domain: "instructional.full" | "instructional.delta") => {
    const res = await triggerClassroomSync(connectionId, domain);
    if (res.status === "success" && res.data) {
      toast(t("syncStarted"), { tone: "success" });
      health.reload();
    } else if (isProviderPolicyBlocked(res)) {
      toast(
        t.has("providerPolicyBlockedToast")
          ? t("providerPolicyBlockedToast")
          : "This provider is currently restricted by platform policy.",
        { tone: "error" },
      );
    } else {
      toast(t("syncFailed"), { tone: "error" });
    }
  };

  const tabs: Array<[PanelTab, string]> = [
    ["overview", t("tabOverview")], ["courses", t("tabCourses")], ["policy", t("tabPolicy")],
    ["history", t("tabHistory")], ["data", t("tabData")],
  ];

  return (
    <section className="mt-7" aria-label={t("panelLabel", { name: providerLabel(row.provider) })}>
      <div className="flex flex-wrap items-center gap-2.5">
        <ProviderChip provider={row.provider} className="size-8 text-sm" />
        <h2 className="text-lg font-extrabold text-ink">{providerLabel(row.provider)}</h2>
        <span className="font-mono text-xs text-muted">{connectionId}</span>
      </div>

      <div role="tablist" className="mt-3 flex flex-wrap gap-1 border-b border-default">
        {tabs.map(([key, label]) => (
          <button key={key} role="tab" aria-selected={tab === key} onClick={() => setTab(key)}
            className={cn("-mb-px border-b-2 px-3 py-2 text-sm font-extrabold",
              tab === key ? "border-primary text-primary" : "border-transparent text-muted hover:text-ink-2")}>
            {label}
          </button>
        ))}
      </div>

      <div className="mt-4">
        {disabled ? (
          <div className="max-w-xl">
            <AdminNotConfiguredPanel title={t("disabledTitle")} body={t("disabledBody")} />
          </div>
        ) : tab === "overview" ? (
          <OverviewTab t={t} health={health} capabilities={capabilities}
            onReconnect={onReconnect} onRetrySync={() => void runSync("instructional.full")} />
        ) : tab === "courses" ? (
          <CoursesTab t={t} tc={tc} connectionId={connectionId} onHealthChanged={health.reload} />
        ) : tab === "policy" ? (
          <PolicyTab t={t} connectionId={connectionId} />
        ) : tab === "history" ? (
          <HistoryTab t={t} health={health} onSyncNow={() => void runSync("instructional.full")}
            onRetry={() => void runSync("instructional.full")} />
        ) : (
          <DataTab t={t} connectionId={connectionId} health={health.data ?? null}
            onDeleted={() => { toast(t("deleteStarted"), { tone: "success" }); health.reload(); }} />
        )}
      </div>
    </section>
  );
}

// ── Overview ────────────────────────────────────────────────────────────────

function OverviewTab({
  t, health, capabilities, onReconnect, onRetrySync,
}: {
  t: ReturnType<typeof useTranslations>;
  health: ReturnType<typeof useResult<ConnectionHealth>>;
  capabilities: ReturnType<typeof useResult<import("@/lib/api/classroom-sync").ConnectionCapabilities>>;
  onReconnect: () => void;
  onRetrySync: () => void;
}) {
  if (health.status === "loading") return <AdminDataGrid<{ id: string }> heading={t("tabOverview")} columns={[]} state={{ status: "loading" }} rowName={() => t("tabOverview")} emptyTitle={t("tabOverview")} sourceId="district-integration-health" />;
  if (health.status === "error" || !health.data) return <AdminUnavailablePanel onRetry={health.reload} />;
  const h = health.data;
  const caps = capabilities.data?.capabilities ?? [];
  const policyBlocked = capabilities.data?.providerPolicy?.allowed === false;
  const policyReason = capabilities.data?.providerPolicy?.reason ?? null;
  const needsReauth =
    caps.some((c) => c.status === "REAUTH_REQUIRED") ||
    ["reauth_required", "expired", "revoked"].includes(h.status);
  const stale = h.staleHours !== null && h.staleHours > 48;

  return (
    <div className="space-y-4">
      {/* Banner slot — reauth or provider policy block */}
      {needsReauth ? (
        <div className="flex flex-wrap items-center gap-3 rounded-card border border-amber-200 bg-amber-50 px-4 py-3" role="status">
          <CircleAlert className="size-5 shrink-0 text-amber-700" aria-hidden />
          <div className="min-w-0 flex-1">
            <div className="text-sm font-extrabold text-amber-900">{t("reauthTitle")}</div>
            <div className="text-xs text-amber-800">{t("reauthBody")}</div>
          </div>
          {/* Reconnect (new grant) is NOT Retry sync (existing grant). */}
          <button type="button" onClick={onReconnect}
            className="inline-flex items-center gap-1.5 rounded-sm bg-amber-600 px-3.5 py-1.5 text-xs font-extrabold text-white hover:bg-amber-700">
            <Link2 className="size-3.5" aria-hidden /> {t("reconnect")}
          </button>
          <button type="button" onClick={onRetrySync}
            className="inline-flex items-center gap-1.5 rounded-sm border border-amber-300 bg-card px-3.5 py-1.5 text-xs font-extrabold text-amber-900 hover:bg-amber-100">
            <RefreshCcw className="size-3.5" aria-hidden /> {t("retrySync")}
          </button>
        </div>
      ) : policyBlocked ? (
        <div className="flex flex-wrap items-center gap-3 rounded-card border border-amber-200 bg-amber-50 px-4 py-3" role="status" data-testid="district-provider-policy-banner">
          <CircleAlert className="size-5 shrink-0 text-amber-700" aria-hidden />
          <div className="min-w-0 flex-1">
            <div className="text-sm font-extrabold text-amber-900">
              {t.has("providerPolicyBlockedTitle") ? t("providerPolicyBlockedTitle") : "Provider restricted by platform policy"}
            </div>
            <div className="text-xs text-amber-800">
              {policyReason
                ? policyReason
                : (t.has("providerPolicyBlockedBody")
                    ? t("providerPolicyBlockedBody")
                    : "Sync and discovery are paused because this provider is disabled or not enabled for your district.")}
            </div>
          </div>
        </div>
      ) : null}

      <AdminStatStrip
        sourceId="district-integration-health"
        label={t("tabOverview")}
        items={[
          { id: "courses", label: t("tileCourses"), value: statValue(h.courses, new Intl.NumberFormat()) },
          { id: "mapped", label: t("tileMapped"), value: statValue(h.mappedCourses, new Intl.NumberFormat()), tone: "ok" },
          { id: "items", label: t("tileItems"), value: statValue(h.items, new Intl.NumberFormat()) },
          { id: "backlog", label: t("tileBacklog"), value: statValue(h.reviewBacklog, new Intl.NumberFormat()), tone: "warn" },
        ]}
      />

      <div className="flex flex-wrap items-center gap-2 text-xs text-muted">
        <span className="font-bold">{t("lastSuccess")}</span>
        <span>{h.lastSuccessAt ? new Date(h.lastSuccessAt).toLocaleString() : t("neverSynced")}</span>
        {stale && h.lastSuccessAt ? <StaleChip updatedAt={h.lastSuccessAt} onRefresh={onRetrySync} /> : null}
        <span className="rounded-chip border border-default bg-surface px-2 py-0.5 font-bold text-ink-2">
          {t.has("eligibilitySummary")
            ? t("eligibilitySummary", {
                roster: t.has("eligibilityEnabled") ? t("eligibilityEnabled") : "Enabled",
                classwork: h.syncMode === "classwork" || h.syncMode === "classwork_submissions"
                  ? (t.has("eligibilityEnabled") ? t("eligibilityEnabled") : "Enabled")
                  : (t.has("eligibilityOff") ? t("eligibilityOff") : "Off"),
                submissions: h.syncMode === "classwork_submissions"
                  ? (t.has("eligibilityEnabled") ? t("eligibilityEnabled") : "Enabled")
                  : (t.has("eligibilityOff") ? t("eligibilityOff") : "Off"),
              })
            : `Roster: Enabled · Classwork: ${h.syncMode === "classwork" || h.syncMode === "classwork_submissions" ? "Enabled" : "Off"} · Submissions: ${h.syncMode === "classwork_submissions" ? "Enabled" : "Off"}`}
        </span>
      </div>

      <div>
        <h3 className="text-sm font-extrabold text-ink">{t("capabilitiesTitle")}</h3>
        <AdminDataGrid
          heading={t("capabilitiesTitle")}
          columns={[{ key: "capability", label: t("capabilitiesTitle"), cardRole: "title", cell: (capability) => <CapabilityChip capability={capability.capability} status={capability.status} /> }]}
          state={capabilities.status === "loading"
            ? { status: "loading" }
            : capabilities.status === "error"
              ? isClassroomSyncDisabled(capabilities)
                ? { status: "notConfigured", title: t("disabledTitle"), body: t("disabledBody") }
                : { status: "error" }
              : { status: "ready", rows: caps.map((capability) => ({ ...capability, id: capability.capability })) }}
          onRetry={capabilities.reload}
          rowName={(capability) => capability.capability}
          emptyTitle={t("capabilitiesNone")}
        />
      </div>
    </div>
  );
}

// ── Courses ─────────────────────────────────────────────────────────────────

function CoursesTab({
  t, tc, connectionId, onHealthChanged,
}: {
  t: ReturnType<typeof useTranslations>;
  tc: ReturnType<typeof useTranslations>;
  connectionId: string;
  onHealthChanged: () => void;
}) {
  const { toast } = useToast();
  const [q, setQ] = React.useState("");
  const [query, setQuery] = React.useState("");
  const courses = useResult(() => getClassroomCourses(connectionId, { q: query || undefined }), [connectionId, query]);
  const classes = useResult(() => api.listDistrictClassrooms(), []);
  const [busy, setBusy] = React.useState(false);

  const discover = async () => {
    setBusy(true);
    const res = await discoverClassroomCourses(connectionId);
    setBusy(false);
    if (res.status === "success") {
      toast(t("discoverStarted"), { tone: "success" });
      courses.reload();
      onHealthChanged();
    } else if (isProviderPolicyBlocked(res)) {
      toast(
        t.has("providerPolicyBlockedToast")
          ? t("providerPolicyBlockedToast")
          : "This provider is currently restricted by platform policy.",
        { tone: "error" },
      );
    } else toast(t("syncFailed"), { tone: "error" });
  };

  const bulkAccept = async () => {
    setBusy(true);
    const res = await bulkAcceptCourseMappings(connectionId);
    setBusy(false);
    if (res.status === "success" && res.data) {
      toast(t("bulkAccepted", { count: res.data.accepted.length, failed: res.data.failed.length }),
        { tone: res.data.failed.length > 0 ? "default" : "success" });
      courses.reload();
      onHealthChanged();
    } else toast(t("syncFailed"), { tone: "error" });
  };

  const act = async (kind: "confirm" | "ignore", mappingId: string, aivoClassId?: string) => {
    const res = kind === "confirm"
      ? await confirmCourseMapping(mappingId, aivoClassId)
      : await ignoreCourseMapping(mappingId);
    if (res.status === "success" && res.data) {
      toast(kind === "confirm" ? t("mappingConfirmed") : t("mappingIgnored"), { tone: "success" });
      courses.reload();
      onHealthChanged();
    } else toast(t("syncFailed"), { tone: "error" });
  };

  const autoMatched = (courses.data ?? []).filter((c) =>
    c.mappings.some((m) => m.mappingStatus === "AUTO_MATCHED"),
  ).length;

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <form
          className="relative"
          onSubmit={(e) => { e.preventDefault(); setQuery(q.trim()); }}
        >
          <Search className="pointer-events-none absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-muted" aria-hidden />
          <label className="sr-only" htmlFor="csync-course-search">{t("searchCourses")}</label>
          <input id="csync-course-search" value={q} onChange={(e) => setQ(e.target.value)}
            placeholder={t("searchCourses")}
            className="w-56 rounded-sm border border-default bg-card py-1.5 pl-8 pr-3 text-xs text-ink outline-none focus:border-primary" />
        </form>
        <button type="button" disabled={busy} onClick={() => void discover()}
          className="rounded-sm border border-default px-3.5 py-1.5 text-xs font-extrabold text-ink-2 hover:bg-surface disabled:opacity-40">
          {t("discoverCourses")}
        </button>
        <button type="button" disabled={busy || autoMatched === 0} onClick={() => void bulkAccept()}
          title={autoMatched === 0 ? t("bulkAcceptNone") : undefined}
          className="rounded-sm bg-action px-3.5 py-1.5 text-xs font-extrabold text-action-fg hover:bg-action-hover disabled:opacity-40">
          {t("bulkAccept", { count: autoMatched })}
        </button>
      </div>

      <AdminDataGrid
        heading={t("tabCourses")}
        toolbar={(
          <button type="button" disabled={busy} onClick={() => void discover()}
            className="rounded-sm bg-action px-4 py-2 text-sm font-extrabold text-action-fg hover:bg-action-hover disabled:opacity-40">
            {t("discoverCourses")}
          </button>
        )}
        columns={[{
          key: "course",
          label: t("tabCourses"),
          cardRole: "title",
          cell: (course) => (
            <CourseRow t={t} tc={tc} course={course} classes={classes.data ?? []}
              onConfirm={(mappingId, classId) => void act("confirm", mappingId, classId)}
              onIgnore={(mappingId) => void act("ignore", mappingId)} />
          ),
        }]}
        state={courses.status === "loading" ? { status: "loading" } : courses.status === "error" ? { status: "error" } : { status: "ready", rows: courses.data ?? [] }}
        onRetry={courses.reload}
        rowName={(course) => course.name}
        emptyTitle={t("noCourses")}
        emptyBody={t("noCoursesBody")}
      />
    </div>
  );
}

function CourseRow({
  t, tc, course, classes, onConfirm, onIgnore,
}: {
  t: ReturnType<typeof useTranslations>;
  tc: ReturnType<typeof useTranslations>;
  course: ExternalCourse;
  classes: Array<{ id: string; name: string }>;
  onConfirm: (mappingId: string, aivoClassId?: string) => void;
  onIgnore: (mappingId: string) => void;
}) {
  const [pickFor, setPickFor] = React.useState<string | null>(null);
  const [classId, setClassId] = React.useState("");
  const active = course.mappings.filter((m) => m.mappingStatus !== "IGNORED");
  return (
    <div className="rounded-card border border-default bg-card p-3.5">
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-sm font-extrabold text-ink">{course.name}</span>
        {course.section ? <span className="text-xs text-muted">{course.section}</span> : null}
        <span className="rounded-chip bg-surface px-2 py-0.5 text-xs font-bold uppercase text-muted">{course.state}</span>
        {course.alternateUrl ? (
          <a href={course.alternateUrl} target="_blank" rel="noopener noreferrer"
            className="text-xs font-extrabold text-primary underline-offset-2 hover:underline">
            {t("openAtSource")} ↗
          </a>
        ) : null}
      </div>
      {active.length === 0 ? (
        <p className="mt-1.5 text-xs text-muted">{t("noSuggestion")}</p>
      ) : (
        <ul className="mt-2 space-y-1.5">
          {active.map((m) => (
            <li key={m.id} className="flex flex-wrap items-center gap-2 rounded-xl bg-surface px-3 py-2">
              <MappingStatusChip status={m.mappingStatus} />
              <ConfidenceBar confidence={m.confidence} />
              {m.matchReason?.rules?.length ? (
                <details className="text-xs text-muted">
                  <summary className="cursor-pointer font-extrabold">{t("why")}</summary>
                  <ul className="mt-1 list-disc pl-4">
                    {m.matchReason.rules.map((rule, i) => (
                      <li key={i}>{rule.kind}{rule.detail ? ` — ${rule.detail}` : ""}</li>
                    ))}
                  </ul>
                </details>
              ) : null}
              {m.mappingStatus !== "CONFIRMED" ? (
                <span className="ms-auto flex flex-wrap items-center gap-1.5">
                  {pickFor === m.id ? (
                    <>
                      <label className="sr-only" htmlFor={`pick-${m.id}`}>{t("pickClass")}</label>
                      <select id={`pick-${m.id}`} value={classId} onChange={(e) => setClassId(e.target.value)}
                        className="rounded-sm border border-default bg-card px-2 py-1 text-xs font-bold text-ink">
                        <option value="">{t("pickClass")}</option>
                        {classes.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                      </select>
                      <button type="button" disabled={!classId && !m.aivoClassId}
                        onClick={() => onConfirm(m.id, classId || undefined)}
                        className="rounded-sm bg-action px-2.5 py-1 text-xs font-extrabold text-action-fg hover:bg-action-hover disabled:opacity-40">
                        {t("confirm")}
                      </button>
                      <button type="button" onClick={() => setPickFor(null)}
                        className="rounded-sm border border-default px-2.5 py-1 text-xs font-extrabold text-ink-2">
                        {tc("actions.cancel")}
                      </button>
                    </>
                  ) : (
                    <>
                      <button type="button"
                        onClick={() => (m.aivoClassId ? onConfirm(m.id) : setPickFor(m.id))}
                        className="rounded-sm bg-action px-2.5 py-1 text-xs font-extrabold text-action-fg hover:bg-action-hover">
                        {t("confirm")}
                      </button>
                      <button type="button" onClick={() => onIgnore(m.id)}
                        className="rounded-sm border border-default px-2.5 py-1 text-xs font-extrabold text-ink-2 hover:bg-surface">
                        {t("ignore")}
                      </button>
                    </>
                  )}
                </span>
              ) : null}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

// ── Policy ──────────────────────────────────────────────────────────────────

function PolicyTab({ t, connectionId }: { t: ReturnType<typeof useTranslations>; connectionId: string }) {
  const { toast } = useToast();
  const connection = useResult(() => getIntegrationConnection(connectionId), [connectionId]);
  const [syncMode, setSyncMode] = React.useState<"roster" | "classwork" | "classwork_submissions">("roster");
  const [autoApprove, setAutoApprove] = React.useState(false);
  const [threshold, setThreshold] = React.useState(0.9);
  const [includeArchived, setIncludeArchived] = React.useState(false);
  const [saving, setSaving] = React.useState(false);
  const [seeded, setSeeded] = React.useState(false);

  React.useEffect(() => {
    if (seeded || connection.status !== "success" || !connection.data) return;
    const config = connection.data.config as {
      syncMode?: string;
      includeArchivedCourses?: boolean;
      reviewPolicy?: { autoApprove?: boolean; autoApproveThreshold?: number };
    };
    if (config.syncMode === "roster" || config.syncMode === "classwork" || config.syncMode === "classwork_submissions") {
      setSyncMode(config.syncMode);
    }
    setIncludeArchived(config.includeArchivedCourses === true);
    setAutoApprove(config.reviewPolicy?.autoApprove === true);
    if (typeof config.reviewPolicy?.autoApproveThreshold === "number") {
      setThreshold(config.reviewPolicy.autoApproveThreshold);
    }
    setSeeded(true);
  }, [connection.status, connection.data, seeded]);

  if (connection.status === "loading") return <AdminDataGrid<{ id: string }> heading={t("tabPolicy")} columns={[]} state={{ status: "loading" }} rowName={() => t("tabPolicy")} emptyTitle={t("tabPolicy")} />;
  if (connection.status === "error") return <AdminUnavailablePanel onRetry={connection.reload} />;

  const save = async () => {
    setSaving(true);
    const policy: ClassroomSyncPolicy = {
      syncMode,
      includeArchivedCourses: includeArchived,
      reviewPolicy: { autoApprove, autoApproveThreshold: threshold },
    };
    const res = await saveClassroomSyncPolicy(connectionId, policy);
    setSaving(false);
    if (res.status === "success" && res.data) toast(t("policySaved"), { tone: "success" });
    else toast(t("policySaveFailed"), { tone: "error" });
  };

  const modes = [
    ["roster", t("modeRoster"), t("modeRosterBody")],
    ["classwork", t("modeClasswork"), t("modeClassworkBody")],
    ["classwork_submissions", t("modeSubmissions"), t("modeSubmissionsBody")],
  ] as const;

  return (
    <div className="max-w-2xl space-y-4">
      <fieldset>
        <legend className="text-sm font-extrabold text-ink">{t("modeTitle")}</legend>
        <p className="mt-0.5 text-xs text-muted">{t("modeSub")}</p>
        <div className="mt-2 space-y-2">
          {modes.map(([value, label, body]) => (
            <label key={value} className={cn(
              "flex cursor-pointer items-start gap-3 rounded-card border p-3.5",
              syncMode === value ? "border-primary bg-primary/5" : "border-default bg-card",
            )}>
              <input type="radio" name="csync-mode" className="mt-1" checked={syncMode === value}
                onChange={() => setSyncMode(value)} />
              <span>
                <span className="block text-sm font-extrabold text-ink">{label}</span>
                {/* Plain-language data-use copy — what AIVO reads, never what it writes. */}
                <span className="block text-xs leading-relaxed text-muted">{body}</span>
              </span>
            </label>
          ))}
        </div>
      </fieldset>

      <fieldset>
        <legend className="text-sm font-extrabold text-ink">{t("reviewTitle")}</legend>
        <p className="mt-0.5 text-xs text-muted">{t("reviewSub")}</p>
        <label className="mt-2 flex items-center gap-2.5 text-sm font-bold text-ink-2">
          <input type="checkbox" checked={autoApprove} onChange={(e) => setAutoApprove(e.target.checked)} />
          {t("autoApprove")}
        </label>
        <label className={cn("mt-2 block max-w-[240px]", !autoApprove && "opacity-50")}>
          <span className="mb-1 block text-xs font-extrabold text-ink-2">
            {t("autoApproveThreshold", { pct: Math.round(threshold * 100) })}
          </span>
          <input type="range" min={0.5} max={1} step={0.05} value={threshold} disabled={!autoApprove}
            onChange={(e) => setThreshold(Number(e.target.value))}
            className="w-full accent-primary" aria-label={t("autoApproveThresholdLabel")} />
        </label>
        <label className="mt-3 flex items-center gap-2.5 text-sm font-bold text-ink-2">
          <input type="checkbox" checked={includeArchived} onChange={(e) => setIncludeArchived(e.target.checked)} />
          {t("includeArchived")}
        </label>
      </fieldset>

      <button type="button" disabled={saving} onClick={() => void save()}
        className="rounded-sm bg-action px-4 py-2 text-sm font-extrabold text-action-fg hover:bg-action-hover disabled:opacity-40">
        {t("savePolicy")}
      </button>
    </div>
  );
}

// ── History ─────────────────────────────────────────────────────────────────

function HistoryTab({
  t, health, onSyncNow, onRetry,
}: {
  t: ReturnType<typeof useTranslations>;
  health: ReturnType<typeof useResult<ConnectionHealth>>;
  onSyncNow: () => void;
  onRetry: () => void;
}) {
  const tdistrict = useTranslations("admin.district.pages");
  if (health.status === "loading") return <AdminDataGrid<{ id: string }> heading={t("tabHistory")} columns={[]} state={{ status: "loading" }} rowName={() => t("tabHistory")} emptyTitle={t("tabHistory")} />;
  if (health.status === "error" || !health.data) return <AdminUnavailablePanel onRetry={health.reload} />;
  const runs = health.data.recentRuns;
  return (
    <>
      <AdminDataGrid
        heading={t("tabHistory")}
        toolbar={(
          <>
            <button type="button" onClick={onSyncNow} className="rounded-sm bg-action px-3.5 py-1.5 text-xs font-extrabold text-action-fg hover:bg-action-hover">{t("syncNow")}</button>
            <button type="button" onClick={onRetry} className="rounded-sm border border-default px-3.5 py-1.5 text-xs font-extrabold text-ink-2 hover:bg-surface">{t("retrySync")}</button>
          </>
        )}
        columns={[{
          key: "run",
          label: t("tabHistory"),
          cardRole: "title",
          cell: (run) => (
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <span className="font-mono font-bold text-ink-2">{run.syncType}</span>
              <span className="font-extrabold text-ink-2">{run.status}</span>
              <span className="font-mono text-muted">{t("runCounts", { synced: run.recordsSynced ?? tdistrict("notRecorded"), failed: run.recordsFailed ?? tdistrict("notRecorded") })}</span>
              <span className="ms-auto text-muted">{run.startedAt ? new Date(run.startedAt).toLocaleString() : tdistrict("notRecorded")}</span>
              {(run.errors?.length ?? 0) > 0 ? <details><summary>{t("runErrors", { count: run.errors!.length })}</summary>{run.errors!.map((error, index) => <p key={index}>{error}</p>)}</details> : null}
            </div>
          ),
        }]}
        state={{ status: "ready", rows: runs }}
        rowName={(run) => `${run.syncType} ${run.status}`}
        emptyTitle={t("noRuns")}
      />
    </>
  );
}

// ── Data (danger zone) ──────────────────────────────────────────────────────

function DataTab({
  t, connectionId, health, onDeleted,
}: {
  t: ReturnType<typeof useTranslations>;
  connectionId: string;
  health: ConnectionHealth | null;
  onDeleted: () => void;
}) {
  const [open, setOpen] = React.useState(false);
  const [pending, setPending] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  const confirm = async () => {
    setPending(true);
    setError(null);
    const res = await deleteImportedClassroomData(connectionId);
    setPending(false);
    if (res.status === "success") {
      setOpen(false);
      onDeleted();
    } else {
      setError(res.error?.message ?? t("deleteFailed"));
    }
  };

  return (
    <div className="max-w-xl">
      <div className="rounded-card border border-red-200 bg-card p-4">
        <h3 className="text-sm font-extrabold text-ink">{t("dangerTitle")}</h3>
        <p className="mt-1 text-sm leading-relaxed text-muted">{t("dangerBody")}</p>
        <button type="button" onClick={() => setOpen(true)}
          className="mt-3 rounded-sm bg-red-600 px-4 py-2 text-sm font-extrabold text-white hover:bg-red-700">
          {t("deleteData")}
        </button>
      </div>
      <DestructiveDialog
        open={open}
        onClose={() => setOpen(false)}
        onConfirm={() => void confirm()}
        title={t("deleteTitle")}
        description={t("deleteDesc")}
        confirmMode="type-to-confirm"
        confirmText="DISCONNECT"
        typeLabel={t("deleteTypeLabel")}
        confirmLabel={t("deleteConfirm")}
        pending={pending}
        error={error}
        impact={
          health
            ? [
                { lead: t("impactCourses", { count: health.courses }), consequence: t("impactTombstoned") },
                { lead: t("impactItems", { count: health.items }), consequence: t("impactTombstoned") },
                { lead: t("impactMappings", { count: health.mappedCourses }), consequence: t("impactUnlinked") },
              ]
            : undefined
        }
      >
        <p className="text-xs text-muted">{t("deleteAudit")}</p>
      </DestructiveDialog>
    </div>
  );
}
