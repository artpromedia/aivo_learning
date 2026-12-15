"use client";

/**
 * FocusActiveSessionPanel — the "right now" card (design board 1c/1j).
 * Shows the active Focus session per device with a TIER-HONEST label:
 * "Device locked to AIVO" renders ONLY when
 * capabilityMayClaimDeviceLock(verifiedCapability); pinning says pinned,
 * shields say shielded, guard-only carries the reduced-protection label.
 * Includes the remote-release request flow (rendered truthfully via
 * FocusReleaseRail — polling the SERVER command state) and offline
 * recovery-code generation (10-minute TTL shown; token displayed once).
 */
import * as React from "react";
import { useTranslations } from "next-intl";
import { useErrorText } from "@/lib/errors/useErrorText";
import { KeyRound, Lock, Shield, Timer } from "lucide-react";
import {
  capabilityLabelKey,
  capabilityMayClaimDeviceLock,
  isFocusCapability,
  FOCUS_RECOVERY_QR,
  FOCUS_RELEASE_COMMAND_TERMINALS,
} from "@aivo/focus-contract";
import * as api from "@/lib/api";
import type { FocusDeviceWire, FocusReleaseWire, FocusSessionWire, FocusRecoveryWire } from "@/lib/api/wire/focus";
import { Card } from "@/components/primitives/Card";
import { Button } from "@/components/primitives/Button";
import { formatTime } from "@/lib/time";
import { FocusReleaseRail } from "./FocusReleaseRail";
import { ConfirmDialog } from "@/components/states/ConfirmDialog";

const RELEASE_POLL_MS = 5_000;

function tierClaimKey(verifiedCapability: string | null): string {
  // The one gate for "Device locked" (invariant 1). Unverified/unknown tiers
  // fall to the guard-only reduced-protection claim — never upward.
  if (verifiedCapability && isFocusCapability(verifiedCapability)) {
    if (capabilityMayClaimDeviceLock(verifiedCapability)) return "claim.deviceLocked";
    if (verifiedCapability === "android_screen_pinning") return "claim.pinned";
    if (verifiedCapability === "ios_family_controls" || verifiedCapability === "ios_family_controls_guided_access")
      return "claim.shields";
  }
  return "claim.guardOnly";
}

export function FocusActiveSessionPanel({
  learnerId,
  learnerName,
  sessions,
  devices,
  onChanged,
}: {
  learnerId: string;
  learnerName: string;
  sessions: FocusSessionWire[];
  devices: FocusDeviceWire[];
  onChanged: () => void;
}) {
  const t = useTranslations("parent.focus.session");
  return (
    <>
      {sessions.length === 0 ? (
      <Card padding="lg">
        <h2 className="font-heading text-lg font-bold text-ink">{t("title")}</h2>
        <p className="mt-2 text-sm text-muted">{t("noneActive", { learner: learnerName })}</p>
      </Card>
      ) : (
      <Card padding="lg">
      <h2 className="font-heading text-lg font-bold text-ink">{t("title")}</h2>
      <div className="mt-3 flex flex-col gap-4">
        {sessions.map((session) => (
          <ActiveSessionRow
            key={session.id}
            learnerId={learnerId}
            learnerName={learnerName}
            session={session}
            device={devices.find((d) => d.id === session.deviceId) ?? null}
            onChanged={onChanged}
          />
        ))}
      </div>
      </Card>
      )}
      <BrowserSessionsCard key={learnerId} learnerId={learnerId} learnerName={learnerName} />
    </>
  );
}

const BROWSER_REFRESH_MS = 30_000;

const PRESENCE_TONE: Record<import("@/lib/api/wire/focus").BrowserFocusPresenceState, string> = {
  in_lesson: "bg-emerald-50 text-emerald-700",
  last_seen: "bg-surface text-muted-strong",
  left: "bg-amber-50 text-amber-800",
};

