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
  FOCUS_RELEASE_ATTEMPT_LEDGER_LIMIT,
  FOCUS_RELEASE_RETRY,
  FOCUS_SESSION_PROTECTED_STATES,
  FOCUS_SESSION_STATES,
  FOCUS_SESSION_TRANSITIONS,
  isFocusSessionTransitionAllowed,
  releaseEvidenceIsVerified,
  type FocusCapability,
  type FocusDegradationCause,
  type FocusEntitlementResolution,
  type FocusNativeReleaseEvidence,
  type FocusPolicyConfig,
  type FocusReleaseAttemptRecord,
  type FocusReleaseReason,
  type FocusSessionStartRequest,
  type FocusSessionStartResponse,
  type FocusSessionState,
  type FocusSessionTerminalRequest,
  type FocusSessionTerminalResponse,
  type FocusSettlementRecord,
  type FocusTerminalOutcome,
  type PersistedFocusSession,
  type ProtectedSessionType,
} from "./contract.ts";

/** Documented tolerance beyond maxSessionMinutes before forced release. */
export const FOCUS_DEADLINE_TOLERANCE_MS = 30_000;

/**
 * How long awaiting_platform_confirmation may wait for the OS/learner before
 * the machine resolves it from the real lock state (design boards f2b: the
 * honest 10 second fallback).
 */
export const FOCUS_AWAITING_CONFIRMATION_TIMEOUT_MS = 10_000;

/**
 * States the settlement primitive will never route THROUGH on its way to
 * `releasing_platform`. Reaching one of these is an outcome, never a step:
 * routing through `idle`/`released` would drop the durable session, and
 * routing through `recovery_required`/`quarantined`/`expired` would assert a
 * meaning the caller did not ask for. `expired` is reachable as an explicit
 * waypoint (the max-duration and offline-deadline paths pass it in).
 */
const SETTLEMENT_ROUTE_FORBIDDEN: readonly FocusSessionState[] = [
  "idle",
  "released",
  "expired",
  "recovery_required",
  "quarantined",
];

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
  | "native_engage_failed"
  /** The server DEFINITIVELY refused admission (kill/rollout/link/ref) —
   *  the freshly engaged protection was settled, never retried offline. */
  | "server_denied";

export type FocusBeginResult =
  | { ok: true; state: FocusSessionState; verifiedCapability: FocusCapability | null }
  | { ok: false; refusal: FocusBeginRefusal };

export type FocusPlatformDropCause = Exclude<FocusDegradationCause, "engage_fallback">;

/** What the caller wants a settlement to mean. */
export interface FocusSettlementIntent {
  reason: FocusReleaseReason;
  outcome: FocusTerminalOutcome;
  /** Where a VERIFIED release lands. Defaults to "idle". */
  disposition?: "idle" | "quarantined";
  /**
   * States the route to `releasing_platform` must pass through, in order —
   * e.g. ["expired"] for the max-duration and offline-deadline paths, so the
   * transition trail says what actually happened.
   */
  waypoints?: readonly FocusSessionState[];
}

/** What a settlement actually achieved. Never optimistic. */
export interface FocusSettlementOutcome {
  /** False only when there was no durable session to settle. */
  settled: boolean;
  /** True ONLY when native evidence says the protection is gone. */
  verified: boolean;
  evidence: FocusNativeReleaseEvidence;
  attempts: number;
  state: FocusSessionState;
}

export type FocusMachineEvent =
  | { kind: "transition"; from: FocusSessionState; to: FocusSessionState }
  | { kind: "illegal_transition"; from: FocusSessionState; to: FocusSessionState }
  | { kind: "refusal"; refusal: FocusBeginRefusal }
  | { kind: "degraded"; cause: FocusDegradationCause }
  | { kind: "released"; reason: FocusReleaseReason; verified: boolean }
  | { kind: "emergency_release" }
  | { kind: "queued"; op: "start" | "terminal"; clientOperationId: string }
  /** One native release attempt finished; the record is already persisted. */
  | { kind: "release_attempt"; record: FocusReleaseAttemptRecord }
  /** A settlement ended WITHOUT native verification: adult recovery needed. */
  | {
      kind: "recovery_required";
      reason: FocusReleaseReason;
      evidence: FocusNativeReleaseEvidence;
      attempts: number;
    }
  /** An idle transition was refused because native protection is unresolved. */
  | { kind: "idle_blocked"; evidence: FocusNativeReleaseEvidence | null }
  /** Durable storage refused to delete the record, so idle was not entered. */
  | { kind: "durable_clear_failed"; state: FocusSessionState }
  /** The server definitively refused the start; protection was settled. */
  | { kind: "start_denied"; code: string }
  /**
   * Platform protection observed HELD with no durable session record —
   * an orphan (crashed process, wiped storage) or an intentional external/
   * fleet kiosk policy. Observation only: nothing is cleared automatically;
   * the emergency rail can release it on an explicit ask.
   */
  | { kind: "orphan_native_state"; evidence: FocusNativeReleaseEvidence };

export interface FocusPolicySnapshot {
  config: FocusPolicyConfig;
  version: number;
  checksum: string;
  /** False when the cached policy is past its validity (readiness stop). */
  fresh: boolean;
}

export interface FocusNativeAndroid {
  /**
   * Assert platform protection. The session binding (operationId + the
   * session's absolute deadline) travels to the NATIVE layer so expiry
   * cleanup does not depend on this JS machine staying alive (audit F09);
   * an adapter over a stale native binary may drop it, which degrades to
   * the pre-existing JS-only duration enforcement, never to a claim.
   */
  engage(
    requested: FocusCapability,
    session?: { operationId: string; deadlineEpochMs: number | null },
  ): Promise<{
    verified: boolean;
    capability: FocusCapability;
    lockTaskModeState: "LOCK_TASK_MODE_NONE" | "LOCK_TASK_MODE_PINNED" | "LOCK_TASK_MODE_LOCKED" | null;
    isDeviceOwner: boolean;
    errorCode: string | null;
    recoverable: boolean;
  }>;
  /**
   * Issue the native release. `verified` is the module's own read-back;
   * the settlement primitive NEVER trusts it alone — it re-queries
   * getLockState() independently. `lockTaskModeState` (when the module
   * reports one) is the same independent truth carried inline.
   */
  release(): Promise<{
    released: boolean;
    verified: boolean;
    lockTaskModeState?:
      | "LOCK_TASK_MODE_NONE"
      | "LOCK_TASK_MODE_PINNED"
      | "LOCK_TASK_MODE_LOCKED"
      | null;
    errorCode?: string | null;
  }>;
  /**
   * Point-in-time OS read. `lockTaskModeState: null` means the OS could not
   * answer (module absent, stale native binary, query threw) — it is NOT a
   * synonym for "not pinned", and the primitive treats it as unknown.
   */
  getLockState(): {
    isDeviceOwner: boolean;
    lockTaskModeState: "LOCK_TASK_MODE_NONE" | "LOCK_TASK_MODE_PINNED" | "LOCK_TASK_MODE_LOCKED" | null;
    capability: FocusCapability;
  };
}

/** Source discriminator shared by the iOS shield reads. */
export type FocusIosShieldSource = "os_query" | "module_absent";

