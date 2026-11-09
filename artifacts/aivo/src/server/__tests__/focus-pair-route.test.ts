/**
 * Cross-seam proof for the pairing contract (audit F02): the ACTUAL mobile
 * device client (apps/mobile/src/focus/api.ts — the code that ships in the
 * app, not a re-implementation) drives the ACTUAL web route handler
 * (POST /api/devices/focus/pair) against the real migrated PGlite store.
 * The historical failure was exactly here — a unit mock answering
 * `enrollToken` hid that the live route required serial/managementMode and
 * answered `deviceToken` — so this suite exists to make that class of drift
 * impossible to reintroduce silently.
 */
import { beforeAll, describe, expect, it, vi } from "vitest";
import os from "node:os";
import path from "node:path";
import { eq } from "drizzle-orm";
import type { FocusCapabilityReport } from "@aivo/focus-contract";

// Rotating IP per headers() read so the route's 10/min/IP budget never
// couples unrelated tests; pinnable for the rate-limit case itself.
let pinnedIp: string | null = null;
let ipCounter = 0;
vi.mock("next/headers", () => ({
  cookies: async () => ({ get: () => undefined }),
  headers: async () => ({
    get: (name: string) =>
      name.toLowerCase() === "x-forwarded-for" ? (pinnedIp ?? `10.9.${Math.floor(ipCounter / 250)}.${ipCounter++ % 250}`) : null,
  }),
}));

// The REAL mobile client, imported from the app tree.
import { createFocusDeviceApi, type FocusDeviceCredentials } from "../../../../mobile/src/focus/api.ts";
import type { Db } from "../db/client";

let db: Db;
let T: string;
beforeAll(async () => {
  process.env.PGLITE_DATA_DIR = path.join(
    os.tmpdir(),
    `aivo-focus-pair-route-${Date.now()}-${Math.random().toString(36).slice(2)}`,
  );
  const { getDb } = await import("../db/client");
  const { DEFAULT_TENANT_ID } = await import("../core/rbac");
  db = await getDb(); // migrate (incl. 0059) + demo seed
  T = DEFAULT_TENANT_ID;
}, 120_000);

/** Bridge the client's fetch to the real route handler — no HTTP server. */
const routeFetch: typeof fetch = async (input, init) => {
  const { POST } = await import("../../app/api/devices/focus/pair/route");
  return POST(new Request(String(input), init as RequestInit)) as unknown as Response;
};

