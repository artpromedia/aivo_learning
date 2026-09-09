/**
 * Focus device agent core tests: sha256/canonical-JSON correctness against
 * node:crypto, checksum-verified policy adoption (mismatch keeps
 * last-known-good), sync response application (entitlement, commands +
 * cursor ack, mid-session entitlement end), capability-report truth rules
 * (aivoos_verified only Pad-enrolled + device owner + verified; honest
 * fallbacks), the one-file API route table, BYOD pairing outcomes, and the
 * credential-less (pre-login/unenrolled) no-crash behavior.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { canonicalJson, policyConfigChecksum, sha256Hex, verifyPolicyEnvelope } from "../focus/checksum.ts";
import {
  createFocusCursorStore,
  createFocusEntitlementStore,
  createFocusPolicyStore,
  createFocusSessionStore,
  evaluatePolicyFreshness,
  fitSessionRecord,
  type FocusKeyValueStore,
} from "../focus/stores.ts";
import {
  applyFocusSyncResponse,
  handleFocusReleaseCommand,
  nextActiveSyncDelayMs,
  FOCUS_ACTIVE_SYNC_TARGET_MS,
  FOCUS_ACTIVE_SYNC_MAX_MS,
  buildFocusSyncRequest,
  entitlementGrantsNow,
  shouldProtectSession,
  type FocusReleaseRailPort,
  type FocusSyncMachinePort,
} from "../focus/agentCore.ts";
import { buildCapabilityReport } from "../focus/capabilityReport.ts";
import { createFocusDeviceApi, FOCUS_ROUTES, focusStartOpId, focusTerminalOpId } from "../focus/api.ts";
import type {
  EffectiveFocusPolicy,
  FocusCapabilityReport,
  FocusPolicyConfig,
  FocusSyncResponse,
  PersistedFocusSession,
} from "../focus/contract.ts";

function memoryStore(): FocusKeyValueStore {
  const map = new Map<string, string>();
  return {
    async getItem(key) {
      return map.get(key) ?? null;
    },
    async setItem(key, value) {
      map.set(key, value);
    },
    async removeItem(key) {
      map.delete(key);
    },
  };
}

const CONFIG: FocusPolicyConfig = {
  enabled: true,
  protectedSessionTypes: ["tutor_lesson", "quiz"],
  internalGuardRequired: true,
  requiredCapability: "android_screen_pinning",
  reducedProtectionAllowed: "ask",
  screenPinningAllowed: true,
  iosShieldsRequired: true,
  guidedAccess: "recommended",
  maxSessionMinutes: 45,
  breakAllowance: { count: 2, minutes: 5 },
  releaseRoles: ["parent"],
  offlinePolicyLifetimeHours: 72,
  minAppVersion: "",
  minAivoosVersion: "",
  accessibilityAllowances: ["system_accessibility_settings"],
  schedule: [],
  notificationBehavior: "allow_priority",
};

function envelope(config: FocusPolicyConfig, overrides: Partial<EffectiveFocusPolicy> = {}): EffectiveFocusPolicy {
  return {
    scope: "parent",
    version: 3,
    checksum: policyConfigChecksum(config),
    generatedAt: new Date(1_000_000).toISOString(),
    validUntil: new Date(1_000_000 + 24 * 60 * 60 * 1000).toISOString(),
    config,
    ...overrides,
  };
}

/* --------------------------- checksum ------------------------------ */

test("sha256Hex matches node:crypto across ascii, unicode and long inputs", () => {
  const samples = [
    "",
    "abc",
    "the quick brown fox jumps over the lazy dog",
    "ünïcodé — ✓ 学习 🎯",
    JSON.stringify(CONFIG),
    "x".repeat(10_000),
  ];
  for (const s of samples) {
    const expected = createHash("sha256").update(s, "utf8").digest("hex");
    assert.equal(sha256Hex(s), expected, `sha256 mismatch for ${s.slice(0, 20)}…`);
  }
});

test("canonicalJson sorts keys recursively and preserves array order", () => {
  const a = canonicalJson({ b: 1, a: { d: [3, 1], c: 2 } });
  const b = canonicalJson({ a: { c: 2, d: [3, 1] }, b: 1 });
  assert.equal(a, b);
  assert.equal(a, '{"a":{"c":2,"d":[3,1]},"b":1}');
});

