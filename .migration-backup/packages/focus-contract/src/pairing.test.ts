/**
 * The versioned pairing wire contract (audit F02/F07): request/response
 * validators that BOTH ends consume — the web route parses requests with
 * parseFocusPairRequest, the mobile client parses responses with the
 * drift-locked mirror of parseFocusPairResponse. These tests pin the
 * authority boundary: no client-supplied managementMode/serial survives
 * parsing, `aivoos` is not a pairable platform, and the retired v1 shapes
 * are rejected rather than coerced.
 */
import { describe, expect, it } from "vitest";
import {
  FOCUS_PAIRING_PROTOCOL_VERSION,
  PAIRABLE_DEVICE_PLATFORMS,
  parseFocusPairCapabilityReport,
  parseFocusPairRequest,
  parseFocusPairResponse,
  type FocusPairCapabilityReport,
} from "./index.js";

const report = (over: Partial<FocusPairCapabilityReport> = {}): FocusPairCapabilityReport => ({
  platform: "android",
  managementMode: "android_unmanaged",
  capability: "android_screen_pinning",
  capabilityStatus: "setup_incomplete",
  isDeviceOwner: false,
  lockTaskModeState: "LOCK_TASK_MODE_NONE",
  iosAuthorization: null,
  guidedAccess: null,
  iosSelection: null,
  appVersion: "4.2.0",
  appBuild: "420",
  osVersion: "14",
  aivoosVersion: null,
  securityPatch: null,
  lastFocusTestAt: null,
  lastFocusTestPassed: null,
  ...over,
});

const request = (over: Record<string, unknown> = {}): Record<string, unknown> => ({
  protocolVersion: FOCUS_PAIRING_PROTOCOL_VERSION,
  code: "ABCD-EFGH",
  installationId: "11111111-2222-4333-8444-555555555555",
  platform: "android",
  capabilityReport: report(),
  ...over,
});

describe("parseFocusPairRequest", () => {
  it("accepts the canonical fresh-device request and echoes only known fields", () => {
    const parsed = parseFocusPairRequest(request({ model: "Pixel Tablet" }));
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;
    expect(parsed.value).toMatchObject({
      protocolVersion: 2,
      code: "ABCD-EFGH",
      platform: "android",
      model: "Pixel Tablet",
    });
    expect(parsed.value.capabilityReport).toEqual(report());
  });

  it("accepts the authenticated re-attach shape (deviceId present)", () => {
    const parsed = parseFocusPairRequest(request({ deviceId: "dev-1" }));
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;
    expect(parsed.value.deviceId).toBe("dev-1");
  });

  it("aivoos is NOT a pairable platform — Pad identity comes only from admin enrollment", () => {
    expect(PAIRABLE_DEVICE_PLATFORMS).toEqual(["android", "ios"]);
    const parsed = parseFocusPairRequest(request({ platform: "aivoos" }));
    expect(parsed).toMatchObject({ ok: false });
  });

  it("ignores (never copies) smuggled authority fields: managementMode/serial do not exist to the server", () => {
    const parsed = parseFocusPairRequest(
      request({ managementMode: "aivo_pad", serial: "FAKE-PAD-1" }),
    );
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;
    expect("managementMode" in parsed.value).toBe(false);
    expect("serial" in parsed.value).toBe(false);
  });

  it("requires the versioned envelope and the installation identity", () => {
    expect(parseFocusPairRequest(request({ protocolVersion: 1 }))).toMatchObject({ ok: false });
    expect(parseFocusPairRequest(request({ protocolVersion: undefined }))).toMatchObject({ ok: false });
    expect(parseFocusPairRequest(request({ installationId: undefined }))).toMatchObject({ ok: false });
    expect(parseFocusPairRequest(request({ installationId: "short" }))).toMatchObject({ ok: false });
    expect(parseFocusPairRequest(request({ code: "x" }))).toMatchObject({ ok: false });
    // The retired v1 request shape (serial/managementMode, no version) fails
    // on the missing envelope, not by accident.
    expect(
      parseFocusPairRequest({ code: "ABCD-EFGH", serial: "S-1", platform: "android", managementMode: "aivo_pad" }),
    ).toMatchObject({ ok: false });
  });

  it("treats the capability report as optional but never as loosely typed", () => {
    const absent = parseFocusPairRequest(request({ capabilityReport: undefined }));
    expect(absent.ok && absent.value.capabilityReport === null).toBe(true);
    const nulled = parseFocusPairRequest(request({ capabilityReport: null }));
    expect(nulled.ok && nulled.value.capabilityReport === null).toBe(true);
    expect(
      parseFocusPairRequest(request({ capabilityReport: { capability: "android_screen_pinning" } })),
    ).toMatchObject({ ok: false });
  });
});

describe("parseFocusPairCapabilityReport", () => {
  it("round-trips a full report, iOS selection counts included", () => {
    const full = report({
      platform: "ios",
      managementMode: "ios_unsupervised",
      capability: "ios_family_controls",
      iosAuthorization: "approved_child",
      guidedAccess: "configured",
      iosSelection: { apps: 3, categories: 1, domains: 0 },
      lockTaskModeState: null,
    });
    const parsed = parseFocusPairCapabilityReport(full);
    expect(parsed).toEqual({ ok: true, value: full });
  });

  it("rejects out-of-vocabulary enum values and malformed counts", () => {
    expect(parseFocusPairCapabilityReport(report({ capability: "device_locked" as never }))).toMatchObject({ ok: false });
    expect(parseFocusPairCapabilityReport(report({ managementMode: "root" as never }))).toMatchObject({ ok: false });
    expect(
      parseFocusPairCapabilityReport(report({ iosSelection: { apps: -1, categories: 0, domains: 0 } })),
    ).toMatchObject({ ok: false });
    expect(
      parseFocusPairCapabilityReport(report({ iosSelection: { apps: 1.5, categories: 0, domains: 0 } })),
    ).toMatchObject({ ok: false });
  });
});

describe("parseFocusPairResponse", () => {
  it("accepts fresh-mint and re-attach responses", () => {
    const fresh = parseFocusPairResponse({
      pairingId: "p1",
      deviceId: "d1",
      deviceToken: "tok",
      state: "device_connected",
      learnerFirstName: "Liam",
    });
    expect(fresh.ok && fresh.value.deviceToken === "tok").toBe(true);
    const reattach = parseFocusPairResponse({
      pairingId: "p1",
      deviceId: "d1",
      deviceToken: null,
      state: "device_connected",
      learnerFirstName: null,
    });
    expect(reattach.ok && reattach.value.deviceToken === null).toBe(true);
  });

  it("rejects the retired v1 response (enrollToken) and wrong states", () => {
    expect(parseFocusPairResponse({ deviceId: "d1", enrollToken: "tok" })).toMatchObject({ ok: false });
    expect(
      parseFocusPairResponse({ pairingId: "p1", deviceId: "d1", deviceToken: "tok", state: "parent_confirmed", learnerFirstName: null }),
    ).toMatchObject({ ok: false });
  });
});
