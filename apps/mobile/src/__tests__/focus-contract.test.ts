/**
 * Drift-locks for the mobile AIVO Focus contract mirror
 * (src/focus/contract.ts) against the CANONICAL @aivo/focus-contract
 * package build. apps/mobile cannot import the package at runtime (no
 * Metro alias — babel.config.js is toolchain-owned), so the mirror carries
 * literal copies and this test fails the suite the moment any value
 * diverges — the accepted RN pattern (store-identity.test.ts,
 * aivo-focus-contract.test.ts).
 *
 * Also asserts the App.tsx mount order for the root device agent: the
 * FocusDeviceAgentProvider must wrap the Shell inside the ErrorBoundary so
 * it survives login, role changes, logout and relaunches.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import * as canonicalSession from "../../../../packages/focus-contract/dist/session.js";
import * as canonicalCapability from "../../../../packages/focus-contract/dist/capability.js";
import * as canonicalEntitlement from "../../../../packages/focus-contract/dist/entitlement.js";
import * as canonicalPolicy from "../../../../packages/focus-contract/dist/policy.js";
import * as canonicalProtocol from "../../../../packages/focus-contract/dist/protocol.js";
import * as canonicalPairing from "../../../../packages/focus-contract/dist/pairing.js";
import {
  ADDON_GRANTING_STATUSES,
  DEVICE_LOCK_CAPABLE,
  DEVICE_MANAGEMENT_MODES,
  FOCUS_CAPABILITIES,
  FOCUS_CAPABILITY_STATUSES,
  FOCUS_ENTITLEMENT_DENIED,
  FOCUS_PAIRING_PROTOCOL_VERSION,
  FOCUS_POLICY_LIMITS,
  FOCUS_PROTOCOL_VERSION,
  FOCUS_RELEASE_REASONS,
  FOCUS_SESSION_PROTECTED_STATES,
  FOCUS_SESSION_STATES,
  FOCUS_SESSION_TERMINAL_STATES,
  FOCUS_SESSION_TRANSITIONS,
  PAIRABLE_DEVICE_PLATFORMS,
  PROTECTED_SESSION_TYPES,
  capabilityMayClaimDeviceLock,
  parseFocusPairResponse,
} from "../focus/contract.ts";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const MOBILE_ROOT = path.resolve(HERE, "../..");

test("session states mirror the canonical package exactly", () => {
  assert.deepEqual([...FOCUS_SESSION_STATES], [...canonicalSession.FOCUS_SESSION_STATES]);
});

test("session transitions mirror the canonical map exactly", () => {
  assert.deepEqual(
    JSON.parse(JSON.stringify(FOCUS_SESSION_TRANSITIONS)),
    JSON.parse(JSON.stringify(canonicalSession.FOCUS_SESSION_TRANSITIONS)),
  );
});

test("protected + terminal state sets mirror the canonical package", () => {
  assert.deepEqual(
    [...FOCUS_SESSION_PROTECTED_STATES],
    [...canonicalSession.FOCUS_SESSION_PROTECTED_STATES],
  );
  assert.deepEqual(
    [...FOCUS_SESSION_TERMINAL_STATES],
    [...canonicalSession.FOCUS_SESSION_TERMINAL_STATES],
  );
});

test("protected session types + release reasons mirror the canonical package", () => {
  assert.deepEqual([...PROTECTED_SESSION_TYPES], [...canonicalSession.PROTECTED_SESSION_TYPES]);
  assert.deepEqual([...FOCUS_RELEASE_REASONS], [...canonicalSession.FOCUS_RELEASE_REASONS]);
});

test("capabilities + truth rules mirror the canonical package", () => {
  assert.deepEqual([...FOCUS_CAPABILITIES], [...canonicalCapability.FOCUS_CAPABILITIES]);
  assert.deepEqual([...DEVICE_LOCK_CAPABLE], [...canonicalCapability.DEVICE_LOCK_CAPABLE]);
  assert.deepEqual(
    [...FOCUS_CAPABILITY_STATUSES],
    [...canonicalCapability.FOCUS_CAPABILITY_STATUSES],
  );
  assert.deepEqual([...DEVICE_MANAGEMENT_MODES], [...canonicalCapability.DEVICE_MANAGEMENT_MODES]);
  for (const capability of FOCUS_CAPABILITIES) {
    assert.equal(
      capabilityMayClaimDeviceLock(capability),
      canonicalCapability.capabilityMayClaimDeviceLock(capability),
      `capabilityMayClaimDeviceLock(${capability}) drifted`,
    );
  }
});

test("device-lock claims stay restricted to verified lock tiers", () => {
  assert.equal(capabilityMayClaimDeviceLock("android_screen_pinning"), false);
  assert.equal(capabilityMayClaimDeviceLock("ios_family_controls"), false);
  assert.equal(capabilityMayClaimDeviceLock("in_app_focus_only"), false);
  assert.equal(capabilityMayClaimDeviceLock("aivoos_verified"), true);
});

test("entitlement vocabulary mirrors the canonical package", () => {
  assert.deepEqual(
    [...ADDON_GRANTING_STATUSES],
    [...canonicalEntitlement.ADDON_GRANTING_STATUSES],
  );
  assert.deepEqual(FOCUS_ENTITLEMENT_DENIED, canonicalEntitlement.FOCUS_ENTITLEMENT_DENIED);
});

test("policy limits + protocol version mirror the canonical package", () => {
  assert.deepEqual(
    JSON.parse(JSON.stringify(FOCUS_POLICY_LIMITS)),
    JSON.parse(JSON.stringify(canonicalPolicy.FOCUS_POLICY_LIMITS)),
  );
  assert.equal(FOCUS_PROTOCOL_VERSION, canonicalProtocol.FOCUS_PROTOCOL_VERSION);
});

test("pairing wire contract mirrors the canonical package (values + parser behavior)", () => {
  assert.equal(FOCUS_PAIRING_PROTOCOL_VERSION, canonicalPairing.FOCUS_PAIRING_PROTOCOL_VERSION);
  assert.deepEqual(
    [...PAIRABLE_DEVICE_PLATFORMS],
    [...canonicalPairing.PAIRABLE_DEVICE_PLATFORMS],
  );
  // Behavioral drift-lock for the response validator: the mirror and the
  // canonical parser must agree verdict-for-verdict on a fixture battery
  // covering the accept path and every rejection reason.
  const fixtures: unknown[] = [
    { pairingId: "p1", deviceId: "d1", deviceToken: "tok", state: "device_connected", learnerFirstName: "Liam" },
    { pairingId: "p1", deviceId: "d1", deviceToken: null, state: "device_connected", learnerFirstName: null },
    { pairingId: "p1", deviceId: "d1", deviceToken: "tok", state: "device_connected", learnerFirstName: null, extra: 1 },
    null,
    [],
    "nope",
    {},
    { pairingId: "", deviceId: "d1", deviceToken: null, state: "device_connected", learnerFirstName: null },
    { pairingId: "p1", deviceId: 7, deviceToken: null, state: "device_connected", learnerFirstName: null },
    { pairingId: "p1", deviceId: "d1", deviceToken: 7, state: "device_connected", learnerFirstName: null },
    { pairingId: "p1", deviceId: "d1", deviceToken: null, state: "parent_confirmed", learnerFirstName: null },
    { pairingId: "p1", deviceId: "d1", deviceToken: null, state: "device_connected", learnerFirstName: 7 },
    // legacy v1 response shape (enrollToken) must be rejected, not coerced
    { deviceId: "d1", enrollToken: "tok" },
  ];
  for (const fixture of fixtures) {
    assert.deepEqual(
      JSON.parse(JSON.stringify(parseFocusPairResponse(fixture))),
      JSON.parse(JSON.stringify(canonicalPairing.parseFocusPairResponse(fixture))),
      `parseFocusPairResponse drifted for ${JSON.stringify(fixture)}`,
    );
  }
});

/* ---------------- App.tsx mount-order drift-lock ------------------- */

