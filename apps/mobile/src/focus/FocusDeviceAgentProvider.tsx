/**
 * FocusDeviceAgentProvider — the ROOT device agent (Phase 7). Mounted in
 * App.tsx ABOVE the role shells (inside AppProvider/ErrorBoundary, before
 * login) so it survives sign-in, learner PIN entry, role switches, logout,
 * token refresh, session expiry, foreground/background cycles, deep links,
 * push taps and relaunches. It owns:
 *
 *  - device identity + enrollment credentials (the SAME SecureStore keys
 *    the Pad uses — aivo.device.id / aivo.device.enrollToken); the Aivo
 *    Pad zero-touch autoEnroll path is preserved, and BYOD devices mint
 *    identity through pairDevice(code) → POST /api/devices/focus/pair;
 *  - entitlement + policy sync (POST /api/devices/focus/sync — sync IS the
 *    heartbeat) on mount, on every foreground and after session ops, with
 *    checksum-verified last-known-good policy persistence;
 *  - the ONE FocusSessionMachine (Phase 8) with durable session recovery
 *    across process death — recovery re-engages BEFORE pending route
 *    intents are honored;
 *  - command polling + ack (focus_release / focus_policy_refresh /
 *    focus_reverify / focus_quarantine) through the sync cursor;
 *  - the Lesson Focus Guard (Phase 13) via AppContext's route interceptor —
 *    blocked attempts surface as typed events through context (this
 *    provider renders NOTHING; role shells subscribe via hooks).
 *
 * Degraded-network resilience: every effect is wrapped so a failure before
 * login (or anywhere else) can never crash the shell — an unenrolled or
 * offline device simply stays idle with cached state governing.
 */
import * as React from "react";
import { AppState, Platform } from "react-native";
import { OfflineOutbox } from "@/lib/offline/offlineOutbox";
import { apiUrl } from "@/lib/api/wire/base";
import { secureKeyValueStore } from "@mobile/lib/secureStorage";
import { useLaunch } from "../launch/launchContext";
import { useApp } from "@mobile/AppContext";
import {
  loadDeviceCredentials,
  loadOrCreateInstallationId,
  saveDeviceCredentials,
  type DeviceCredentials,
} from "@mobile/lessonLock/deviceEnrollment";
import { autoEnroll } from "@mobile/lessonLock/enrollment";
import {
  addLockStateListener,
  engageFocus,
  getCapabilitySnapshot,
  getLockState,
  isLessonLockNativeAvailable,
  reconcileNativeSession,
  releaseFocus,
  verifyManagedProvisioning,
} from "../../modules/lesson-lock";
import {
  getAuthorizationStatus as iosGetAuthorizationStatus,
  getCapability as iosGetCapability,
  getShieldState as iosGetShieldState,
  isNativeAvailable as iosNativeAvailable,
  startShieldedInterval as iosStartShieldedInterval,
  stopShieldedInterval as iosStopShieldedInterval,
} from "../../modules/aivo-focus";
import {
  type EffectiveFocusPolicy,
  type FocusCapabilityReport,
  type FocusEntitlementResolution,
  type FocusPolicyConfig,
  type ProtectedSessionType,
} from "./contract.ts";
import {
  createFocusDeviceApi,
  focusReleaseAckPath,
  focusReleaseVerifyPath,
  focusStartOpId,
  focusTerminalOpId,
  FOCUS_ROUTES,
} from "./api.ts";
import {
  createFocusCursorStore,
  createFocusEntitlementStore,
  createFocusPolicyStore,
  createFocusSessionStore,
  evaluatePolicyFreshness,
  FOCUS_DLQ_KEY,
  FOCUS_OUTBOX_KEY,
  type StoredFocusPolicy,
} from "./stores.ts";
import {
  FocusSessionMachine,
  type FocusBeginRefusal,
  type FocusBeginResult,
  type FocusMachineSnapshot,
  type FocusSettlementOutcome,
} from "./focusSessionMachine.ts";
import {
  applyFocusSyncResponse,
  buildFocusSyncRequest,
  entitlementGrantsNow,
  nextActiveSyncDelayMs,
  type FocusAgentEvent,
} from "./agentCore.ts";
import { buildCapabilityReport } from "./capabilityReport.ts";
import { evaluateFocusNavAttempt, type FocusNavAttempt } from "./focusGuard.ts";
import { boundFetch } from "../lib/boundFetch";

/* ------------------------------------------------------------------ */
/* Context shapes                                                      */
/* ------------------------------------------------------------------ */

export interface FocusBlockedEvent {
  attempt: FocusNavAttempt;
  reason: "protected_session" | "recovery_pending";
  at: number;
}

