/**
 * Shared DI harness for the AIVO Focus SETTLEMENT test matrix.
 *
 * focus-machine.test.ts owns its own harness for the pre-existing lifecycle
 * suite; this one exists because the release-safety matrix needs things that
 * harness deliberately does not model: a native adapter that can be ABSENT, a
 * native state query that can disagree with the release call, calls that
 * throw, a storage layer that can fail, a queue that can be unavailable, and
 * a clock that can jump. Every one of those is a documented P0 fault mode.
 *
 * Pure and dependency-free (node --experimental-strip-types); the only import
 * is the machine under test and the drift-locked contract mirror.
 */
import {
  FocusSessionMachine,
  type FocusMachineDeps,
  type FocusMachineEvent,
  type FocusNativeAndroid,
  type FocusNativeIos,
} from "../../focus/focusSessionMachine.ts";
import {
  normalizePersistedFocusSession,
  type FocusEntitlementResolution,
  type FocusPolicyConfig,
  type FocusSessionStartRequest,
  type FocusSessionTerminalRequest,
  type PersistedFocusSession,
} from "../../focus/contract.ts";

export const BASE_POLICY: FocusPolicyConfig = {
  enabled: true,
  protectedSessionTypes: [
    "tutor_lesson",
    "tutor_homework",
    "homework",
    "quiz",
    "baseline_assessment",
  ],
  internalGuardRequired: true,
  requiredCapability: "managed_android_lock_task",
  reducedProtectionAllowed: "never",
  screenPinningAllowed: true,
  iosShieldsRequired: true,
  guidedAccess: "recommended",
  maxSessionMinutes: 45,
  breakAllowance: { count: 2, minutes: 5 },
  releaseRoles: ["parent", "teacher"],
  offlinePolicyLifetimeHours: 72,
  minAppVersion: "",
  minAivoosVersion: "",
  accessibilityAllowances: ["system_accessibility_settings"],
  schedule: [],
  notificationBehavior: "allow_priority",
};

export const GRANTED: FocusEntitlementResolution = {
  granted: true,
  decision: "consumer_active",
  source: "stripe",
  status: "active",
  validUntil: null,
  reconciliationDelayed: false,
};

export type LockTaskMode =
  | "LOCK_TASK_MODE_NONE"
  | "LOCK_TASK_MODE_PINNED"
  | "LOCK_TASK_MODE_LOCKED";

/** Every knob the fault matrix turns. Mutate between calls. */
export interface FocusFaults {
  /** Native module present at all? false makes the adapter itself null. */
  androidAdapter: boolean;
  iosAdapter: boolean;
  /** engage() outcome. */
  engageVerified: boolean;
  engageCapability: PersistedFocusSession["requestedCapability"];
  engageLockState: LockTaskMode | null;
  engageRecoverable: boolean;
  engageThrows: boolean;
  /** release() outcome. */
  releaseVerified: boolean;
  releaseLockState: LockTaskMode | null | undefined;
  releaseErrorCode: string | null;
  releaseThrows: boolean;
  /** getLockState() outcome — the INDEPENDENT query. */
  lockStateMode: LockTaskMode | null;
  /**
   * Consumed one entry per getLockState() call before falling back to
   * lockStateMode — the only way to model a device whose OS answer CHANGES
   * between the confirmation read and the release read.
   */
  lockStateSequence: Array<LockTaskMode | null>;
  lockStateThrows: boolean;
  isDeviceOwner: boolean;
  /** iOS. */
  iosAuthorization: "notDetermined" | "approved_child" | "approved_individual" | "denied" | "restricted";
  iosStartShieldActive: boolean;
  iosStartThrows: boolean;
  iosStopShieldActive: boolean;
  iosStopSource: "os_query" | "module_absent";
  iosStopThrows: boolean;
  iosGetShieldActive: boolean;
  iosGetSource: "os_query" | "module_absent";
  iosGetThrows: boolean;
  /** Server + durability. */
  startOk: boolean;
  terminalOk: boolean;
  queueOk: boolean;
  storageOk: boolean;
}

export function defaultFaults(): FocusFaults {
  return {
    androidAdapter: true,
    iosAdapter: true,
    engageVerified: true,
    engageCapability: "managed_android_lock_task",
    engageLockState: "LOCK_TASK_MODE_LOCKED",
    engageRecoverable: false,
    engageThrows: false,
    releaseVerified: true,
    releaseLockState: "LOCK_TASK_MODE_NONE",
    releaseErrorCode: null,
    releaseThrows: false,
    lockStateMode: "LOCK_TASK_MODE_NONE",
    lockStateSequence: [],
    lockStateThrows: false,
    isDeviceOwner: true,
    iosAuthorization: "approved_child",
    iosStartShieldActive: true,
    iosStartThrows: false,
    iosStopShieldActive: false,
    iosStopSource: "os_query",
    iosStopThrows: false,
    iosGetShieldActive: false,
    iosGetSource: "os_query",
    iosGetThrows: false,
    startOk: true,
    terminalOk: true,
    queueOk: true,
    storageOk: true,
  };
}