test("verifyPolicyEnvelope accepts a good envelope and rejects tampering", () => {
  const good = envelope(CONFIG);
  assert.deepEqual(verifyPolicyEnvelope(good), { ok: true });
  const tampered = { ...good, config: { ...CONFIG, maxSessionMinutes: 999 } };
  assert.deepEqual(verifyPolicyEnvelope(tampered), { ok: false, reason: "checksum_mismatch" });
});

/* -------------------------- policy store --------------------------- */

test("checksum-mismatch policy is rejected and the last-known-good keeps governing", async () => {
  const store = createFocusPolicyStore(memoryStore());
  const good = envelope(CONFIG);
  assert.deepEqual(await store.accept(good, 1_000_000), { accepted: true });

  const evil = envelope({ ...CONFIG, maxSessionMinutes: 600 }, { checksum: good.checksum, version: 4 });
  const outcome = await store.accept(evil, 1_000_500);
  assert.deepEqual(outcome, { accepted: false, reason: "checksum_mismatch" });

  const kept = await store.load();
  assert.equal(kept?.envelope.version, 3, "last-known-good version kept");
  assert.equal(kept?.envelope.config.maxSessionMinutes, 45, "last-known-good config kept");
});

test("policy freshness: validUntil honored, offline lifetime extends from acceptance", () => {
  const stored = { envelope: envelope(CONFIG), acceptedAt: 1_000_000 };
  assert.equal(evaluatePolicyFreshness(stored, 1_000_000 + 60_000).fresh, true);
  // Past validUntil (24h) but within offlinePolicyLifetimeHours (72h):
  assert.equal(evaluatePolicyFreshness(stored, 1_000_000 + 30 * 60 * 60 * 1000).fresh, true);
  // Past both:
  assert.equal(evaluatePolicyFreshness(stored, 1_000_000 + 80 * 60 * 60 * 1000).fresh, false);
});

test("session store fits records under the SecureStore cap without losing identity", async () => {
  const session: PersistedFocusSession = {
    clientOperationId: "op-1",
    tenantId: "t",
    learnerId: "l",
    deviceId: "d",
    sessionType: "quiz",
    sessionRef: "q-1",
    entitlementSource: "stripe",
    requestedCapability: "android_screen_pinning",
    verifiedCapability: "android_screen_pinning",
    policyVersion: 3,
    policyChecksum: "abc",
    startedAt: 1,
    localDeadline: 2,
    serverSessionId: null,
    state: "active",
    releaseReason: null,
    retry: { attempts: 0, nextAttemptAt: null },
    lastReconciledAt: null,
    authorizationSnapshot: { blob: "y".repeat(4000) },
  };
  const fitted = fitSessionRecord(session);
  assert.ok(JSON.stringify(fitted).length <= 1900, "fits the cap");
  assert.equal(fitted.clientOperationId, "op-1", "identity preserved");
  const store = createFocusSessionStore(memoryStore());
  assert.equal(await store.save(session), true);
  const loaded = await store.load();
  assert.equal(loaded?.clientOperationId, "op-1");
  await store.save(null);
  assert.equal(await store.load(), null);
});

/* --------------------------- sync core ----------------------------- */

function machinePort(overrides: Partial<FocusSyncMachinePort> = {}): {
  port: FocusSyncMachinePort;
  calls: string[];
} {
  const calls: string[] = [];
  const port: FocusSyncMachinePort = {
    activeClientOperationId: () => null,
    activeServerSessionId: () => null,
    async adoptServerView(view) {
      calls.push(`adopt:${view ? view.clientOperationId : "null"}`);
    },
    async adultRelease() {
      calls.push("release");
      return { verified: true, evidence: "released" as const };
    },
    async entitlementEnded() {
      calls.push("entitlementEnded");
    },
    async quarantine() {
      calls.push("quarantine");
    },
    isSessionActive: () => false,
    async retrySettlement() {
      calls.push("retrySettlement");
    },
    ...overrides,
  };
  return { port, calls };
}