export type { FocusPairOutcome, FocusPairResultView } from "./deviceSetupModel.ts";
import type { FocusPairResultView } from "./deviceSetupModel.ts";

export interface FocusAgentContextValue {
  launchGuard: "pending" | "ready" | "failed";
  /** Device credentials present (Pad-enrolled or BYOD-paired). */
  enrolled: boolean;
  deviceId: string | null;
  /** Latest honest capability self-report (null before first build). */
  capabilityReport: FocusCapabilityReport | null;
  /**
   * Redeem a pairing code → device identity (BYOD). The learner first name
   * (never more) rides along for the setup flow's "is this the right
   * learner?" confirmation (audit F02).
   */
  pairDevice(code: string): Promise<FocusPairResultView>;
  /** Manual sync (also runs on mount/foreground/after session ops). */
  sync(): Promise<void>;
  /**
   * Emergency assistance — ALWAYS runs, no adult auth, audited. Resolves
   * with what the platform actually reported: `verified:false` means the
   * device could NOT confirm the release and the session is now in
   * recovery_required with the adult channel open. Never claims success.
   */
  emergencyRelease(): Promise<FocusSettlementOutcome>;
  /** Adult release after the calling surface verified the adult locally. */
  adultReleaseLocal(): Promise<void>;
  /**
   * Re-run the OPEN settlement (the recovery screen's "try again"). Resumes
   * the SAME clientOperationId, so a release that finally verifies settles
   * the original operation as verified rather than opening a new one.
   */
  retryRelease(): Promise<FocusSettlementOutcome>;
  /**
   * ONLINE adult recovery (audit F13): verify a signed single-use QR token
   * WITH THE SERVER — the HMAC check lives server-side, so this rail needs
   * connectivity and must never be labeled an offline unlock. Only on
   * VERIFIED does it release the active session. Returns whether the token
   * verified — a false is a generic denial (never says why). The genuinely
   * offline rail is adultReleaseLocal after a local adult sign-in.
   */
  redeemRecoveryToken(token: string): Promise<boolean>;
  /** Latest guard-blocked navigation attempt (surfaces render the card). */
  lastBlocked: FocusBlockedEvent | null;
  /** Legacy lesson-lock override released the platform natively. */
  notifyExternalRelease(): void;
}

export interface FocusSessionContextValue {
  snapshot: FocusMachineSnapshot;
  begin(input: {
    learnerId: string;
    sessionType: ProtectedSessionType;
    sessionRef: string;
    allowReducedProtection?: boolean;
    /** "external" = the legacy v1 lock stack owns the OS lock (audit F08). */
    nativeOwner?: "machine" | "external";
  }): Promise<FocusBeginResult>;
  complete(): Promise<void>;
  endEarly(): Promise<void>;
  startBreak(): Promise<boolean>;
  endBreak(): Promise<void>;
}

export interface FocusPolicyContextValue {
  config: FocusPolicyConfig;
  version: number;
  checksum: string;
  fresh: boolean;
}

const IDLE_SNAPSHOT: FocusMachineSnapshot = {
  state: "idle",
  session: null,
  refusal: null,
  degradedCause: null,
  breaksUsed: 0,
  breakEndsAt: null,
  guardActive: false,
  reconciliationDelayed: false,
  nativeReleaseEvidence: null,
  settling: false,
  recoveryRequired: false,
  // Emergency assistance is mounted even at idle: it is never conditional on
  // a session existing, a flag being on, or a network being reachable.
  emergencyAvailable: true,
  emergencySettles: false,
  orphanNativeEvidence: null,
};

const noopAsync = async () => {};

const DEFAULT_AGENT: FocusAgentContextValue = {
  launchGuard: "pending",
  enrolled: false,
  deviceId: null,
  capabilityReport: null,
  pairDevice: async () => ({ outcome: "network", learnerFirstName: null }),
  sync: noopAsync,
  emergencyRelease: async () => ({
    settled: false,
    verified: true,
    evidence: "released" as const,
    attempts: 0,
    state: "idle" as const,
  }),
  adultReleaseLocal: noopAsync,
  retryRelease: async () => ({
    settled: false,
    verified: true,
    evidence: "released" as const,
    attempts: 0,
    state: "idle" as const,
  }),
  redeemRecoveryToken: async () => false,
  lastBlocked: null,
  notifyExternalRelease: () => {},
};

const DEFAULT_SESSION: FocusSessionContextValue = {
  snapshot: IDLE_SNAPSHOT,
  begin: async () => ({ ok: false, refusal: "no_device_identity" as FocusBeginRefusal }),
  complete: noopAsync,
  endEarly: noopAsync,
  startBreak: async () => false,
  endBreak: noopAsync,
};