export class NativeThrew extends Error {
  readonly code: string;
  constructor(code: string) {
    super(code);
    this.name = "NativeThrew";
    this.code = code;
  }
}

export interface Harness {
  machine: FocusSessionMachine;
  faults: FocusFaults;
  now: { value: number };
  log: string[];
  events: FocusMachineEvent[];
  transitions: Array<{ from: string; to: string }>;
  queue: Map<string, FocusSessionStartRequest | FocusSessionTerminalRequest>;
  stored: { raw: string | null };
  startCalls: FocusSessionStartRequest[];
  terminalCalls: FocusSessionTerminalRequest[];
  setPolicy(config: Partial<FocusPolicyConfig> | null): void;
  setEntitlement(e: FocusEntitlementResolution | null): void;
  /** The durable record exactly as a fresh process would read it back. */
  persisted(): PersistedFocusSession | null;
  /** True once a terminal with releaseVerified:false has been submitted. */
  readonly sawUnverifiedFinal: boolean;
}

export interface HarnessOptions {
  policy?: Partial<FocusPolicyConfig> | null;
  policyFresh?: boolean;
  entitlement?: FocusEntitlementResolution | null;
  platform?: "android" | "ios" | "none";
  /** Seed the store the way a previous process left it (raw JSON). */
  storedRaw?: string | null;
  storedSession?: PersistedFocusSession | null;
  faults?: Partial<FocusFaults>;
  identity?: { tenantId: string; deviceId: string } | null;
  uuidPrefix?: string;
  /**
   * Carry a durable outbox across a simulated process restart. The real
   * OfflineOutbox lives in SecureStore, so queued start/terminal ops survive
   * process death — a harness that dropped them would make a lost operation
   * look like normal behaviour.
   */
  carryQueue?: Map<string, FocusSessionStartRequest | FocusSessionTerminalRequest>;
  /** Record retry backoffs (the machine's injected sleep) without waiting. */
  sleepLog?: number[];
}