const BROWSER_HISTORY_TONE: Record<string, string> = {
  completed: "bg-emerald-50 text-emerald-700",
  released: "bg-sky-50 text-sky-700",
  exited: "bg-surface text-muted-strong",
  expired: "bg-surface text-muted-strong",
  superseded: "bg-surface text-muted-strong",
};

function BrowserSessionsCard({ learnerId, learnerName }: { learnerId: string; learnerName: string }) {
  const t = useTranslations("parent.focus.browser");
  const te = useTranslations("errors");
  const tr = useTranslations("parent.focus.release");
  const tHistory = useTranslations("parent.focus.history");
  const errorText = useErrorText();
  const [data, setData] = React.useState<{ active: import("@/lib/api/wire/focus").BrowserFocusSessionViewWire[]; history: import("@/lib/api/wire/focus").BrowserFocusSessionViewWire[] } | null>(null);
  const [error, setError] = React.useState<string | null>(null);
  const [confirm, setConfirm] = React.useState<import("@/lib/api/wire/focus").BrowserFocusSessionViewWire | null>(null);
  const [busy, setBusy] = React.useState(false);
  const [releaseError, setReleaseError] = React.useState<string | null>(null);
  const [releaseDone, setReleaseDone] = React.useState(false);
  const load = React.useCallback(async () => {
    const res = await api.listBrowserFocusSessions(learnerId);
    if (res.status === "success" && res.data) {
      setData(res.data);
      setError(null);
    } else setError(errorText(res.error, te("unavailable")));
  }, [learnerId, errorText, te]);
  React.useEffect(() => {
    void load();
    const tick = () => {
      if (document.visibilityState === "visible") void load();
    };
    const interval = setInterval(tick, BROWSER_REFRESH_MS);
    document.addEventListener("visibilitychange", tick);
    return () => {
      clearInterval(interval);
      document.removeEventListener("visibilitychange", tick);
    };
  }, [load]);
  const release = async () => {
    if (!confirm) return;
    setBusy(true);
    setReleaseError(null);
    setReleaseDone(false);
    const res = await api.releaseBrowserFocusSession(learnerId, confirm.id);
    setBusy(false);
    if (res.status === "success") {
      setConfirm(null);
      setReleaseDone(true);
      await load();
    } else if (res.error?.code === "ROLE_NOT_ALLOWED") setReleaseError(tr("roleNotAllowed"));
    else setReleaseError(errorText(res.error, tr("failed")));
  };
  const rows = data?.active ?? [];
  const historyRows = data?.history ?? [];
  return (
    <>
      <Card padding="lg">
        <h2 className="font-heading text-lg font-bold text-ink">{t("title")}</h2>
        <p className="mt-1 text-sm text-muted">{learnerName}</p>
        {error ? <p role="alert" data-testid="focus-browser-unavailable" data-reason="read_failed" className="mt-3 text-sm font-semibold text-error">{error}</p> : null}
        {!error && !data && <p role="status" className="mt-3 text-sm text-muted">{t("loading")}</p>}
        {!error && data && rows.length === 0 && <p className="mt-3 text-sm text-muted">{t("none")}</p>}
        <div className="mt-3 grid gap-3">
          {rows.map((row) => {
            const minutes = Math.max(0, Math.ceil((new Date(row.localDeadline).getTime() - Date.now()) / 60_000));
            const requestedAt = row.releaseRequestedAt ? Date.parse(row.releaseRequestedAt) : NaN;
            const presence = row.presence ?? null;
            const presenceMinutes = presence
              ? Math.max(1, Math.floor((Date.now() - new Date(presence.sinceAt).getTime()) / 60_000))
              : 1;
            return (
              <div key={row.id} data-testid="focus-browser-session-row" data-session-id={row.id} data-mode={row.lockMode} className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-default p-3">
                <div className="min-w-0 flex flex-col gap-1">
                  <span className="text-sm font-semibold text-ink">{t("row", { learner: learnerName, mode: t(`mode.${row.lockMode}`), minutes })}</span>
                  {Number.isFinite(requestedAt) && (
                    <span className="text-sm font-semibold text-ink">
                      {t("requested", { minutes: Math.max(0, Math.floor((Date.now() - requestedAt) / 60_000)) })}
                    </span>
                  )}
                  {presence ? (
                    <span
                      data-testid="focus-browser-session-presence"
                      data-presence={presence.state}
                      className={`inline-flex w-fit items-center rounded-pill px-2.5 py-0.5 text-xs font-extrabold ${PRESENCE_TONE[presence.state]}`}
                    >
                      {presence.state === "in_lesson"
                        ? t("presence.inLesson")
                        : presence.state === "last_seen"
                          ? t("presence.lastSeen", { minutes: presenceMinutes })
                          : t("presence.left", { minutes: presenceMinutes })}
                    </span>
                  ) : null}
                </div>
                <Button data-testid="focus-release-browser" variant="secondary" size="sm" className="min-h-[44px]" onClick={() => setConfirm(row)}>{t("unlock")}</Button>
              </div>
            );
          })}
        </div>
        {releaseError ? <p role="alert" className="mt-2 text-sm font-semibold text-error">{releaseError}</p> : null}
        {releaseDone ? <p role="status" data-testid="focus-release-done" className="mt-2 text-sm font-semibold text-success">{tr("done", { time: new Date().toLocaleTimeString() })}</p> : null}
        {historyRows.length > 0 ? (
          <div className="mt-4 border-t border-default pt-3">
            <h3 className="text-xs font-extrabold uppercase tracking-wide text-muted">{t("historyTitle")}</h3>
            <ul className="mt-2 grid gap-2">
              {historyRows.map((row) => {
                const outcome = row.outcome ?? "expired";
                const isAdultRelease = outcome === "released" && row.releaseReason === "adult_release";
                const toneKey = outcome === "released" && !isAdultRelease ? "exited" : outcome;
                const label =
                  outcome === "superseded"
                    ? tHistory("outcome.superseded")
                    : outcome === "completed"
                      ? tHistory("outcome.completed")
                      : outcome === "expired"
                        ? tHistory("outcome.expired")
                        : isAdultRelease
                          ? tHistory("outcome.released")
                          : t("historyOutcome.exited");
                return (
                  <li
                    key={row.id}
                    data-testid="focus-browser-history-row"
                    data-session-id={row.id}
                    data-outcome={outcome}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-default px-3 py-2"
                  >
                    <span className="text-xs font-semibold text-muted">
                      {t(`mode.${row.lockMode}`)} · {formatTime(row.startedAt)}
                    </span>
                    <span className={`rounded-pill px-2.5 py-0.5 text-xs font-extrabold ${BROWSER_HISTORY_TONE[toneKey] ?? BROWSER_HISTORY_TONE.expired}`}>
                      {label}
                    </span>
                  </li>
                );
              })}
            </ul>
          </div>
        ) : null}
      </Card>
      <ConfirmDialog
        open={confirm !== null}
        onClose={() => setConfirm(null)}
        onConfirm={() => void release()}
        title={tr("title", { learner: learnerName })}
        body={tr("body", { learner: learnerName })}
        confirmLabel={tr("confirm")}
        cancelLabel={tr("cancel")}
        loading={busy}
      />
    </>
  );
}

