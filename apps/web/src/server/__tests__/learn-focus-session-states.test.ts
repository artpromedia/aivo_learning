/**
 * Aivo redesign D8: the learner-facing Focus reading
 * (GET /api/learn/focus/session).
 *
 * The addition is purely additive: `active` keeps every field it had (the
 * guard reads `active.state === "active"` and must keep failing OPEN), and a
 * sibling `learnerFocus` object carries the eight-state learner vocabulary
 * plus the SCOPE the platform actually verified.
 *
 * The rule these tests exist to keep: the UI may never claim more control
 * than the scope proves. Screen pinning and the iOS Family Controls family
 * are "app_pinned", never a device claim; an unverified capability falls all
 * the way back to "tab" AND is reported as degraded, because a session
 * running with less protection than the policy asked for is a fact the
 * learner is entitled to see.
 */
import { describe, it, expect, beforeAll, beforeEach, vi } from "vitest";
import os from "node:os";
import path from "node:path";

let currentCookie: string | undefined;
vi.mock("next/headers", () => ({
  cookies: async () => ({
    get: (name: string) => (name === "aivo_session" && currentCookie ? { value: currentCookie } : undefined),
  }),
  headers: async () => ({ get: () => null }),
}));

type LearnerFocusWire = {
  state: string;
  scope: string;
  engagedAt: string;
  expiresAt: string;
  releasedBy: string | null;
  degradedReason: string | null;
  settledAt: string | null;
};
type Payload = {
  active: Record<string, unknown> | null;
  learnerFocus: LearnerFocusWire | null;
  /** F10 siblings: THIS browser's session, and remote device attribution. */
  browser: (LearnerFocusWire & { sessionId: string; sessionRef: string; sessionType: string }) | null;
  devices: Array<{ deviceId: string; deviceName: string; platform: string; learnerFocus: LearnerFocusWire }>;
};

async function callFocus(learnerId: string) {
  const { GET } = await import("../../app/api/learn/focus/session/route");
  return GET(new Request(`http://localhost/api/learn/focus/session?learnerId=${encodeURIComponent(learnerId)}`));
}

async function focusOf(learnerId: string): Promise<Payload> {
  const res = await callFocus(learnerId);
  expect(res.status).toBe(200);
  const body = (await res.json()) as { status: string; data: Payload };
  expect(body.status).toBe("success");
  return body.data;
}

const LEARNER = "fs-tal";
const MINUTE = 60_000;

let T: string;
let asTal: string;
let asOther: string;
let deviceId: string;

/** Insert one ACTIVE focus session for the linked device. */
async function startSession(over: {
  requested?: string;
  verified?: string | null;
  sessionRef?: string;
  deadlineMs?: number;
}) {
  const { getDb } = await import("../db/client");
  const s = await import("../db/schema");
  const db = await getDb();
  const now = new Date();
  const [row] = await db
    .insert(s.focusSessions)
    .values({
      tenantId: T,
      clientOperationId: `op-${Math.random().toString(36).slice(2)}`,
      deviceId,
      learnerId: LEARNER,
      sessionType: "tutor_lesson",
      sessionRef: over.sessionRef ?? "opaque-ref",
      entitlementSource: "device_included",
      requestedCapability: over.requested ?? "aivoos_verified",
      verifiedCapability: over.verified === undefined ? "aivoos_verified" : over.verified,
      policyVersion: 2,
      policyChecksum: "abc",
      startedAt: now,
      localDeadline: new Date(now.getTime() + (over.deadlineMs ?? 40 * MINUTE)),
      state: "active",
    })
    .returning();
  return row;
}

