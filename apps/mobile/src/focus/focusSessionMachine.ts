/**
 * FocusSessionMachine — the ONE cross-platform Focus session controller
 * (Phase 8). Pure per the house pattern (lessonLockController.ts): no
 * React, no native imports — every effect (native protection, server API,
 * durable queue, storage, clock, policy/entitlement reads) is injected, so
 * the full lifecycle is node-tested in src/__tests__/focus-machine.test.ts.
 *
 * The states + legal transitions come from @aivo/focus-contract via the
 * drift-locked mirror (./contract.ts). An illegal transition is a BUG: it
 * throws FocusTransitionError AND routes the session to recovery_required —
 * never swallowed, never silently reinterpreted.
 *
 * Truthfulness invariants (contract + design board 1h/1i):
 *  - ENGAGE FIRST: local protection engages before the server write; the
 *    registration is queued when unreachable and the SAME clientOperationId
 *    retries — a queued start is never deleted because a response was lost.
 *  - VERIFIED ONLY: `verifiedCapability` records what the OS actually
 *    confirmed (possibly LOWER than requested — degraded honesty). A
 *    native verified:false never yields full-protection claims.
 *  - Terminal settlement is idempotent + out-of-order safe: the terminal
 *    envelope echoes the start, so terminal-then-start settles server-side.
 *  - LAZY EXPIRY: past localDeadline (maxSessionMinutes + 30s tolerance)
 *    the platform protection is released even fully offline — no stranded
 *    child, ever.
 *  - Entitlement ending mid-session releases SAFELY (never strands, never
 *    punishes the learner mid-activity beyond a safe release).
 */
import {
  FOCUS_PROTOCOL_VERSION,
  FOCUS_SESSION_PROTECTED_STATES,
  isFocusSessionTransitionAllowed,
  type FocusCapability,
  type FocusEntitlementResolution,
  type FocusPolicyConfig,
  type FocusReleaseReason,
  type FocusSessionStartRequest,
  type FocusSessionStartResponse,
  type FocusSessionState,
  type FocusSessionTerminalRequest,
  type FocusSessionTerminalResponse,
  type FocusTerminalOutcome,
  type PersistedFocusSession,
  type ProtectedSessionType,
} from "./contract.ts";

/** Documented tolerance beyond maxSessionMinutes before forced release. */
export const FOCUS_DEADLINE_TOLERANCE_MS = 30_000;

/** Release-verification retries before recovery_required. */
const MAX_RELEASE_VERIFY_RETRIES = 2;

export type FocusBeginRefusal =
  | "already_active"
  | "entitlement_unknown"
  | "entitlement_denied"
  | "entitlement_expired"
  | "no_learner"
  | "no_device_identity"
  | "policy_missing"
  | "policy_stale"
  | "policy_not_protected"
  | "authorization_required"
  | "capability_unavailable"
  | "reduced_protection_consent_required"
  | "native_engage_failed";

export type FocusBeginResult =
  | { ok: true; state: FocusSessionState; verifiedCapability: FocusCapability | null }
  | { ok: false; refusal: FocusBeginRefusal };

export type FocusPlatformDropCause =
  | "pinning_exited"
  | "shield_removed"
  | "permission_lost"
  | "guided_access_ended"
  | "external_release";

export type FocusMachineEvent =
  | { kind: "transition"; from: FocusSessionState; to: FocusSessionState }
  | { kind: "illegal_transition"; from: FocusSessionState; to: FocusSessionState }
  | { kind: "refusal"; refusal: FocusBeginRefusal }
  | { kind: "degraded"; cause: FocusPlatformDropCause | "engage_fallback" }
  | { kind: "released"; reason: FocusReleaseReason; verified: boolean }
  | { kind: "emergency_release" }
  | { kind: "queued"; op: "start" | "terminal"; clientOperationId: string };

export interface FocusPolicySnapshot {
  config: FocusPolicyConfig;
  version: number;
  checksum: string;
  /** False when the cached policy is past its validity (readiness stop). */
  fresh: boolean;
}

export interface FocusNativeAndroid {
  engage(requested: FocusCapability): Promise<{
    verified: boolean;
    capability: FocusCapability;
    lockTaskModeState: "LOCK_TASK_MODE_NONE" | "LOCK_TASK_MODE_PINNED" | "LOCK_TASK_MODE_LOCKED" | null;
    isDeviceOwner: boolean;
    errorCode: string | null;
    recoverable: boolean;
  }>;
  release(): Promise<{ released: boolean; verified: boolean }>;
  getLockState(): {
    isDeviceOwner: boolean;
    lockTaskModeState: "LOCK_TASK_MODE_NONE" | "LOCK_TASK_MODE_PINNED" | "LOCK_TASK_MODE_LOCKED" | null;
    capability: FocusCapability;
  };
}