const AgentContext = React.createContext<FocusAgentContextValue>(DEFAULT_AGENT);
const SessionContext = React.createContext<FocusSessionContextValue>(DEFAULT_SESSION);
const EntitlementContext = React.createContext<FocusEntitlementResolution | null>(null);
const PolicyContext = React.createContext<FocusPolicyContextValue | null>(null);

export function useFocusAgent(): FocusAgentContextValue {
  return React.useContext(AgentContext);
}
export function useFocusSession(): FocusSessionContextValue {
  return React.useContext(SessionContext);
}
export function useFocusEntitlement(): FocusEntitlementResolution | null {
  return React.useContext(EntitlementContext);
}
export function useFocusPolicy(): FocusPolicyContextValue | null {
  return React.useContext(PolicyContext);
}
/** Optional bridge for the legacy lesson-lock delegate (override release). */
export function useFocusExternalReleaseNotifier(): () => void {
  return React.useContext(AgentContext).notifyExternalRelease;
}

/* ------------------------------------------------------------------ */
/* Provider                                                            */
/* ------------------------------------------------------------------ */

function makeUuid(): string {
  const c = (globalThis as { crypto?: { randomUUID?: () => string } }).crypto;
  if (c?.randomUUID) {
    try {
      return c.randomUUID();
    } catch {
      /* fall through */
    }
  }
  return "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, (ch) => {
    const r = (Math.random() * 16) | 0;
    const v = ch === "x" ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

function appIdentity(): { appVersion: string; appBuild: string } {
  try {
    // Guarded dynamic require (push.ts convention): never crashes when the
    // native module is absent (web preview / bare node).
    // eslint-disable-next-line @typescript-eslint/no-var-requires
    const app = require("expo-application") as {
      nativeApplicationVersion?: string | null;
      nativeBuildVersion?: string | null;
    };
    return {
      appVersion: app.nativeApplicationVersion ?? "unknown",
      appBuild: app.nativeBuildVersion ?? "unknown",
    };
  } catch {
    return { appVersion: "unknown", appBuild: "unknown" };
  }
}

export function FocusDeviceAgentProvider({ children }: { children: React.ReactNode }) {
  const { registerRouteInterceptor, replayParkedRoutedIntent, currentUser } = useApp();
  // Ref-read inside the boot effect: the callback's identity follows the
  // session (navigate → topLevel → authRole), and the boot must run once.
  const replayParkedRoutedIntentRef = React.useRef(replayParkedRoutedIntent);
  replayParkedRoutedIntentRef.current = replayParkedRoutedIntent;

  const { attempt, opened } = useLaunch();
  const [launchGuard, setLaunchGuard] = React.useState<FocusAgentContextValue["launchGuard"]>("pending");
  const [creds, setCreds] = React.useState<DeviceCredentials | null>(null);
  const [snapshot, setSnapshot] = React.useState<FocusMachineSnapshot>(IDLE_SNAPSHOT);
  const [storedPolicy, setStoredPolicy] = React.useState<StoredFocusPolicy | null>(null);
  const [entitlement, setEntitlement] = React.useState<FocusEntitlementResolution | null>(null);
  const [capabilityReport, setCapabilityReport] = React.useState<FocusCapabilityReport | null>(null);
  const [lastBlocked, setLastBlocked] = React.useState<FocusBlockedEvent | null>(null);

  const credsRef = React.useRef<DeviceCredentials | null>(null);
  credsRef.current = creds;
  const policyRef = React.useRef<StoredFocusPolicy | null>(null);
  policyRef.current = storedPolicy;
  const entitlementRef = React.useRef<FocusEntitlementResolution | null>(null);
  entitlementRef.current = entitlement;
  const snapshotRef = React.useRef<FocusMachineSnapshot>(IDLE_SNAPSHOT);
  snapshotRef.current = snapshot;
  const tenantRef = React.useRef<string>("");
  tenantRef.current = currentUser?.tenantId ?? tenantRef.current ?? "";
  const recoveryPendingRef = React.useRef(true);
  const aivoosVersionRef = React.useRef<string | null>(null);

  const outbox = React.useMemo(
    () => new OfflineOutbox(secureKeyValueStore, FOCUS_OUTBOX_KEY, FOCUS_DLQ_KEY),
    [],
  );
  const policyStore = React.useMemo(() => createFocusPolicyStore(secureKeyValueStore), []);
  const sessionStore = React.useMemo(() => createFocusSessionStore(secureKeyValueStore), []);
  const cursorStore = React.useMemo(() => createFocusCursorStore(secureKeyValueStore), []);
  const entitlementStore = React.useMemo(() => createFocusEntitlementStore(secureKeyValueStore), []);

  const api = React.useMemo(
    () =>
      createFocusDeviceApi({
        fetchFn: boundFetch,
        apiBase: apiUrl(""),
        credentials: () => credsRef.current,
      }),
    [],
  );

  const machine = React.useMemo(() => {
    const platform: "android" | "ios" | "none" =
      Platform.OS === "android" ? "android" : Platform.OS === "ios" ? "ios" : "none";
    return new FocusSessionMachine({
      clock: { now: () => Date.now() },
      uuid: makeUuid,
      platform,
      policy: () => {
        const stored = policyRef.current;
        if (!stored) return null;
        return {
          config: stored.envelope.config,
          version: stored.envelope.version,
          checksum: stored.envelope.checksum,
          fresh: evaluatePolicyFreshness(stored, Date.now()).fresh,
        };
      },
      entitlement: () => entitlementRef.current,
      identity: () => {
        const c = credsRef.current;
        return c ? { tenantId: tenantRef.current, deviceId: c.deviceId } : null;
      },
      // The adapters are wired per platform. When the platform matches but
      // the native module is absent, the adapter still answers HONESTLY
      // (E_MODULE_ABSENT / unavailable) rather than being null — a null
      // adapter for a native capability is read by the settlement primitive
      // as "nobody can say", which is also safe, but the honest module
      // answers are strictly more informative.
      nativeAndroid:
        platform === "android"
          ? {
              async engage(requested, session) {
                // The binding travels to the native layer (audit F09): the
                // operation + deadline are persisted there, so expiry
                // cleanup no longer depends on this JS runtime being alive.
                const result = await engageFocus(requested, session);
                if (result.aivoosVersion) aivoosVersionRef.current = result.aivoosVersion;
                return {
                  verified: result.verified,
                  capability: result.capability,
                  lockTaskModeState: result.lockTaskModeState,
                  isDeviceOwner: result.isDeviceOwner,
                  errorCode: result.errorCode,
                  recoverable: result.recoverable,
                };
              },
              async release() {
                try {
                  const result = await releaseFocus();
                  return {
                    released: result.released,
                    verified: result.verified,
                    // The module's own post-stop OS read and its typed error
                    // code travel WITH the result: the settlement primitive
                    // needs both to tell "still pinned" from "could not ask".
                    lockTaskModeState: result.lockTaskModeState,
                    errorCode: result.errorCode,
                  };
                } catch (err) {
                  // A typed native throw is NOT a release. Surface it as an
                  // unknown-state result and let the primitive re-query.
                  const code = (err as { code?: unknown } | null)?.code;
                  return {
                    released: false,
                    verified: false,
                    lockTaskModeState: null,
                    errorCode: typeof code === "string" ? code : "E_LESSON_LOCK_STOP",
                  };
                }
              },
              getLockState: () => getLockState(),
            }
          : null,
      nativeIos:
        platform === "ios"
          ? {
              getAuthorizationStatus: () => iosGetAuthorizationStatus(),
              startShieldedInterval: (o) => iosStartShieldedInterval(o),
              stopShieldedInterval: () => iosStopShieldedInterval(),
              getShieldState: () => iosGetShieldState(),
            }
          : null,
      api: {
        async start(req) {
          const res = await api.startSession(req);
          return res.ok ? { ok: true, data: res.data } : { ok: false, transient: res.transient };
        },
        async terminal(req) {
          const res = await api.terminalSession(req);
          return res.ok ? { ok: true, data: res.data } : { ok: false, transient: res.transient };
        },
      },
      queue: {
        async enqueueStart(req) {
          await outbox.enqueue({
            id: focusStartOpId(req.clientOperationId),
            kind: "focus.start",
            endpoint: FOCUS_ROUTES.sessionStart,
            method: "POST",
            // The queued body is what the outbox flush posts VERBATIM, so it
            // must carry the deviceId the route schema requires (the live
            // api path injects it in devicePost).
            body: { ...req, deviceId: credsRef.current?.deviceId ?? "" },
          });
        },
        async enqueueTerminal(req) {
          // UPSERT, not enqueue: the outbox de-dupes by id and would keep the
          // FIRST body forever. A terminal legitimately upgrades — a release
          // that finally verifies re-submits the SAME operation with
          // releaseVerified true — and the queued body must be the newest
          // verdict, or an offline upgrade would flush the stale false.
          // (Starts keep pure de-dupe: a start never changes.)
          await outbox.remove(focusTerminalOpId(req.clientOperationId));
          await outbox.enqueue({
            id: focusTerminalOpId(req.clientOperationId),
            kind: "focus.terminal",
            endpoint: FOCUS_ROUTES.sessionTerminal,
            method: "POST",
            body: { ...req, deviceId: credsRef.current?.deviceId ?? "" },
          });
        },
      },
      storage: sessionStore,
      // Real backoff between bounded release retries on device; the node
      // tests inject their own (or none) so they stay deterministic.
      sleep: (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms)),
      onChange: (snap) => {
        snapshotRef.current = snap;
        setSnapshot(snap);
      },
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [api, outbox, sessionStore]);

  /* -------------------------- capability report ------------------- */

  const buildReport = React.useCallback(async (): Promise<FocusCapabilityReport> => {
    const { appVersion, appBuild } = appIdentity();
    const os: "android" | "ios" | "other" =
      Platform.OS === "android" ? "android" : Platform.OS === "ios" ? "ios" : "other";
    if (os === "android") {
      const lockState = getLockState();
      const provisioning = verifyManagedProvisioning();
      // Durable native snapshot (audit F09): AivoOS version + security
      // patch are read BEFORE any engage and after every cold start, and
      // the focus-test evidence is the persisted result of the last REAL
      // self-test — already invalidated natively when the build, patch, or
      // management state changed. A stale native binary returns null here
      // and the report honestly says "unknown", never "passed".
      const nativeSnapshot = getCapabilitySnapshot();
      const aivoosVersion = nativeSnapshot?.aivoosVersion ?? aivoosVersionRef.current;
      if (aivoosVersion) aivoosVersionRef.current = aivoosVersion;
      return buildCapabilityReport({
        os,
        appVersion,
        appBuild,
        osVersion: String(Platform.Version ?? "unknown"),
        android: {
          moduleAvailable: lockState.capability !== "unavailable",
          isDeviceOwner: lockState.isDeviceOwner,
          lockTaskModeState: lockState.lockTaskModeState,
          lockTaskPermitted: provisioning.lockTaskPermitted,
          aivoosVersion,
          padProvisioned: aivoosVersion !== null,
          securityPatch: nativeSnapshot?.securityPatch ?? null,
        },
        ios: null,
        lastFocusTestAt: nativeSnapshot?.focusTestEvidence?.testedAtMs ?? null,
        lastFocusTestPassed: nativeSnapshot?.focusTestEvidence?.passed ?? null,
      });
    }
    if (os === "ios") {
      const capability = await iosGetCapability().catch(() => null);
      return buildCapabilityReport({
        os,
        appVersion,
        appBuild,
        osVersion: String(Platform.Version ?? "unknown"),
        android: null,
        ios: capability
          ? {
              moduleAvailable: iosNativeAvailable(),
              capability: capability.capability,
              status: capability.status,
              authorization: capability.authorization,
              guidedAccess: capability.guidedAccess,
              selection: capability.selection,
            }
          : {
              moduleAvailable: false,
              capability: "unavailable",
              status: "unsupported",
              authorization: "notDetermined",
              guidedAccess: "not_configured",
              selection: null,
            },
        lastFocusTestAt: capability?.lastShieldTestAt ?? null,
        lastFocusTestPassed: capability?.lastShieldTestPassed ?? null,
      });
    }
    return buildCapabilityReport({
      os: "other",
      appVersion,
      appBuild,
      osVersion: "unknown",
      android: null,
      ios: null,
      lastFocusTestAt: null,
      lastFocusTestPassed: null,
    });
  }, []);

  /* -------------------------------- sync -------------------------- */

  const refreshRequestedRef = React.useRef(false);
  /** SERIALIZED: one sync at a time — the cadence timer, foreground events
   *  and post-op syncs collapse onto the in-flight run instead of stacking. */
  const syncInFlightRef = React.useRef(false);
  /** Consecutive failed syncs — drives the cadence backoff (F05). */
  const syncFailuresRef = React.useRef(0);

  const sync = React.useCallback(async (): Promise<void> => {
    const c = credsRef.current;
    if (!c) return; // unenrolled/unpaired: honestly nothing to sync
    if (syncInFlightRef.current) return;
    syncInFlightRef.current = true;
    try {
      // Drain queued session + release-rail ops first so the server's
      // session echo and command states are fresh.
      await outbox
        .flush({ fetchFn: boundFetch, apiBase: apiUrl(""), authHeader: `Bearer ${c.enrollToken}` })
        .catch(() => {});
      const report = await buildReport();
      setCapabilityReport(report);
      const req = buildFocusSyncRequest({
        capabilityReport: report,
        activeClientOperationId: snapshotRef.current.session?.clientOperationId ?? null,
        commandCursor: await cursorStore.get(),
        appliedPolicyVersion: policyRef.current?.envelope.version ?? null,
        appliedPolicyChecksum: policyRef.current?.envelope.checksum ?? null,
      });
      const res = await api.sync(req);
      if (!res.ok) {
        syncFailuresRef.current += 1;
        return; // offline / server unhappy → cached state governs
      }
      syncFailuresRef.current = 0;
      await applyFocusSyncResponse(res.data, {
        policyStore,
        entitlementStore,
        cursorStore,
        machine: {
          activeClientOperationId: () => snapshotRef.current.session?.clientOperationId ?? null,
          activeServerSessionId: () => snapshotRef.current.session?.serverSessionId ?? null,
          adoptServerView: (view) => machine.adoptServerView(view),
          adultRelease: () => machine.adultRelease("remote"),
          entitlementEnded: () => machine.entitlementEnded(),
          quarantine: () => machine.quarantine(),
          isSessionActive: () => snapshotRef.current.session !== null,
          retrySettlement: async () => {
            await machine.retrySettlement();
          },
        },
        release: {
          // The command rail (F05): live call first; failures queue DURABLY
          // with stable per-command ids so a restart or offline window
          // resumes the rail instead of losing it. Both endpoints are
          // idempotent, so replays converge.
          ack: async (releaseId) => {
            const res = await api.ackRelease(releaseId);
            if (res.ok) return { ok: true };
            if (res.transient) {
              await outbox.enqueue({
                id: `focus-release-ack:${releaseId}`,
                kind: "focus.release.ack",
                endpoint: focusReleaseAckPath(releaseId),
                method: "POST",
                body: { deviceId: credsRef.current?.deviceId ?? "" },
              });
            }
            return { ok: false };
          },
          verify: async (releaseId, evidence) => {
            const res = await api.verifyRelease(releaseId, evidence);
            if (res.ok) return { ok: true };
            // Queue the NEWEST evidence (upsert, like terminals): also on a
            // 409 ordering miss — the queued ack flushes first (FIFO) and
            // the queued verify then lands.
            if (res.transient || res.status === 409) {
              await outbox.remove(`focus-release-verify:${releaseId}`);
              await outbox.enqueue({
                id: `focus-release-verify:${releaseId}`,
                kind: "focus.release.verify",
                endpoint: focusReleaseVerifyPath(releaseId),
                method: "POST",
                body: {
                  deviceId: credsRef.current?.deviceId ?? "",
                  releaseVerified: evidence.releaseVerified,
                  releaseEvidence: evidence.releaseEvidence,
                  ...(evidence.detail ? { detail: evidence.detail } : {}),
                },
              });
            }
            return { ok: false };
          },
        },
        now: () => Date.now(),
        onEvent: (event: FocusAgentEvent) => {
          if (event.kind === "policy_refresh_requested") refreshRequestedRef.current = true;
        },
      });
      const stored = await policyStore.load();
      policyRef.current = stored;
      setStoredPolicy(stored);
      const storedEnt = await entitlementStore.load();
      entitlementRef.current = storedEnt?.resolution ?? null;
      setEntitlement(storedEnt?.resolution ?? null);
      if (refreshRequestedRef.current) {
        refreshRequestedRef.current = false;
        // One follow-up refresh (never a loop): the command asked for it.
        syncInFlightRef.current = false;
        await sync();
      }
    } catch {
      syncFailuresRef.current += 1;
      /* degraded-network resilience: sync failures never crash the shell */
    } finally {
      syncInFlightRef.current = false;
    }
  }, [api, buildReport, cursorStore, entitlementStore, machine, outbox, policyStore]);

  /* ------------------------------- boot ---------------------------- */

  React.useEffect(() => {
    if (!recoveryPendingRef.current) return;
    let cancelled = false;
    setLaunchGuard("pending");
    (async () => {
      try {
        const loaded = await loadDeviceCredentials();
        if (cancelled) return;
        credsRef.current = loaded;
        setCreds(loaded);
        const stored = await policyStore.load();
        if (cancelled) return;
        policyRef.current = stored;
        setStoredPolicy(stored);
        const storedEnt = await entitlementStore.load();
        if (cancelled) return;
        entitlementRef.current = storedEnt?.resolution ?? null;
        setEntitlement(storedEnt?.resolution ?? null);
        // Native-first reconcile (audit F08/F09): settle the persisted
        // NATIVE session record before the JS machine recovers — an
        // expired deadline releases the lock and restores the session's
        // policy from native truth alone, so the machine's own recovery
        // (and its orphan probe) then reads honest state even when JS
        // storage is empty.
        // Decision D8: the Play build has no Lesson Lock module, so there is no native session to settle.
        if (Platform.OS === "android" && isLessonLockNativeAvailable()) {
          await reconcileNativeSession().catch(() => null);
        }
        // Recovery re-engages BEFORE any pending route intent is honored —
        // the guard blocks routed intents while recoveryPending is true, and
        // the intent it parked is re-issued below once recovery has settled.
        await machine.recover();
        if (cancelled) return;
        recoveryPendingRef.current = false;
        setLaunchGuard("ready");
        replayParkedRoutedIntentRef.current();
      } catch {
        if (!cancelled) setLaunchGuard("failed");
      }
    })();
    return () => { cancelled = true; };
  }, [attempt, entitlementStore, machine, policyStore]);

  // Enrollment redemption and server sync are background work. Local native
  // lock reconciliation above still precedes routed intents and first paint.
  React.useEffect(() => {
    if (!opened || launchGuard !== "ready") return;
    let alive = true;
    void (async () => {
      // Provisioning extras come only from the Lesson Lock module, which the Play build lacks (decision D8).
      const canAutoEnroll = Platform.OS !== "android" || isLessonLockNativeAvailable();
      if (!credsRef.current && canAutoEnroll && await autoEnroll() === "enrolled") {
        const loaded = await loadDeviceCredentials();
        if (!alive) return;
        credsRef.current = loaded;
        setCreds(loaded);
      }
      if (alive) await sync();
    })().catch(() => {});
    return () => { alive = false; };
  }, [opened, launchGuard, sync]);

  /* --------------------------- watchdogs --------------------------- */

  // Foreground: re-engage, enforce deadlines, sync (sync IS the heartbeat).
  React.useEffect(() => {
    const sub = AppState.addEventListener("change", (state) => {
      if (state !== "active") return;
      void machine.reEngage().catch(() => {});
      void machine.checkDeadline().catch(() => {});
      void sync();
    });
    return () => sub.remove();
  }, [machine, sync]);

  // An unverified release is WORK, not a resting state: every foreground and
  // every tick re-runs the open settlement until the platform confirms, so a
  // device that comes back reachable settles itself without an adult having
  // to notice. The retry is idempotent on the SAME clientOperationId.
  const releaseUnsettled = snapshot.state === "recovery_required";
  React.useEffect(() => {
    if (!releaseUnsettled) return;
    void machine.retrySettlement().catch(() => {});
    const timer = setInterval(() => {
      void machine.retrySettlement().catch(() => {});
    }, 30_000);
    return () => clearInterval(timer);
  }, [releaseUnsettled, machine]);

  // Lazy-expiry ticker while a session is live (and post-op sync).
  const sessionLive = snapshot.session !== null;
  React.useEffect(() => {
    if (!sessionLive) return;
    const timer = setInterval(() => {
      void machine.checkDeadline().catch(() => {});
    }, 15_000);
    return () => clearInterval(timer);
  }, [sessionLive, machine]);

  // F05: while a session is LIVE and the app is FOREGROUND, sync IS the
  // release-delivery channel — an uninterrupted lesson must still receive a
  // parent's release command. Polls on the 15s target with backoff+jitter
  // (nextActiveSyncDelayMs); sync() itself is serialized, so this timer,
  // foreground events and post-op syncs never stack. Background delivery is
  // not promised beyond platform limits — the foreground/boot syncs cover
  // the return path.
  React.useEffect(() => {
    if (!sessionLive) return;
    let cancelled = false;
    let timer: ReturnType<typeof setTimeout> | null = null;
    const loop = () => {
      timer = setTimeout(async () => {
        if (cancelled) return;
        if (AppState.currentState === "active") await sync().catch(() => {});
        if (!cancelled) loop();
      }, nextActiveSyncDelayMs(syncFailuresRef.current));
    };
    loop();
    return () => {
      cancelled = true;
      if (timer) clearTimeout(timer);
    };
  }, [sessionLive, sync]);

  // Sync on BOTH session edges: a start registers/reconciles immediately
  // (release commands bind to the server session id), and a settlement
  // pushes its terminal + evidence without waiting for the next tick.
  const wasLiveRef = React.useRef(false);
  React.useEffect(() => {
    if (wasLiveRef.current !== sessionLive) void sync();
    wasLiveRef.current = sessionLive;
  }, [sessionLive, sync]);

  // Android lock-state transitions: confirm pending pinning, detect exits.
  React.useEffect(() => {
    if (Platform.OS !== "android") return;
    const sub = addLockStateListener((event) => {
      const state = snapshotRef.current.state;
      if (state === "awaiting_platform_confirmation") {
        void machine.confirmPlatform().catch(() => {});
        return;
      }
      if (
        event.lockTaskModeState === "LOCK_TASK_MODE_NONE" &&
        snapshotRef.current.guardActive &&
        snapshotRef.current.session !== null
      ) {
        void machine.handlePlatformDrop("pinning_exited").catch(() => {});
      }
    });
    return () => sub.remove();
  }, [machine]);

  /* ----------------------------- guard ----------------------------- */

  React.useEffect(
    () =>
      registerRouteInterceptor((attempt) => {
        const snap = snapshotRef.current;
        const decision = evaluateFocusNavAttempt(attempt, {
          sessionState: snap.state,
          sessionType: snap.session?.sessionType ?? null,
          recoveryPending: recoveryPendingRef.current,
        });
        if (!decision.allow) {
          setLastBlocked({ attempt, reason: decision.reason, at: Date.now() });
          return false;
        }
        return true;
      }),
    [registerRouteInterceptor],
  );

  /* --------------------------- public API -------------------------- */

  const pairDevice = React.useCallback(
    async (code: string): Promise<FocusPairResultView> => {
      try {
        // Only real device surfaces can pair (the contract's PAIRABLE
        // vocabulary); web preview honestly cannot hold an identity.
        const platform =
          Platform.OS === "android" ? ("android" as const) : Platform.OS === "ios" ? ("ios" as const) : null;
        if (!platform) return { outcome: "invalid", learnerFirstName: null };
        const installationId = await loadOrCreateInstallationId();
        // No secure storage → no identity to hold.
        if (!installationId) return { outcome: "invalid", learnerFirstName: null };
        const report = await buildReport();
        const res = await api.pairDevice({ code, installationId, platform, capabilityReport: report });
        if (!res.ok) return { outcome: res.reason, learnerFirstName: null };
        // Fresh mint stores the new token; a re-attach round-trips the
        // existing credentials (the server preserved them) — saving is
        // idempotent either way.
        await saveDeviceCredentials(res.credentials);
        credsRef.current = res.credentials;
        setCreds(res.credentials);
        await sync();
        return { outcome: "paired", learnerFirstName: res.learnerFirstName };
      } catch {
        return { outcome: "network", learnerFirstName: null };
      }
    },
    [api, buildReport, sync],
  );

  const agentValue = React.useMemo<FocusAgentContextValue>(
    () => ({
      launchGuard,
      enrolled: creds !== null,
      deviceId: creds?.deviceId ?? null,
      capabilityReport,
      pairDevice,
      sync,
      emergencyRelease: () => machine.emergencyRelease(),
      adultReleaseLocal: async () => {
        await machine.adultRelease("local");
      },
      retryRelease: () => machine.retrySettlement(),
      redeemRecoveryToken: async (token: string) => {
        // ONLINE rail: the token is used once and never stored/logged;
        // verification is server-side (HMAC compare, TTL, attempt cooldown,
        // audit), so this cannot work without connectivity (audit F13).
        const creds = credsRef.current;
        const active = machine.snapshot().session;
        if (!creds || !active) return false;
        const res = await api.verifyRecovery(creds.deviceId, token, active.clientOperationId);
        if (!res.ok || !res.data?.verified) return false;
        await machine.adultRelease("local");
        return true;
      },
      lastBlocked,
      notifyExternalRelease: () => {
        void machine.adultRelease("local").catch(() => {});
      },
    }),
    [launchGuard, creds, capabilityReport, pairDevice, sync, machine, lastBlocked],
  );

  const sessionValue = React.useMemo<FocusSessionContextValue>(
    () => ({
      snapshot,
      begin: (input) => machine.begin(input),
      complete: () => machine.complete(),
      endEarly: () => machine.endEarly(),
      startBreak: () => machine.startBreak(),
      endBreak: () => machine.endBreak(),
    }),
    [snapshot, machine],
  );

  const policyValue = React.useMemo<FocusPolicyContextValue | null>(() => {
    if (!storedPolicy) return null;
    return {
      config: storedPolicy.envelope.config,
      version: storedPolicy.envelope.version,
      checksum: storedPolicy.envelope.checksum,
      fresh: evaluatePolicyFreshness(storedPolicy, Date.now()).fresh,
    };
  }, [storedPolicy]);

  const entitlementValue = React.useMemo<FocusEntitlementResolution | null>(() => {
    if (!entitlement) return null;
    // Local validUntil enforcement mirrors the machine's own check.
    return entitlementGrantsNow(entitlement, Date.now())
      ? entitlement
      : { ...entitlement, granted: false };
  }, [entitlement]);

  return (
    <AgentContext.Provider value={agentValue}>
      <SessionContext.Provider value={sessionValue}>
        <EntitlementContext.Provider value={entitlementValue}>
          <PolicyContext.Provider value={policyValue}>{children}</PolicyContext.Provider>
        </EntitlementContext.Provider>
      </SessionContext.Provider>
    </AgentContext.Provider>
  );
}

/** Referenced so the envelope type stays exported for consumers/tests. */
export type { EffectiveFocusPolicy };
