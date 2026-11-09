/**
 * Focus session protocol v2 (Phases 8–9): clientOperationId idempotency,
 * response-loss settlement (terminal reconstructs a lost start), out-of-order
 * safety, ONE active session per device (supersession), lazy deadline
 * expiry, entitlement/policy fail-closed starts, session-ref validation, and
 * the lock_sessions mirror that keeps the v1 admin surfaces reading one feed.
 */
import { afterEach, beforeEach, describe, expect, it } from "vitest";

// This suite models an ENABLED deployment: the tenant rollout gate
// (focusSessions, default OFF — dark launch) admits new v2 starts. Set
// before the first start so the resolver's 30s tenant cache holds it.
process.env.AIVO_FEATURE_FOCUS_SESSIONS = "1";
import { and, eq } from "drizzle-orm";
import { createTestDb, type Db } from "../db/client";
import { seed } from "../db/seed";
import * as s from "../db/schema";
import { DEFAULT_TENANT_ID as T, type Actor } from "../core/rbac";
import { upsertPolicy, PolicyConfig, listPolicies } from "../services/devices/policy";
import { activeLockSession } from "../services/devices/lock-sessions";
import { startFocusSession, settleFocusSession, activeFocusSession, setFocusRolloutOverrideLoader } from "../services/focus/sessions";
import { applyFocusAddonLifecycle } from "../services/billing/focusAddons";
import type { FocusSessionStartRequest } from "@aivo/focus-contract";

const admin: Actor = { id: "ppl-okafor", role: "district_admin", tenantId: T };
let db: Db;
let pad: s.DeviceRow;

beforeEach(async () => {
  db = await createTestDb();
  await seed(db);
  // Enable the district focus block on the fleet policy (managed devices).
  const [fleet] = (await listPolicies(db, admin)).filter((p) => p.scope === "fleet");
  await upsertPolicy(db, admin, "fleet", PolicyConfig.parse({ ...fleet.config, focus: { enabled: true, maxSessionMinutes: 45 } }));
  // Use the un-pooled offline device as a verified Aivo Pad (device_included).
  const [row] = await db.select().from(s.devices).where(eq(s.devices.serial, "AIVO-0x39c4"));
  await db.update(s.devices).set({ managementMode: "aivo_pad", platform: "aivoos", mdmProvider: "none", enrollmentProvenance: "admin_enrollment" }).where(eq(s.devices.id, row.id));
  [pad] = await db.select().from(s.devices).where(eq(s.devices.id, row.id));
});

const startReq = (over: Partial<FocusSessionStartRequest> = {}): FocusSessionStartRequest => ({
  protocolVersion: 2,
  clientOperationId: "op-0001-aaaa",
  learnerId: "noah",
  sessionType: "tutor_lesson",
  sessionRef: "lesson-a",
  requestedCapability: "aivoos_verified",
  verifiedCapability: "aivoos_verified",
  policyVersion: 2,
  policyChecksum: "abc",
  startedAt: new Date().toISOString(),
  localDeadline: new Date(Date.now() + 40 * 60_000).toISOString(),
  ...over,
});