/** Release-rail recorder: every ack/verify is captured; both succeed. */
function releaseRail(overrides: { ackOk?: boolean; verifyOk?: boolean } = {}): {
  rail: FocusReleaseRailPort;
  acks: string[];
  verifies: Array<{ id: string; releaseVerified: boolean; releaseEvidence: string; detail?: string }>;
} {
  const acks: string[] = [];
  const verifies: Array<{ id: string; releaseVerified: boolean; releaseEvidence: string; detail?: string }> = [];
  return {
    acks,
    verifies,
    rail: {
      async ack(id) {
        acks.push(id);
        return { ok: overrides.ackOk ?? true };
      },
      async verify(id, evidence) {
        verifies.push({ id, ...evidence });
        return { ok: overrides.verifyOk ?? true };
      },
    },
  };
}

test("a server-known strand for the device's OWN operation resumes the settlement", async () => {
  const kv = memoryStore();
  const stores = {
    policyStore: createFocusPolicyStore(kv),
    entitlementStore: createFocusEntitlementStore(kv),
    cursorStore: createFocusCursorStore(kv),
  };
  const { port, calls } = machinePort({
    activeClientOperationId: () => "op-stranded",
    isSessionActive: () => true,
  });
  await applyFocusSyncResponse(
    syncResponse({
      awaitingRecovery: [
        { serverSessionId: "srv-1", clientOperationId: "op-stranded", settledAt: null },
      ],
    }),
    { ...stores, machine: port, release: releaseRail().rail, now: () => 2_000_000 },
  );
  assert.ok(calls.includes("retrySettlement"), "the machine resumes its open settlement");

  // A strand for an operation this device no longer carries is NOT resumed —
  // there is no local truth to finish with; the adult rails own that path.
  const kv2 = memoryStore();
  const other = machinePort({ activeClientOperationId: () => "op-different", isSessionActive: () => true });
  await applyFocusSyncResponse(
    syncResponse({
      awaitingRecovery: [{ serverSessionId: "srv-2", clientOperationId: "op-gone", settledAt: null }],
    }),
    {
      policyStore: createFocusPolicyStore(kv2),
      entitlementStore: createFocusEntitlementStore(kv2),
      cursorStore: createFocusCursorStore(kv2),
      machine: other.port,
      release: releaseRail().rail,
      now: () => 2_000_000,
    },
  );
  assert.ok(!other.calls.includes("retrySettlement"));
});

function syncResponse(overrides: Partial<FocusSyncResponse> = {}): FocusSyncResponse {
  return {
    protocolVersion: 2,
    serverTime: new Date(2_000_000).toISOString(),
    entitlement: {
      granted: true,
      decision: "consumer_active",
      source: "stripe",
      status: "active",
      validUntil: null,
      reconciliationDelayed: false,
    },
    policy: envelope(CONFIG),
    activeSession: null,
    commands: [],
    commandCursor: null,
    ...overrides,
  };
}

test("applyFocusSyncResponse: accepts verified policy, stores entitlement, acks cursor, handles commands", async () => {
  const kv = memoryStore();
  const policyStore = createFocusPolicyStore(kv);
  const entitlementStore = createFocusEntitlementStore(kv);
  const cursorStore = createFocusCursorStore(kv);
  const { port, calls } = machinePort({ isSessionActive: () => true });

  const res = syncResponse({
    commands: [
      { id: "c1", kind: "focus_release", state: "delivered", issuedAt: "t", payload: {} },
      { id: "c2", kind: "focus_quarantine", state: "delivered", issuedAt: "t", payload: {} },
      { id: "c3", kind: "focus_policy_refresh", state: "delivered", issuedAt: "t", payload: {} },
      { id: "c4", kind: "focus_reverify", state: "delivered", issuedAt: "t", payload: {} },
    ],
    commandCursor: "cursor-9",
  });
  const { rail, acks, verifies } = releaseRail();
  const outcome = await applyFocusSyncResponse(res, {
    policyStore,
    entitlementStore,
    cursorStore,
    machine: port,
    release: rail,
    now: () => 2_000_000,
  });
  assert.equal(outcome.policyAccepted, true);
  assert.equal(outcome.commandsHandled, 4);
  assert.ok(calls.includes("release") && calls.includes("quarantine"));
  // The release command rode the FULL rail: receipt ack, then evidence.
  assert.deepEqual(acks, ["c1"]);
  assert.deepEqual(verifies, [{ id: "c1", releaseVerified: true, releaseEvidence: "released" }]);
  assert.equal(await cursorStore.get(), "cursor-9", "cursor acked");
  assert.equal((await entitlementStore.load())?.resolution.granted, true);
});