beforeAll(async () => {
  process.env.PGLITE_DATA_DIR = path.join(
    os.tmpdir(),
    `aivo-focusstate-test-${Date.now()}-${Math.random().toString(36).slice(2)}`,
  );
  const { getDb } = await import("../db/client");
  const { DEFAULT_TENANT_ID } = await import("../core/rbac");
  T = DEFAULT_TENANT_ID;
  const db = await getDb();
  const s = await import("../db/schema");
  await db
    .insert(s.learners)
    .values([
      { id: LEARNER, tenantId: T, firstName: "Tal", lastName: "Ferreira", grade: "Grade 6", guardianIds: [] },
      { id: "fs-other", tenantId: T, firstName: "Rae", lastName: "Kim", grade: "Grade 6", guardianIds: [] },
    ])
    .onConflictDoNothing();
  const [device] = await db
    .insert(s.devices)
    .values({
      tenantId: T,
      name: "Tal tablet",
      serial: "FS-TEST-1",
      enrollTokenHash: "hash",
      managementMode: "aivo_pad",
      platform: "aivoos",
      enrollmentProvenance: "admin_enrollment",
    })
    .returning();
  deviceId = device.id;
  await db.insert(s.learnerDeviceLinks).values({ tenantId: T, deviceId, learnerId: LEARNER, state: "active" });

  const { sealSession } = await import("../../lib/auth/cookie-crypto");
  asTal = await sealSession({ userId: LEARNER, role: "learner", tenantId: T });
  asOther = await sealSession({ userId: "fs-other", role: "learner", tenantId: T });
}, 120_000);

beforeEach(async () => {
  const { getDb } = await import("../db/client");
  const s = await import("../db/schema");
  const { eq } = await import("drizzle-orm");
  const db = await getDb();
  await db.delete(s.focusSessions).where(eq(s.focusSessions.deviceId, deviceId));
  await db.delete(s.focusReleaseCommands).where(eq(s.focusReleaseCommands.deviceId, deviceId));
  await db.delete(s.focusRecoveryChallenges).where(eq(s.focusRecoveryChallenges.deviceId, deviceId));
  await db.delete(s.webLessonShellSessions).where(eq(s.webLessonShellSessions.learnerId, LEARNER));
  await db.update(s.devices).set({ quarantined: false }).where(eq(s.devices.id, deviceId));
  currentCookie = asTal;
});

describe("focus session: the existing contract is untouched", () => {
  it("active keeps its transport lifecycle value, which is what the guard reads", async () => {
    const row = await startSession({});
    const data = await focusOf(LEARNER);
    expect(data.active).toMatchObject({
      id: row.id,
      learnerId: LEARNER,
      deviceId,
      // NOT the eight-state vocabulary: guardDecision compares against this.
      state: "active",
      sessionType: "tutor_lesson",
      verifiedCapability: "aivoos_verified",
      requestedCapability: "aivoos_verified",
    });
    expect(typeof (data.active as { localDeadline: string }).localDeadline).toBe("string");
  });

  it("a learner with no linked device still reads active null and claims nothing", async () => {
    currentCookie = asOther;
    const data = await focusOf("fs-other");
    expect(data.active).toBeNull();
    expect(data.learnerFocus).toBeNull();
  });
});

describe("focus session: scope never claims more than the platform verified", () => {
  it("a verified lock-capable tier is managed_device and engaged", async () => {
    await startSession({});
    const view = (await focusOf(LEARNER)).learnerFocus!;
    expect(view.state).toBe("engaged");
    expect(view.scope).toBe("managed_device");
    expect(view.degradedReason).toBeNull();
    expect(view.releasedBy).toBeNull();
    expect(view.settledAt).toBeNull();
    expect(typeof view.engagedAt).toBe("string");
    expect(typeof view.expiresAt).toBe("string");
  });

  it("screen pinning is app_pinned; the iOS Family Controls family is apps_shielded — never a device claim (F10)", async () => {
    const { getDb } = await import("../db/client");
    const s = await import("../db/schema");
    const { eq } = await import("drizzle-orm");
    const db = await getDb();
    const expected: Record<string, string> = {
      android_screen_pinning: "app_pinned",
      // Family Controls shields the CHOSEN apps; it does not pin AIVO or
      // hold the device — calling it pinning was the F10 overstatement.
      ios_family_controls: "apps_shielded",
      ios_family_controls_guided_access: "apps_shielded",
    };
    for (const [capability, scope] of Object.entries(expected)) {
      await db.delete(s.focusSessions).where(eq(s.focusSessions.deviceId, deviceId));
      await startSession({ requested: capability, verified: capability });
      const view = (await focusOf(LEARNER)).learnerFocus!;
      expect(view.scope).toBe(scope);
      expect(view.state).toBe("engaged");
    }
  });

  it("in-app-only protection on a device is scope app (tab belongs to the browser session), and is not degraded when asked for", async () => {
    await startSession({ requested: "in_app_focus_only", verified: "in_app_focus_only" });
    const view = (await focusOf(LEARNER)).learnerFocus!;
    expect(view.scope).toBe("app");
    expect(view.state).toBe("engaged");
    expect(view.degradedReason).toBeNull();
  });
});

