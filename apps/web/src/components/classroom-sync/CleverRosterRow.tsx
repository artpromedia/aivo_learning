"use client";

import * as React from "react";
import { useTranslations } from "next-intl";
import { BadgeCheck, Circle, CircleAlert, CircleDot, Link2, RefreshCcw } from "lucide-react";
import type { RosterConnection } from "@/lib/contracts/types";
import { cn } from "@/lib/cn";

export type CleverConnectionState =
  | "not_configured"
  | "not_connected"
  | "connecting"
  | "connected"
  | "sync_running"
  | "sync_failed"
  | "needs_reauth";

export interface CleverRuntimeOverlay {
  connecting: boolean;
  syncing: boolean;
  overrideState: "not_configured" | "needs_reauth" | "sync_failed" | "sync_running" | null;
  reason: string | null;
}

export interface CleverActionOutcome {
  ok: boolean;
  authorizationUrl?: string;
  connected?: boolean;
  accepted?: boolean;
  errorCode?: string;
  errorMessage?: string;
}

const REAUTH_STATUSES = new Set([
  "needs_reauth",
  "reauth_required",
  "expired",
  "token_expired",
  "revoked",
]);

const SYNC_RUNNING_STATUSES = new Set(["syncing", "queued", "running"]);
const SYNC_FAILED_STATUSES = new Set(["error", "failed", "sync_failed"]);
const NOT_CONFIGURED_STATUSES = new Set(["not_configured", "unconfigured", "credentials_missing"]);

/** Classify an API error into one of the actionable Clever console states. */
export function classifyCleverError(
  errorMessage?: string | null,
  errorCode?: string | null,
): "not_configured" | "needs_reauth" | "sync_failed" {
  const haystack = `${errorCode ?? ""} ${errorMessage ?? ""}`.toLowerCase();
  if (
    haystack.includes("not_configured") ||
    haystack.includes("not configured") ||
    haystack.includes("unconfigured") ||
    haystack.includes("clever_client_id") ||
    haystack.includes("credentials_missing") ||
    haystack.includes("credentials are missing") ||
    haystack.includes("missing oauth credentials") ||
    haystack.includes("oauth_not_configured")
  ) {
    return "not_configured";
  }
  if (
    haystack.includes("reauth") ||
    haystack.includes("re-auth") ||
    haystack.includes("token_expired") ||
    haystack.includes("token expired") ||
    haystack.includes("invalid_grant") ||
    haystack.includes("revoked") ||
    haystack.includes("unauthorized")
  ) {
    return "needs_reauth";
  }
  return "sync_failed";
}

/** Resolve the single display state for the Clever roster row (D20 N7). */
export function resolveCleverState(
  row: RosterConnection,
  runtime: CleverRuntimeOverlay,
): { state: CleverConnectionState; reason: string | null } {
  if (runtime.connecting) {
    return { state: "connecting", reason: null };
  }

  const remoteStatus = (row.remoteStatus ?? "").trim().toLowerCase();

  if (
    runtime.overrideState === "not_configured" ||
    row.configured === false ||
    NOT_CONFIGURED_STATUSES.has(remoteStatus)
  ) {
    return {
      state: "not_configured",
      reason: runtime.reason ?? row.lastSyncError ?? null,
    };
  }

  if (
    runtime.overrideState === "needs_reauth" ||
    row.needsReauth === true ||
    REAUTH_STATUSES.has(remoteStatus)
  ) {
    return {
      state: "needs_reauth",
      reason: runtime.reason ?? row.lastSyncError ?? null,
    };
  }

  if (
    runtime.syncing ||
    runtime.overrideState === "sync_running" ||
    SYNC_RUNNING_STATUSES.has(remoteStatus)
  ) {
    return { state: "sync_running", reason: null };
  }

  if (
    runtime.overrideState === "sync_failed" ||
    SYNC_FAILED_STATUSES.has(remoteStatus) ||
    Boolean(row.lastSyncError)
  ) {
    return {
      state: "sync_failed",
      reason: runtime.reason ?? row.lastSyncError ?? null,
    };
  }

  if (row.connected || row.phase === "connected" || row.phase === "authorized") {
    return { state: "connected", reason: null };
  }

  return { state: "not_connected", reason: null };
}

/**
 * District console controls for the Clever rostering row (D20 N7 / IN-2).
 *
 * Uses existing console parts and routes (`POST /api/integrations/:id/connect`
 * and `POST /api/integrations/:id/sync`) while making Connect, Reconnect, and
 * Sync distinct actions across all seven states.
 */