test("applyFocusSyncResponse: tampered policy rejected, entitlement loss mid-session releases safely", async () => {
  const kv = memoryStore();
  const policyStore = createFocusPolicyStore(kv);
  const entitlementStore = createFocusEntitlementStore(kv);
  const cursorStore = createFocusCursorStore(kv);
  await policyStore.accept(envelope(CONFIG), 1_000_000);
  const { port, calls } = machinePort({ isSessionActive: () => true });

  const evil = envelope({ ...CONFIG, maxSessionMinutes: 999 }, { checksum: "deadbeef", version: 9 });
  const res = syncResponse({
    policy: evil,
    entitlement: {
      granted: false,
      decision: "denied",
      source: "none",
      status: null,
      validUntil: null,
      reconciliationDelayed: false,
    },
  });
  const outcome = await applyFocusSyncResponse(res, {
    policyStore,
    entitlementStore,
    cursorStore,
    machine: port,
    release: releaseRail().rail,
    now: () => 2_000_000,
  });
  assert.equal(outcome.policyAccepted, false);
  assert.equal((await policyStore.load())?.envelope.version, 3, "last-good kept");
  assert.ok(calls.includes("entitlementEnded"), "mid-session entitlement loss → safe release");
});

test("entitlementGrantsNow enforces validUntil locally", () => {
  assert.equal(entitlementGrantsNow({ granted: true, validUntil: null }, 5), true);
  assert.equal(entitlementGrantsNow({ granted: true, validUntil: 10 }, 5), true);
  assert.equal(entitlementGrantsNow({ granted: true, validUntil: 10 }, 11), false);
  assert.equal(entitlementGrantsNow({ granted: false, validUntil: null }, 5), false);
  assert.equal(entitlementGrantsNow(null, 5), false);
});

test("shouldProtectSession gates by policy type list + entitlement", () => {
  const granted = { granted: true, reconciliationDelayed: false };
  assert.equal(shouldProtectSession(CONFIG, granted, "quiz"), true);
  assert.equal(shouldProtectSession(CONFIG, granted, "homework"), false, "type not protected");
  assert.equal(shouldProtectSession({ ...CONFIG, enabled: false }, granted, "quiz"), false);
  assert.equal(shouldProtectSession(null, granted, "quiz"), false);
  assert.equal(shouldProtectSession(CONFIG, { granted: false, reconciliationDelayed: false }, "quiz"), false);
  // Delayed reconciliation proceeds ONLY where policy allows reduced protection.
  assert.equal(
    shouldProtectSession(CONFIG, { granted: false, reconciliationDelayed: true }, "quiz"),
    false,
    'reducedProtectionAllowed "ask" is not an automatic grant',
  );
  assert.equal(
    shouldProtectSession(
      { ...CONFIG, reducedProtectionAllowed: "allow" },
      { granted: false, reconciliationDelayed: true },
      "quiz",
    ),
    true,
  );
});

/* ----------------------- capability report ------------------------- */

const REPORT_BASE = {
  appVersion: "1.0.0",
  appBuild: "100",
  osVersion: "14",
  lastFocusTestAt: null,
  lastFocusTestPassed: null,
};