export interface FocusNativeIos {
  getAuthorizationStatus(): Promise<
    "notDetermined" | "approved_child" | "approved_individual" | "denied" | "restricted"
  >;
  startShieldedInterval(options: { deadlineEpochMs: number; operationId?: string }): Promise<{
    shieldActive: boolean;
    scheduleActive: boolean;
    /** "module_absent" means nothing was queried — never read as truth. */
    source?: FocusIosShieldSource;
  }>;
  stopShieldedInterval(): Promise<{ shieldActive: boolean; source?: FocusIosShieldSource }>;
  getShieldState(): Promise<{ shieldActive: boolean; source?: FocusIosShieldSource }>;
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
    ): Promise<
      | { ok: true; data: FocusSessionStartResponse }
      /** `code` is the server's typed error code (null when unreadable) —
       *  the machine must not flatten a definitive denial into "offline". */
      | { ok: false; transient: boolean; code?: string | null }
    >;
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
  /**
   * Backoff between bounded release retries. Injected like every other
   * effect so the node tests stay deterministic; when absent the machine
   * retries immediately (the retry itself is the point, not the delay).
   */
  sleep?(ms: number): Promise<void>;
  onChange?(snapshot: FocusMachineSnapshot): void;
  onEvent?(event: FocusMachineEvent): void;
}