function ActiveSessionRow({
  learnerId,
  learnerName,
  session,
  device,
  onChanged,
}: {
  learnerId: string;
  learnerName: string;
  session: FocusSessionWire;
  device: FocusDeviceWire | null;
  onChanged: () => void;
}) {
  const t = useTranslations("parent.focus.session");
  const errorText = useErrorText();
  const tr = useTranslations("parent.focus.release");
  const tAll = useTranslations();
  const [now, setNow] = React.useState(() => Date.now());
  React.useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 30_000);
    return () => clearInterval(id);
  }, []);

  const [release, setRelease] = React.useState<FocusReleaseWire | null>(null);
  const [releaseError, setReleaseError] = React.useState<string | null>(null);
  const [releaseBusy, setReleaseBusy] = React.useState(false);
  const [confirmRelease, setConfirmRelease] = React.useState(false);
  const deviceName = device?.name.trim() || t("unknownDevice");
  const [recovery, setRecovery] = React.useState<FocusRecoveryWire | null>(null);
  const [recoveryBusy, setRecoveryBusy] = React.useState(false);
  const [recoveryError, setRecoveryError] = React.useState<string | null>(null);

  // Poll the server command state while a release is in flight — the rail
  // renders only what the server recorded (never a timer-driven "done").
  React.useEffect(() => {
    if (!release || (FOCUS_RELEASE_COMMAND_TERMINALS as readonly string[]).includes(release.state)) return;
    const id = setInterval(async () => {
      const res = await api.listFocusReleases(learnerId, session.deviceId);
      if (res.status === "success" && res.data) {
        const mine = res.data.find((r) => r.id === release.id);
        if (mine) {
          setRelease(mine);
          if ((FOCUS_RELEASE_COMMAND_TERMINALS as readonly string[]).includes(mine.state)) onChanged();
        }
      }
    }, RELEASE_POLL_MS);
    return () => clearInterval(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [release?.id, release?.state, learnerId, session.deviceId]);

  const requestRelease = async () => {
    if (!confirmRelease || releaseBusy) return;
    setReleaseBusy(true);
    setReleaseError(null);
    try {
      const res = await api.requestFocusRelease(learnerId, session.deviceId);
      if (res.status === "success" && res.data) setRelease(res.data);
      else setReleaseError(errorText(res.error, tr("requestFailed")));
    } catch {
      setReleaseError(tr("requestFailed"));
    } finally {
      setReleaseBusy(false);
      setConfirmRelease(false);
    }
  };

  const mintRecovery = async () => {
    setRecoveryBusy(true);
    setRecoveryError(null);
    const res = await api.issueFocusRecovery(learnerId, session.deviceId);
    setRecoveryBusy(false);
    if (res.status === "success" && res.data) setRecovery(res.data);
    else setRecoveryError(errorText(res.error, tr("recoveryFailed")));
  };

  const deadline = new Date(session.localDeadline).getTime();
  const minutesLeft = Math.max(0, Math.ceil((deadline - now) / 60_000));
  // A settled-but-unverified row (recoveryRequired) rides this panel because
  // its rails are exactly what the adult needs; its header says "needs an
  // adult", never a countdown for a session that already ended.
  const strandedRow = session.state === "settled" && session.recoveryRequired === true;
  // Audit F11: past the local deadline this snapshot has EXPIRED locally and
  // only the device can say what actually happened — the row must not keep
  // its lock headline or a dead countdown. Lazy expiry means the server
  // agrees on its next read; until then, the honest word is "scheduled to
  // end", not "locked for 0 more minutes".
  const pastDeadline = !strandedRow && session.state === "active" && deadline <= now;
  const claimKey = pastDeadline ? "claim.scheduledEnd" : tierClaimKey(session.verifiedCapability);
  const mayClaimLock = claimKey === "claim.deviceLocked";
  const degraded =
    session.verifiedCapability !== null &&
    session.requestedCapability !== session.verifiedCapability &&
    session.verifiedCapability === "in_app_focus_only";
  const tierLabel =
    session.verifiedCapability && isFocusCapability(session.verifiedCapability)
      ? tAll(capabilityLabelKey(session.verifiedCapability))
      : tAll(capabilityLabelKey("in_app_focus_only"));

  return (
    <div className="rounded-xl border border-default p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          {pastDeadline ? (
            <Timer className="size-4 text-amber-600" aria-hidden />
          ) : mayClaimLock ? (
            <Lock className="size-4 text-emerald-600" aria-hidden />
          ) : (
            <Shield className="size-4 text-sky-600" aria-hidden />
          )}
          <span className="text-sm font-extrabold text-ink">{t(claimKey)}</span>
          {!pastDeadline && (
            <span className="rounded-pill bg-surface px-2 py-0.5 text-xs font-extrabold text-muted-strong">{tierLabel}</span>
          )}
        </div>
        {strandedRow ? (
          <span role="status" className="inline-flex items-center gap-1.5 rounded-pill bg-amber-50 px-2.5 py-1 text-xs font-extrabold text-amber-800">
            <Timer className="size-3.5" aria-hidden /> {tAll("parent.focus.history.outcome.recovery")}
          </span>
        ) : pastDeadline ? (
          <span role="status" className="inline-flex items-center gap-1.5 rounded-pill bg-amber-50 px-2.5 py-1 text-xs font-extrabold text-amber-800">
            <Timer className="size-3.5" aria-hidden /> {t("pastDeadline")}
          </span>
        ) : (
          <span role="status" className="inline-flex items-center gap-1.5 rounded-pill bg-amber-50 px-2.5 py-1 text-xs font-extrabold text-amber-700">
            <Timer className="size-3.5" aria-hidden /> {t("timeLeft", { minutes: minutesLeft })}
          </span>
        )}
      </div>
      <p className="mt-1.5 text-xs text-muted">
        {t("meta", {
          device: deviceName,
          type: t(`type.${session.sessionType}`),
          started: formatTime(session.startedAt),
        })}
      </p>

      {degraded && (
        <p className="mt-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs font-bold text-[#92400E]">
          {t("degradedNote")}
        </p>
      )}

      {/* Remote release — authenticated identity is the primary mechanism. */}
      {!release ? (
        <div className="mt-3 flex flex-wrap items-center gap-2.5">
          <Button variant="secondary" size="sm" className="min-h-[44px]" onClick={() => setConfirmRelease(true)} disabled={releaseBusy}>
            {releaseBusy ? tr("requesting") : tr("requestCta")}
          </Button>
          <button
            type="button"
            onClick={() => void mintRecovery()}
            disabled={recoveryBusy}
            className="inline-flex min-h-[44px] items-center gap-1.5 rounded-md border border-default bg-card px-4 text-xs font-extrabold text-muted-strong hover:bg-surface disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-action"
          >
            <KeyRound className="size-4" aria-hidden /> {recoveryBusy ? tr("recoveryMinting") : tr("recoveryCta")}
          </button>
        </div>
      ) : (
        <div className="mt-3">
          <FocusReleaseRail state={release.state} onRetry={() => setConfirmRelease(true)} />
        </div>
      )}
      <ConfirmDialog
        open={confirmRelease}
        onClose={() => { if (!releaseBusy) setConfirmRelease(false); }}
        onConfirm={() => void requestRelease()}
        title={tr("title", { learner: learnerName })}
        body={tr("deviceBody", { learner: learnerName, device: deviceName })}
        confirmLabel={tr("requestCta")}
        cancelLabel={tr("cancel")}
        loading={releaseBusy}
        tone="primary"
      />
      {releaseError && (
        <p role="alert" className="mt-2 text-sm font-semibold text-error">
          {releaseError}
        </p>
      )}

      {/* Offline recovery: signed single-use code, 10-min TTL, shown once. */}
      {recovery && (
        <div className="mt-3 rounded-xl border border-default bg-surface p-4">
          <p className="text-sm font-bold text-ink">{tr("recoveryTitle")}</p>
          <p className="mt-1 text-xs text-muted">
            {tr("recoveryBody", { minutes: FOCUS_RECOVERY_QR.ttlMinutes, expires: formatTime(recovery.expiresAt) })}
          </p>
          <code className="mt-2 block max-h-28 overflow-auto break-all rounded-lg border border-default bg-card p-3 font-mono text-xs text-muted-strong">
            {recovery.token}
          </code>
          <p className="mt-2 text-xs text-muted-faint">{tr("recoveryOnce")}</p>
        </div>
      )}
      {recoveryError && (
        <p role="alert" className="mt-2 text-sm font-semibold text-error">
          {recoveryError}
        </p>
      )}
    </div>
  );
}