export interface FocusNativeIos {
  getAuthorizationStatus(): Promise<
    "notDetermined" | "approved_child" | "approved_individual" | "denied" | "restricted"
  >;
  startShieldedInterval(options: { deadlineEpochMs: number }): Promise<{
    shieldActive: boolean;
    scheduleActive: boolean;
  }>;
  stopShieldedInterval(): Promise<{ shieldActive: boolean }>;
  getShieldState(): Promise<{ shieldActive: boolean }>;
}

export interface FocusMachineDeps {
  clock: { now(): number };
  uuid(): string;
  /** Platform this device runs on ("none" = web preview / unknown). */
  platform: "android" | "ios" | "none";
  policy(): FocusPolicySnapshot | null;
  entitlement(): FocusEntitlementResolution | null;
  /** Enrolled/paired device identity, or null (unenrolled → no sessions). */
  identity(): { tenantId: string; deviceId: string } | null;
  nativeAndroid: FocusNativeAndroid | null;
  nativeIos: FocusNativeIos | null;
  api: {
    start(
      req: FocusSessionStartRequest,
    ): Promise<{ ok: true; data: FocusSessionStartResponse } | { ok: false; transient: boolean }>;
    terminal(
      req: FocusSessionTerminalRequest,
    ): Promise<{ ok: true; data: FocusSessionTerminalResponse } | { ok: false; transient: boolean }>;
  };
  queue: {
    /** Durable start op keyed by clientOperationId. NEVER deleted on silence. */
    enqueueStart(req: FocusSessionStartRequest): Promise<void>;
    enqueueTerminal(req: FocusSessionTerminalRequest): Promise<void>;
  };
  storage: {
    load(): Promise<PersistedFocusSession | null>;
    save(session: PersistedFocusSession | null): Promise<boolean>;
  };
  onChange?(snapshot: FocusMachineSnapshot): void;
  onEvent?(event: FocusMachineEvent): void;
}

export interface FocusMachineSnapshot {
  state: FocusSessionState;
  session: PersistedFocusSession | null;
  refusal: FocusBeginRefusal | null;
  degradedCause: FocusPlatformDropCause | "engage_fallback" | null;
  breaksUsed: number;
  breakEndsAt: number | null;
  /** The internal Lesson Focus Guard must intercept navigation right now. */
  guardActive: boolean;
  /** Entitlement grant was flagged reconciliation-delayed at start. */
  reconciliationDelayed: boolean;
}

export class FocusTransitionError extends Error {
  readonly from: FocusSessionState;
  readonly to: FocusSessionState;

  constructor(from: FocusSessionState, to: FocusSessionState) {
    super(`Illegal focus session transition ${from} → ${to}`);
    this.name = "FocusTransitionError";
    this.from = from;
    this.to = to;
  }
}

/** States during which the guard already intercepts (engage in flight). */
const GUARD_ACTIVE_STATES: readonly FocusSessionState[] = [
  "engaging_internal_guard",
  "engaging_platform_protection",
  "awaiting_platform_confirmation",
  "platform_verified",
  "registering_server",
  "releasing_platform",
  "release_verification_failed",
  "recovery_required",
  ...FOCUS_SESSION_PROTECTED_STATES,
];

export class FocusSessionMachine {
  private readonly deps: FocusMachineDeps;
  private state: FocusSessionState = "idle";
  private session: PersistedFocusSession | null = null;
  private refusal: FocusBeginRefusal | null = null;
  private degradedCause: FocusPlatformDropCause | "engage_fallback" | null = null;
  private breaksUsed = 0;
  private breakEndsAt: number | null = null;
  private reconciliationDelayed = false;
  private releaseVerifyRetries = 0;

  constructor(deps: FocusMachineDeps) {
    this.deps = deps;
  }

  snapshot(): FocusMachineSnapshot {
    return {
      state: this.state,
      session: this.session ? { ...this.session } : null,
      refusal: this.refusal,
      degradedCause: this.degradedCause,
      breaksUsed: this.breaksUsed,
      breakEndsAt: this.breakEndsAt,
      guardActive: GUARD_ACTIVE_STATES.includes(this.state),
      reconciliationDelayed: this.reconciliationDelayed,
    };
  }

  /* ---------------------------------------------------------------- */
  /* Transition core                                                    */
  /* ---------------------------------------------------------------- */