describe("start (idempotent by clientOperationId)", () => {
  it("creates an active session + a lock_sessions mirror + start event; replay returns the SAME serverSessionId", async () => {
    const first = await startFocusSession(db, pad, startReq());
    if ("error" in first) throw new Error(`unexpected ${first.error}`);
    expect(first.response.replayed).toBe(false);
    expect(first.session.entitlementSource).toBe("device_included");

    // v1 coexistence: the Pad admin surface sees the same session as a lock.
    const mirror = await activeLockSession(db, pad);
    expect(mirror).not.toBeNull();
    expect(mirror!.lessonRef).toBe("lesson-a");

    const replay = await startFocusSession(db, pad, startReq());
    if ("error" in replay) throw new Error("unexpected");
    expect(replay.response.replayed).toBe(true);
    expect(replay.response.serverSessionId).toBe(first.response.serverSessionId);
    expect(replay.response.settledOutcome).toBeNull();

    const events = await db.select().from(s.eventLog).where(eq(s.eventLog.type, "focus.session.started"));
    expect(events.length).toBe(1); // the replay never double-publishes
  });

  it("a concurrent/second start with a DIFFERENT operation supersedes — one active session per device", async () => {
    const first = await startFocusSession(db, pad, startReq());
    if ("error" in first) throw new Error("unexpected");
    const second = await startFocusSession(db, pad, startReq({ clientOperationId: "op-0002-bbbb", sessionRef: "lesson-b" }));
    if ("error" in second) throw new Error("unexpected");
    const active = await activeFocusSession(db, pad);
    expect(active!.id).toBe(second.response.serverSessionId);
    const [old] = await db.select().from(s.focusSessions).where(eq(s.focusSessions.id, first.response.serverSessionId));
    expect(old.state).toBe("settled");
    expect(old.outcome).toBe("expired"); // superseded
    // The superseded mirror also closed — one locked row max.
    const mirror = await activeLockSession(db, pad);
    expect(mirror!.lessonRef).toBe("lesson-b");
  });

  it("fails closed: no entitlement (BYOD unlinked learner), disabled policy, bad session ref", async () => {
    // BYOD device without a link → LEARNER_NOT_LINKED (never a silent start).
    const [byod] = await db
      .insert(s.devices)
      .values({ tenantId: T, name: "BYOD", serial: "BYOD-9", enrollTokenHash: "aa", managementMode: "android_unmanaged", mdmProvider: "none" })
      .returning();
    expect(await startFocusSession(db, byod, startReq({ learnerId: "liam" }))).toEqual({ error: "LEARNER_NOT_LINKED" });

    // Linked BYOD learner without any entitlement → ENTITLEMENT_DENIED + Blocked audit.
    await db.insert(s.learnerDeviceLinks).values({ tenantId: T, deviceId: byod.id, learnerId: "liam", state: "active" });
    expect(await startFocusSession(db, byod, startReq({ learnerId: "liam" }))).toEqual({ error: "ENTITLEMENT_DENIED" });
    const blocked = await db
      .select()
      .from(s.auditEvents)
      .where(and(eq(s.auditEvents.tenantId, T), eq(s.auditEvents.action, "focus_session_start"), eq(s.auditEvents.outcome, "Blocked")));
    expect(blocked.length).toBe(1);

    // Entitled but parent policy disabled (BYOD default) → POLICY_DISABLED.
    await applyFocusAddonLifecycle(db, T, {
      learnerId: "liam", addOnId: "focus", status: "active", origin: "stripe", externalRef: "sub_1",
      currentPeriodEnd: null, graceExpiresAt: null, cancelAtPeriodEnd: false, catalogVersion: "v",
      effectiveAt: new Date().toISOString(),
    });
    expect(await startFocusSession(db, byod, startReq({ learnerId: "liam" }))).toEqual({ error: "POLICY_DISABLED" });

    // A LOCAL lesson-shell ref belonging to another learner is rejected.
    const [shell] = await db
      .insert(s.webLessonShellSessions)
      .values({ tenantId: T, learnerId: "maya", tutorSlug: "sage" })
      .returning();
    expect(await startFocusSession(db, pad, startReq({ learnerId: "noah", sessionRef: shell.id }))).toEqual({ error: "SESSION_REF_MISMATCH" });
  });
});