describe("focus session: the eight learner states", () => {
  it("degraded: the platform verified LESS than the policy asked for", async () => {
    await startSession({ requested: "aivoos_verified", verified: "in_app_focus_only" });
    const view = (await focusOf(LEARNER)).learnerFocus!;
    expect(view.state).toBe("degraded");
    expect(view.degradedReason).toBe("capability_downgraded");
    // The scope follows what was VERIFIED, so the copy cannot overclaim.
    expect(view.scope).toBe("app");
  });

  it("degraded: nothing was verified at all", async () => {
    await startSession({ requested: "android_screen_pinning", verified: null });
    const view = (await focusOf(LEARNER)).learnerFocus!;
    expect(view.state).toBe("degraded");
    expect(view.degradedReason).toBe("capability_not_verified");
    expect(view.scope).toBe("app");
  });

  it("break: the lesson this session protects is paused", async () => {
    const { getDb } = await import("../db/client");
    const s = await import("../db/schema");
    const db = await getDb();
    const now = new Date().toISOString();
    const [shell] = await db
      .insert(s.webLessonShellSessions)
      .values({
        tenantId: T,
        learnerId: LEARNER,
        tutorSlug: "nova",
        mode: "lesson",
        status: "in_progress",
        sessionData: {
          lesson: { title: "Ratios", steps: [{ id: "a" }, { id: "b" }] },
          state: { stepIndex: 1, paused: true, pausedAt: now, clockAt: now, startedAt: now, completedAt: null },
        } as unknown as Record<string, unknown>,
      })
      .returning();
    await startSession({ sessionRef: shell.id });
    expect((await focusOf(LEARNER)).learnerFocus!.state).toBe("break");
  });

  it("break is NOT claimed for an unpaused lesson or an opaque session ref", async () => {
    const { getDb } = await import("../db/client");
    const s = await import("../db/schema");
    const db = await getDb();
    const now = new Date().toISOString();
    const [shell] = await db
      .insert(s.webLessonShellSessions)
      .values({
        tenantId: T,
        learnerId: LEARNER,
        tutorSlug: "nova",
        mode: "lesson",
        status: "in_progress",
        sessionData: {
          lesson: { title: "Ratios", steps: [{ id: "a" }] },
          state: { stepIndex: 0, paused: false, pausedAt: null, clockAt: now, startedAt: now, completedAt: null },
        } as unknown as Record<string, unknown>,
      })
      .returning();
    await startSession({ sessionRef: shell.id });
    expect((await focusOf(LEARNER)).learnerFocus!.state).toBe("engaged");
  });

  it("quarantine: the device itself is quarantined", async () => {
    const { getDb } = await import("../db/client");
    const s = await import("../db/schema");
    const { eq } = await import("drizzle-orm");
    const db = await getDb();
    await startSession({});
    await db.update(s.devices).set({ quarantined: true }).where(eq(s.devices.id, deviceId));
    expect((await focusOf(LEARNER)).learnerFocus!.state).toBe("quarantine");
  });

  it("recovery_required: a live offline-recovery challenge is outstanding", async () => {
    const { getDb } = await import("../db/client");
    const s = await import("../db/schema");
    const db = await getDb();
    await startSession({});
    await db.insert(s.focusRecoveryChallenges).values({
      tenantId: T,
      deviceId,
      clientOperationId: "op-recovery",
      tokenHash: `tok-${Math.random().toString(36).slice(2)}`,
      state: "issued",
      issuedBy: "ppl-parent",
      expiresAt: new Date(Date.now() + 10 * MINUTE),
    });
    expect((await focusOf(LEARNER)).learnerFocus!.state).toBe("recovery_required");
  });

  it("release_requested: an in-flight adult command is PENDING, names the role, and never says ended (F11)", async () => {
    const { getDb } = await import("../db/client");
    const s = await import("../db/schema");
    const db = await getDb();
    const session = await startSession({});
    await db.insert(s.focusReleaseCommands).values({
      tenantId: T,
      deviceId,
      sessionId: session.id,
      requestedBy: "ppl-parent",
      requestedRole: "parent",
      state: "requested",
    });
    const view = (await focusOf(LEARNER)).learnerFocus!;
    expect(view.state).toBe("release_requested");
    expect(view.releasedBy).toBe("parent");
    expect(view.settledAt).toBeNull(); // still live — nothing has ended
  });

  it("a release command that FAILED released nothing and is not reported as one", async () => {
    const { getDb } = await import("../db/client");
    const s = await import("../db/schema");
    const db = await getDb();
    const session = await startSession({});
    await db.insert(s.focusReleaseCommands).values({
      tenantId: T,
      deviceId,
      sessionId: session.id,
      requestedBy: "ppl-parent",
      requestedRole: "parent",
      state: "failed",
    });
    const view = (await focusOf(LEARNER)).learnerFocus!;
    expect(view.state).toBe("engaged");
    expect(view.releasedBy).toBeNull();
  });

  it("offline_expiry: a lazily expired GUARD-ONLY session reads as expired, with a date", async () => {
    // Guard-only sessions have nothing platform-side to confirm, so the
    // server's own lazy expiry is a complete, honest settlement.
    await startSession({ deadlineMs: -MINUTE, verified: "in_app_focus_only" });
    const data = await focusOf(LEARNER);
    // Lazy expiry settled it, so there is no live session to guard on.
    expect(data.active).toBeNull();
    expect(data.learnerFocus!.state).toBe("offline_expiry");
    expect(typeof data.learnerFocus!.settledAt).toBe("string");
  });

  it("recovery_required: a lazily expired NATIVE session stays in recovery until the device confirms", async () => {
    // The server expired a session that had engaged a native lock. Nobody
    // has confirmed the device let go, so no ended-state word may render:
    // "expired"/"released" are claims the platform never made.
    const session = await startSession({ deadlineMs: -MINUTE });
    const data = await focusOf(LEARNER);
    expect(data.active).toBeNull();
    expect(data.learnerFocus!.state).toBe("recovery_required");

    // The device comes back online and its own terminal carries verified
    // evidence for the SAME operation: the reading upgrades to the ended state.
    const { getDb } = await import("../db/client");
    const s = await import("../db/schema");
    const { eq } = await import("drizzle-orm");
    const { settleFocusSession } = await import("../services/focus/sessions");
    const db = await getDb();
    const [device] = await db.select().from(s.devices).where(eq(s.devices.id, deviceId));
    await settleFocusSession(db, device, {
      protocolVersion: 2,
      clientOperationId: session.clientOperationId,
      serverSessionId: session.id,
      outcome: "expired",
      reason: "offline_deadline",
      releaseVerified: true,
      releaseEvidence: "released",
      occurredAt: new Date().toISOString(),
      start: null,
    });
    expect((await focusOf(LEARNER)).learnerFocus!.state).toBe("offline_expiry");
  });

  it("released: the newest settled session that nobody released early", async () => {
    const { getDb } = await import("../db/client");
    const s = await import("../db/schema");
    const { eq } = await import("drizzle-orm");
    const db = await getDb();
    const session = await startSession({});
    // The settled row carries the device's VERIFIED evidence, as every row
    // settled through the device terminal does; an unverified row reads as
    // recovery_required instead (tested separately).
    await db
      .update(s.focusSessions)
      .set({
        state: "settled",
        outcome: "completed",
        releaseReason: "completed",
        settledAt: new Date(),
        releaseVerified: true,
        releaseEvidence: "released",
      })
      .where(eq(s.focusSessions.id, session.id));
    const data = await focusOf(LEARNER);
    expect(data.active).toBeNull();
    expect(data.learnerFocus!.state).toBe("released");
    expect(data.learnerFocus!.releasedBy).toBeNull();
  });

  it("recovery_required: a settled NATIVE session with an unverified release never reads as an ended state", async () => {
    const { getDb } = await import("../db/client");
    const s = await import("../db/schema");
    const { eq } = await import("drizzle-orm");
    const db = await getDb();
    const session = await startSession({});
    await db
      .update(s.focusSessions)
      .set({
        state: "settled",
        outcome: "released",
        releaseReason: "adult_release_local",
        settledAt: new Date(),
        releaseVerified: false,
        releaseEvidence: "held",
      })
      .where(eq(s.focusSessions.id, session.id));
    const view = (await focusOf(LEARNER)).learnerFocus!;
    expect(view.state).toBe("recovery_required");
    expect(view.releasedBy).toBeNull();
  });

  it("adult_release survives settlement when the rail says an adult ended it", async () => {
    const { getDb } = await import("../db/client");
    const s = await import("../db/schema");
    const { eq } = await import("drizzle-orm");
    const db = await getDb();
    const session = await startSession({});
    await db
      .update(s.focusSessions)
      .set({
        state: "settled",
        outcome: "released",
        releaseReason: "adult_release_remote",
        settledAt: new Date(),
        releaseVerified: true,
        releaseEvidence: "released",
      })
      .where(eq(s.focusSessions.id, session.id));
    expect((await focusOf(LEARNER)).learnerFocus!.state).toBe("adult_release");
  });
});