  private async transition(to: FocusSessionState): Promise<void> {
    const from = this.state;
    if (!isFocusSessionTransitionAllowed(from, to)) {
      this.deps.onEvent?.({ kind: "illegal_transition", from, to });
      // Route to the safety valve BEFORE surfacing, so the session is never
      // left in an undefined state — then throw (never swallow the bug).
      this.state = "recovery_required";
      if (this.session) {
        this.session = { ...this.session, state: "recovery_required" };
        await this.deps.storage.save(this.session);
      }
      this.notify();
      throw new FocusTransitionError(from, to);
    }
    this.state = to;
    this.deps.onEvent?.({ kind: "transition", from, to });
    if (this.session) {
      this.session = { ...this.session, state: to };
      if (to === "idle") {
        this.session = null;
        await this.deps.storage.save(null);
      } else {
        await this.deps.storage.save(this.session);
      }
    }
    this.notify();
  }

  private notify(): void {
    this.deps.onChange?.(this.snapshot());
  }

  private isProtected(): boolean {
    return (FOCUS_SESSION_PROTECTED_STATES as readonly string[]).includes(this.state);
  }

  /* ---------------------------------------------------------------- */
  /* Begin (idle → … → active)                                          */
  /* ---------------------------------------------------------------- */

  async begin(input: {
    learnerId: string;
    sessionType: ProtectedSessionType;
    sessionRef: string;
    /** Parent-consented reduced-protection override (policy "ask"). */
    allowReducedProtection?: boolean;
  }): Promise<FocusBeginResult> {
    // Idempotent per sessionRef: re-signalling an already-protected session
    // is a no-op success (screens re-render, effects re-fire).
    if (this.session && this.session.sessionRef === input.sessionRef && this.state !== "idle") {
      return { ok: true, state: this.state, verifiedCapability: this.session.verifiedCapability };
    }
    if (this.state !== "idle" && this.state !== "authorization_required") {
      return this.refuse("already_active");
    }
    this.refusal = null;
    this.degradedCause = null;
    this.breaksUsed = 0;
    this.breakEndsAt = null;
    this.releaseVerifyRetries = 0;

    const fromIdle = this.state === "idle";
    if (fromIdle) await this.transition("entitlement_check");
    else await this.transition("readiness_check"); // authorization_required retry

    // ---- entitlement_check -----------------------------------------
    if (fromIdle) {
      const entitlement = this.deps.entitlement();
      const now = this.deps.clock.now();
      if (!entitlement) return this.refuseToIdle("entitlement_unknown");
      const expired = entitlement.validUntil !== null && now > entitlement.validUntil;
      const granted = entitlement.granted && !expired;
      this.reconciliationDelayed = entitlement.reconciliationDelayed;
      if (!granted) {
        // reconciliation_delayed is an overlay, never a grant: a non-granted
        // resolution may proceed ONLY guard-only where policy explicitly
        // allows reduced protection — honest state, no enforcement claims.
        const policy = this.deps.policy();
        const reducedOk =
          entitlement.reconciliationDelayed &&
          policy !== null &&
          (policy.config.reducedProtectionAllowed === "allow" ||
            (policy.config.reducedProtectionAllowed === "ask" && input.allowReducedProtection === true));
        if (!reducedOk) {
          return this.refuseToIdle(expired ? "entitlement_expired" : "entitlement_denied");
        }
      }
      await this.transition("readiness_check");
    }

    // ---- readiness_check (the 6 checks) ------------------------------
    const policy = this.deps.policy();
    if (!policy) return this.refuseToIdle("policy_missing");
    if (!policy.fresh) return this.refuseToIdle("policy_stale");
    if (!policy.config.enabled || !policy.config.protectedSessionTypes.includes(input.sessionType)) {
      return this.refuseToIdle("policy_not_protected");
    }
    if (!input.learnerId) return this.refuseToIdle("no_learner");
    const identity = this.deps.identity();
    if (!identity) return this.refuseToIdle("no_device_identity");

    const required = policy.config.requiredCapability;
    const guardOnlyRequested = required === "in_app_focus_only";
    const reduced = policy.config.reducedProtectionAllowed;
    const mayFallBack =
      reduced === "allow" || (reduced === "ask" && input.allowReducedProtection === true);

    const platformAvailable =
      (this.deps.platform === "android" && this.deps.nativeAndroid !== null) ||
      (this.deps.platform === "ios" && this.deps.nativeIos !== null);

    if (!guardOnlyRequested && !platformAvailable && !mayFallBack) {
      if (reduced === "ask" && input.allowReducedProtection !== true) {
        return this.refuseToIdle("reduced_protection_consent_required");
      }
      return this.refuseToIdle("capability_unavailable");
    }

    // iOS permission gate: shields required but Family Controls unapproved.
    const authorizationSnapshot: Record<string, string | boolean | number | null> = {
      platform: this.deps.platform,
      reconciliationDelayed: this.reconciliationDelayed,
    };
    if (
      this.deps.platform === "ios" &&
      this.deps.nativeIos &&
      !guardOnlyRequested &&
      policy.config.iosShieldsRequired
    ) {
      const auth = await this.deps.nativeIos.getAuthorizationStatus().catch(() => "notDetermined" as const);
      authorizationSnapshot.iosAuthorization = auth;
      if (auth !== "approved_child" && auth !== "approved_individual") {
        if (!mayFallBack) {
          await this.transition("authorization_required");
          return this.refuse("authorization_required");
        }
      }
    }
    if (this.deps.platform === "android" && this.deps.nativeAndroid) {
      const lockState = this.deps.nativeAndroid.getLockState();
      authorizationSnapshot.isDeviceOwner = lockState.isDeviceOwner;
      authorizationSnapshot.lockTaskModeState = lockState.lockTaskModeState;
    }

    await this.transition("engaging_internal_guard");

    // Mint the durable identity BEFORE any network I/O so retries and
    // recovery always reuse the SAME clientOperationId.
    const entitlement = this.deps.entitlement();
    const now = this.deps.clock.now();
    const maxMinutes = Math.min(Math.max(policy.config.maxSessionMinutes, 5), 120);
    this.session = {
      clientOperationId: this.deps.uuid(),
      tenantId: identity.tenantId,
      learnerId: input.learnerId,
      deviceId: identity.deviceId,
      sessionType: input.sessionType,
      sessionRef: input.sessionRef,
      entitlementSource: entitlement?.granted ? entitlement.source : "none",
      requestedCapability: required,
      verifiedCapability: null,
      policyVersion: policy.version,
      policyChecksum: policy.checksum,
      startedAt: now,
      localDeadline: now + maxMinutes * 60_000 + FOCUS_DEADLINE_TOLERANCE_MS,
      serverSessionId: null,
      state: this.state,
      releaseReason: null,
      retry: { attempts: 0, nextAttemptAt: null },
      lastReconciledAt: null,
      authorizationSnapshot,
    };
    await this.deps.storage.save(this.session);
    this.notify();

    if (guardOnlyRequested || !platformAvailable) {
      // Guard-only session (requested, or consented fallback): the internal
      // guard IS the protection. Honest capability, no platform claims.
      this.session = { ...this.session, verifiedCapability: "in_app_focus_only" };
      if (!guardOnlyRequested) {
        this.degradedCause = "engage_fallback";
        this.deps.onEvent?.({ kind: "degraded", cause: "engage_fallback" });
      }
      await this.transition("registering_server");
      await this.registerServer();
      return { ok: true, state: this.state, verifiedCapability: "in_app_focus_only" };
    }

    await this.transition("engaging_platform_protection");
    return this.engagePlatform(mayFallBack);
  }