export function CleverRosterRow({
  row,
  onConnect,
  onSync,
  onNavigate = (url) => {
    window.location.assign(url);
  },
  onReload,
}: {
  row: RosterConnection;
  onConnect: (row: RosterConnection) => Promise<CleverActionOutcome>;
  onSync: (row: RosterConnection) => Promise<CleverActionOutcome>;
  onNavigate?: (url: string) => void;
  onReload?: () => void;
}) {
  const t = useTranslations("admin.integrations.classroomSync.clever");
  const [runtime, setRuntime] = React.useState<CleverRuntimeOverlay>({
    connecting: false,
    syncing: false,
    overrideState: null,
    reason: null,
  });

  // Reset local transient override when the server-delivered row status changes.
  React.useEffect(() => {
    setRuntime((prev) =>
      prev.connecting || prev.syncing
        ? prev
        : { connecting: false, syncing: false, overrideState: null, reason: null },
    );
  }, [row.connected, row.phase, row.configured, row.remoteStatus, row.lastSyncError, row.needsReauth]);

  const { state, reason } = resolveCleverState(row, runtime);
  const reasonId = `clever-reason-${row.id}`;

  const handleConnect = async () => {
    if (runtime.connecting || state === "not_configured") return;
    setRuntime({ connecting: true, syncing: false, overrideState: null, reason: null });
    try {
      const outcome = await onConnect(row);
      if (outcome.ok && outcome.authorizationUrl) {
        onNavigate(outcome.authorizationUrl);
        return;
      }
      if (outcome.ok && outcome.connected) {
        setRuntime({ connecting: false, syncing: false, overrideState: null, reason: null });
        onReload?.();
        return;
      }
      const next = classifyCleverError(outcome.errorMessage, outcome.errorCode);
      setRuntime({
        connecting: false,
        syncing: false,
        overrideState: next,
        reason: outcome.errorMessage ?? null,
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : null;
      setRuntime({
        connecting: false,
        syncing: false,
        overrideState: classifyCleverError(msg, null),
        reason: msg,
      });
    }
  };

  const handleSync = async () => {
    if (runtime.syncing || runtime.connecting) return;
    setRuntime({ connecting: false, syncing: true, overrideState: null, reason: null });
    try {
      const outcome = await onSync(row);
      if (outcome.ok && outcome.accepted) {
        setRuntime({
          connecting: false,
          syncing: false,
          overrideState: "sync_running",
          reason: null,
        });
        return;
      }
      const next = classifyCleverError(outcome.errorMessage, outcome.errorCode);
      setRuntime({
        connecting: false,
        syncing: false,
        overrideState: next,
        reason: outcome.errorMessage ?? null,
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : null;
      setRuntime({
        connecting: false,
        syncing: false,
        overrideState: classifyCleverError(msg, null),
        reason: msg,
      });
    }
  };

  const badgeTone =
    state === "connected"
      ? row.phase === "authorized" && !row.connected
        ? "bg-amber-50 text-amber-800"
        : "bg-emerald-50 text-emerald-700"
      : state === "connecting" || state === "needs_reauth"
        ? "bg-amber-50 text-amber-800"
        : state === "sync_running"
          ? "bg-sky-50 text-sky-800"
          : state === "sync_failed"
            ? "bg-rose-50 text-rose-800"
            : "bg-surface text-muted";

  const badgeContent = (() => {
    switch (state) {
      case "not_configured":
        return (
          <>
            <CircleAlert className="me-1 inline size-3.5" aria-hidden="true" />
            {t("statusNotConfigured")}
          </>
        );
      case "connecting":
        return (
          <>
            <CircleDot className="me-1 inline size-3.5" aria-hidden="true" />
            {t("statusConnecting")}
          </>
        );
      case "connected":
        return row.phase === "authorized" && !row.connected ? (
          <>
            <CircleDot className="me-1 inline size-3.5" aria-hidden="true" />
            {t("statusAuthorized")}
          </>
        ) : (
          <>
            <BadgeCheck className="me-1 inline size-3.5" aria-hidden="true" />
            {t("statusConnected")}
          </>
        );
      case "sync_running":
        return (
          <>
            <RefreshCcw className="me-1 inline size-3.5 motion-safe:animate-spin" aria-hidden="true" />
            {t("statusSyncRunning")}
          </>
        );
      case "sync_failed":
        return (
          <>
            <CircleAlert className="me-1 inline size-3.5" aria-hidden="true" />
            {t("statusSyncFailed")}
          </>
        );
      case "needs_reauth":
        return (
          <>
            <CircleAlert className="me-1 inline size-3.5" aria-hidden="true" />
            {t("statusNeedsReauth")}
          </>
        );
      case "not_connected":
      default:
        return (
          <>
            <Circle className="me-1 inline size-3.5" aria-hidden="true" />
            {t("statusNotConnected")}
          </>
        );
    }
  })();

  const displayedReason =
    state === "not_configured"
      ? reason || t("notConfiguredReason")
      : state === "needs_reauth"
        ? reason || t("needsReauthFallback")
        : state === "sync_failed"
          ? reason || t("syncFailedFallback")
          : null;

  const liveAnnouncement =
    state === "connecting"
      ? t("connectingStatus")
      : state === "sync_running"
        ? t("syncRunningStatus")
        : null;

  const metaParts: string[] = [];
  if (row.records) metaParts.push(t("recordsCount", { count: row.records }));
  if (row.lastSync) metaParts.push(t("lastSyncAt", { when: row.lastSync }));

  return (
    <article
      data-testid="clever-roster-row"
      data-clever-state={state}
      aria-label={row.name}
      className={cn(
        "flex flex-col gap-3 rounded-card border bg-card px-4 py-3.5",
        state === "sync_failed"
          ? "border-rose-300"
          : state === "needs_reauth"
            ? "border-amber-300"
            : "border-default",
      )}
    >
      <div className="flex items-start gap-3">
        <span
          className="grid size-9 shrink-0 place-items-center rounded-xl bg-surface text-sm font-extrabold text-muted-strong"
          aria-hidden="true"
        >
          {row.mark || row.name.charAt(0)}
        </span>
        <div className="min-w-0 flex-1">
          <div className="truncate text-sm font-extrabold text-ink">{row.name}</div>
          <div className="truncate text-xs text-muted">{row.detail}</div>
          {metaParts.length > 0 ? (
            <div className="mt-0.5 text-xs font-semibold text-muted-strong">{metaParts.join(" · ")}</div>
          ) : null}
        </div>
        <span
          data-testid="clever-status-badge"
          className={cn("shrink-0 rounded-chip px-2.5 py-1 text-xs font-extrabold", badgeTone)}
        >
          {badgeContent}
        </span>
      </div>

      {liveAnnouncement ? (
        <p
          role="status"
          aria-live="polite"
          data-testid="clever-live-status"
          className="text-xs font-semibold text-muted-strong"
        >
          {liveAnnouncement}
        </p>
      ) : null}

      {displayedReason ? (
        <p
          id={reasonId}
          role={state === "sync_failed" || state === "needs_reauth" ? "alert" : "status"}
          data-testid="clever-state-reason"
          className={cn(
            "rounded-input border px-3 py-2 text-xs font-semibold",
            state === "sync_failed"
              ? "border-rose-200 bg-rose-50 text-rose-900"
              : state === "needs_reauth"
                ? "border-amber-200 bg-amber-50 text-amber-900"
                : "border-default bg-surface text-muted-strong",
          )}
        >
          {displayedReason}
        </p>
      ) : null}

      <div className="flex flex-wrap items-center gap-2">
        {state === "not_configured" ? (
          <button
            type="button"
            disabled
            aria-describedby={reasonId}
            data-testid="clever-connect-button"
            className="inline-flex min-h-[36px] items-center gap-1.5 rounded-sm bg-action px-3.5 py-1.5 text-xs font-extrabold text-action-fg opacity-50"
          >
            <Link2 className="size-3.5" aria-hidden="true" />
            {t("connect")}
          </button>
        ) : state === "not_connected" || state === "connecting" ? (
          <button
            type="button"
            disabled={state === "connecting"}
            onClick={() => void handleConnect()}
            data-testid="clever-connect-button"
            className="inline-flex min-h-[36px] items-center gap-1.5 rounded-sm bg-action px-3.5 py-1.5 text-xs font-extrabold text-action-fg hover:bg-action-hover disabled:opacity-60"
          >
            <Link2 className="size-3.5" aria-hidden="true" />
            {state === "connecting" ? t("connecting") : t("connect")}
          </button>
        ) : state === "needs_reauth" ? (
          <button
            type="button"
            onClick={() => void handleConnect()}
            data-testid="clever-reconnect-button"
            className="inline-flex min-h-[36px] items-center gap-1.5 rounded-sm bg-action px-3.5 py-1.5 text-xs font-extrabold text-action-fg hover:bg-action-hover"
          >
            <Link2 className="size-3.5" aria-hidden="true" />
            {t("reconnect")}
          </button>
        ) : (
          <>
            <button
              type="button"
              disabled={state === "sync_running"}
              onClick={() => void handleSync()}
              data-testid="clever-sync-button"
              className="inline-flex min-h-[36px] items-center gap-1.5 rounded-sm bg-action px-3.5 py-1.5 text-xs font-extrabold text-action-fg hover:bg-action-hover disabled:opacity-60"
            >
              <RefreshCcw
                className={cn("size-3.5", state === "sync_running" && "motion-safe:animate-spin")}
                aria-hidden="true"
              />
              {state === "sync_running" ? t("syncing") : t("sync")}
            </button>
            <button
              type="button"
              disabled={runtime.syncing}
              onClick={() => void handleConnect()}
              data-testid="clever-reconnect-button"
              className="inline-flex min-h-[36px] items-center gap-1.5 rounded-sm border border-default px-3.5 py-1.5 text-xs font-extrabold text-ink-2 hover:bg-surface disabled:opacity-60"
            >
              <Link2 className="size-3.5" aria-hidden="true" />
              {t("reconnect")}
            </button>
          </>
        )}
      </div>
    </article>
  );
}