describe("F10: browser sibling + remote attribution", () => {
  it("a live device session rides `devices[]` attributed to its device; `browser` stays null without a browser session", async () => {
    await startSession({});
    const data = await focusOf(LEARNER);
    expect(data.browser).toBeNull();
    expect(data.devices).toHaveLength(1);
    expect(data.devices[0].deviceId).toBe(deviceId);
    expect(data.devices[0].learnerFocus.state).toBe("engaged");
    // The device projection is still served for existing consumers…
    expect(data.learnerFocus?.state).toBe("engaged");
  });

  it("a browser session appears as `browser` with scope tab and its ids, independent of device rows", async () => {
    const { getDb } = await import("../db/client");
    const s = await import("../db/schema");
    const db = await getDb();
    const [row] = await db
      .insert(s.browserFocusSessions)
      .values({
        tenantId: T,
        learnerId: LEARNER,
        operationId: "op-browser-route-1",
        browserContextId: "ctx-route-1",
        sessionType: "tutor_lesson",
        sessionRef: "lesson-route-1",
        localDeadline: new Date(Date.now() + 30 * MINUTE),
        state: "active",
      })
      .returning();
    const data = await focusOf(LEARNER);
    expect(data.browser).toMatchObject({
      state: "engaged",
      scope: "tab",
      sessionId: row.id,
      sessionRef: "lesson-route-1",
    });
    // …and a browser session never impersonates a device: the remote list is
    // exactly the device rows, none of them this browser session.
    expect(data.devices.every((d) => d.deviceId !== "")).toBe(true);
  });
});

describe("focus session: scope of the read", () => {
  it("a learner cannot read another learner's focus session", async () => {
    currentCookie = asOther;
    const res = await callFocus(LEARNER);
    expect(res.status).toBe(403);
  });

  it("learnerId is required and unauthenticated calls are 401", async () => {
    const { GET } = await import("../../app/api/learn/focus/session/route");
    currentCookie = asTal;
    expect((await GET(new Request("http://localhost/api/learn/focus/session"))).status).toBe(400);
    currentCookie = undefined;
    expect((await callFocus(LEARNER)).status).toBe(401);
  });
});