  private async engagePlatform(mayFallBack: boolean): Promise<FocusBeginResult> {
    const session = this.session;
    if (!session) return this.refuse("native_engage_failed");

    if (this.deps.platform === "android" && this.deps.nativeAndroid) {
      const result = await this.deps.nativeAndroid
        .engage(session.requestedCapability)
        .catch(() => null);
      if (result && result.verified) {
        // VERIFIED — possibly at a LOWER capability than requested (e.g.
        // PINNED when managed was asked). Record the honest verified mode.
        this.session = { ...session, verifiedCapability: result.capability };
        await this.transition("platform_verified");
        await this.transition("registering_server");
        await this.registerServer();
        return { ok: true, state: this.state, verifiedCapability: result.capability };
      }
      if (result && result.recoverable && result.lockTaskModeState === null) {
        // Engagement was issued but the OS hasn't confirmed yet (Android's
        // pinning confirmation dialog). Wait for confirmPlatform().
        await this.transition("awaiting_platform_confirmation");
        return { ok: true, state: this.state, verifiedCapability: null };
      }
      return this.platformEngageFailed(mayFallBack);
    }

    if (this.deps.platform === "ios" && this.deps.nativeIos) {
      try {
        const shield = await this.deps.nativeIos.startShieldedInterval({
          deadlineEpochMs: session.localDeadline,
        });
        if (shield.shieldActive) {
          this.session = { ...session, verifiedCapability: "ios_family_controls" };
          await this.transition("platform_verified");
          await this.transition("registering_server");
          await this.registerServer();
          return { ok: true, state: this.state, verifiedCapability: "ios_family_controls" };
        }
      } catch {
        /* fall through to failure handling */
      }
      return this.platformEngageFailed(mayFallBack);
    }

    return this.platformEngageFailed(mayFallBack);
  }

  private async platformEngageFailed(mayFallBack: boolean): Promise<FocusBeginResult> {
    if (mayFallBack && this.session) {
      // Contract edge engaging_platform_protection → degraded: the session
      // continues guard-only with the honest reduced-protection state; the
      // server registration proceeds from degraded.
      this.session = { ...this.session, verifiedCapability: "in_app_focus_only" };
      this.degradedCause = "engage_fallback";
      this.deps.onEvent?.({ kind: "degraded", cause: "engage_fallback" });
      await this.transition("degraded");
      await this.registerServer();
      return { ok: true, state: this.state, verifiedCapability: "in_app_focus_only" };
    }
    // No fallback allowed: abandon honestly (guard releases, nothing claimed).
    this.session = null;
    await this.deps.storage.save(null);
    await this.transition("idle");
    return this.refuse("native_engage_failed");
  }