test("aivoos_verified only when Pad-provisioned AND device owner AND AivoOS present", () => {
  const pad = buildCapabilityReport({
    ...REPORT_BASE,
    os: "android",
    android: {
      moduleAvailable: true,
      isDeviceOwner: true,
      lockTaskModeState: "LOCK_TASK_MODE_NONE",
      lockTaskPermitted: true,
      aivoosVersion: "2.1.0",
      padProvisioned: true,
      securityPatch: null,
    },
    ios: null,
    lastFocusTestAt: 1_000,
    lastFocusTestPassed: true,
  });
  assert.equal(pad.capability, "aivoos_verified");
  assert.equal(pad.platform, "aivoos");
  assert.equal(pad.managementMode, "aivo_pad");
  assert.equal(pad.capabilityStatus, "verified");

  // Same but NO passed protection test → never claims verified status.
  const untested = buildCapabilityReport({
    ...REPORT_BASE,
    os: "android",
    android: {
      moduleAvailable: true,
      isDeviceOwner: true,
      lockTaskModeState: "LOCK_TASK_MODE_NONE",
      lockTaskPermitted: true,
      aivoosVersion: "2.1.0",
      padProvisioned: true,
      securityPatch: null,
    },
    ios: null,
  });
  assert.equal(untested.capability, "aivoos_verified");
  assert.equal(untested.capabilityStatus, "testing", "verification is a TEST grant");

  // Device owner without AivoOS → managed Android, never AivoOS.
  const managed = buildCapabilityReport({
    ...REPORT_BASE,
    os: "android",
    android: {
      moduleAvailable: true,
      isDeviceOwner: true,
      lockTaskModeState: "LOCK_TASK_MODE_NONE",
      lockTaskPermitted: true,
      aivoosVersion: null,
      padProvisioned: false,
      securityPatch: null,
    },
    ios: null,
    lastFocusTestAt: 1_000,
    lastFocusTestPassed: true,
  });
  assert.equal(managed.capability, "managed_android_lock_task");
  assert.equal(managed.managementMode, "android_device_owner");

  // Plain Android → screen pinning at best; never a managed tier.
  const plain = buildCapabilityReport({
    ...REPORT_BASE,
    os: "android",
    android: {
      moduleAvailable: true,
      isDeviceOwner: false,
      lockTaskModeState: "LOCK_TASK_MODE_PINNED",
      lockTaskPermitted: false,
      aivoosVersion: null,
      padProvisioned: false,
      securityPatch: null,
    },
    ios: null,
  });
  assert.equal(plain.capability, "android_screen_pinning");
  assert.equal(plain.lockTaskModeState, "LOCK_TASK_MODE_PINNED");
});

test("honest fallbacks: absent module → in_app_focus_only; no platform → unavailable", () => {
  const noModule = buildCapabilityReport({
    ...REPORT_BASE,
    os: "android",
    android: {
      moduleAvailable: false,
      isDeviceOwner: false,
      lockTaskModeState: null,
      lockTaskPermitted: false,
      aivoosVersion: null,
      padProvisioned: false,
      securityPatch: null,
    },
    ios: null,
  });
  assert.equal(noModule.capability, "in_app_focus_only");

  const web = buildCapabilityReport({ ...REPORT_BASE, os: "other", android: null, ios: null });
  assert.equal(web.capability, "unavailable");
  assert.equal(web.capabilityStatus, "unsupported");

  const ios = buildCapabilityReport({
    ...REPORT_BASE,
    os: "ios",
    android: null,
    ios: {
      moduleAvailable: true,
      capability: "ios_family_controls",
      status: "verified",
      authorization: "approved_child",
      guidedAccess: "not_configured",
      selection: { apps: 6, categories: 2, domains: 0 },
    },
  });
  assert.equal(ios.capability, "ios_family_controls");
  assert.equal(ios.managementMode, "ios_unsupervised", "never claims supervision without proof");
  assert.deepEqual(ios.iosSelection, { apps: 6, categories: 2, domains: 0 });
});

/* ----------------------------- API --------------------------------- */

test("all protocol v2 paths live in the one route table", () => {
  assert.equal(FOCUS_ROUTES.sync, "/api/devices/focus/sync");
  assert.equal(FOCUS_ROUTES.sessionStart, "/api/devices/focus/sessions");
  assert.equal(FOCUS_ROUTES.sessionTerminal, "/api/devices/focus/sessions/terminal");
  assert.equal(FOCUS_ROUTES.pair, "/api/devices/focus/pair");
  assert.equal(focusStartOpId("x"), "focus-start:x");
  assert.equal(focusTerminalOpId("x"), "focus-terminal:x");
});

