/**
 * Focus release VERIFICATION invariants (release-safety P0s, server half).
 *
 * The session engine's idempotency suite proves the OUTCOME is settled
 * exactly once. This suite proves the orthogonal ledger on top of it:
 *
 *  - a releaseVerified:false terminal is recorded false and NOTHING
 *    normalizes it to true — not a replay, not a quarantine, not a server
 *    bookkeeping settle;
 *  - a LATER verified terminal for the same clientOperationId upgrades the
 *    row (write-once-upward) while the settled outcome stays immutable;
 *  - a later UNVERIFIED terminal never downgrades a verified row;
 *  - server-side settles that observed nothing (lazy expiry, supersession,
 *    safelyEnd on device-removal/billing) record honest unknowns;
 *  - quarantine is its own column, never a synonym for verified release;
 *  - the recovery queue lists exactly the settled-but-unverified rows and
 *    is untouched by billing changes and kill switches;
 *  - kill switches block NEW starts only: replays, terminals and recovery
 *    all keep working with the switch pulled.
 */
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { and, eq } from "drizzle-orm";

// This suite models an ENABLED deployment: the tenant rollout gate
// (focusSessions, default OFF — dark launch) admits new v2 starts. Set
// before the first start so the resolver's 30s tenant cache holds it.
process.env.AIVO_FEATURE_FOCUS_SESSIONS = "1";
import { createTestDb, type Db } from "../db/client";
import { seed } from "../db/seed";
import * as s from "../db/schema";
import { DEFAULT_TENANT_ID as T, type Actor } from "../core/rbac";
import { upsertPolicy, PolicyConfig, listPolicies } from "../services/devices/policy";
import {
  activeFocusSession,
  focusSessionNeedsRecovery,
  focusSessionsAwaitingRecovery,
  focusStartKilled,
  safelyEndActiveFocusSessions,
  settleFocusSession,
  startFocusSession,
} from "../services/focus/sessions";
import { applyFocusAddonLifecycle } from "../services/billing/focusAddons";
import type { FocusSessionStartRequest } from "@aivo/focus-contract";

const admin: Actor = { id: "ppl-okafor", role: "district_admin", tenantId: T };
let db: Db;
let pad: s.DeviceRow;

beforeEach(async () => {
  db = await createTestDb();
  await seed(db);
  const [fleet] = (await listPolicies(db, admin)).filter((p) => p.scope === "fleet");
  await upsertPolicy(db, admin, "fleet", PolicyConfig.parse({ ...fleet.config, focus: { enabled: true, maxSessionMinutes: 45 } }));
  const [row] = await db.select().from(s.devices).where(eq(s.devices.serial, "AIVO-0x39c4"));
  await db.update(s.devices).set({ managementMode: "aivo_pad", platform: "aivoos", mdmProvider: "none", enrollmentProvenance: "admin_enrollment" }).where(eq(s.devices.id, row.id));
  [pad] = await db.select().from(s.devices).where(eq(s.devices.id, row.id));
});

afterEach(() => {
  delete process.env.AIVO_KILL_FOCUS;
  delete process.env.AIVO_KILL_FOCUS_MANAGED_ANDROID;
});