  /**
   * Android OS confirmation arrived (lockStateChanged event / foreground
   * poll) while awaiting_platform_confirmation.
   */
  async confirmPlatform(): Promise<void> {
    if (this.state !== "awaiting_platform_confirmation") return;
    const session = this.session;
    if (!session || !this.deps.nativeAndroid) return;
    const lockState = this.deps.nativeAndroid.getLockState();
    if (
      lockState.lockTaskModeState === "LOCK_TASK_MODE_PINNED" ||
      lockState.lockTaskModeState === "LOCK_TASK_MODE_LOCKED"
    ) {
      const capability: FocusCapability =
        lockState.lockTaskModeState === "LOCK_TASK_MODE_LOCKED"
          ? lockState.isDeviceOwner
            ? "managed_android_lock_task"
            : "android_screen_pinning"
          : "android_screen_pinning";
      this.session = { ...session, verifiedCapability: capability };
      await this.transition("platform_verified");
      await this.transition("registering_server");
      await this.registerServer();
      return;
    }
    if (lockState.lockTaskModeState === "LOCK_TASK_MODE_NONE") {
      // The learner (or OS) dismissed the confirmation: fall back per policy.
      const policy = this.deps.policy();
      const mayFallBack = policy?.config.reducedProtectionAllowed === "allow";
      await this.platformEngageFailed(mayFallBack);
    }
  }

  /* ---------------------------------------------------------------- */
  /* Server registration (idempotent by clientOperationId)               */
  /* ---------------------------------------------------------------- */

  private buildStartRequest(): FocusSessionStartRequest {
    const s = this.session as PersistedFocusSession;
    return {
      protocolVersion: FOCUS_PROTOCOL_VERSION,
      clientOperationId: s.clientOperationId,
      learnerId: s.learnerId,
      sessionType: s.sessionType,
      sessionRef: s.sessionRef,
      requestedCapability: s.requestedCapability,
      verifiedCapability: s.verifiedCapability ?? "in_app_focus_only",
      policyVersion: s.policyVersion,
      policyChecksum: s.policyChecksum,
      startedAt: new Date(s.startedAt).toISOString(),
      localDeadline: new Date(s.localDeadline).toISOString(),
    };
  }

  private async registerServer(): Promise<void> {
    const session = this.session;
    if (!session) return;
    const req = this.buildStartRequest();
    const res = await this.deps.api.start(req);
    if (res.ok) {
      this.session = {
        ...session,
        serverSessionId: res.data.serverSessionId,
        lastReconciledAt: this.deps.clock.now(),
        state: this.state,
      };
    } else {
      // Transient OR permanent: local protection already holds (ENGAGE
      // FIRST) and the operation is durable — queue with the SAME id and
      // let the flush/replay settle it. The start is NEVER dropped for a
      // lost response; the server replays settled ops idempotently.
      await this.deps.queue.enqueueStart(req);
      this.deps.onEvent?.({ kind: "queued", op: "start", clientOperationId: req.clientOperationId });
      this.session = {
        ...session,
        retry: { attempts: session.retry.attempts + 1, nextAttemptAt: null },
        state: this.state,
      };
    }
    await this.deps.storage.save(this.session);
    if (this.state === "registering_server") {
      await this.transition("active");
    } else if (this.state === "degraded") {
      this.notify(); // stays degraded (honest reduced protection), now registered/queued
    }
  }

  /**
   * The server echoed our active operation (sync response) — adopt its ids.
   * A server view of NO active session while we hold a server-known one is
   * a remote settle (console release/expiry): release safely.
   */
  async adoptServerView(
    view: { serverSessionId: string; clientOperationId: string } | null,
  ): Promise<void> {
    const session = this.session;
    if (!session) return;
    if (view && view.clientOperationId === session.clientOperationId) {
      this.session = {
        ...session,
        serverSessionId: view.serverSessionId,
        lastReconciledAt: this.deps.clock.now(),
      };
      await this.deps.storage.save(this.session);
      this.notify();
      return;
    }
    if (!view && session.serverSessionId && this.isProtected()) {
      await this.releaseFlow("adult_release_remote", "released");
    }
  }

  /* ---------------------------------------------------------------- */
  /* Terminal flows                                                     */
  /* ---------------------------------------------------------------- */