export interface FocusMachineSnapshot {
  state: FocusSessionState;
  session: PersistedFocusSession | null;
  refusal: FocusBeginRefusal | null;
  degradedCause: FocusDegradationCause | null;
  breaksUsed: number;
  breakEndsAt: number | null;
  /** The internal Lesson Focus Guard must intercept navigation right now. */
  guardActive: boolean;
  /** Entitlement grant was flagged reconciliation-delayed at start. */
  reconciliationDelayed: boolean;
  /** Last native release evidence; null = no release attempted yet. */
  nativeReleaseEvidence: FocusNativeReleaseEvidence | null;
  /** A settlement is running right now (duplicate commands collapse onto it). */
  settling: boolean;
  /**
   * The adult recovery channel must stay open: a release finished WITHOUT
   * native verification, so the platform may still be holding the device.
   */
  recoveryRequired: boolean;
  /**
   * Emergency assistance must be rendered and reachable right now. ALWAYS
   * true — a learner is never left with a protected device and no way to ask
   * for help, and there is no state, policy, entitlement, flag or kill
   * switch that may turn it off. Kept as a field rather than a comment so
   * the invariant is something tests can hold the machine to.
   */
  emergencyAvailable: true;
  /**
   * Whether an emergency ask right now would run a settlement (there is a
   * session and something may still be holding the device). False means the
   * ask still reaches help, it just has no protection left to release.
   */
  emergencySettles: boolean;
  /**
   * Native protection observed while NO durable session exists (cold-start
   * probe): "held" = something is pinning/shielding this device with no
   * record behind it — an orphan, or an intentional external kiosk policy.
   * Surfaces render the recovery affordance from this instead of assuming
   * empty storage means released. Null = nothing observed / not applicable.
   */
  orphanNativeEvidence: FocusNativeReleaseEvidence | null;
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

/**
 * States in which an emergency ask actually RUNS a settlement (there is a
 * session, and something may be holding the device). This is deliberately a
 * superset of GUARD_ACTIVE_STATES: it includes the release, recovery,
 * quarantine and expiry states, which is exactly where a stranded learner
 * would otherwise have no interface at all.
 *
 * It is NOT the list of states where emergency assistance is offered.
 * Emergency assistance is offered in every state, full stop — see
 * FocusMachineSnapshot.emergencyAvailable, which is unconditionally true.
 */
export const FOCUS_EMERGENCY_SETTLING_STATES: readonly FocusSessionState[] = [
  ...GUARD_ACTIVE_STATES,
  "quarantined",
  "expired",
  "released",
];

export class FocusSessionMachine {
  private readonly deps: FocusMachineDeps;
  private state: FocusSessionState = "idle";
  private session: PersistedFocusSession | null = null;
  private refusal: FocusBeginRefusal | null = null;
  private degradedCause: FocusDegradationCause | null = null;
  private breaksUsed = 0;
  private breakEndsAt: number | null = null;
  private reconciliationDelayed = false;
  /** Cold-start observation of protection held with no durable record. */
  private orphanNativeEvidence: FocusNativeReleaseEvidence | null = null;
  /** The in-flight settlement, so duplicate commands collapse onto ONE. */
  private settling: Promise<FocusSettlementOutcome> | null = null;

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
      nativeReleaseEvidence: this.session?.nativeReleaseEvidence ?? null,
      settling: this.settling !== null,
      recoveryRequired: this.state === "recovery_required",
      // UNCONDITIONALLY true, and that is the point. This field exists so the
      // invariant "emergency assistance is never gated" is executable: no
      // state, policy, entitlement, flag or kill switch may make it false,
      // and a test can assert that over every reachable history. Whether an
      // ask would actually settle anything is a different question —
      // emergencySettles answers that.
      emergencyAvailable: true,
      // An orphan HELD observation makes the emergency ask a real release
      // even with no session: releaseOrphanNativeProtection() runs.
      emergencySettles:
        (FOCUS_EMERGENCY_SETTLING_STATES.includes(this.state) && this.session !== null) ||
        this.orphanNativeEvidence === "held",
      orphanNativeEvidence: this.orphanNativeEvidence,
    };
  }

  /* ---------------------------------------------------------------- */
  /* Transition core                                                    */
  /* ---------------------------------------------------------------- */

  private async transition(to: FocusSessionState): Promise<void> {
    const from = this.state;
    // HARD INVARIANT: idle is unreachable while a durable session still
    // holds platform protection that nobody could confirm released. Reaching
    // idle drops the session record — and with it the adult recovery channel
    // — so an unresolved release lands in recovery_required instead. This is
    // enforced here rather than at each call site so no future path can slip
    // past it.
    if (to === "idle" && this.nativeProtectionUnresolved()) {
      this.deps.onEvent?.({
        kind: "idle_blocked",
        evidence: this.session?.nativeReleaseEvidence ?? null,
      });
      if (this.state !== "recovery_required") await this.routeToRecovery();
      return;
    }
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
    if (to === "idle" && this.session) {
      // Reaching idle DELETES the durable record. If that delete does not
      // land, the record is still on disk and the next cold start would read
      // it back and resurrect a session this one believes is over — so the
      // transition does not happen at all. Staying put is recoverable; a
      // machine that says idle while the disk says otherwise is not.
      const cleared = await this.deps.storage.save(null);
      if (!cleared) {
        this.deps.onEvent?.({ kind: "durable_clear_failed", state: from });
        this.notify();
        return;
      }
      this.session = null;
    }
    this.state = to;
    this.deps.onEvent?.({ kind: "transition", from, to });
    if (this.session) {
      this.session = { ...this.session, state: to };
      await this.deps.storage.save(this.session);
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
    /**
     * Native ownership for this session (audit F08). "external" = another
     * controller (the legacy v1 Lesson Lock stack) owns the OS lock: the
     * machine observes the platform tier for honest display but never
     * engages, re-engages or releases it, and settles the guard scope only.
     * Default "machine".
     */
    nativeOwner?: "machine" | "external";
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

    const nativeOwner: "machine" | "external" = input.nativeOwner ?? "machine";

    // iOS permission gate: shields required but Family Controls unapproved.
    // Skipped for external-owner sessions — the owner runs its own gates.
    const authorizationSnapshot: Record<string, string | boolean | number | null> = {
      platform: this.deps.platform,
      reconciliationDelayed: this.reconciliationDelayed,
      nativeOwner,
    };
    if (
      nativeOwner === "machine" &&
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
      // getLockState() is a NATIVE call and can throw (stale binary, dead
      // module). A throw here is a missing snapshot field, never a crash out
      // of begin() — the readiness decision does not depend on it.
      const lockState = this.readLockState();
      authorizationSnapshot.isDeviceOwner = lockState?.isDeviceOwner ?? null;
      authorizationSnapshot.lockTaskModeState = lockState?.lockTaskModeState ?? null;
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
      degradedCause: null,
      platformAsserted: false,
      nativeReleaseEvidence: null,
      releaseAttempts: [],
      settlement: null,
      nativeOwner,
    };
    await this.deps.storage.save(this.session);
    this.notify();

    if (nativeOwner === "external") {
      // The legacy owner holds (or is engaging) the OS lock. Observe the
      // platform tier for honest display — never assert or claim it — and
      // register the session with the guard as this machine's own scope.
      this.session = {
        ...this.session,
        verifiedCapability: this.observeExternalCapability(),
      };
      await this.transition("registering_server");
      const denial = await this.registerServer();
      if (denial) return denial;
      return { ok: true, state: this.state, verifiedCapability: this.session?.verifiedCapability ?? null };
    }

    if (guardOnlyRequested || !platformAvailable) {
      // Guard-only session (requested, or consented fallback): the internal
      // guard IS the protection. Honest capability, no platform claims.
      this.session = {
        ...this.session,
        verifiedCapability: "in_app_focus_only",
        degradedCause: guardOnlyRequested ? null : "engage_fallback",
      };
      if (!guardOnlyRequested) {
        this.degradedCause = "engage_fallback";
        this.deps.onEvent?.({ kind: "degraded", cause: "engage_fallback" });
      }
      await this.transition("registering_server");
      const denial = await this.registerServer();
      if (denial) return denial;
      return { ok: true, state: this.state, verifiedCapability: "in_app_focus_only" };
    }

    await this.transition("engaging_platform_protection");
    return this.engagePlatform(mayFallBack);
  }

  private async engagePlatform(mayFallBack: boolean): Promise<FocusBeginResult> {
    const session = this.session;
    if (!session) return this.refuse("native_engage_failed");

    if (this.deps.platform === "android" && this.deps.nativeAndroid) {
      // The assertion flag is persisted BEFORE the call: even a throwing
      // engage may have pinned the task, and the settlement must probe for
      // anything that might have been asserted. The session binding rides
      // along so the NATIVE layer holds the deadline too (audit F09).
      await this.markPlatformAsserted();
      const result = await this.deps.nativeAndroid
        .engage(session.requestedCapability, {
          operationId: session.clientOperationId,
          deadlineEpochMs: session.localDeadline,
        })
        .catch(() => null);
      if (result && result.verified) {
        // VERIFIED — possibly at a LOWER capability than requested (e.g.
        // PINNED when managed was asked). Record the honest verified mode.
        this.session = { ...session, verifiedCapability: result.capability };
        await this.transition("platform_verified");
        await this.transition("registering_server");
        const denial = await this.registerServer();
        if (denial) return denial;
        return { ok: true, state: this.state, verifiedCapability: result.capability };
      }
      const awaitingOsAnswer =
        result !== null &&
        result.recoverable &&
        !result.verified &&
        // Two shapes mean "the OS has not answered yet": a null state (the
        // module could not read it — E_NO_ACTIVITY and kin), and, on a
        // NON-device-owner path, LOCK_TASK_MODE_NONE — the pinning
        // confirmation dialog is up and the state stays NONE until the
        // learner answers it. A device owner engages without a dialog, so
        // NONE there is a real failure, not a pending answer.
        (result.lockTaskModeState === null ||
          (!result.isDeviceOwner && result.lockTaskModeState === "LOCK_TASK_MODE_NONE"));
      if (awaitingOsAnswer) {
        // Wait for confirmPlatform() (lock-state event, foreground poll, or
        // the checkDeadline timeout fallback).
        await this.transition("awaiting_platform_confirmation");
        return { ok: true, state: this.state, verifiedCapability: null };
      }
      return this.platformEngageFailed(mayFallBack);
    }

    if (this.deps.platform === "ios" && this.deps.nativeIos) {
      try {
        await this.markPlatformAsserted();
        const shield = await this.deps.nativeIos.startShieldedInterval({
          deadlineEpochMs: session.localDeadline,
          // The native operation record binds delayed extension callbacks
          // to THIS session (audit F04).
          operationId: session.clientOperationId,
        });
        if (shield.source !== "module_absent" && shield.shieldActive) {
          this.session = { ...session, verifiedCapability: "ios_family_controls" };
          await this.transition("platform_verified");
          await this.transition("registering_server");
          const denial = await this.registerServer();
          if (denial) return denial;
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
      this.session = {
        ...this.session,
        verifiedCapability: "in_app_focus_only",
        degradedCause: "engage_fallback",
      };
      this.degradedCause = "engage_fallback";
      this.deps.onEvent?.({ kind: "degraded", cause: "engage_fallback" });
      await this.transition("degraded");
      const denial = await this.registerServer();
      if (denial) return denial;
      return { ok: true, state: this.state, verifiedCapability: "in_app_focus_only" };
    }
    // No fallback allowed: abandon honestly. The abandon runs the SAME
    // settlement primitive, because "engage failed" does NOT mean "nothing
    // was asserted" — a cancelled Android pinning dialog can still leave the
    // task pinned, and an iOS start that answered shieldActive:false can
    // still have applied a shield. The primitive probes, submits the real
    // terminal, and lands in recovery_required when it cannot confirm.
    await this.settle({ reason: "session_end", outcome: "released" });
    return this.refuse("native_engage_failed");
  }

  /**
   * Android OS confirmation arrived (lockStateChanged event / foreground
   * poll) while awaiting_platform_confirmation.
   */
  async confirmPlatform(options?: { timedOut?: boolean }): Promise<void> {
    if (this.state !== "awaiting_platform_confirmation") return;
    const session = this.session;
    if (!session || !this.deps.nativeAndroid) return;
    const lockState = this.readLockState();
    if (!lockState) {
      if (options?.timedOut) {
        // The window closed AND the OS still cannot answer: fall back per
        // policy rather than hanging the learner on an interstitial forever.
        const policy = this.deps.policy();
        await this.platformEngageFailed(policy?.config.reducedProtectionAllowed === "allow");
        return;
      }
      // The OS could not answer while a pinning confirmation was pending.
      // Neither "confirmed" nor "cancelled" is knowable, so nothing is
      // claimed and nothing is abandoned: the next lock-state event or the
      // foreground watchdog re-asks.
      return;
    }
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
      if (!options?.timedOut) {
        // A NONE while the dialog may still be up is ambiguous (the state
        // stays NONE until the learner answers). Only an explicit signal —
        // the timeout above, or the lock-state listener reporting a real
        // transition — resolves it; a bare poll never abandons the wait.
        return;
      }
      // The window closed and the OS says nothing engaged: the learner
      // dismissed (or never answered) the confirmation. Fall back per policy.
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

  /**
   * Server error codes that are a DEFINITIVE admission refusal (audit F06):
   * the server judged this start and said no — kill switch / rollout off,
   * revoked or missing entitlement, wrong learner, invalid request. Each
   * maps to the refusal the caller surfaces and the settlement reason the
   * terminal records. Anything NOT in this map (transport failures, 5xx,
   * unknown codes from a newer server) stays on the queue-and-retry path
   * under the cached policy/entitlement lease.
   */
  private static readonly DEFINITIVE_START_DENIALS: Readonly<
    Record<string, { refusal: FocusBeginRefusal; reason: FocusReleaseReason }>
  > = {
    ENTITLEMENT_DENIED: { refusal: "entitlement_denied", reason: "entitlement_ended" },
    POLICY_DISABLED: { refusal: "policy_not_protected", reason: "policy_disabled" },
    LEARNER_NOT_LINKED: { refusal: "server_denied", reason: "admission_denied" },
    SESSION_REF_MISMATCH: { refusal: "server_denied", reason: "admission_denied" },
    /** Kill switch / tenant rollout off (the route's FOCUS_UNAVAILABLE). */
    FOCUS_UNAVAILABLE: { refusal: "server_denied", reason: "admission_denied" },
    KILL_SWITCH: { refusal: "server_denied", reason: "admission_denied" },
    INVALID: { refusal: "server_denied", reason: "admission_denied" },
  };

  /**
   * Register the durable session with the server. Returns null when the
   * session is registered or durably queued (the caller proceeds), or the
   * refusal result when the server DEFINITIVELY denied admission — in which
   * case the freshly applied protection has already been settled through
   * the ONE settlement primitive (verified release or recovery_required),
   * never left engaged under a refused admission (audit F06).
   */
  private async registerServer(): Promise<{ ok: false; refusal: FocusBeginRefusal } | null> {
    const session = this.session;
    if (!session) return null;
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
      const denial =
        !res.transient && res.code
          ? FocusSessionMachine.DEFINITIVE_START_DENIALS[res.code]
          : undefined;
      if (denial) {
        // The server judged this start and refused it. Local protection is
        // already engaged (ENGAGE FIRST), so it is SETTLED — probed native
        // release with real evidence; recovery_required if unverifiable —
        // and the start is NOT queued: a definitive denial must never
        // become an active offline session.
        this.deps.onEvent?.({ kind: "start_denied", code: res.code as string });
        await this.settle({ reason: denial.reason, outcome: "released" });
        return this.refuse(denial.refusal);
      }
      // Transient (or unknown code): local protection already holds and the
      // operation is durable — queue with the SAME id and let the
      // flush/replay settle it. The start is NEVER dropped for a lost
      // response; the server replays settled ops idempotently. Offline
      // operation stays bounded by the cached policy lease (policy_stale
      // refuses new starts once offlinePolicyLifetimeHours lapses) and the
      // entitlement validUntil window.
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
    return null;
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
      await this.settle({ reason: "adult_release_remote", outcome: "released" });
    }
  }

  /* ---------------------------------------------------------------- */
  /* Terminal flows                                                     */
  /* ---------------------------------------------------------------- */

  private async sendTerminal(
    outcome: FocusTerminalOutcome,
    reason: FocusReleaseReason,
    releaseVerified: boolean,
    releaseEvidence: FocusNativeReleaseEvidence,
    releaseAttempts: number,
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
      releaseEvidence,
      releaseAttempts,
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

  /* ---------------------------------------------------------------- */
  /* THE settlement primitive                                           */
  /*                                                                    */
  /* Every terminal path in this machine — completion, exit and save,   */
  /* local adult release, remote adult release, entitlement ending,     */
  /* max-duration expiry, offline expiry, platform drop, emergency      */
  /* assistance, quarantine and cold-start recovery — goes through      */
  /* settle(). There is no second way to end a session, because a       */
  /* second way is a second set of rules, and the rules are the safety. */
  /* ---------------------------------------------------------------- */

  /** Guard-only capabilities never asserted anything platform-side. */
  private static guardOnly(capability: FocusCapability | null): boolean {
    return capability === null || capability === "in_app_focus_only" || capability === "unavailable";
  }

  /** The capability whose platform protection must actually be released. */
  private effectiveCapability(): FocusCapability | null {
    const s = this.session;
    if (!s) return null;
    return s.verifiedCapability ?? s.requestedCapability;
  }

  /**
   * Whether this settlement must PROBE the platform. A session that ever
   * ISSUED a native engage probes no matter what its capability later
   * degraded to — a pinning dialog confirmed after the machine fell back, or
   * a shield the OS kept through a degrade, is exactly what the guard-only
   * shortcut would otherwise walk past. A session that never asserted (a
   * guard-only policy, or a fallback taken because no platform adapter
   * existed) has observed truth on its side: nothing was ever held.
   */
  private mustProbePlatform(): boolean {
    const s = this.session;
    if (!s) return false;
    // External ownership (audit F08): the OS lock belongs to the legacy v1
    // controller — this session never asserted it and must neither release
    // it nor block on its continued presence (a kept lesson-complete lock is
    // the owner's INTENDED state, not a stranded child). The machine's own
    // scope is the internal guard, which observed truth settles.
    if (s.nativeOwner === "external") return false;
    if (s.platformAsserted) return true;
    return !FocusSessionMachine.guardOnly(this.effectiveCapability());
  }

  /**
   * TRUE while a durable session may still be held by a platform protection
   * nobody could confirm released. Both "held" and "unknown" — and a session
   * that never attempted a release at all — count; only observed evidence of
   * release clears it.
   */
  private nativeProtectionUnresolved(): boolean {
    const s = this.session;
    if (!s) return false;
    if (!this.mustProbePlatform()) return false;
    return s.nativeReleaseEvidence !== "released";
  }

  /** Short, non-identifying tag for a native throw (never a raw message). */
  private static errorTag(err: unknown): string {
    const code = (err as { code?: unknown } | null)?.code;
    if (typeof code === "string" && code.length > 0 && code.length <= 48) return code;
    const name = (err as { name?: unknown } | null)?.name;
    if (typeof name === "string" && name.length > 0 && name.length <= 48) return name;
    return "E_NATIVE_THROW";
  }

  /**
   * ONE native release attempt: issue the release, then INDEPENDENTLY query
   * the platform's own state. The release call's own word is never enough —
   * a module that reports success while the OS still reports the device
   * pinned is exactly the failure this exists to catch.
   *
   * Fail-closed: "released" needs a positive signal AND no signal against
   * it. Any single voice saying the protection is still up wins, because the
   * cost of a wrong "released" is a child locked in a device nobody is
   * coming to help, while the cost of a wrong "held" is a recovery screen
   * with a retry button.
   */
  private async probeNativeRelease(attempt: number): Promise<FocusReleaseAttemptRecord> {
    const at = this.deps.clock.now();

    if (!this.mustProbePlatform()) {
      // The internal guard IS the protection; there is nothing platform-side
      // to release, and that is observed truth, not an assumption.
      return {
        attempt,
        at,
        channel: "guard_only",
        evidence: "released",
        reported: true,
        probed: false,
        error: null,
      };
    }

    if (this.deps.platform === "android" && this.deps.nativeAndroid) {
      const native = this.deps.nativeAndroid;
      let reported: boolean | null = null;
      let error: string | null = null;
      let inlineProbe: boolean | null = null;
      try {
        const res = await native.release();
        if (typeof res.errorCode === "string" && res.errorCode.length > 0) error = res.errorCode;
        // "reported false" means the call ran and READ the protection as
        // still up. A call that failed (errorCode) read nothing — that is
        // null, and the evidence table treats it as no answer, not as held.
        reported =
          res.released === true && res.verified === true ? true : error !== null ? null : false;
        if (res.lockTaskModeState === "LOCK_TASK_MODE_NONE") inlineProbe = false;
        else if (
          res.lockTaskModeState === "LOCK_TASK_MODE_PINNED" ||
          res.lockTaskModeState === "LOCK_TASK_MODE_LOCKED"
        ) {
          inlineProbe = true;
        }
      } catch (err) {
        error = FocusSessionMachine.errorTag(err);
      }
      // The state the release result carried inline is the module's OWN read;
      // it only stands in when the independent query cannot answer.
      let probed: boolean | null = null;
      try {
        const lock = native.getLockState();
        if (lock.lockTaskModeState === "LOCK_TASK_MODE_NONE") probed = false;
        else if (
          lock.lockTaskModeState === "LOCK_TASK_MODE_PINNED" ||
          lock.lockTaskModeState === "LOCK_TASK_MODE_LOCKED"
        ) {
          probed = true;
        }
        // lockTaskModeState null = the OS could not answer.
      } catch (err) {
        if (error === null) error = FocusSessionMachine.errorTag(err);
      }
      if (probed === null) probed = inlineProbe;
      return {
        attempt,
        at,
        channel: "android",
        evidence: FocusSessionMachine.decideEvidence(probed, reported, error),
        reported,
        probed,
        error,
      };
    }

    if (this.deps.platform === "ios" && this.deps.nativeIos) {
      const native = this.deps.nativeIos;
      let reported: boolean | null = null;
      let error: string | null = null;
      try {
        const res = await native.stopShieldedInterval();
        if (res.source === "module_absent") error = "E_MODULE_ABSENT";
        else reported = res.shieldActive === false;
      } catch (err) {
        error = FocusSessionMachine.errorTag(err);
      }
      let probed: boolean | null = null;
      try {
        const state = await native.getShieldState();
        if (state.source !== "module_absent") probed = state.shieldActive === true;
      } catch (err) {
        if (error === null) error = FocusSessionMachine.errorTag(err);
      }
      return {
        attempt,
        at,
        channel: "ios",
        evidence: FocusSessionMachine.decideEvidence(probed, reported, error),
        reported,
        probed,
        error,
      };
    }

    // P0: a NATIVE capability with no matching native adapter in this build
    // or process. Nobody can say the protection is gone, so nobody says it.
    return {
      attempt,
      at,
      channel: "no_adapter",
      evidence: "unknown",
      reported: null,
      probed: null,
      error: "E_NO_NATIVE_ADAPTER",
    };
  }

  /** Native errors that mean "nothing was asked", not "still protected". */
  private static readonly ABSENT_ERRORS: readonly string[] = [
    "E_MODULE_ABSENT",
    "E_NO_NATIVE_ADAPTER",
    "E_FC_UNAVAILABLE",
  ];

  /**
   * The evidence table (see probeNativeRelease). Read top down:
   *
   *  1. the INDEPENDENT query says protected      → held
   *  2. the INDEPENDENT query says clear          → released
   *  3. the adapter/module is absent              → unknown (nobody was asked)
   *  4. the release call's own read says protected → held
   *  5. something threw and no state signal came back → unknown
   *  6. the release call's own read says clear    → released
   *  7. nothing at all                            → unknown
   *
   * The independent query outranks everything because it is the freshest
   * direct read of the OS, made AFTER the release: on Android it is
   * ActivityManager's own lock-task mode, on iOS the shield state read back
   * from the store. The release call's `verified` is the same property read
   * a moment earlier and inside the call that may have thrown, so when the
   * two disagree the later read is the truth — treating a slightly-slow
   * release as "still held" would put a freed device into recovery on every
   * ordinary release.
   *
   * Everything below the query is fail-closed. No definitive query means no
   * authority, and then any negative or missing signal — a throw, an absent
   * module, a module that says it could not verify — is NOT a release.
   */
  private static decideEvidence(
    probed: boolean | null,
    reported: boolean | null,
    error: string | null,
  ): FocusNativeReleaseEvidence {
    if (probed === true) return "held";
    if (probed === false) return "released";
    if (error !== null && FocusSessionMachine.ABSENT_ERRORS.includes(error)) return "unknown";
    if (reported === false) return "held";
    if (error !== null) return "unknown";
    if (reported === true) return "released";
    return "unknown";
  }

  /** Persist ONE attempt into the durable ledger before anything else acts. */
  private async recordAttempt(record: FocusReleaseAttemptRecord): Promise<void> {
    const s = this.session;
    if (!s) return;
    this.session = {
      ...s,
      releaseAttempts: [...s.releaseAttempts, record].slice(-FOCUS_RELEASE_ATTEMPT_LEDGER_LIMIT),
      nativeReleaseEvidence: record.evidence,
      settlement: s.settlement ? { ...s.settlement, attempts: record.attempt } : null,
    };
    await this.deps.storage.save(this.session);
    this.deps.onEvent?.({ kind: "release_attempt", record });
    this.notify();
  }

  /**
   * Walk the CANONICAL transition map to `releasing_platform`, honoring any
   * waypoints the caller asked for. Breadth-first over the contract itself,
   * so a future contract edit cannot leave a state with no settlement route
   * and a hand-written bridge quietly rotting beside it.
   */
  private static routeTo(
    from: FocusSessionState,
    to: FocusSessionState,
  ): FocusSessionState[] | null {
    if (from === to) return [];
    const queue: FocusSessionState[] = [from];
    const cameFrom = new Map<FocusSessionState, FocusSessionState>();
    const seen = new Set<FocusSessionState>([from]);
    while (queue.length > 0) {
      const node = queue.shift() as FocusSessionState;
      for (const next of FOCUS_SESSION_TRANSITIONS[node]) {
        if (seen.has(next)) continue;
        seen.add(next);
        cameFrom.set(next, node);
        if (next === to) {
          const path: FocusSessionState[] = [next];
          let cursor: FocusSessionState = next;
          while (cameFrom.get(cursor) !== undefined && cameFrom.get(cursor) !== from) {
            cursor = cameFrom.get(cursor) as FocusSessionState;
            path.unshift(cursor);
          }
          return path;
        }
        // Never route THROUGH an outcome state.
        if (SETTLEMENT_ROUTE_FORBIDDEN.includes(next)) continue;
        queue.push(next);
      }
    }
    return null;
  }

  private async walk(path: readonly FocusSessionState[]): Promise<void> {
    for (const step of path) await this.transition(step);
  }

  /** Reach `releasing_platform` legally, or report that we cannot. */
  private async enterReleasingPlatform(
    waypoints: readonly FocusSessionState[],
  ): Promise<boolean> {
    for (const waypoint of waypoints) {
      if (this.state === waypoint) continue;
      const leg = FocusSessionMachine.routeTo(this.state, waypoint);
      if (!leg) return false;
      await this.walk(leg);
    }
    if (this.currentState() === "releasing_platform") return true;
    const path = FocusSessionMachine.routeTo(this.currentState(), "releasing_platform");
    if (!path) return false;
    await this.walk(path);
    return this.currentState() === "releasing_platform";
  }

  /**
   * Read `this.state` through a function so TypeScript does not narrow it
   * across an `await` that legitimately reassigns it (every transition does).
   */
  private currentState(): FocusSessionState {
    return this.state;
  }

  /** Persist the platform-asserted flag BEFORE a native engage call. */
  private async markPlatformAsserted(): Promise<void> {
    const s = this.session;
    if (!s || s.platformAsserted) return;
    this.session = { ...s, platformAsserted: true };
    await this.deps.storage.save(this.session);
  }

  /** Android OS lock state, or null when the module could not answer. */
  private readLockState(): {
    isDeviceOwner: boolean;
    lockTaskModeState: "LOCK_TASK_MODE_NONE" | "LOCK_TASK_MODE_PINNED" | "LOCK_TASK_MODE_LOCKED" | null;
    capability: FocusCapability;
  } | null {
    const native = this.deps.nativeAndroid;
    if (!native) return null;
    try {
      return native.getLockState();
    } catch {
      return null;
    }
  }

  /**
   * The protection tier OBSERVED on an external-owner session — display
   * honesty only, never an assertion: the OS state the legacy owner holds
   * right now, or in_app_focus_only when nothing (yet) is engaged/readable.
   */
  private observeExternalCapability(): FocusCapability {
    if (this.deps.platform === "android") {
      const lock = this.readLockState();
      if (lock?.lockTaskModeState === "LOCK_TASK_MODE_LOCKED") {
        return lock.isDeviceOwner ? "managed_android_lock_task" : "android_screen_pinning";
      }
      if (lock?.lockTaskModeState === "LOCK_TASK_MODE_PINNED") return "android_screen_pinning";
    }
    return "in_app_focus_only";
  }

  /**
   * Cold-start orphan probe (no durable session): read the platform state
   * once and record whether anything is HELD with no record behind it.
   * Observation only — surfacing, never clearing (an intentional external
   * kiosk policy looks identical from here).
   */
  private async detectOrphanNativeState(): Promise<void> {
    let evidence: FocusNativeReleaseEvidence | null = null;
    if (this.deps.platform === "android" && this.deps.nativeAndroid) {
      const lock = this.readLockState();
      if (
        lock?.lockTaskModeState === "LOCK_TASK_MODE_PINNED" ||
        lock?.lockTaskModeState === "LOCK_TASK_MODE_LOCKED"
      ) {
        evidence = "held";
      }
    } else if (this.deps.platform === "ios" && this.deps.nativeIos) {
      try {
        const state = await this.deps.nativeIos.getShieldState();
        if (state.source !== "module_absent" && state.shieldActive) evidence = "held";
      } catch {
        /* unreadable → no observation; never invent one */
      }
    }
    if (evidence === "held") {
      this.orphanNativeEvidence = "held";
      this.deps.onEvent?.({ kind: "orphan_native_state", evidence: "held" });
      this.notify();
    }
  }

  /**
   * Emergency release of protection HELD with no durable session. Issues
   * the native release and reports ONLY what an independent re-read then
   * said — settled stays false (there was no operation to settle), and an
   * unclearable hold comes back verified:false so the surface keeps the
   * adult/recovery chrome up instead of claiming freedom.
   */
  private async releaseOrphanNativeProtection(): Promise<FocusSettlementOutcome> {
    const done = (verified: boolean, evidence: FocusNativeReleaseEvidence, attempts: number) => {
      this.orphanNativeEvidence = verified ? null : evidence;
      this.notify();
      return { settled: false, verified, evidence, attempts, state: this.state };
    };

    if (this.deps.platform === "android" && this.deps.nativeAndroid) {
      const before = this.readLockState();
      const heldBefore =
        before?.lockTaskModeState === "LOCK_TASK_MODE_PINNED" ||
        before?.lockTaskModeState === "LOCK_TASK_MODE_LOCKED";
      if (!heldBefore) return done(true, "released", 0);
      this.deps.onEvent?.({ kind: "orphan_native_state", evidence: "held" });
      try {
        await this.deps.nativeAndroid.release();
      } catch {
        /* the independent re-read below is the verdict either way */
      }
      const after = this.readLockState();
      if (after?.lockTaskModeState === "LOCK_TASK_MODE_NONE") return done(true, "released", 1);
      return done(false, after ? "held" : "unknown", 1);
    }

    if (this.deps.platform === "ios" && this.deps.nativeIos) {
      try {
        const state = await this.deps.nativeIos.getShieldState();
        if (state.source === "module_absent" || !state.shieldActive) {
          return done(true, "released", 0);
        }
        this.deps.onEvent?.({ kind: "orphan_native_state", evidence: "held" });
        await this.deps.nativeIos.stopShieldedInterval().catch(() => null);
        const after = await this.deps.nativeIos.getShieldState();
        if (after.source !== "module_absent" && !after.shieldActive) return done(true, "released", 1);
        return done(false, after.source === "module_absent" ? "unknown" : "held", 1);
      } catch {
        return done(false, "unknown", 1);
      }
    }

    // No platform surface: nothing native can be held here.
    return done(true, "released", 0);
  }

  /** The safety valve: retain the session, surface the need for an adult. */
  private async routeToRecovery(): Promise<void> {
    if (this.state === "recovery_required") return;
    if (isFocusSessionTransitionAllowed(this.state, "recovery_required")) {
      await this.transition("recovery_required");
      return;
    }
    const path = FocusSessionMachine.routeTo(this.state, "recovery_required");
    if (path) {
      await this.walk(path);
      return;
    }
    // No legal route at all: set the valve directly rather than pretend. The
    // session record (and therefore the recovery channel) is retained.
    this.state = "recovery_required";
    if (this.session) {
      this.session = { ...this.session, state: "recovery_required" };
      await this.deps.storage.save(this.session);
    }
    this.notify();
  }

  /**
   * Submit the terminal envelope carrying the REAL releaseVerified value.
   *
   * Idempotent by clientOperationId AND by verification: a repeat submission
   * with the same verdict is skipped, a first-verified submission after an
   * unverified one is SENT (that is how a later verified release settles the
   * same operation), and a verified fact is never downgraded by a later
   * unverified read.
   */
  private async submitTerminal(
    record: FocusSettlementRecord,
    verified: boolean,
    evidence: FocusNativeReleaseEvidence,
    attempts: number,
  ): Promise<void> {
    const s = this.session;
    if (!s) return;
    if (record.terminalSubmitted && record.terminalReleaseVerified === verified) return;
    if (record.terminalReleaseVerified === true && !verified) return;
    await this.sendTerminal(record.outcome, record.reason, verified, evidence, attempts);
    const current = this.session;
    if (!current) return;
    this.session = {
      ...current,
      settlement: {
        ...record,
        attempts,
        terminalSubmitted: true,
        terminalReleaseVerified: verified,
      },
    };
    await this.deps.storage.save(this.session);
  }

  /**
   * THE settlement primitive. Duplicate commands collapse onto the in-flight
   * settlement, so a remote release racing an expiry racing an emergency tap
   * produces ONE native release sequence and ONE terminal identity.
   */
  async settle(intent: FocusSettlementIntent): Promise<FocusSettlementOutcome> {
    if (this.settling) return this.settling;
    const run = this.runSettlement(intent);
    this.settling = run;
    try {
      return await run;
    } finally {
      this.settling = null;
    }
  }

  private async runSettlement(intent: FocusSettlementIntent): Promise<FocusSettlementOutcome> {
    const opening = this.session;
    if (!opening) {
      // Nothing durable to settle. Never leave a guard asserted with no
      // record behind it: fall back to idle, which is safe precisely because
      // there is no session whose protection could be unresolved.
      if (this.state !== "idle") {
        const path = FocusSessionMachine.routeTo(this.state, "idle");
        if (path) await this.walk(path);
        else {
          this.state = "idle";
          this.notify();
        }
      }
      return {
        settled: false,
        verified: true,
        evidence: "released",
        attempts: 0,
        state: this.state,
      };
    }

    // 1. Durable settlement intent, written BEFORE the first native call.
    //    The FIRST intent owns the operation identity: a process death or a
    //    duplicate command resumes it instead of minting a second terminal.
    //    A quarantine disposition may upgrade an in-progress settlement (the
    //    device must stay visible to the operator), never the other way.
    const previous = opening.settlement;
    const record: FocusSettlementRecord = previous
      ? {
          ...previous,
          disposition:
            intent.disposition === "quarantined" ? "quarantined" : previous.disposition,
        }
      : {
          outcome: intent.outcome,
          reason: intent.reason,
          disposition: intent.disposition ?? "idle",
          openedAt: this.deps.clock.now(),
          attempts: 0,
          terminalSubmitted: false,
          terminalReleaseVerified: null,
        };
    this.session = { ...opening, releaseReason: record.reason, settlement: record };
    await this.deps.storage.save(this.session);
    this.notify();

    // 2. Reach releasing_platform through a route the CONTRACT allows.
    if (!(await this.enterReleasingPlatform(intent.waypoints ?? []))) {
      await this.routeToRecovery();
      this.deps.onEvent?.({
        kind: "recovery_required",
        reason: record.reason,
        evidence: this.session?.nativeReleaseEvidence ?? "unknown",
        attempts: record.attempts,
      });
      return {
        settled: true,
        verified: false,
        evidence: this.session?.nativeReleaseEvidence ?? "unknown",
        attempts: record.attempts,
        state: this.state,
      };
    }

    // 3. Bounded attempt loop. Every attempt is persisted before the next.
    let attempt = 1;
    let attemptRecord = await this.probeNativeRelease(attempt);
    await this.recordAttempt(attemptRecord);
    while (
      !releaseEvidenceIsVerified(attemptRecord.evidence) &&
      attempt < FOCUS_RELEASE_RETRY.maxAttempts
    ) {
      attempt += 1;
      await this.transition("release_verification_failed");
      const backoff = FOCUS_RELEASE_RETRY.backoffMs[attempt - 1] ?? 0;
      if (backoff > 0 && this.deps.sleep) await this.deps.sleep(backoff);
      await this.transition("releasing_platform");
      attemptRecord = await this.probeNativeRelease(attempt);
      await this.recordAttempt(attemptRecord);
    }
    const evidence = attemptRecord.evidence;
    const verified = releaseEvidenceIsVerified(evidence);

    // 4. Submit the terminal with the REAL value — verified or not.
    const live = this.session?.settlement ?? record;
    await this.submitTerminal(live, verified, evidence, attempt);

    // 5. Land where the evidence says, never where the caller hoped.
    if (!verified) {
      if (this.state !== "release_verification_failed") {
        await this.transition("release_verification_failed");
      }
      await this.transition("recovery_required");
      this.deps.onEvent?.({ kind: "recovery_required", reason: record.reason, evidence, attempts: attempt });
      return { settled: true, verified: false, evidence, attempts: attempt, state: this.state };
    }

    this.deps.onEvent?.({ kind: "released", reason: record.reason, verified: true });
    await this.transition("released");
    if (record.disposition === "quarantined") {
      // Quarantine is NOT a verified-release synonym: the device released,
      // and it ALSO stops claiming protection until it passes a fresh check.
      // The session record survives so the operator surfaces keep seeing it.
      await this.transition("quarantined");
      return { settled: true, verified: true, evidence, attempts: attempt, state: this.state };
    }
    await this.transition("idle");
    this.degradedCause = null;
    this.reconciliationDelayed = false;
    return { settled: true, verified: true, evidence, attempts: attempt, state: this.state };
  }

  /**
   * Re-run the OPEN settlement — the recovery screen's "try again", the
   * foreground watchdog, and the adult recovery rail all land here. Idempotent
   * by construction: it resumes the persisted settlement record, so a release
   * that finally verifies settles the SAME clientOperationId as verified.
   */
  async retrySettlement(): Promise<FocusSettlementOutcome> {
    const s = this.session;
    if (!s) {
      return { settled: false, verified: true, evidence: "released", attempts: 0, state: this.state };
    }
    const open = s.settlement;
    return this.settle({
      reason: open?.reason ?? s.releaseReason ?? "recovery",
      outcome: open?.outcome ?? "released",
      disposition: open?.disposition ?? "idle",
    });
  }

  /** Verified completion of the protected activity. */
  async complete(): Promise<void> {
    if (!this.isProtected()) return;
    await this.settle({ reason: "completed", outcome: "completed" });
  }

  /** Learner exit-and-save (session end). Always releases the v2 session. */
  async endEarly(): Promise<void> {
    if (!this.isProtected()) return;
    await this.settle({ reason: "session_end", outcome: "released" });
  }

  /**
   * Adult release — authenticated identity (local) or remote command.
   * Returns the REAL settlement outcome so the command rail can submit the
   * platform evidence (audit F05), or null when there was nothing to settle.
   */
  async adultRelease(kind: "local" | "remote"): Promise<FocusSettlementOutcome | null> {
    // An adult release arriving while the machine is already in a release or
    // recovery state is not a no-op — it is the recovery rail working. It
    // resumes the OPEN settlement (same clientOperationId), which is exactly
    // what a remote command sent for a settled-but-unverified session, or a
    // parent tapping release on the recovery screen, is asking for.
    if (
      this.state === "recovery_required" ||
      this.state === "release_verification_failed" ||
      this.state === "releasing_platform"
    ) {
      return this.retrySettlement();
    }
    if (!this.isProtected()) return null;
    // The remote command rail (requested -> delivered) is expressed as
    // settlement WAYPOINTS rather than transitions taken before the call, so
    // a duplicate command collapses onto the in-flight settlement instead of
    // trying to walk the rail again from releasing_platform.
    return this.settle({
      reason: kind === "remote" ? "adult_release_remote" : "adult_release_local",
      outcome: "released",
      waypoints: kind === "remote" ? ["release_requested", "release_delivered"] : undefined,
    });
  }

  /**
   * Emergency assistance — ALWAYS allowed, no adult auth, audited via the
   * emitted event + terminal record. Releases immediately.
   */
  async emergencyRelease(): Promise<FocusSettlementOutcome> {
    this.deps.onEvent?.({ kind: "emergency_release" });
    if (!this.session) {
      // No durable session — but empty storage is NOT evidence of release
      // (audit F08): a crashed process or wiped store can leave the OS
      // still pinning/shielding with no record behind it. An emergency ask
      // is the one moment clearing that is unambiguously right, so PROBE
      // the platform and actually release anything found held, reporting
      // only what the OS then said.
      return this.releaseOrphanNativeProtection();
    }
    // Emergency runs the SAME primitive as every other terminal path. It
    // never abandons an unverified release, and it never clears the durable
    // recovery state — an unverified emergency release lands in
    // recovery_required with the session (and the adult channel) intact.
    return this.settle({ reason: "recovery", outcome: "released" });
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
      // and capability become honestly reduced. The reduction is PERSISTED
      // before this returns, including during a break — a drop that only
      // lived in memory evaporated on process death and the session came
      // back claiming the tier the platform had already dropped.
      this.degradedCause = cause;
      if (this.session) {
        this.session = {
          ...this.session,
          verifiedCapability: "in_app_focus_only",
          degradedCause: cause,
        };
        await this.deps.storage.save(this.session);
      }
      this.deps.onEvent?.({ kind: "degraded", cause });
      if (this.state === "break") {
        // Stays break (the learner keeps their break); degrades on return.
        this.notify();
        return;
      }
      await this.transition("degraded");
      return;
    }
    // Policy forbids reduced protection → safe settlement (never strand).
    await this.settle({ reason: "recovery", outcome: "released" });
  }

  /* ---------------------------------------------------------------- */
  /* Deadlines (lazy expiry — the no-stranded-child guarantee)          */
  /* ---------------------------------------------------------------- */

  async checkDeadline(nowMs?: number): Promise<void> {
    const now = nowMs ?? this.deps.clock.now();
    const session = this.session;
    if (!session) return;
    // A pinning confirmation the learner never answers must not hang the
    // machine: past the honest 10s window, read the OS truth once and let
    // confirmPlatform verify or fall back per policy (the design's
    // "we'll start with in-app protection instead and tell you honestly").
    if (
      this.state === "awaiting_platform_confirmation" &&
      now >= session.startedAt + FOCUS_AWAITING_CONFIRMATION_TIMEOUT_MS
    ) {
      await this.confirmPlatform({ timedOut: true });
      return;
    }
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
      await this.settle({
        reason: "max_duration",
        outcome: "expired",
        waypoints: ["expired"],
      });
    }
  }

  /** Entitlement resolver says the grant ended — release safely, never strand. */
  async entitlementEnded(): Promise<void> {
    if (!this.isProtected()) return;
    await this.settle({ reason: "entitlement_ended", outcome: "released" });
  }

  /* ---------------------------------------------------------------- */
  /* Quarantine (server command)                                        */
  /* ---------------------------------------------------------------- */

  /**
   * Server quarantine command. Quarantine is NOT a verified release and
   * never claims to be one: it runs the SAME settlement primitive, submits
   * the terminal with whatever the platform actually reported, and only
   * lands `quarantined` when the release verified. An unverified quarantine
   * lands in recovery_required with the quarantine disposition retained, so
   * the device quarantines the moment the release finally verifies.
   */
  async quarantine(): Promise<void> {
    if (this.state === "quarantined") return;
    if (!this.session) {
      // No durable session to release: record the quarantine directly.
      if (isFocusSessionTransitionAllowed(this.state, "quarantined")) {
        await this.transition("quarantined");
      }
      return;
    }
    if (this.state === "break") {
      this.breakEndsAt = null;
      await this.transition(this.degradedCause ? "degraded" : "active");
    }
    await this.settle({
      reason: "quarantined",
      outcome: "overridden",
      disposition: "quarantined",
    });
  }

  /**
   * Operator lifted the quarantine after a passed re-check. The session
   * record only clears when the platform protection is RESOLVED — a
   * quarantined session whose release was never verified stays in recovery,
   * because clearing it would delete the adult recovery channel.
   */
  async clearQuarantine(): Promise<void> {
    if (this.state !== "quarantined") return;
    if (this.nativeProtectionUnresolved()) {
      await this.routeToRecovery();
      return;
    }
    // transition() clears the durable record and refuses to move if the
    // clear fails, so a lifted quarantine that could not be written stays
    // quarantined rather than silently reappearing on the next cold start.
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
    if (!persisted) {
      // Empty storage is an observation gap, not a release: probe the
      // platform for protection nobody has a record of (audit F08). HELD
      // is surfaced (event + snapshot) and NOT cleared automatically — it
      // may be an intentional external/fleet kiosk policy; the emergency
      // rail clears it on an explicit ask.
      await this.detectOrphanNativeState();
      return;
    }
    const now = this.deps.clock.now();
    this.session = persisted;
    this.state = persisted.state;
    this.degradedCause = persisted.degradedCause;
    this.notify();

    // Terminal leftovers. A `released`/`expired` record whose native release
    // was never CONFIRMED is not cleanup — the device may still be held, so
    // it resumes the open settlement instead of dropping the record (and the
    // adult recovery channel with it).
    if (persisted.state === "released" || persisted.state === "expired") {
      if (this.nativeProtectionUnresolved()) {
        await this.retrySettlement();
        return;
      }
      if (await this.deps.storage.save(null)) {
        this.session = null;
        this.state = "idle";
      }
      this.notify();
      return;
    }
    if (persisted.state === "quarantined") {
      // A quarantined record with unresolved native protection still needs a
      // verified release; the quarantine disposition survives the retry.
      if (this.nativeProtectionUnresolved()) await this.retrySettlement();
      return;
    }

    // Past the local deadline while we were dead → offline lazy expiry,
    // through the ONE primitive: released only on verified evidence,
    // recovery_required (session retained) on false or unknown.
    if (now > persisted.localDeadline) {
      await this.settle({
        reason: "offline_deadline",
        outcome: "expired",
        waypoints: ["expired"],
      });
      return;
    }

    // Mid-release states → resume the SAME settlement (same operation id).
    if (
      persisted.state === "releasing_platform" ||
      persisted.state === "release_verification_failed" ||
      persisted.state === "recovery_required"
    ) {
      await this.retrySettlement();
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
    // External owner re-engages its own lock (audit F08): the machine
    // re-asserting here would make it a second controller of the same OS
    // protection. Refresh the OBSERVED tier for honest display instead.
    if (session.nativeOwner === "external") {
      if (this.isProtected()) {
        const observed = this.observeExternalCapability();
        if (observed !== session.verifiedCapability) {
          this.session = { ...session, verifiedCapability: observed, state: this.state };
          await this.deps.storage.save(this.session);
          this.notify();
        }
      }
      return;
    }
    const engagable =
      this.isProtected() || this.state === "engaging_platform_protection";
    if (!engagable) return;
    if (this.state === "degraded") return; // guard-only already; nothing to re-assert
    const capability = session.verifiedCapability ?? session.requestedCapability;
    if (capability === "in_app_focus_only" || capability === "unavailable") return;

    if (this.deps.platform === "android" && this.deps.nativeAndroid) {
      await this.markPlatformAsserted();
      // Same binding as the first engage: a re-assert refreshes the native
      // deadline record for the SAME operation (and a past-deadline
      // re-assert self-releases through the native watchdog immediately).
      const result = await this.deps.nativeAndroid
        .engage(capability, {
          operationId: session.clientOperationId,
          deadlineEpochMs: session.localDeadline,
        })
        .catch(() => null);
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
      // Past the deadline there is nothing to re-assert — the OS rejects a
      // past deadline, and the expiry path is what should run.
      if (session.localDeadline <= this.deps.clock.now()) return;
      try {
        const state = await this.deps.nativeIos.getShieldState();
        if (state.source !== "module_absent" && state.shieldActive) return;
        await this.markPlatformAsserted();
        const reAsserted = await this.deps.nativeIos.startShieldedInterval({
          deadlineEpochMs: session.localDeadline,
          operationId: session.clientOperationId,
        });
        // VERIFY the re-assertion. The old code issued the call and returned,
        // so an iOS shield that came back shieldActive:false left the session
        // claiming a protection tier the OS had refused.
        if (reAsserted.source !== "module_absent" && reAsserted.shieldActive === true) {
          this.session = {
            ...session,
            verifiedCapability: session.verifiedCapability ?? "ios_family_controls",
            state: this.state,
          };
          await this.deps.storage.save(this.session);
          this.notify();
          return;
        }
        if (this.isProtected()) await this.handlePlatformDrop("shield_removed");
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
    // transition() owns the durable clear, so a storage failure keeps the
    // record instead of losing it in memory while it survives on disk.
    if (this.state !== "idle") await this.transition("idle");
    else if (this.session) {
      if (await this.deps.storage.save(null)) this.session = null;
    }
    return this.refuse(refusal);
  }
}