const startReq = (over: Partial<FocusSessionStartRequest> = {}): FocusSessionStartRequest => ({
  protocolVersion: 2,
  clientOperationId: "op-rv-0001",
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

const terminal = (over: Record<string, unknown> = {}) => ({
  protocolVersion: 2 as const,
  clientOperationId: "op-rv-0001",
  serverSessionId: null,
  outcome: "released" as const,
  reason: "adult_release_local" as const,
  releaseVerified: false,
  releaseEvidence: "held" as const,
  releaseAttempts: 3,
  occurredAt: new Date().toISOString(),
  start: null,
  ...over,
});

async function row(clientOperationId: string): Promise<s.FocusSessionRow> {
  const [found] = await db
    .select()
    .from(s.focusSessions)
    .where(and(eq(s.focusSessions.deviceId, pad.id), eq(s.focusSessions.clientOperationId, clientOperationId)));
  return found;
}

describe("releaseVerified is never normalized upward without evidence", () => {
  it("records false as false, marks the session recoveryRequired, and says so in the response", async () => {
    await startFocusSession(db, pad, startReq());
    const settled = await settleFocusSession(db, pad, terminal());
    if ("error" in settled) throw new Error("unexpected");
    expect(settled.response.releaseVerified).toBe(false);
    expect(settled.response.recoveryRequired).toBe(true);

    const stored = await row("op-rv-0001");
    expect(stored.releaseVerified).toBe(false);
    expect(stored.releaseEvidence).toBe("held");
    expect(stored.releaseAttempts).toBe(3);
    expect(stored.releaseVerifiedAt).toBeNull();
    expect(focusSessionNeedsRecovery(stored)).toBe(true);
  });

  it("an unverified replay of an unverified terminal stays false (idempotent, no drift)", async () => {
    await startFocusSession(db, pad, startReq());
    await settleFocusSession(db, pad, terminal());
    const replay = await settleFocusSession(db, pad, terminal());
    if ("error" in replay) throw new Error("unexpected");
    expect(replay.response.releaseVerified).toBe(false);
    expect((await row("op-rv-0001")).releaseVerified).toBe(false);
  });

  it("a device that contradicts itself (evidence released, verified false) is stored pessimistically", async () => {
    await startFocusSession(db, pad, startReq());
    await settleFocusSession(db, pad, terminal({ releaseEvidence: "released", releaseVerified: false }));
    const stored = await row("op-rv-0001");
    expect(stored.releaseVerified).toBe(false);
    expect(stored.releaseEvidence).toBe("unknown");
  });
});

describe("a LATER verified release settles the SAME clientOperationId", () => {
  it("upgrades false -> true exactly once, stamps releaseVerifiedAt, keeps the outcome immutable", async () => {
    await startFocusSession(db, pad, startReq());
    await settleFocusSession(db, pad, terminal({ outcome: "released", reason: "adult_release_local" }));
    expect((await row("op-rv-0001")).releaseVerified).toBe(false);

    // The adult recovery rail finally verifies; the SAME operation upgrades.
    const upgraded = await settleFocusSession(db, pad, terminal({
      releaseVerified: true,
      releaseEvidence: "released",
      releaseAttempts: 5,
      // The device replays with a different outcome; the FIRST outcome stands.
      outcome: "expired",
      reason: "max_duration",
    }));
    if ("error" in upgraded) throw new Error("unexpected");
    expect(upgraded.response.outcome).toBe("released"); // immutable
    expect(upgraded.response.releaseVerified).toBe(true);
    expect(upgraded.response.recoveryRequired).toBe(false);

    const stored = await row("op-rv-0001");
    expect(stored.outcome).toBe("released");
    expect(stored.releaseReason).toBe("adult_release_local");
    expect(stored.releaseVerified).toBe(true);
    expect(stored.releaseVerifiedAt).not.toBeNull();
    expect(focusSessionNeedsRecovery(stored)).toBe(false);

    // The upgrade is audited under its own action, once.
    const audits = await db
      .select()
      .from(s.auditEvents)
      .where(and(eq(s.auditEvents.tenantId, T), eq(s.auditEvents.action, "focus_session_release_verified")));
    expect(audits.length).toBe(1);
  });

  it("a later UNVERIFIED terminal never downgrades a verified row, and the contradiction is audited", async () => {
    await startFocusSession(db, pad, startReq());
    await settleFocusSession(db, pad, terminal({ releaseVerified: true, releaseEvidence: "released" }));
    expect((await row("op-rv-0001")).releaseVerified).toBe(true);

    const flap = await settleFocusSession(db, pad, terminal({ releaseVerified: false, releaseEvidence: "held" }));
    if ("error" in flap) throw new Error("unexpected");
    expect(flap.response.releaseVerified).toBe(true); // the observed fact stands

    const stored = await row("op-rv-0001");
    expect(stored.releaseVerified).toBe(true);
    const audits = await db
      .select()
      .from(s.auditEvents)
      .where(and(eq(s.auditEvents.tenantId, T), eq(s.auditEvents.outcome, "Blocked"), eq(s.auditEvents.action, "focus_session_settle")));
    expect(audits.length).toBe(1);
  });

  it("terminal-before-start stays safe AND carries the verification ledger", async () => {
    const echo = startReq({ clientOperationId: "op-rv-lost" });
    const settled = await settleFocusSession(db, pad, terminal({
      clientOperationId: "op-rv-lost",
      start: { ...echo },
    }));
    if ("error" in settled) throw new Error("unexpected");
    expect(settled.response.recoveryRequired).toBe(true);
    const stored = await row("op-rv-lost");
    expect(stored.releaseVerified).toBe(false);
    // The late start replays the settled outcome, and the verified upgrade
    // still works on the reconstructed row.
    const late = await startFocusSession(db, pad, echo);
    if ("error" in late) throw new Error("unexpected");
    expect(late.response.replayed).toBe(true);
    await settleFocusSession(db, pad, terminal({
      clientOperationId: "op-rv-lost",
      releaseVerified: true,
      releaseEvidence: "released",
    }));
    expect((await row("op-rv-lost")).releaseVerified).toBe(true);
  });
});

describe("server-side settles record honest unknowns, never fabricated releases", () => {
  it("lazy expiry records releaseVerified:false — the server observed nothing", async () => {
    const started = await startFocusSession(db, pad, startReq({ clientOperationId: "op-rv-lazy" }));
    if ("error" in started) throw new Error("unexpected");
    await db
      .update(s.focusSessions)
      .set({ localDeadline: new Date(Date.now() - 1_000) })
      .where(eq(s.focusSessions.id, started.response.serverSessionId));
    expect(await activeFocusSession(db, pad)).toBeNull();
    const stored = await row("op-rv-lazy");
    expect(stored.releaseVerified).toBe(false);
    expect(stored.releaseEvidence).toBe("unknown");
    expect(focusSessionNeedsRecovery(stored)).toBe(true);
  });

  it("supersession records the OLD session unverified; the device's own terminal upgrades it later", async () => {
    await startFocusSession(db, pad, startReq({ clientOperationId: "op-rv-old" }));
    await startFocusSession(db, pad, startReq({ clientOperationId: "op-rv-new", sessionRef: "lesson-b" }));
    const old = await row("op-rv-old");
    expect(old.state).toBe("settled");
    expect(old.releaseVerified).toBe(false);
    // The old operation's real terminal finally flushes from the outbox.
    await settleFocusSession(db, pad, terminal({
      clientOperationId: "op-rv-old",
      releaseVerified: true,
      releaseEvidence: "released",
    }));
    expect((await row("op-rv-old")).releaseVerified).toBe(true);
  });

  it("safelyEndActiveFocusSessions (device removal / billing) never fabricates verification", async () => {
    await startFocusSession(db, pad, startReq({ clientOperationId: "op-rv-safe" }));
    const ended = await safelyEndActiveFocusSessions(db, pad, "device_removed", { actorId: admin.id, actorRole: admin.role });
    expect(ended).toBe(1);
    const stored = await row("op-rv-safe");
    expect(stored.releaseVerified).toBe(false);
    expect(stored.releaseEvidence).toBe("unknown");
    expect(focusSessionNeedsRecovery(stored)).toBe(true);
  });
});

describe("quarantine is not a verified release", () => {
  it("stores the quarantine flag separately, with the release's OWN verification truth", async () => {
    await startFocusSession(db, pad, startReq({ clientOperationId: "op-rv-q" }));
    await settleFocusSession(db, pad, terminal({
      clientOperationId: "op-rv-q",
      outcome: "overridden",
      reason: "quarantined",
      releaseVerified: false,
      releaseEvidence: "unknown",
    }));
    const stored = await row("op-rv-q");
    expect(stored.quarantined).toBe(true);
    expect(stored.releaseVerified).toBe(false);
    expect(focusSessionNeedsRecovery(stored)).toBe(true); // quarantine does NOT clear recovery
  });

  it("a quarantine arriving AFTER the device's unverified terminal is not lost", async () => {
    await startFocusSession(db, pad, startReq({ clientOperationId: "op-rv-qlate" }));
    // The device settles unverified first...
    await settleFocusSession(db, pad, terminal({ clientOperationId: "op-rv-qlate", releaseEvidence: "unknown" }));
    let stored = await row("op-rv-qlate");
    expect(stored.quarantined).toBe(false);
    // ...then the quarantine command's terminal replays, still unverified,
    // but now observing the protection actually up.
    await settleFocusSession(db, pad, terminal({
      clientOperationId: "op-rv-qlate",
      outcome: "overridden",
      reason: "quarantined",
      releaseVerified: false,
      releaseEvidence: "held",
    }));
    stored = await row("op-rv-qlate");
    expect(stored.quarantined).toBe(true);
    expect(stored.releaseEvidence).toBe("held");
    expect(stored.releaseVerified).toBe(false); // the verdict itself never moved
    expect(stored.outcome).toBe("released"); // first outcome stands
    expect(focusSessionNeedsRecovery(stored)).toBe(true);
  });

  it("a verified quarantine is verified because of its evidence, not its reason", async () => {
    await startFocusSession(db, pad, startReq({ clientOperationId: "op-rv-qv" }));
    await settleFocusSession(db, pad, terminal({
      clientOperationId: "op-rv-qv",
      outcome: "overridden",
      reason: "quarantined",
      releaseVerified: true,
      releaseEvidence: "released",
    }));
    const stored = await row("op-rv-qv");
    expect(stored.quarantined).toBe(true);
    expect(stored.releaseVerified).toBe(true);
    expect(focusSessionNeedsRecovery(stored)).toBe(false);
  });
});

describe("the recovery channel survives everything except verification", () => {
  it("lists exactly the settled-but-unverified rows", async () => {
    await startFocusSession(db, pad, startReq({ clientOperationId: "op-rv-a" }));
    await settleFocusSession(db, pad, terminal({ clientOperationId: "op-rv-a" }));
    await startFocusSession(db, pad, startReq({ clientOperationId: "op-rv-b", sessionRef: "lesson-b" }));
    await settleFocusSession(db, pad, terminal({
      clientOperationId: "op-rv-b",
      releaseVerified: true,
      releaseEvidence: "released",
    }));
    const queue = await focusSessionsAwaitingRecovery(db, pad);
    expect(queue.map((v) => v.clientOperationId)).toEqual(["op-rv-a"]);
    expect(queue[0].recoveryRequired).toBe(true);
  });

  it("billing revocation cannot terminate the recovery channel", async () => {
    await startFocusSession(db, pad, startReq({ clientOperationId: "op-rv-bill" }));
    await settleFocusSession(db, pad, terminal({ clientOperationId: "op-rv-bill" }));
    // The subscription is revoked and the projection dies.
    await applyFocusAddonLifecycle(db, T, {
      learnerId: "noah", addOnId: "focus", status: "revoked", origin: "stripe", externalRef: "sub_gone",
      currentPeriodEnd: null, graceExpiresAt: null, cancelAtPeriodEnd: false, catalogVersion: "v",
      effectiveAt: new Date().toISOString(),
    });
    // Safe-end sweeps (the strongest billing-adjacent mutation) run too.
    await safelyEndActiveFocusSessions(db, pad, "entitlement_ended", { actorId: "system", actorRole: "system" });
    const queue = await focusSessionsAwaitingRecovery(db, pad);
    expect(queue.map((v) => v.clientOperationId)).toContain("op-rv-bill");
    // And the device's verified terminal STILL settles it afterwards.
    await settleFocusSession(db, pad, terminal({
      clientOperationId: "op-rv-bill",
      releaseVerified: true,
      releaseEvidence: "released",
    }));
    expect((await row("op-rv-bill")).releaseVerified).toBe(true);
  });

  it("kill switches block NEW starts but not replays, terminals, or the recovery queue", async () => {
    await startFocusSession(db, pad, startReq({ clientOperationId: "op-rv-kill" }));
    await settleFocusSession(db, pad, terminal({ clientOperationId: "op-rv-kill" }));

    process.env.AIVO_KILL_FOCUS = "1";
    expect(focusStartKilled("aivoos_verified", "aivoos_verified")).toBe(true);

    // NEW start refused.
    expect(await startFocusSession(db, pad, startReq({ clientOperationId: "op-rv-kill-new", sessionRef: "lesson-b" })))
      .toEqual({ error: "KILL_SWITCH" });
    // REPLAY of the settled operation still answers (a device finishing is not a start).
    const replay = await startFocusSession(db, pad, startReq({ clientOperationId: "op-rv-kill" }));
    if ("error" in replay) throw new Error("a replay must survive the kill switch");
    expect(replay.response.replayed).toBe(true);
    // The recovery queue is intact and the verified terminal still lands.
    expect((await focusSessionsAwaitingRecovery(db, pad)).map((v) => v.clientOperationId)).toContain("op-rv-kill");
    await settleFocusSession(db, pad, terminal({
      clientOperationId: "op-rv-kill",
      releaseVerified: true,
      releaseEvidence: "released",
    }));
    expect((await row("op-rv-kill")).releaseVerified).toBe(true);
  });

  it("the adult rails stay reachable for a settled-but-UNVERIFIED session", async () => {
    const { requestRemoteRelease, issueRecoveryChallenge } = await import("../services/focus/release");
    await startFocusSession(db, pad, startReq({ clientOperationId: "op-rv-rail" }));
    await settleFocusSession(db, pad, terminal({ clientOperationId: "op-rv-rail" }));
    // The session is settled and unverified: the device may still be held.
    expect((await focusSessionsAwaitingRecovery(db, pad)).length).toBe(1);

    // A remote release command CAN still be created for it...
    const release = await requestRemoteRelease(db, admin, { deviceId: pad.id });
    if ("error" in release) throw new Error(`rail closed: ${release.error}`);
    expect(release.release.state).toBe("requested");

    // ...and a recovery QR CAN still be minted, bound to the SAME operation.
    const challenge = await issueRecoveryChallenge(db, admin, { deviceId: pad.id });
    if ("error" in challenge) throw new Error(`recovery closed: ${challenge.error}`);
    const [challengeRow] = await db
      .select()
      .from(s.focusRecoveryChallenges)
      .where(eq(s.focusRecoveryChallenges.id, challenge.challengeId));
    expect(challengeRow.clientOperationId).toBe("op-rv-rail");
  });

  it("the verify callback upgrades a session the device already settled unverified", async () => {
    const { requestRemoteRelease, acknowledgeRelease, verifyRelease } = await import("../services/focus/release");
    await startFocusSession(db, pad, startReq({ clientOperationId: "op-rv-verify-up" }));
    // The device's own terminal lands first, unverified.
    await settleFocusSession(db, pad, terminal({ clientOperationId: "op-rv-verify-up" }));
    // Adult sends the remote release for the recovery row; device acks, then
    // reports verified through the callback.
    const release = await requestRemoteRelease(db, admin, { deviceId: pad.id });
    if ("error" in release) throw new Error("rail closed");
    await db
      .update(s.focusReleaseCommands)
      .set({ state: "delivered", deliveredAt: new Date() })
      .where(eq(s.focusReleaseCommands.id, release.release.id));
    const acked = await acknowledgeRelease(db, pad, release.release.id);
    if ("error" in acked) throw new Error("ack failed");
    const verified = await verifyRelease(db, pad, release.release.id, {
      releaseVerified: true,
      releaseEvidence: "released",
    });
    if ("error" in verified) throw new Error("verify failed");
    expect(verified.release.state).toBe("completed");
    // The settled row upgraded: outcome immutable, verification moved upward.
    const stored = await row("op-rv-verify-up");
    expect(stored.outcome).toBe("released");
    expect(stored.releaseVerified).toBe(true);
    expect(focusSessionNeedsRecovery(stored)).toBe(false);
  });

  it("the per-platform kill blocks only its own tier", async () => {
    process.env.AIVO_KILL_FOCUS_MANAGED_ANDROID = "1";
    expect(focusStartKilled("managed_android_lock_task", "managed_android_lock_task")).toBe(true);
    expect(focusStartKilled("aivoos_verified", "aivoos_verified")).toBe(false);
    expect(focusStartKilled("in_app_focus_only", "in_app_focus_only")).toBe(false);
  });
});