  private async sendTerminal(
    outcome: FocusTerminalOutcome,
    reason: FocusReleaseReason,
    releaseVerified: boolean,
  ): Promise<void> {
    const session = this.session;
    if (!session) return;
    const req: FocusSessionTerminalRequest = {
      protocolVersion: FOCUS_PROTOCOL_VERSION,
      clientOperationId: session.clientOperationId,
      serverSessionId: session.serverSessionId,
      outcome,
      reason,
      releaseVerified,
      occurredAt: new Date(this.deps.clock.now()).toISOString(),
      // Always echo the start so an out-of-order / lost start settles.
      start: (() => {
        const { protocolVersion: _p, ...rest } = this.buildStartRequest();
        return rest;
      })(),
    };
    const res = await this.deps.api.terminal(req);
    if (!res.ok) {
      await this.deps.queue.enqueueTerminal(req);
      this.deps.onEvent?.({
        kind: "queued",
        op: "terminal",
        clientOperationId: req.clientOperationId,
      });
    }
  }

  /** Release native/platform protection; true = OS-verified released. */
  private async releasePlatform(): Promise<boolean> {
    const session = this.session;
    const capability = session?.verifiedCapability ?? null;
    if (capability === null || capability === "in_app_focus_only" || capability === "unavailable") {
      return true; // guard-only: nothing platform-side to release
    }
    if (this.deps.platform === "android" && this.deps.nativeAndroid) {
      try {
        const res = await this.deps.nativeAndroid.release();
        return res.verified;
      } catch {
        return false;
      }
    }
    if (this.deps.platform === "ios" && this.deps.nativeIos) {
      try {
        const res = await this.deps.nativeIos.stopShieldedInterval();
        return !res.shieldActive;
      } catch {
        return false;
      }
    }
    return true;
  }

  /**
   * Shared terminal path: → releasing_platform → released (verified) or
   * release_verification_failed → retry → recovery_required.
   */
  private async releaseFlow(
    reason: FocusReleaseReason,
    outcome: FocusTerminalOutcome,
  ): Promise<void> {
    if (!this.session) return;
    this.session = { ...this.session, releaseReason: reason };
    if (this.state !== "releasing_platform") await this.transition("releasing_platform");
    let verified = await this.releasePlatform();
    while (!verified && this.releaseVerifyRetries < MAX_RELEASE_VERIFY_RETRIES) {
      this.releaseVerifyRetries += 1;
      await this.transition("release_verification_failed");
      await this.transition("releasing_platform");
      verified = await this.releasePlatform();
    }
    if (!verified) {
      await this.transition("release_verification_failed");
      await this.sendTerminal(outcome, reason, false);
      await this.transition("recovery_required");
      return;
    }
    await this.sendTerminal(outcome, reason, true);
    this.deps.onEvent?.({ kind: "released", reason, verified: true });
    await this.transition("released");
    await this.transition("idle");
    this.degradedCause = null;
    this.reconciliationDelayed = false;
  }

  /** Verified completion of the protected activity. */
  async complete(): Promise<void> {
    if (!this.isProtected()) return;
    await this.releaseFlow("completed", "completed");
  }

  /** Learner exit-and-save (session end). Always releases the v2 session. */
  async endEarly(): Promise<void> {
    if (!this.isProtected()) return;
    await this.releaseFlow("session_end", "released");
  }

  /** Adult release — authenticated identity (local) or remote command. */
  async adultRelease(kind: "local" | "remote"): Promise<void> {
    if (!this.isProtected()) return;
    if (kind === "remote") {
      // Remote command rail: requested → delivered → releasing → verified.
      if (this.state !== "release_requested") await this.transition("release_requested");
      await this.transition("release_delivered");
    }
    await this.releaseFlow(
      kind === "remote" ? "adult_release_remote" : "adult_release_local",
      "released",
    );
  }

  /**
   * Emergency assistance — ALWAYS allowed, no adult auth, audited via the
   * emitted event + terminal record. Releases immediately.
   */
  async emergencyRelease(): Promise<void> {
    this.deps.onEvent?.({ kind: "emergency_release" });
    if (!this.session) return;
    // registering_server cannot reach idle/releasing directly; step to
    // active (legal) so the shared release path applies.
    if (this.state === "registering_server") await this.transition("active");
    if (
      this.isProtected() ||
      this.state === "recovery_required" ||
      this.state === "release_verification_failed"
    ) {
      await this.releaseFlow("recovery", "released");
      return;
    }
    // Mid-engage (guard/platform/authorization): release anything asserted
    // and abandon to idle — all of these states may legally reach idle.
    await this.releasePlatform();
    await this.transition("idle");
  }

  /* ---------------------------------------------------------------- */
  /* Breaks                                                             */
  /* ---------------------------------------------------------------- */