test("device API: bearer device token, envelope tolerance, transient taxonomy, credential-less no-op", async () => {
  const calls: Array<{ url: string; init: RequestInit }> = [];
  let nextStatus = 200;
  let nextBody: unknown = { data: { serverSessionId: "s1", replayed: false, settledOutcome: null, serverTime: "t" } };
  const fetchFn = (async (url: string | URL | Request, init?: RequestInit) => {
    calls.push({ url: String(url), init: init ?? {} });
    return {
      status: nextStatus,
      json: async () => nextBody,
    } as Response;
  }) as typeof fetch;

  let creds: { deviceId: string; enrollToken: string } | null = null;
  const api = createFocusDeviceApi({ fetchFn, apiBase: "https://api.test", credentials: () => creds });

  const req = {
    protocolVersion: 2 as const,
    clientOperationId: "op",
    learnerId: "l",
    sessionType: "quiz" as const,
    sessionRef: "q",
    requestedCapability: "android_screen_pinning" as const,
    verifiedCapability: "android_screen_pinning" as const,
    policyVersion: 1,
    policyChecksum: "c",
    startedAt: "t0",
    localDeadline: "t1",
  };

  // No credentials → permanent-silent refusal, no network call (pre-login safe).
  const unenrolled = await api.startSession(req);
  assert.deepEqual(unenrolled, { ok: false, transient: false, status: 0, code: null });
  assert.equal(calls.length, 0);

  creds = { deviceId: "d1", enrollToken: "tok-1" };
  const ok = await api.startSession(req);
  assert.equal(ok.ok, true);
  assert.equal(calls[0].url, "https://api.test/api/devices/focus/sessions");
  const headers = calls[0].init.headers as Record<string, string>;
  assert.equal(headers.authorization, "Bearer tok-1", "device-token auth, not the user session");

  nextStatus = 503;
  const transient = await api.startSession(req);
  assert.deepEqual(transient, { ok: false, transient: true, status: 503, code: null });
  nextStatus = 403;
  const permanent = await api.startSession(req);
  assert.deepEqual(permanent, { ok: false, transient: false, status: 403, code: null });
});

test("pairing: the REAL wire contract — versioned request, deviceToken→enrollToken mapping, distinct failures", async () => {
  const calls: Array<{ url: string; init: RequestInit }> = [];
  let nextStatus = 200;
  // The server's ACTUAL response shape (FocusPairResponse): deviceToken on
  // the wire, never enrollToken — the legacy mock that answered enrollToken
  // hid exactly the client/server mismatch audit F02 found.
  let nextBody: unknown = {
    data: { pairingId: "pair-1", deviceId: "dev-9", deviceToken: "tok-9", state: "device_connected", learnerFirstName: "Liam" },
  };
  const fetchFn = (async (url: string | URL | Request, init?: RequestInit) => {
    calls.push({ url: String(url), init: init ?? {} });
    return { status: nextStatus, json: async () => nextBody } as Response;
  }) as typeof fetch;
  let creds: { deviceId: string; enrollToken: string } | null = null;
  const api = createFocusDeviceApi({ fetchFn, apiBase: "", credentials: () => creds });
  const report = buildCapabilityReport({ ...REPORT_BASE, os: "other", android: null, ios: null });
  const input = {
    code: "CODE1234",
    installationId: "11111111-2222-4333-8444-555555555555",
    platform: "android" as const,
    capabilityReport: report,
  };

  // Fresh device: no bearer, versioned body with the identity fields the
  // route requires — and NO client-side managementMode/serial authority.
  const ok = await api.pairDevice(input);
  assert.deepEqual(ok, {
    ok: true,
    credentials: { deviceId: "dev-9", enrollToken: "tok-9" }, // wire deviceToken → stored enrollToken
    learnerFirstName: "Liam",
  });
  const sent = JSON.parse(String(calls[0].init.body)) as Record<string, unknown>;
  assert.equal(sent.protocolVersion, 2);
  assert.equal(sent.code, "CODE1234");
  assert.equal(sent.installationId, "11111111-2222-4333-8444-555555555555");
  assert.equal(sent.platform, "android");
  assert.ok(sent.capabilityReport, "telemetry report rides along");
  assert.equal(sent.managementMode, undefined, "the client never claims management authority");
  assert.equal(sent.serial, undefined, "personal devices have no readable serial");
  assert.equal(sent.deviceId, undefined, "a fresh device has no identity to present");
  assert.equal((calls[0].init.headers as Record<string, string>).authorization, undefined);

  // Re-attach: an enrolled device presents deviceId + bearer; the server
  // preserves its credentials (deviceToken null) and the client keeps them.
  creds = { deviceId: "dev-9", enrollToken: "tok-9" };
  nextBody = { data: { pairingId: "pair-2", deviceId: "dev-9", deviceToken: null, state: "device_connected", learnerFirstName: "Maya" } };
  const reattached = await api.pairDevice(input);
  assert.deepEqual(reattached, {
    ok: true,
    credentials: { deviceId: "dev-9", enrollToken: "tok-9" },
    learnerFirstName: "Maya",
  });
  const reSent = JSON.parse(String(calls[1].init.body)) as Record<string, unknown>;
  assert.equal(reSent.deviceId, "dev-9");
  assert.equal((calls[1].init.headers as Record<string, string>).authorization, "Bearer tok-9");

  // deviceToken null WITHOUT matching local credentials is unusable — a
  // malformed exchange, never silent success.
  creds = null;
  assert.deepEqual(await api.pairDevice(input), { ok: false, reason: "invalid" });
  creds = { deviceId: "other-device", enrollToken: "tok-x" };
  assert.deepEqual(await api.pairDevice(input), { ok: false, reason: "invalid" });
  creds = null;

  nextStatus = 403;
  assert.deepEqual(await api.pairDevice(input), { ok: false, reason: "denied" });
  nextStatus = 503;
  assert.deepEqual(await api.pairDevice(input), { ok: false, reason: "network" });
  nextStatus = 200;
  nextBody = { data: { nope: true } };
  assert.deepEqual(await api.pairDevice(input), { ok: false, reason: "invalid" });
  // The retired v1 response shape is rejected, not coerced.
  nextBody = { data: { deviceId: "dev-9", enrollToken: "tok-9" } };
  assert.deepEqual(await api.pairDevice(input), { ok: false, reason: "invalid" });
});

