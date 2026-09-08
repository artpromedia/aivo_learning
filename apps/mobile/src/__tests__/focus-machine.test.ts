/**
 * FocusSessionMachine unit tests — DI harness per the lesson-lock tests.
 * Covers: transition legality against the CANONICAL contract map,
 * engage-first offline, verified-only honesty (incl. PINNED downgrade),
 * response-loss idempotency + out-of-order terminal settlement, lazy local
 * deadline expiry (offline included), entitlement expiry mid-session,
 * degraded runtime paths per policy, break allowance, remote release,
 * quarantine, and process-restart recovery re-engaging idempotently.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import * as canonicalSession from "../../../../packages/focus-contract/dist/session.js";
import {
  FocusSessionMachine,
  type FocusMachineDeps,
} from "../focus/focusSessionMachine.ts";
import type {
  FocusEntitlementResolution,
  FocusPolicyConfig,
  FocusSessionStartRequest,
  FocusSessionTerminalRequest,
  PersistedFocusSession,
} from "../focus/contract.ts";

/* ------------------------------- harness --------------------------- */

const BASE_POLICY: FocusPolicyConfig = {
  enabled: true,
  protectedSessionTypes: ["tutor_lesson", "tutor_homework", "homework", "quiz", "baseline_assessment"],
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

const GRANTED: FocusEntitlementResolution = {
  granted: true,
  decision: "consumer_active",
  source: "stripe",
  status: "active",
  validUntil: null,
  reconciliationDelayed: false,
};

interface Harness {
  machine: FocusSessionMachine;
  now: { value: number };
  log: string[];
  transitions: Array<{ from: string; to: string }>;
  queue: Map<string, FocusSessionStartRequest | FocusSessionTerminalRequest>;
  stored: { session: PersistedFocusSession | null };
  startCalls: FocusSessionStartRequest[];
  terminalCalls: FocusSessionTerminalRequest[];
  engageBindings: Array<{ operationId: string; deadlineEpochMs: number | null } | undefined>;
  setPolicy(config: Partial<FocusPolicyConfig> | null): void;
  setEntitlement(e: FocusEntitlementResolution | null): void;
  android: {
    engageResult: () => {
      verified: boolean;
      capability: "aivoos_verified" | "managed_android_lock_task" | "android_screen_pinning" | "in_app_focus_only" | "unavailable";
      lockTaskModeState: "LOCK_TASK_MODE_NONE" | "LOCK_TASK_MODE_PINNED" | "LOCK_TASK_MODE_LOCKED" | null;
      isDeviceOwner: boolean;
      errorCode: string | null;
      recoverable: boolean;
    };
    releaseVerified: () => boolean;
    lockState: () => {
      isDeviceOwner: boolean;
      lockTaskModeState: "LOCK_TASK_MODE_NONE" | "LOCK_TASK_MODE_PINNED" | "LOCK_TASK_MODE_LOCKED" | null;
      capability: "managed_android_lock_task" | "android_screen_pinning" | "unavailable" | "in_app_focus_only";
    };
  };
  net: { startOk: boolean; terminalOk: boolean; startDenialCode: string | null };
}

function makeHarness(overrides: {
  policy?: Partial<FocusPolicyConfig> | null;
  policyFresh?: boolean;
  entitlement?: FocusEntitlementResolution | null;
  platform?: "android" | "ios" | "none";
  storedSession?: PersistedFocusSession | null;
} = {}): Harness {
  const now = { value: 1_000_000 };
  const log: string[] = [];
  const transitions: Array<{ from: string; to: string }> = [];
  const queue = new Map<string, FocusSessionStartRequest | FocusSessionTerminalRequest>();
  const stored = { session: overrides.storedSession ?? null };
  const startCalls: FocusSessionStartRequest[] = [];
  const terminalCalls: FocusSessionTerminalRequest[] = [];
  const engageBindings: Array<{ operationId: string; deadlineEpochMs: number | null } | undefined> = [];

  let policyConfig: FocusPolicyConfig | null =
    overrides.policy === null ? null : { ...BASE_POLICY, ...(overrides.policy ?? {}) };
  let entitlement: FocusEntitlementResolution | null =
    overrides.entitlement === undefined ? { ...GRANTED } : overrides.entitlement;

  const android = {
    engageResult: () => ({
      verified: true,
      capability: "managed_android_lock_task" as const,
      lockTaskModeState: "LOCK_TASK_MODE_LOCKED" as const,
      isDeviceOwner: true,
      errorCode: null,
      recoverable: false,
    }),
    releaseVerified: () => true,
    lockState: () => ({
      isDeviceOwner: true,
      lockTaskModeState: "LOCK_TASK_MODE_NONE" as const,
      capability: "managed_android_lock_task" as const,
    }),
  };
  const net = { startOk: true, terminalOk: true, startDenialCode: null as string | null };

  let uuidCounter = 0;
  const deps: FocusMachineDeps = {
    clock: { now: () => now.value },
    uuid: () => `op-${++uuidCounter}`,
    platform: overrides.platform ?? "android",
    policy: () =>
      policyConfig
        ? { config: policyConfig, version: 7, checksum: "c0ffee", fresh: overrides.policyFresh ?? true }
        : null,
    entitlement: () => entitlement,
    identity: () => ({ tenantId: "t-1", deviceId: "dev-1" }),
    nativeAndroid:
      (overrides.platform ?? "android") === "android"
        ? {
            async engage(requested, session) {
              log.push(`native.engage:${requested}`);
              engageBindings.push(session);
              return android.engageResult();
            },
            async release() {
              log.push("native.release");
              return { released: true, verified: android.releaseVerified() };
            },
            getLockState: () => android.lockState(),
          }
        : null,
    nativeIos: null,
    api: {
      async start(req) {
        log.push(`api.start:${req.clientOperationId}`);
        startCalls.push(req);
        if (net.startDenialCode) return { ok: false, transient: false, code: net.startDenialCode };
        if (!net.startOk) return { ok: false, transient: true };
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
        log.push(`api.terminal:${req.clientOperationId}`);
        terminalCalls.push(req);
        if (!net.terminalOk) return { ok: false, transient: true };
        return {
          ok: true,
          data: {
            serverSessionId: req.serverSessionId ?? `srv-${req.clientOperationId}`,
            settled: true,
            outcome: req.outcome,
            serverTime: new Date(now.value).toISOString(),
          },
        };
      },
    },
    queue: {
      async enqueueStart(req) {
        // Mirrors OfflineOutbox.enqueue: de-dupe by stable id, NEVER dropped.
        const id = `focus-start:${req.clientOperationId}`;
        if (!queue.has(id)) queue.set(id, req);
        log.push(`queue.start:${req.clientOperationId}`);
      },
      async enqueueTerminal(req) {
        const id = `focus-terminal:${req.clientOperationId}`;
        if (!queue.has(id)) queue.set(id, req);
        log.push(`queue.terminal:${req.clientOperationId}`);
      },
    },
    storage: {
      async load() {
        return stored.session;
      },
      async save(session) {
        stored.session = session;
        return true;
      },
    },
    onEvent(event) {
      if (event.kind === "transition") transitions.push({ from: event.from, to: event.to });
    },
  };

  return {
    machine: new FocusSessionMachine(deps),
    now,
    log,
    transitions,
    queue,
    stored,
    startCalls,
    terminalCalls,
    engageBindings,
    setPolicy(config) {
      policyConfig = config === null ? null : { ...BASE_POLICY, ...config };
    },
    setEntitlement(e) {
      entitlement = e;
    },
    android,
    net,
  };
}

const beginInput = { learnerId: "l-1", sessionType: "tutor_lesson" as const, sessionRef: "lesson-1" };

/* ------------------------------- tests ----------------------------- */

test("happy path: verified engage → registered → active; all transitions legal", async () => {
  const h = makeHarness();
  const res = await h.machine.begin(beginInput);
  assert.equal(res.ok, true);
  const snap = h.machine.snapshot();
  assert.equal(snap.state, "active");
  assert.equal(snap.session?.verifiedCapability, "managed_android_lock_task");
  assert.equal(snap.session?.serverSessionId, "srv-op-1");
  await h.machine.complete();
  assert.equal(h.machine.snapshot().state, "idle");
  // EVERY transition the machine took must be in the canonical contract map.
  for (const { from, to } of h.transitions) {
    assert.ok(
      canonicalSession.isFocusSessionTransitionAllowed(from, to),
      `illegal transition taken: ${from} → ${to}`,
    );
  }
  assert.ok(h.transitions.length >= 8, "expected a full transition trail");
});

test("the native engage carries the session binding: operation id + the session's absolute deadline (audit F09)", async () => {
  const h = makeHarness();
  const res = await h.machine.begin(beginInput);
  assert.equal(res.ok, true);
  const session = h.machine.snapshot().session;
  assert.ok(session);
  assert.equal(h.engageBindings.length, 1);
  // The NATIVE layer must hold the same operation + deadline the machine
  // persisted, so expiry cleanup survives a hung or dead JS runtime.
  assert.deepEqual(h.engageBindings[0], {
    operationId: session.clientOperationId,
    deadlineEpochMs: session.localDeadline,
  });
  assert.ok(
    typeof session.localDeadline === "number" && session.localDeadline > h.now.value,
    "the bound deadline is the session's real future deadline",
  );
  await h.machine.complete();
});

test("ENGAGE FIRST: native protection engages before the server write; offline start queues with the same op id and is never deleted", async () => {
  const h = makeHarness();
  h.net.startOk = false;
  const res = await h.machine.begin(beginInput);
  assert.equal(res.ok, true);
  const engageAt = h.log.findIndex((l) => l.startsWith("native.engage"));
  const startAt = h.log.findIndex((l) => l.startsWith("api.start"));
  assert.ok(engageAt >= 0 && startAt > engageAt, "native engage must precede the server write");
  const snap = h.machine.snapshot();
  assert.equal(snap.state, "active");
  assert.equal(snap.session?.serverSessionId, null);
  assert.ok(h.queue.has("focus-start:op-1"), "start queued durably");

  // Terminal while STILL offline: terminal queues too; the queued start
  // REMAINS (the historical pair-cancel bug is fixed — the server settles
  // both idempotently in either order).
  h.net.terminalOk = false;
  await h.machine.complete();
  assert.equal(h.machine.snapshot().state, "idle");
  assert.ok(h.queue.has("focus-start:op-1"), "queued start must NEVER be deleted on silence");
  assert.ok(h.queue.has("focus-terminal:op-1"), "terminal queued with the same operation id");
  const terminal = h.queue.get("focus-terminal:op-1") as FocusSessionTerminalRequest;
  assert.equal(terminal.clientOperationId, "op-1");
  assert.equal(terminal.serverSessionId, null);
  assert.ok(terminal.start, "terminal echoes the start so out-of-order settles");
  assert.equal(terminal.start?.clientOperationId, "op-1");
  assert.equal(terminal.outcome, "completed");
  assert.equal(terminal.releaseVerified, true);
});

test("response-loss idempotency: retried registration reuses the SAME clientOperationId", async () => {
  const h = makeHarness({ storedSession: null });
  h.net.startOk = false;
  await h.machine.begin(beginInput);
  const firstOp = h.startCalls[0].clientOperationId;
  // Simulate process restart with the persisted session.
  const h2 = makeHarness({ storedSession: h.stored.session });
  await h2.machine.recover();
  assert.equal(h2.machine.snapshot().state, "active");
  assert.ok(h2.startCalls.length >= 1, "recovery retries the registration");
  assert.equal(h2.startCalls[0].clientOperationId, firstOp, "same op id across restarts");
});

test("verified-only: native verified:false with reducedProtection never → refused, nothing claimed", async () => {
  const h = makeHarness();
  h.android.engageResult = () => ({
    verified: false,
    capability: "in_app_focus_only",
    lockTaskModeState: "LOCK_TASK_MODE_NONE",
    isDeviceOwner: false,
    errorCode: "E_LOCK_VERIFY_FAILED",
    recoverable: false,
  });
  const res = await h.machine.begin(beginInput);
  assert.equal(res.ok, false);
  if (!res.ok) assert.equal(res.refusal, "native_engage_failed");
  assert.equal(h.machine.snapshot().state, "idle");
  assert.equal(h.machine.snapshot().session, null);
  assert.equal(h.startCalls.length, 0, "no server session is registered for unverified protection");
});

test("degraded honesty: PINNED verified when managed was requested records the LOWER capability", async () => {
  const h = makeHarness();
  h.android.engageResult = () => ({
    verified: true,
    capability: "android_screen_pinning",
    lockTaskModeState: "LOCK_TASK_MODE_PINNED",
    isDeviceOwner: false,
    errorCode: null,
    recoverable: false,
  });
  const res = await h.machine.begin(beginInput);
  assert.equal(res.ok, true);
  const snap = h.machine.snapshot();
  assert.equal(snap.state, "active");
  assert.equal(snap.session?.verifiedCapability, "android_screen_pinning");
  assert.equal(snap.session?.requestedCapability, "managed_android_lock_task");
  assert.equal(h.startCalls[0].verifiedCapability, "android_screen_pinning");
});

test("awaiting_platform_confirmation: pinning confirm dialog → confirmPlatform verifies PINNED", async () => {
  const h = makeHarness();
  h.android.engageResult = () => ({
    verified: false,
    capability: "in_app_focus_only",
    lockTaskModeState: null,
    isDeviceOwner: false,
    errorCode: "E_LOCK_VERIFY_FAILED",
    recoverable: true,
  });
  const res = await h.machine.begin(beginInput);
  assert.equal(res.ok, true);
  assert.equal(h.machine.snapshot().state, "awaiting_platform_confirmation");
  // The learner accepted the OS pinning dialog:
  h.android.lockState = () => ({
    isDeviceOwner: false,
    lockTaskModeState: "LOCK_TASK_MODE_PINNED",
    capability: "android_screen_pinning",
  });
  await h.machine.confirmPlatform();
  const snap = h.machine.snapshot();
  assert.equal(snap.state, "active");
  assert.equal(snap.session?.verifiedCapability, "android_screen_pinning");
});

test("guard-only policy skips platform engagement entirely", async () => {
  const h = makeHarness({ policy: { requiredCapability: "in_app_focus_only" } });
  const res = await h.machine.begin(beginInput);
  assert.equal(res.ok, true);
  assert.equal(h.machine.snapshot().state, "active");
  assert.equal(h.machine.snapshot().session?.verifiedCapability, "in_app_focus_only");
  assert.ok(!h.log.some((l) => l.startsWith("native.engage")), "no native engage for guard-only");
});

test("engage failure with reducedProtection allow → degraded guard-only session, still registered", async () => {
  const h = makeHarness({ policy: { reducedProtectionAllowed: "allow" } });
  h.android.engageResult = () => ({
    verified: false,
    capability: "in_app_focus_only",
    lockTaskModeState: "LOCK_TASK_MODE_NONE",
    isDeviceOwner: false,
    errorCode: "E_LESSON_LOCK_START",
    recoverable: false,
  });
  const res = await h.machine.begin(beginInput);
  assert.equal(res.ok, true);
  const snap = h.machine.snapshot();
  assert.equal(snap.state, "degraded");
  assert.equal(snap.session?.verifiedCapability, "in_app_focus_only");
  assert.equal(h.startCalls.length, 1, "degraded sessions still settle server-side");
});

test("entitlement denied → typed refusal, idle, nothing engaged", async () => {
  const h = makeHarness({
    entitlement: { ...GRANTED, granted: false, decision: "denied", source: "none" },
  });
  const res = await h.machine.begin(beginInput);
  assert.equal(res.ok, false);
  if (!res.ok) assert.equal(res.refusal, "entitlement_denied");
  assert.equal(h.machine.snapshot().state, "idle");
  assert.ok(!h.log.some((l) => l.startsWith("native.engage")));
});

test("policy does not protect the session type → refusal policy_not_protected", async () => {
  const h = makeHarness({ policy: { protectedSessionTypes: ["quiz"] } });
  const res = await h.machine.begin(beginInput);
  assert.equal(res.ok, false);
  if (!res.ok) assert.equal(res.refusal, "policy_not_protected");
});

test("stale policy is a readiness stop", async () => {
  const h = makeHarness({ policyFresh: false });
  const res = await h.machine.begin(beginInput);
  assert.equal(res.ok, false);
  if (!res.ok) assert.equal(res.refusal, "policy_stale");
});

test("local deadline releases platform protection even fully offline (lazy expiry)", async () => {
  const h = makeHarness();
  await h.machine.begin(beginInput);
  h.net.startOk = false;
  h.net.terminalOk = false;
  // Past maxSessionMinutes (45) + 30s tolerance:
  h.now.value += 45 * 60_000 + 31_000;
  await h.machine.checkDeadline();
  assert.equal(h.machine.snapshot().state, "idle");
  assert.ok(h.log.includes("native.release"), "platform protection released past the deadline");
  const terminal = h.queue.get("focus-terminal:op-1") as FocusSessionTerminalRequest;
  assert.ok(terminal, "expiry settles durably even offline");
  assert.equal(terminal.outcome, "expired");
  assert.equal(terminal.reason, "max_duration");
});

test("entitlement expiry mid-session → safe release, never stranded", async () => {
  const h = makeHarness();
  await h.machine.begin(beginInput);
  h.setEntitlement({ ...GRANTED, validUntil: h.now.value + 1_000 });
  h.now.value += 2_000;
  await h.machine.checkDeadline();
  assert.equal(h.machine.snapshot().state, "idle");
  assert.ok(h.log.includes("native.release"));
  const terminal = h.terminalCalls.find((t) => t.reason === "entitlement_ended");
  assert.ok(terminal, "settled with reason entitlement_ended");
  assert.equal(terminal?.outcome, "released");
});

test("runtime drop honors policy: allow → degraded; never → safe release", async () => {
  const allow = makeHarness({ policy: { reducedProtectionAllowed: "allow" } });
  await allow.machine.begin(beginInput);
  await allow.machine.handlePlatformDrop("pinning_exited");
  assert.equal(allow.machine.snapshot().state, "degraded");
  assert.equal(allow.machine.snapshot().session?.verifiedCapability, "in_app_focus_only");

  const never = makeHarness({ policy: { reducedProtectionAllowed: "never" } });
  await never.machine.begin(beginInput);
  await never.machine.handlePlatformDrop("shield_removed");
  assert.equal(never.machine.snapshot().state, "idle");
  assert.ok(never.log.includes("native.release"), "protection released, learner never stranded");
  assert.equal(never.terminalCalls.at(-1)?.outcome, "released");
});

test("break allowance: within count → break then back; exhausted → refused", async () => {
  const h = makeHarness();
  await h.machine.begin(beginInput);
  assert.equal(await h.machine.startBreak(), true);
  assert.equal(h.machine.snapshot().state, "break");
  await h.machine.endBreak();
  assert.equal(h.machine.snapshot().state, "active");
  assert.equal(await h.machine.startBreak(), true);
  await h.machine.endBreak();
  assert.equal(await h.machine.startBreak(), false, "allowance (2) exhausted");
  // Timed return: a break past its window auto-returns on the next tick.
  const h2 = makeHarness();
  await h2.machine.begin(beginInput);
  await h2.machine.startBreak();
  h2.now.value += 5 * 60_000 + 1;
  await h2.machine.checkDeadline();
  assert.equal(h2.machine.snapshot().state, "active");
});

test("remote release walks the command rail and settles as adult_release_remote", async () => {
  const h = makeHarness();
  await h.machine.begin(beginInput);
  await h.machine.adultRelease("remote");
  assert.equal(h.machine.snapshot().state, "idle");
  const rail = h.transitions.map((t) => t.to);
  assert.ok(rail.includes("release_requested") && rail.includes("release_delivered"));
  assert.equal(h.terminalCalls.at(-1)?.reason, "adult_release_remote");
});

test("release verification failure retries then lands in recovery_required (protection honest)", async () => {
  const h = makeHarness();
  await h.machine.begin(beginInput);
  // A REAL verification failure: the release cannot verify AND the OS still
  // reports the task locked. Both halves matter — the settlement primitive
  // re-queries the OS independently after every release, so a fixture where
  // only the module claims failure while the OS reports the device free is
  // describing a device that IS free.
  h.android.releaseVerified = () => false;
  h.android.lockState = () => ({
    isDeviceOwner: true,
    lockTaskModeState: "LOCK_TASK_MODE_LOCKED" as const,
    capability: "managed_android_lock_task" as const,
  });
  await h.machine.complete();
  assert.equal(h.machine.snapshot().state, "recovery_required");
  const terminal = h.terminalCalls.at(-1);
  assert.equal(terminal?.releaseVerified, false, "never claims a verified release");
  // Recovery on a later restart finishes the release once the OS complies.
  const h2 = makeHarness({ storedSession: h.stored.session });
  await h2.machine.recover();
  assert.equal(h2.machine.snapshot().state, "idle");
});

test("quarantine command releases protection and parks the machine", async () => {
  const h = makeHarness();
  await h.machine.begin(beginInput);
  await h.machine.quarantine();
  assert.equal(h.machine.snapshot().state, "quarantined");
  assert.ok(h.log.includes("native.release"));
  await h.machine.clearQuarantine();
  assert.equal(h.machine.snapshot().state, "idle");
});

test("recovery after simulated process restart re-engages idempotently", async () => {
  const h = makeHarness();
  await h.machine.begin(beginInput);
  assert.equal(h.machine.snapshot().state, "active");
  const persisted = h.stored.session;
  assert.ok(persisted);

  const h2 = makeHarness({ storedSession: persisted });
  await h2.machine.recover();
  assert.equal(h2.machine.snapshot().state, "active");
  assert.ok(
    h2.log.some((l) => l.startsWith("native.engage")),
    "recovery re-engages the platform protection",
  );
  assert.equal(h2.machine.snapshot().session?.clientOperationId, persisted.clientOperationId);
  for (const { from, to } of h2.transitions) {
    assert.ok(
      canonicalSession.isFocusSessionTransitionAllowed(from, to),
      `illegal transition during recovery: ${from} → ${to}`,
    );
  }
});

test("recovery past the deadline releases offline with reason offline_deadline", async () => {
  const h = makeHarness();
  await h.machine.begin(beginInput);
  const persisted = h.stored.session;
  const h2 = makeHarness({ storedSession: persisted });
  h2.net.startOk = false;
  h2.net.terminalOk = false;
  h2.now.value = (persisted?.localDeadline ?? 0) + 1;
  await h2.machine.recover();
  assert.equal(h2.machine.snapshot().state, "idle");
  assert.ok(h2.log.includes("native.release"));
  const terminal = h2.queue.get(`focus-terminal:${persisted?.clientOperationId}`) as
    | FocusSessionTerminalRequest
    | undefined;
  assert.equal(terminal?.reason, "offline_deadline");
  assert.equal(terminal?.outcome, "expired");
});

test("emergency release always releases immediately, no adult auth", async () => {
  const h = makeHarness();
  await h.machine.begin(beginInput);
  await h.machine.emergencyRelease();
  assert.equal(h.machine.snapshot().state, "idle");
  assert.ok(h.log.includes("native.release"));
});

test("begin is idempotent per sessionRef", async () => {
  const h = makeHarness();
  await h.machine.begin(beginInput);
  const again = await h.machine.begin(beginInput);
  assert.equal(again.ok, true);
  assert.equal(h.startCalls.length, 1, "no duplicate registration");
});

/* ---------------- F06: definitive admission denial ------------------ */

test("F06: a definitive server denial settles the engaged protection and refuses — never an offline session", async () => {
  const h = makeHarness();
  h.net.startDenialCode = "ENTITLEMENT_DENIED";
  const res = await h.machine.begin({ learnerId: "liam", sessionType: "tutor_lesson", sessionRef: "s1" });
  assert.deepEqual(res, { ok: false, refusal: "entitlement_denied" });
  assert.ok(h.log.includes("native.release"), "the freshly engaged protection was released");
  assert.ok(
    ![...h.queue.keys()].some((k) => k.startsWith("focus-start:")),
    "a DENIED start is never queued for offline replay",
  );
  const terminal = h.terminalCalls.at(-1);
  assert.equal(terminal?.reason, "entitlement_ended");
  assert.equal(terminal?.releaseVerified, true, "settled with real native evidence");
  const snap = h.machine.snapshot();
  assert.equal(snap.state, "idle");
  assert.equal(h.stored.session, null, "no durable session survives a denied admission");
});

test("F06: kill-switch/rollout refusal (FOCUS_UNAVAILABLE) maps to server_denied + admission_denied", async () => {
  const h = makeHarness();
  h.net.startDenialCode = "FOCUS_UNAVAILABLE";
  const res = await h.machine.begin({ learnerId: "liam", sessionType: "tutor_lesson", sessionRef: "s1" });
  assert.deepEqual(res, { ok: false, refusal: "server_denied" });
  const terminal = h.terminalCalls.at(-1);
  assert.equal(terminal?.reason, "admission_denied");
  assert.equal(h.machine.snapshot().state, "idle");
});

test("F06: an unknown error code stays on the queue-and-retry path (forward compat)", async () => {
  const h = makeHarness();
  h.net.startDenialCode = "SOME_FUTURE_CODE";
  const res = await h.machine.begin({ learnerId: "liam", sessionType: "tutor_lesson", sessionRef: "s1" });
  assert.equal(res.ok, true, "unknown codes are not treated as definitive denials");
  assert.ok(
    [...h.queue.keys()].some((k) => k.startsWith("focus-start:")),
    "the start is queued for replay",
  );
  assert.equal(h.machine.snapshot().state, "active");
});

/* ---------------- F08: one native owner + orphan state -------------- */

test("F08: an external-owner session observes the legacy lock but never engages or releases it", async () => {
  const h = makeHarness();
  h.android.lockState = () => ({
    isDeviceOwner: true,
    lockTaskModeState: "LOCK_TASK_MODE_LOCKED",
    capability: "managed_android_lock_task",
  });
  const res = await h.machine.begin({
    learnerId: "liam",
    sessionType: "tutor_lesson",
    sessionRef: "lesson-1",
    nativeOwner: "external",
  });
  assert.equal(res.ok, true);
  assert.equal(
    res.ok ? res.verifiedCapability : null,
    "managed_android_lock_task",
    "the OBSERVED tier is displayed honestly",
  );
  assert.ok(
    !h.log.some((l) => l.startsWith("native.engage")),
    "the machine never asserted the owner's lock",
  );

  // Exit-and-save under the owner's keep policy: the v2 session settles its
  // guard scope; the kept OS lock is NOT torn down behind the owner's back.
  await h.machine.endEarly();
  assert.ok(!h.log.includes("native.release"), "the kept legacy lock was not released (F08)");
  const terminal = h.terminalCalls.at(-1);
  assert.equal(terminal?.outcome, "released");
  assert.equal(terminal?.releaseVerified, true, "guard scope settled verified");
  assert.equal(h.machine.snapshot().state, "idle");
  assert.equal(
    h.android.lockState().lockTaskModeState,
    "LOCK_TASK_MODE_LOCKED",
    "the owner's lock still stands, exactly as its keep policy intends",
  );
});

test("F08: cold start with EMPTY storage probes for orphan protection; emergency actually clears it", async () => {
  const h = makeHarness();
  h.android.lockState = () => ({
    isDeviceOwner: false,
    lockTaskModeState: h.log.includes("native.release")
      ? ("LOCK_TASK_MODE_NONE" as const)
      : ("LOCK_TASK_MODE_PINNED" as const),
    capability: "android_screen_pinning",
  });
  await h.machine.recover();
  const snap = h.machine.snapshot();
  assert.equal(snap.orphanNativeEvidence, "held", "empty storage is not read as released");
  assert.equal(snap.emergencySettles, true, "the emergency ask has real work to do");

  const out = await h.machine.emergencyRelease();
  assert.ok(h.log.includes("native.release"), "the orphan hold was actually released");
  assert.equal(out.verified, true);
  assert.equal(out.evidence, "released");
  assert.equal(h.machine.snapshot().orphanNativeEvidence, null);
});

test("F08: an orphan hold that will NOT clear reports held — never claimed released", async () => {
  const h = makeHarness();
  h.android.lockState = () => ({
    isDeviceOwner: false,
    lockTaskModeState: "LOCK_TASK_MODE_PINNED",
    capability: "android_screen_pinning",
  });
  await h.machine.recover();
  const out = await h.machine.emergencyRelease();
  assert.equal(out.verified, false);
  assert.equal(out.evidence, "held");
  assert.equal(h.machine.snapshot().orphanNativeEvidence, "held", "the surface keeps the recovery chrome");
});