  async startBreak(): Promise<boolean> {
    if (this.state !== "active" && this.state !== "degraded") return false;
    const policy = this.deps.policy();
    const allowance = policy?.config.breakAllowance ?? { count: 0, minutes: 0 };
    if (this.breaksUsed >= allowance.count) return false;
    this.breaksUsed += 1;
    this.breakEndsAt = this.deps.clock.now() + allowance.minutes * 60_000;
    await this.transition("break");
    return true;
  }

  async endBreak(): Promise<void> {
    if (this.state !== "break") return;
    this.breakEndsAt = null;
    await this.transition(this.degradedCause ? "degraded" : "active");
  }

  /* ---------------------------------------------------------------- */
  /* Runtime protection drops (degraded honesty)                        */
  /* ---------------------------------------------------------------- */

  async handlePlatformDrop(cause: FocusPlatformDropCause): Promise<void> {
    if (!this.isProtected()) return;
    if (this.state === "degraded") return; // already honest
    const policy = this.deps.policy();
    const reduced = policy?.config.reducedProtectionAllowed ?? "never";
    if (reduced === "allow") {
      // Warn + continue guard-only: the session keeps its guard, the state
      // and capability become honestly reduced.
      if (this.session) {
        this.session = { ...this.session, verifiedCapability: "in_app_focus_only" };
      }
      this.degradedCause = cause;
      this.deps.onEvent?.({ kind: "degraded", cause });
      if (this.state === "break") return; // stays break; degrades on return
      await this.transition("degraded");
      return;
    }
    // Policy forbids reduced protection → safe release (never strand).
    await this.releaseFlow("recovery", "released");
  }

  /* ---------------------------------------------------------------- */
  /* Deadlines (lazy expiry — the no-stranded-child guarantee)          */
  /* ---------------------------------------------------------------- */

  async checkDeadline(nowMs?: number): Promise<void> {
    const now = nowMs ?? this.deps.clock.now();
    const session = this.session;
    if (!session) return;
    if (this.state === "break" && this.breakEndsAt !== null && now >= this.breakEndsAt) {
      await this.endBreak();
    }
    // Entitlement window closing mid-session → safe release.
    const entitlement = this.deps.entitlement();
    if (
      this.isProtected() &&
      entitlement &&
      entitlement.validUntil !== null &&
      now > entitlement.validUntil
    ) {
      await this.entitlementEnded();
      return;
    }
    if (this.isProtected() && now > session.localDeadline) {
      await this.transition("expired");
      await this.transition("releasing_platform");
      // Reuse the shared verified-release path with the expiry outcome.
      this.session = { ...this.session!, releaseReason: "max_duration" };
      let verified = await this.releasePlatform();
      while (!verified && this.releaseVerifyRetries < MAX_RELEASE_VERIFY_RETRIES) {
        this.releaseVerifyRetries += 1;
        await this.transition("release_verification_failed");
        await this.transition("releasing_platform");
        verified = await this.releasePlatform();
      }
      if (!verified) {
        await this.transition("release_verification_failed");
        await this.sendTerminal("expired", "max_duration", false);
        await this.transition("recovery_required");
        return;
      }
      await this.sendTerminal("expired", "max_duration", true);
      this.deps.onEvent?.({ kind: "released", reason: "max_duration", verified: true });
      await this.transition("released");
      await this.transition("idle");
    }
  }

  /** Entitlement resolver says the grant ended — release safely, never strand. */
  async entitlementEnded(): Promise<void> {
    if (!this.isProtected()) return;
    await this.releaseFlow("entitlement_ended", "released");
  }

  /* ---------------------------------------------------------------- */
  /* Quarantine (server command)                                        */
  /* ---------------------------------------------------------------- */

  async quarantine(): Promise<void> {
    if (this.state === "quarantined") return;
    // A release already in flight settles first; quarantine only interrupts
    // states with a legal edge to it.
    if (this.state === "release_requested" || this.state === "release_delivered") return;
    if (this.state === "break") await this.endBreak(); // break has no quarantine edge
    if (this.state === "active" || this.state === "degraded") {
      // Safety first: platform protection is released before quarantining;
      // the terminal record settles the session durably.
      await this.releasePlatform();
      await this.sendTerminal("released", "recovery", true);
      await this.transition("quarantined");
      return;
    }
    if (this.state === "release_verification_failed" || this.state === "recovery_required") {
      await this.transition("quarantined");
    }
  }

  async clearQuarantine(): Promise<void> {
    if (this.state !== "quarantined") return;
    this.session = null;
    await this.deps.storage.save(null);
    await this.transition("idle");
  }

  /* ---------------------------------------------------------------- */
  /* Recovery (process restart) + foreground watchdog                   */
  /* ---------------------------------------------------------------- */