describe("terminal settlement (out-of-order safe)", () => {
  it("settles by clientOperationId; a replayed terminal returns the FIRST outcome", async () => {
    const started = await startFocusSession(db, pad, startReq());
    if ("error" in started) throw new Error("unexpected");
    const done = await settleFocusSession(db, pad, {
      protocolVersion: 2, clientOperationId: "op-0001-aaaa", serverSessionId: started.response.serverSessionId,
      outcome: "completed", reason: "completed", releaseVerified: true, occurredAt: new Date().toISOString(), start: null,
    });
    if ("error" in done) throw new Error("unexpected");
    expect(done.response.outcome).toBe("completed");
    // Mirror settled too.
    expect(await activeLockSession(db, pad)).toBeNull();
    // A late, DIFFERENT terminal replays the recorded truth.
    const replay = await settleFocusSession(db, pad, {
      protocolVersion: 2, clientOperationId: "op-0001-aaaa", serverSessionId: null,
      outcome: "expired", reason: "max_duration", releaseVerified: false, occurredAt: new Date().toISOString(), start: null,
    });
    if ("error" in replay) throw new Error("unexpected");
    expect(replay.response.outcome).toBe("completed");
    const settledEvents = await db.select().from(s.eventLog).where(eq(s.eventLog.type, "focus.session.settled"));
    expect(settledEvents.length).toBe(1);
  });

  it("response-loss: a terminal WITHOUT any server start reconstructs the session from the echoed envelope", async () => {
    const echo = startReq({ clientOperationId: "op-lost-start" });
    const done = await settleFocusSession(db, pad, {
      protocolVersion: 2, clientOperationId: "op-lost-start", serverSessionId: null,
      outcome: "completed", reason: "completed", releaseVerified: true, occurredAt: new Date().toISOString(),
      start: { ...echo },
    });
    if ("error" in done) throw new Error("unexpected");
    expect(done.response.settled).toBe(true);
    const [row] = await db.select().from(s.focusSessions).where(eq(s.focusSessions.clientOperationId, "op-lost-start"));
    expect(row.state).toBe("settled");
    expect(row.outcome).toBe("completed");
    // Out-of-order: the queued start finally lands → replayed with the settled outcome.
    const late = await startFocusSession(db, pad, echo);
    if ("error" in late) throw new Error("unexpected");
    expect(late.response.replayed).toBe(true);
    expect(late.response.settledOutcome).toBe("completed");
    // No echo, no session → nothing truthful to settle.
    expect(
      await settleFocusSession(db, pad, {
        protocolVersion: 2, clientOperationId: "op-total-mystery", serverSessionId: null,
        outcome: "completed", reason: "completed", releaseVerified: true, occurredAt: new Date().toISOString(), start: null,
      }),
    ).toEqual({ error: "NOT_FOUND" });
  });

  it("lazily expires an active session past its local deadline on any read", async () => {
    const started = await startFocusSession(db, pad, startReq({ clientOperationId: "op-deadline" }));
    if ("error" in started) throw new Error("unexpected");
    await db
      .update(s.focusSessions)
      .set({ localDeadline: new Date(Date.now() - 1_000) })
      .where(eq(s.focusSessions.id, started.response.serverSessionId));
    expect(await activeFocusSession(db, pad)).toBeNull();
    const [row] = await db.select().from(s.focusSessions).where(eq(s.focusSessions.id, started.response.serverSessionId));
    expect(row).toMatchObject({ state: "settled", outcome: "expired", releaseReason: "offline_deadline" });
    // The device is never stranded: the mirror unlocked too.
    expect(await activeLockSession(db, pad)).toBeNull();
  });

  it("the server clamps the local deadline to the policy cap (+ tolerance)", async () => {
    const tooLong = await startFocusSession(
      db,
      pad,
      startReq({ clientOperationId: "op-clamp", localDeadline: new Date(Date.now() + 9 * 3_600_000).toISOString() }),
    );
    if ("error" in tooLong) throw new Error("unexpected");
    const [row] = await db.select().from(s.focusSessions).where(eq(s.focusSessions.id, tooLong.response.serverSessionId));
    const cap = Date.now() + 45 * 60_000 + 6 * 60_000; // policy 45m + 5m tolerance + slack
    expect(new Date(row.localDeadline).getTime()).toBeLessThan(cap);
  });
});

describe("tenant rollout admission (Code 3)", () => {
  afterEach(() => setFocusRolloutOverrideLoader(null));

  it("a tenant override turning focusSessions OFF refuses NEW starts (FOCUS_UNAVAILABLE, audited rollout_disabled)", async () => {
    setFocusRolloutOverrideLoader(async () => ({ focusSessions: false }));
    const res = await startFocusSession(db, pad, startReq({ clientOperationId: "op-rollout-1" }));
    expect(res).toEqual({ error: "KILL_SWITCH" });
    const blocked = await db
      .select()
      .from(s.auditEvents)
      .where(and(eq(s.auditEvents.tenantId, T), eq(s.auditEvents.action, "focus_session_start"), eq(s.auditEvents.outcome, "Blocked")));
    expect(blocked.some((a) => (a.details as { reason?: string })?.reason === "rollout_disabled")).toBe(true);
  });

  it("replays and terminals are EXEMPT: an open operation finishes under a disabled rollout", async () => {
    const started = await startFocusSession(db, pad, startReq({ clientOperationId: "op-rollout-2" }));
    if ("error" in started) throw new Error(`unexpected ${started.error}`);

    setFocusRolloutOverrideLoader(async () => ({ focusSessions: false }));
    const replay = await startFocusSession(db, pad, startReq({ clientOperationId: "op-rollout-2" }));
    if ("error" in replay) throw new Error("a replay must never be rollout-gated");
    expect(replay.response.replayed).toBe(true);

    const settled = await settleFocusSession(db, pad, {
      protocolVersion: 2,
      clientOperationId: "op-rollout-2",
      serverSessionId: replay.response.serverSessionId,
      outcome: "released",
      reason: "adult_release_local",
      releaseVerified: true,
      releaseEvidence: "released",
      occurredAt: new Date().toISOString(),
      start: null,
    });
    if ("error" in settled) throw new Error("a terminal must never be rollout-gated");
    expect(settled.response.settled).toBe(true);
  });

  it("the v2 protocol kill (focusSessionV2Protocol false) blocks new starts", async () => {
    setFocusRolloutOverrideLoader(async () => ({ focusSessionV2Protocol: false }));
    const res = await startFocusSession(db, pad, startReq({ clientOperationId: "op-rollout-3" }));
    expect(res).toEqual({ error: "KILL_SWITCH" });
  });
});