const capabilityReport = (over: Partial<FocusCapabilityReport> = {}): FocusCapabilityReport => ({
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

const clientFor = (creds: () => FocusDeviceCredentials | null) =>
  createFocusDeviceApi({ fetchFn: routeFetch, apiBase: "http://device.test", credentials: creds });

const mint = async (learnerId: string) => {
  const { mintPairingCode } = await import("../services/focus/pairing");
  return mintPairingCode(db, { id: "ppl-sarah", role: "parent", tenantId: T }, learnerId);
};

describe("the shipping client against the shipping route", () => {
  it("fresh Android device: pairs, stores the wire deviceToken as enrollToken, and that credential authenticates device calls", async () => {
    const { code } = await mint("liam");
    const api = clientFor(() => null);
    const res = await api.pairDevice({
      code,
      installationId: "inst-route-android-1",
      platform: "android",
      capabilityReport: capabilityReport(),
    });
    if (!res.ok) throw new Error(`pairing failed: ${res.reason}`);
    expect(res.learnerFirstName).toBe("Liam");

    const s = await import("../db/schema");
    const [device] = await db.select().from(s.devices).where(eq(s.devices.id, res.credentials.deviceId));
    expect(device).toMatchObject({
      managementMode: "android_unmanaged",
      enrollmentProvenance: "byod_pairing",
      installationId: "inst-route-android-1",
      platform: "android",
      serial: "",
    });
    // The stored credential (wire deviceToken) is the live device bearer.
    const { authenticateDevice } = await import("../services/devices/policy");
    expect(await authenticateDevice(db, res.credentials.deviceId, res.credentials.enrollToken)).not.toBeNull();
  });

  it("fresh iOS device pairs with server-derived ios_unsupervised", async () => {
    const { code } = await mint("maya");
    const api = clientFor(() => null);
    const res = await api.pairDevice({
      code,
      installationId: "inst-route-ios-1",
      platform: "ios",
      model: "iPad",
      capabilityReport: capabilityReport({
        platform: "ios",
        managementMode: "ios_unsupervised",
        capability: "ios_family_controls",
        iosAuthorization: "notDetermined",
        guidedAccess: "not_configured",
        iosSelection: { apps: 0, categories: 0, domains: 0 },
        lockTaskModeState: null,
      }),
    });
    if (!res.ok) throw new Error(`pairing failed: ${res.reason}`);
    expect(res.learnerFirstName).toBe("Maya");
    const s = await import("../db/schema");
    const [device] = await db.select().from(s.devices).where(eq(s.devices.id, res.credentials.deviceId));
    expect(device.managementMode).toBe("ios_unsupervised");
    expect(device.name).toBe("iPad");
  });

  it("wrong and expired codes come back as ONE generic denial", async () => {
    const api = clientFor(() => null);
    const wrong = await api.pairDevice({
      code: "ZZZZ-ZZZZ",
      installationId: "inst-route-wrong-1",
      platform: "android",
      capabilityReport: capabilityReport(),
    });
    expect(wrong).toEqual({ ok: false, reason: "denied" });

    const minted = await mint("liam");
    const s = await import("../db/schema");
    await db
      .update(s.focusPairingCodes)
      .set({ expiresAt: new Date(Date.now() - 1_000) })
      .where(eq(s.focusPairingCodes.id, minted.pairing.id));
    const expired = await api.pairDevice({
      code: minted.code,
      installationId: "inst-route-exp-1",
      platform: "android",
      capabilityReport: capabilityReport(),
    });
    expect(expired).toEqual({ ok: false, reason: "denied" });
  });

  it("a lost response retries into a rotated credential for the SAME device row", async () => {
    const { code } = await mint("liam");
    // First redemption's response is "lost": the client never saves creds.
    const api = clientFor(() => null);
    const first = await api.pairDevice({
      code,
      installationId: "inst-route-retry-1",
      platform: "android",
      capabilityReport: capabilityReport(),
    });
    if (!first.ok) throw new Error("unexpected denial");
    const retry = await api.pairDevice({
      code,
      installationId: "inst-route-retry-1",
      platform: "android",
      capabilityReport: capabilityReport(),
    });
    if (!retry.ok) throw new Error("retry should converge");
    expect(retry.credentials.deviceId).toBe(first.credentials.deviceId);
    expect(retry.credentials.enrollToken).not.toBe(first.credentials.enrollToken);
    const { authenticateDevice } = await import("../services/devices/policy");
    expect(await authenticateDevice(db, first.credentials.deviceId, first.credentials.enrollToken)).toBeNull();
    expect(await authenticateDevice(db, retry.credentials.deviceId, retry.credentials.enrollToken)).not.toBeNull();
    // ...while a DIFFERENT installation presenting the used code is denied.
    const thief = await api.pairDevice({
      code,
      installationId: "inst-route-retry-2",
      platform: "android",
      capabilityReport: capabilityReport(),
    });
    expect(thief).toEqual({ ok: false, reason: "denied" });
  });

  it("an enrolled device re-attaches with preserved credentials (deviceToken null on the wire)", async () => {
    const first = await mint("liam");
    let stored: FocusDeviceCredentials | null = null;
    const api = clientFor(() => stored);
    const paired = await api.pairDevice({
      code: first.code,
      installationId: "inst-route-reattach-1",
      platform: "android",
      capabilityReport: capabilityReport(),
    });
    if (!paired.ok) throw new Error("unexpected denial");
    stored = paired.credentials;

    const second = await mint("maya");
    const reattached = await api.pairDevice({
      code: second.code,
      installationId: "inst-route-reattach-1",
      platform: "android",
      capabilityReport: capabilityReport(),
    });
    if (!reattached.ok) throw new Error("re-attach should succeed");
    expect(reattached.credentials).toEqual(stored); // preserved, not rotated
    expect(reattached.learnerFirstName).toBe("Maya");
    const { authenticateDevice } = await import("../services/devices/policy");
    expect(await authenticateDevice(db, stored.deviceId, stored.enrollToken)).not.toBeNull();
  });

  it("the retired v1 request shape and forged platform/authority fail at the contract edge", async () => {
    // Legacy client body ({code, capabilityReport} / serial+managementMode):
    // 400 VALIDATION, never a silent half-pair.
    const legacy = await routeFetch("http://device.test/api/devices/focus/pair", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ code: "ABCD-EFGH", capabilityReport: { capability: "android_screen_pinning" } }),
    });
    expect(legacy.status).toBe(400);
    const v1 = await routeFetch("http://device.test/api/devices/focus/pair", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        code: "ABCD-EFGH",
        serial: "FAKE-PAD",
        platform: "aivoos",
        managementMode: "aivo_pad",
      }),
    });
    expect(v1.status).toBe(400);

    // A well-formed request smuggling authority keys pairs as UNMANAGED —
    // the parser never copies them and the server derives the mode.
    const { code } = await mint("liam");
    const res = await routeFetch("http://device.test/api/devices/focus/pair", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        protocolVersion: 2,
        code,
        installationId: "inst-route-forged-1",
        platform: "android",
        managementMode: "aivo_pad",
        serial: "FAKE-PAD-2",
        capabilityReport: capabilityReport({
          platform: "aivoos",
          managementMode: "aivo_pad",
          capability: "aivoos_verified",
          capabilityStatus: "verified",
          isDeviceOwner: true,
          aivoosVersion: "1.0.0",
        }),
      }),
    });
    expect(res.status).toBe(200);
    const body = (await res.json()) as { data: { deviceId: string } };
    const s = await import("../db/schema");
    const [device] = await db.select().from(s.devices).where(eq(s.devices.id, body.data.deviceId));
    expect(device.managementMode).toBe("android_unmanaged");
    expect(device.enrollmentProvenance).toBe("byod_pairing");
    const { isVerifiedAivoPad } = await import("../services/focus/entitlement");
    expect(isVerifiedAivoPad(device)).toBe(false);
  });

  it("the IP rate limit answers 429, which the client treats as transient", async () => {
    pinnedIp = "203.0.113.77";
    try {
      const api = clientFor(() => null);
      let sawNetwork = false;
      for (let i = 0; i < 12; i++) {
        const res = await api.pairDevice({
          code: "ZZZZ-YYYY",
          installationId: `inst-route-rl-${i}0000`,
          platform: "android",
          capabilityReport: capabilityReport(),
        });
        if (!res.ok && res.reason === "network") {
          sawNetwork = true;
          break;
        }
        expect(res).toEqual({ ok: false, reason: "denied" });
      }
      expect(sawNetwork).toBe(true);
    } finally {
      pinnedIp = null;
    }
  });
});