  /**
   * Cold-start recovery: load the persisted session and re-engage
   * idempotently (lessonLockController.reEngage semantics, generalized).
   * MUST run before any pending route intent is honored — the provider
   * holds deep links until this settles.
   */
  async recover(): Promise<void> {
    if (this.state !== "idle" || this.session) return;
    const persisted = await this.deps.storage.load();
    if (!persisted) return;
    const now = this.deps.clock.now();
    this.session = persisted;
    this.state = persisted.state;
    this.notify();

    // Terminal leftovers: finish the cleanup.
    if (persisted.state === "released" || persisted.state === "expired") {
      this.session = null;
      await this.deps.storage.save(null);
      this.state = "idle";
      this.notify();
      return;
    }
    if (persisted.state === "quarantined") return;

    // Past the local deadline while we were dead → offline lazy expiry.
    if (now > persisted.localDeadline) {
      if (!this.isProtected()) this.state = "active"; // resume point for the expiry path
      await this.transition("expired");
      await this.transition("releasing_platform");
      const verified = await this.releasePlatform();
      await this.sendTerminal("expired", "offline_deadline", verified);
      this.deps.onEvent?.({ kind: "released", reason: "offline_deadline", verified });
      await this.transition("released");
      await this.transition("idle");
      return;
    }

    // Mid-release states → finish the release.
    if (
      persisted.state === "releasing_platform" ||
      persisted.state === "release_verification_failed" ||
      persisted.state === "recovery_required"
    ) {
      this.state = "releasing_platform";
      await this.releaseFlow(persisted.releaseReason ?? "recovery", "released");
      return;
    }

    // Mid-engage → resume the engage pipeline (same clientOperationId).
    if (!this.isProtected()) {
      if (
        persisted.requestedCapability === "in_app_focus_only" ||
        persisted.verifiedCapability === "in_app_focus_only"
      ) {
        // Guard-only session: nothing platform-side; finish registration.
        this.state = "engaging_internal_guard";
        this.notify();
        await this.transition("registering_server");
        await this.registerServer();
        return;
      }
      this.state = "engaging_platform_protection";
      this.notify();
      const policy = this.deps.policy();
      await this.engagePlatform(policy?.config.reducedProtectionAllowed === "allow");
      return;
    }

    // Protected persisted state (active/degraded/break/release_*):
    // re-assert the platform protection idempotently…
    await this.reEngage();
    // …and retry a never-registered start with the SAME operation id (the
    // durable queue de-duplicates by id; replays are server-idempotent).
    if (
      this.session &&
      this.session.serverSessionId === null &&
      (this.state === "active" || this.state === "degraded" || this.state === "break")
    ) {
      await this.registerServer();
    }
  }

  /**
   * Foreground watchdog: while protected (or mid-engage), re-engage the
   * platform protection in case the OS dropped it (crash, pinning escape,
   * relaunch). Idempotent; downgrades honestly when the OS refuses.
   */
  async reEngage(): Promise<void> {
    const session = this.session;
    if (!session) return;
    const engagable =
      this.isProtected() || this.state === "engaging_platform_protection";
    if (!engagable) return;
    if (this.state === "degraded") return; // guard-only already; nothing to re-assert
    const capability = session.verifiedCapability ?? session.requestedCapability;
    if (capability === "in_app_focus_only" || capability === "unavailable") return;

    if (this.deps.platform === "android" && this.deps.nativeAndroid) {
      const result = await this.deps.nativeAndroid.engage(capability).catch(() => null);
      if (result && result.verified) {
        this.session = { ...session, verifiedCapability: result.capability, state: this.state };
        await this.deps.storage.save(this.session);
        this.notify();
        return;
      }
      if (this.isProtected()) await this.handlePlatformDrop("pinning_exited");
      return;
    }
    if (this.deps.platform === "ios" && this.deps.nativeIos) {
      try {
        const state = await this.deps.nativeIos.getShieldState();
        if (state.shieldActive) return;
        await this.deps.nativeIos.startShieldedInterval({ deadlineEpochMs: session.localDeadline });
        return;
      } catch {
        if (this.isProtected()) await this.handlePlatformDrop("shield_removed");
      }
    }
  }

  /* ---------------------------------------------------------------- */
  /* Helpers                                                            */
  /* ---------------------------------------------------------------- */

  private refuse(refusal: FocusBeginRefusal): { ok: false; refusal: FocusBeginRefusal } {
    this.refusal = refusal;
    this.deps.onEvent?.({ kind: "refusal", refusal });
    this.notify();
    return { ok: false, refusal };
  }

  private async refuseToIdle(
    refusal: FocusBeginRefusal,
  ): Promise<{ ok: false; refusal: FocusBeginRefusal }> {
    this.session = null;
    await this.deps.storage.save(null);
    if (this.state !== "idle") await this.transition("idle");
    return this.refuse(refusal);
  }
}