/* ---------------------- remote release rail (F05) ------------------- */

const releaseCommand = (payload: Record<string, string | number | boolean | null>) => ({
  id: "cmd-1",
  kind: "focus_release" as const,
  state: "delivered" as const,
  issuedAt: "t",
  payload,
});

test("release rail: matching command acks receipt FIRST, settles, then verifies with real evidence", async () => {
  const order: string[] = [];
  const { port } = machinePort({
    activeServerSessionId: () => "srv-1",
    isSessionActive: () => true,
    adultRelease: async () => {
      order.push("settle");
      return { verified: true, evidence: "released" as const };
    },
  });
  const { rail, acks, verifies } = releaseRail();
  const tracked: FocusReleaseRailPort = {
    ack: async (id) => {
      order.push("ack");
      return rail.ack(id);
    },
    verify: async (id, e) => {
      order.push("verify");
      return rail.verify(id, e);
    },
  };
  await handleFocusReleaseCommand(releaseCommand({ sessionId: "srv-1", requestedRole: "parent" }), {
    machine: port,
    release: tracked,
  });
  assert.deepEqual(order, ["ack", "settle", "verify"], "receipt → settle → evidence");
  assert.deepEqual(acks, ["cmd-1"]);
  assert.deepEqual(verifies, [{ id: "cmd-1", releaseVerified: true, releaseEvidence: "released" }]);
});

test("release rail: a STALE command for another session never releases the current one (F05)", async () => {
  const { port, calls } = machinePort({
    activeServerSessionId: () => "srv-CURRENT",
    isSessionActive: () => true,
  });
  const { rail, acks, verifies } = releaseRail();
  await handleFocusReleaseCommand(releaseCommand({ sessionId: "srv-OLD", requestedRole: "parent" }), {
    machine: port,
    release: rail,
  });
  assert.ok(!calls.includes("release"), "the running session was NOT released");
  assert.deepEqual(acks, ["cmd-1"], "receipt is still acknowledged");
  assert.deepEqual(verifies, [
    { id: "cmd-1", releaseVerified: false, releaseEvidence: "unknown", detail: "stale_session_target" },
  ]);
});