test("FocusDeviceAgentProvider mounts above the role shells inside ErrorBoundary", () => {
  const app = fs.readFileSync(path.join(MOBILE_ROOT, "App.tsx"), "utf8");
  const boundaryAt = app.indexOf("<ErrorBoundary>");
  const agentAt = app.indexOf("<FocusDeviceAgentProvider>");
  const shellAt = app.indexOf("<Shell />");
  assert.ok(boundaryAt >= 0, "ErrorBoundary must exist in App.tsx");
  assert.ok(agentAt >= 0, "FocusDeviceAgentProvider must be mounted in App.tsx");
  assert.ok(shellAt >= 0, "Shell must be mounted in App.tsx");
  assert.ok(
    boundaryAt < agentAt && agentAt < shellAt,
    "mount order must be ErrorBoundary > FocusDeviceAgentProvider > Shell (pre-login, above role shells)",
  );
  // The agent must NOT be nested per-role (that would drop device state on
  // login/logout/role switches).
  assert.ok(
    !/authRole === "learner"[\s\S]{0,400}FocusDeviceAgentProvider/.test(app),
    "the agent must not be mounted inside the learner role shell",
  );
});

test("screens drive protection through the ONE adapter, not copy-pasted lock calls", () => {
  const screens = ["TutorStage.tsx", "HomeworkSession.tsx", "Quizzes.tsx", "Baseline.tsx"];
  for (const screen of screens) {
    const src = fs.readFileSync(path.join(MOBILE_ROOT, "src", "screens", screen), "utf8");
    assert.ok(
      src.includes("useProtectedSession"),
      `${screen} must wire useProtectedSession (Phase 14 adapter)`,
    );
    assert.ok(
      !src.includes("useLessonLock("),
      `${screen} must not call useLessonLock directly — the adapter delegates`,
    );
  }
});