export function makeHarness(options: HarnessOptions = {}): Harness {
  const faults: FocusFaults = { ...defaultFaults(), ...(options.faults ?? {}) };
  const now = { value: 1_000_000 };
  const log: string[] = [];
  const events: FocusMachineEvent[] = [];
  const transitions: Array<{ from: string; to: string }> = [];
  const queue =
    options.carryQueue ?? new Map<string, FocusSessionStartRequest | FocusSessionTerminalRequest>();
  const startCalls: FocusSessionStartRequest[] = [];
  const terminalCalls: FocusSessionTerminalRequest[] = [];
  const stored: { raw: string | null } =
    options.storedRaw !== undefined
      ? { raw: options.storedRaw }
      : { raw: options.storedSession ? JSON.stringify(options.storedSession) : null };

  let policyConfig: FocusPolicyConfig | null =
    options.policy === null ? null : { ...BASE_POLICY, ...(options.policy ?? {}) };
  let entitlement: FocusEntitlementResolution | null =
    options.entitlement === undefined ? { ...GRANTED } : options.entitlement;

  const platform = options.platform ?? "android";

  const nativeAndroid: FocusNativeAndroid | null =
    platform === "android" && faults.androidAdapter
      ? {
          async engage(requested) {
            log.push(`native.engage:${requested}`);
            if (faults.engageThrows) throw new NativeThrew("E_LESSON_LOCK_START");
            return {
              verified: faults.engageVerified,
              capability: faults.engageCapability,
              lockTaskModeState: faults.engageLockState,
              isDeviceOwner: faults.isDeviceOwner,
              errorCode: faults.engageVerified ? null : "E_ENGAGE_VERIFY_FAILED",
              recoverable: faults.engageRecoverable,
            };
          },
          async release() {
            log.push("native.release");
            if (faults.releaseThrows) throw new NativeThrew("E_LESSON_LOCK_STOP");
            return {
              released: true,
              verified: faults.releaseVerified,
              lockTaskModeState: faults.releaseLockState,
              errorCode: faults.releaseErrorCode,
            };
          },
          getLockState() {
            log.push("native.getLockState");
            if (faults.lockStateThrows) throw new NativeThrew("E_LOCK_STATE");
            const mode = faults.lockStateSequence.length
              ? (faults.lockStateSequence.shift() as LockTaskMode | null)
              : faults.lockStateMode;
            return {
              isDeviceOwner: faults.isDeviceOwner,
              lockTaskModeState: mode,
              capability: mode === null ? "unavailable" : faults.engageCapability,
            };
          },
        }
      : null;

  const nativeIos: FocusNativeIos | null =
    platform === "ios" && faults.iosAdapter
      ? {
          async getAuthorizationStatus() {
            return faults.iosAuthorization;
          },
          async startShieldedInterval() {
            log.push("ios.start");
            if (faults.iosStartThrows) throw new NativeThrew("E_FC_UNAVAILABLE");
            return {
              shieldActive: faults.iosStartShieldActive,
              scheduleActive: faults.iosStartShieldActive,
              source: "os_query" as const,
            };
          },
          async stopShieldedInterval() {
            log.push("ios.stop");
            if (faults.iosStopThrows) throw new NativeThrew("E_FC_STOP");
            return { shieldActive: faults.iosStopShieldActive, source: faults.iosStopSource };
          },
          async getShieldState() {
            log.push("ios.getShieldState");
            if (faults.iosGetThrows) throw new NativeThrew("E_FC_QUERY");
            return { shieldActive: faults.iosGetShieldActive, source: faults.iosGetSource };
          },
        }
      : null;

  let uuidCounter = 0;
  const prefix = options.uuidPrefix ?? "op";

  const deps: FocusMachineDeps = {
    clock: { now: () => now.value },
    uuid: () => `${prefix}-${++uuidCounter}`,
    platform,
    policy: () =>
      policyConfig
        ? {
            config: policyConfig,
            version: 7,
            checksum: "c0ffee",
            fresh: options.policyFresh ?? true,
          }
        : null,
    entitlement: () => entitlement,
    identity: () =>
      options.identity === undefined ? { tenantId: "t-1", deviceId: "dev-1" } : options.identity,
    nativeAndroid,
    nativeIos,
    api: {
      async start(req) {
        log.push(`api.start:${req.clientOperationId}`);
        startCalls.push(req);
        if (!faults.startOk) return { ok: false, transient: true };
        return {
          ok: true,
          data: {
            serverSessionId: `srv-${req.clientOperationId}`,
            replayed: false,
            settledOutcome: null,
            serverTime: new Date(now.value).toISOString(),
          },
        };
      },
      async terminal(req) {
        log.push(`api.terminal:${req.clientOperationId}:${req.releaseVerified}`);
        terminalCalls.push(structuredClone(req));
        if (!faults.terminalOk) return { ok: false, transient: true };
        return {
          ok: true,
          data: {
            serverSessionId: req.serverSessionId ?? `srv-${req.clientOperationId}`,
            settled: true,
            outcome: req.outcome,
            releaseVerified: req.releaseVerified,
            recoveryRequired: !req.releaseVerified,
            serverTime: new Date(now.value).toISOString(),
          },
        };
      },
    },
    queue: {
      async enqueueStart(req) {
        if (!faults.queueOk) throw new Error("queue unavailable");
        const id = `focus-start:${req.clientOperationId}`;
        if (!queue.has(id)) queue.set(id, req);
        log.push(`queue.start:${req.clientOperationId}`);
      },
      async enqueueTerminal(req) {
        if (!faults.queueOk) throw new Error("queue unavailable");
        const id = `focus-terminal:${req.clientOperationId}`;
        // The outbox de-dupes by stable id; a LATER terminal for the same
        // operation replaces the body so an upgraded verdict is what flushes.
        queue.set(id, structuredClone(req));
        log.push(`queue.terminal:${req.clientOperationId}:${req.releaseVerified}`);
      },
    },
    sleep: options.sleepLog
      ? async (ms) => {
          options.sleepLog?.push(ms);
        }
      : undefined,
    storage: {
      async load() {
        if (stored.raw === null) return null;
        try {
          return normalizePersistedFocusSession(JSON.parse(stored.raw));
        } catch {
          return null;
        }
      },
      async save(session) {
        if (!faults.storageOk) return false;
        stored.raw = session === null ? null : JSON.stringify(session);
        return true;
      },
    },
    onEvent(event) {
      events.push(event);
      if (event.kind === "transition") transitions.push({ from: event.from, to: event.to });
    },
  };

  const harness = {
    machine: new FocusSessionMachine(deps),
    faults,
    now,
    log,
    events,
    transitions,
    queue,
    stored,
    startCalls,
    terminalCalls,
    setPolicy(config) {
      policyConfig = config === null ? null : { ...BASE_POLICY, ...config };
    },
    setEntitlement(e) {
      entitlement = e;
    },
    persisted() {
      if (stored.raw === null) return null;
      try {
        return normalizePersistedFocusSession(JSON.parse(stored.raw));
      } catch {
        return null;
      }
    },
    get sawUnverifiedFinal() {
      return terminalCalls.some((t) => t.releaseVerified === false);
    },
  };
  return harness;
}

export const BEGIN = {
  learnerId: "l-1",
  sessionType: "tutor_lesson" as const,
  sessionRef: "lesson-1",
};

/**
 * Restart the process: a NEW machine over the SAME durable storage, with the
 * fault knobs the caller wants for the new life.
 */
export function restart(h: Harness, options: HarnessOptions = {}): Harness {
  return makeHarness({
    ...options,
    storedRaw: h.stored.raw,
    // The durable outbox survives process death, exactly as SecureStore does.
    carryQueue: options.carryQueue ?? h.queue,
    uuidPrefix: options.uuidPrefix ?? "op2",
  });
}