test("release rail: an UNVERIFIED settlement reports false/held — never normalized to success", async () => {
  const { port } = machinePort({
    activeServerSessionId: () => "srv-1",
    isSessionActive: () => true,
    adultRelease: async () => ({ verified: false, evidence: "held" as const }),
  });
  const { rail, verifies } = releaseRail();
  await handleFocusReleaseCommand(releaseCommand({ sessionId: "srv-1", requestedRole: "parent" }), {
    machine: port,
    release: rail,
  });
  assert.deepEqual(verifies, [
    { id: "cmd-1", releaseVerified: false, releaseEvidence: "held", detail: "native_release_unverified" },
  ]);
});

test("release rail: no active session reports the honest gap; a failed ack defers verify to redelivery", async () => {
  const idle = machinePort({ activeServerSessionId: () => null, isSessionActive: () => false });
  const gap = releaseRail();
  await handleFocusReleaseCommand(releaseCommand({ sessionId: null, requestedRole: "parent" }), {
    machine: idle.port,
    release: gap.rail,
  });
  assert.deepEqual(gap.verifies, [
    { id: "cmd-1", releaseVerified: false, releaseEvidence: "unknown", detail: "no_active_session" },
  ]);

  // Ack failed (queued durably by the provider): the settlement still runs —
  // a child is not left locked because a POST failed — but the verify waits
  // for redelivery so it can never land before the acknowledgement.
  const live = machinePort({ activeServerSessionId: () => "srv-1", isSessionActive: () => true });
  const noAck = releaseRail({ ackOk: false });
  await handleFocusReleaseCommand(releaseCommand({ sessionId: "srv-1", requestedRole: "parent" }), {
    machine: live.port,
    release: noAck.rail,
  });
  assert.ok(live.calls.includes("release"), "settlement still ran");
  assert.deepEqual(noAck.verifies, [], "verify deferred until the ack lands");
});

test("active-session sync cadence: 15s target, capped backoff, bounded jitter (F05)", () => {
  const mid = () => 0.5; // jitter factor exactly 1.0
  assert.equal(nextActiveSyncDelayMs(0, mid), FOCUS_ACTIVE_SYNC_TARGET_MS);
  assert.equal(nextActiveSyncDelayMs(1, mid), FOCUS_ACTIVE_SYNC_TARGET_MS * 2);
  assert.equal(nextActiveSyncDelayMs(2, mid), FOCUS_ACTIVE_SYNC_MAX_MS);
  assert.equal(nextActiveSyncDelayMs(99, mid), FOCUS_ACTIVE_SYNC_MAX_MS, "backoff caps");
  assert.equal(nextActiveSyncDelayMs(0, () => 0), FOCUS_ACTIVE_SYNC_TARGET_MS * 0.9);
  assert.equal(nextActiveSyncDelayMs(0, () => 1), Math.round(FOCUS_ACTIVE_SYNC_TARGET_MS * 1.1));
});

test("device API failures surface the server's typed error code (F06)", async () => {
  const fetchFn = (async () =>
    ({
      status: 403,
      json: async () => ({ status: "error", error: { code: "ENTITLEMENT_DENIED", message: "no" } }),
    }) as Response) as typeof fetch;
  const api = createFocusDeviceApi({
    fetchFn,
    apiBase: "",
    credentials: () => ({ deviceId: "d1", enrollToken: "tok" }),
  });
  const res = await api.sync({
    protocolVersion: 2,
    capabilityReport: buildCapabilityReport({ ...REPORT_BASE, os: "other", android: null, ios: null }),
    activeClientOperationId: null,
    commandCursor: null,
    appliedPolicyVersion: null,
    appliedPolicyChecksum: null,
  });
  assert.deepEqual(res, { ok: false, transient: false, status: 403, code: "ENTITLEMENT_DENIED" });
});

test("sync request builder carries the applied policy identity and active op", () => {
  const report: FocusCapabilityReport = buildCapabilityReport({
    ...REPORT_BASE,
    os: "other",
    android: null,
    ios: null,
  });
  const req = buildFocusSyncRequest({
    capabilityReport: report,
    activeClientOperationId: "op-7",
    commandCursor: "cur-1",
    appliedPolicyVersion: 3,
    appliedPolicyChecksum: "abc",
  });
  assert.equal(req.protocolVersion, 2);
  assert.equal(req.activeClientOperationId, "op-7");
  assert.equal(req.commandCursor, "cur-1");
  assert.equal(req.appliedPolicyVersion, 3);
  assert.equal(req.appliedPolicyChecksum, "abc");
});
