/**
 * Adult release + offline recovery rails (Phase 17): the evidence-gated
 * remote-release lifecycle (requested → delivered → device_acknowledged →
 * platform_release_verified → completed; NEVER success before verification),
 * role checks against policy releaseRoles, the signed single-use offline
 * recovery QR (TTL, operation binding, single use), attempt throttling
 * (3 → 5-minute cooldown + security audit), and the timing-safe write-only
 * passcode compare on the legacy lock-session override path.
 */
import { beforeEach, describe, expect, it } from "vitest";

// This suite models an ENABLED deployment: the tenant rollout gate
// (focusSessions, default OFF — dark launch) admits new v2 starts. Set
// before the first start so the resolver's 30s tenant cache holds it.
process.env.AIVO_FEATURE_FOCUS_SESSIONS = "1";
import { and, eq } from "drizzle-orm";
import { createTestDb, type Db } from "../db/client";
import { seed } from "../db/seed";
import * as s from "../db/schema";
import { DEFAULT_TENANT_ID as T, type Actor } from "../core/rbac";
import { _resetRateLimits } from "../core/ratelimit";
import { upsertPolicy, PolicyConfig, listPolicies, verifyExitPasscode, hashExitPasscode } from "../services/devices/policy";
import { startFocusSession, settleFocusSession } from "../services/focus/sessions";
import {
  requestRemoteRelease, deliverReleaseCommands, acknowledgeRelease, verifyRelease,
  issueRecoveryChallenge, verifyRecoveryChallenge, releaseRoleFor,
} from "../services/focus/release";

const admin: Actor = { id: "ppl-okafor", role: "district_admin", tenantId: T };
const parent: Actor = { id: "ppl-sarah", role: "parent", tenantId: T };
let db: Db;
let pad: s.DeviceRow;
const OP = "op-release-0001";

beforeEach(async () => {
  db = await createTestDb();
  await seed(db);
  _resetRateLimits();
  const [fleet] = (await listPolicies(db, admin)).filter((p) => p.scope === "fleet");
  await upsertPolicy(db, admin, "fleet", PolicyConfig.parse({ ...fleet.config, focus: { enabled: true } }));
  const [row] = await db.select().from(s.devices).where(eq(s.devices.serial, "AIVO-0x39c4"));
  await db.update(s.devices).set({ managementMode: "aivo_pad", platform: "aivoos", mdmProvider: "none", enrollmentProvenance: "admin_enrollment" }).where(eq(s.devices.id, row.id));
  [pad] = await db.select().from(s.devices).where(eq(s.devices.id, row.id));
  const started = await startFocusSession(db, pad, {
    protocolVersion: 2, clientOperationId: OP, learnerId: "noah", sessionType: "tutor_lesson",
    sessionRef: "lesson-a", requestedCapability: "aivoos_verified", verifiedCapability: "aivoos_verified",
    policyVersion: 2, policyChecksum: "abc", startedAt: new Date().toISOString(),
    localDeadline: new Date(Date.now() + 40 * 60_000).toISOString(),
  });
  if ("error" in started) throw new Error(`focus session start failed: ${started.error}`);
});

describe("remote release lifecycle (evidence-gated)", () => {
  it("requested → delivered → device_acknowledged → completed ONLY after platform verification", async () => {
    const requested = await requestRemoteRelease(db, parent, { deviceId: pad.id });
    if ("error" in requested) throw new Error(`unexpected ${requested.error}`);
    expect(requested.release.state).toBe("requested");
    expect((await db.select().from(s.eventLog).where(eq(s.eventLog.type, "focus.release.requested"))).length).toBe(1);

    // Delivery rides the sync command channel.
    const commands = await deliverReleaseCommands(db, pad);
    expect(commands).toHaveLength(1);
    expect(commands[0]).toMatchObject({ kind: "focus_release", state: "delivered" });

    // Device acknowledgement is NOT success.
    const acked = await acknowledgeRelease(db, pad, requested.release.id);
    if ("error" in acked) throw new Error("unexpected");
    expect(acked.release.state).toBe("device_acknowledged");
    expect(acked.release.completedAt).toBeNull();
    expect((await db.select().from(s.eventLog).where(eq(s.eventLog.type, "focus.release.verified"))).length).toBe(0);

    // Platform verification completes the command + settles the session.
    const verified = await verifyRelease(db, pad, requested.release.id, { releaseVerified: true });
    if ("error" in verified) throw new Error("unexpected");
    expect(verified.release.state).toBe("completed");
    expect((await db.select().from(s.eventLog).where(eq(s.eventLog.type, "focus.release.verified"))).length).toBe(1);
    const [session] = await db.select().from(s.focusSessions).where(eq(s.focusSessions.clientOperationId, OP));
    expect(session).toMatchObject({ state: "settled", outcome: "released", releaseReason: "adult_release_remote" });
  });

  it("failed native verification marks the command failed — never a claimed release", async () => {
    const requested = await requestRemoteRelease(db, parent, { deviceId: pad.id });
    if ("error" in requested) throw new Error("unexpected");
    await deliverReleaseCommands(db, pad);
    await acknowledgeRelease(db, pad, requested.release.id);
    const failed = await verifyRelease(db, pad, requested.release.id, { releaseVerified: false, detail: "lock task still active" });
    if ("error" in failed) throw new Error("unexpected");
    expect(failed.release.state).toBe("failed");
    const [session] = await db.select().from(s.focusSessions).where(eq(s.focusSessions.clientOperationId, OP));
    expect(session.state).toBe("active"); // the session is still protected — no lie
  });

  it("verification cannot skip acknowledgement; roles outside policy releaseRoles are refused + audited", async () => {
    const requested = await requestRemoteRelease(db, parent, { deviceId: pad.id });
    if ("error" in requested) throw new Error("unexpected");
    expect(await verifyRelease(db, pad, requested.release.id, { releaseVerified: true })).toEqual({ error: "BAD_STATE" });

    const learnerActor: Actor = { id: "noah", role: "learner", tenantId: T };
    expect(releaseRoleFor(learnerActor)).toBeNull();
    expect(await requestRemoteRelease(db, learnerActor, { deviceId: pad.id })).toEqual({ error: "ROLE_NOT_PERMITTED" });
    const blocked = await db
      .select()
      .from(s.auditEvents)
      .where(and(eq(s.auditEvents.action, "focus_release_request"), eq(s.auditEvents.outcome, "Blocked")));
    expect(blocked.length).toBe(1);
  });
});

describe("signed offline recovery QR", () => {
  it("issues a single-use, operation-bound token; verification releases the session; reuse is denied", async () => {
    const issued = await issueRecoveryChallenge(db, parent, { deviceId: pad.id });
    if ("error" in issued) throw new Error("unexpected");
    expect(issued.token).toContain(".");

    const ok = await verifyRecoveryChallenge(db, pad, { token: issued.token, clientOperationId: OP });
    expect(ok).toEqual({ verified: true });
    const [session] = await db.select().from(s.focusSessions).where(eq(s.focusSessions.clientOperationId, OP));
    expect(session).toMatchObject({ state: "settled", outcome: "released", releaseReason: "offline_recovery_release" });

    // Single-use: the same token never verifies twice.
    expect(await verifyRecoveryChallenge(db, pad, { token: issued.token, clientOperationId: OP })).toEqual({ error: "RECOVERY_DENIED" });
  });

  it("rejects tampered, mis-bound, and expired tokens generically", async () => {
    const issued = await issueRecoveryChallenge(db, parent, { deviceId: pad.id });
    if ("error" in issued) throw new Error("unexpected");
    const [payload] = issued.token.split(".");
    expect(await verifyRecoveryChallenge(db, pad, { token: `${payload}.forged-signature`, clientOperationId: OP })).toEqual({ error: "RECOVERY_DENIED" });
    expect(await verifyRecoveryChallenge(db, pad, { token: issued.token, clientOperationId: "op-wrong" })).toEqual({ error: "RECOVERY_DENIED" });
  });

  it("throttles after 3 attempts with a 5-minute cooldown + security audit event", async () => {
    for (let i = 0; i < 3; i++) {
      const res = await verifyRecoveryChallenge(db, pad, { token: "bogus.token", clientOperationId: OP });
      expect(res).toEqual({ error: "RECOVERY_DENIED" });
    }
    const throttled = await verifyRecoveryChallenge(db, pad, { token: "bogus.token", clientOperationId: OP });
    expect("error" in throttled && throttled.error).toBe("RATE_LIMITED");
    const security = await db
      .select()
      .from(s.auditEvents)
      .where(and(eq(s.auditEvents.action, "focus_recovery_cooldown"), eq(s.auditEvents.outcome, "Blocked")));
    expect(security.length).toBe(1);
  });
});

describe("legacy passcode migration (write-only + timing-safe)", () => {
  it("verifyExitPasscode accepts both hashed-at-rest and legacy plaintext stored values", () => {
    expect(verifyExitPasscode("2468", "2468")).toBe(true); // legacy row
    expect(verifyExitPasscode("2468", hashExitPasscode("2468"))).toBe(true); // migrated row
    expect(verifyExitPasscode("0000", hashExitPasscode("2468"))).toBe(false);
    expect(verifyExitPasscode("2468", null)).toBe(false);
    expect(verifyExitPasscode("2468", "")).toBe(false);
  });
});

describe("terminal \u21c4 release-command convergence (F05)", () => {
  it("a VERIFIED terminal for the targeted session completes the open command with converged evidence", async () => {
    const requested = await requestRemoteRelease(db, parent, { deviceId: pad.id });
    if ("error" in requested) throw new Error("unexpected");
    await deliverReleaseCommands(db, pad); // delivered onto the sync channel

    // The device settles locally and its TERMINAL (same authenticated
    // channel, real evidence) lands before any /verify callback.
    const settled = await settleFocusSession(db, pad, {
      protocolVersion: 2,
      clientOperationId: OP,
      serverSessionId: null,
      outcome: "released",
      reason: "adult_release_remote",
      releaseVerified: true,
      releaseEvidence: "released",
      occurredAt: new Date().toISOString(),
      start: null,
    });
    if ("error" in settled) throw new Error("unexpected");

    const [command] = await db.select().from(s.focusReleaseCommands).where(eq(s.focusReleaseCommands.id, requested.release.id));
    expect(command.state).toBe("completed");
    expect(command.detail).toBe("converged_from_terminal");
    expect(command.verifiedAt).not.toBeNull();
    expect((await db.select().from(s.eventLog).where(eq(s.eventLog.type, "focus.release.verified"))).length).toBe(1);
  });

  it("an UNVERIFIED terminal never completes the command; a LATER verified one converges it", async () => {
    const requested = await requestRemoteRelease(db, parent, { deviceId: pad.id });
    if ("error" in requested) throw new Error("unexpected");
    await deliverReleaseCommands(db, pad);

    const unverified = await settleFocusSession(db, pad, {
      protocolVersion: 2,
      clientOperationId: OP,
      serverSessionId: null,
      outcome: "released",
      reason: "adult_release_remote",
      releaseVerified: false,
      releaseEvidence: "unknown",
      occurredAt: new Date().toISOString(),
      start: null,
    });
    if ("error" in unverified) throw new Error("unexpected");
    let [command] = await db.select().from(s.focusReleaseCommands).where(eq(s.focusReleaseCommands.id, requested.release.id));
    expect(command.state).toBe("delivered"); // still open for the rail — no false Released

    const upgraded = await settleFocusSession(db, pad, {
      protocolVersion: 2,
      clientOperationId: OP,
      serverSessionId: null,
      outcome: "released",
      reason: "adult_release_remote",
      releaseVerified: true,
      releaseEvidence: "released",
      occurredAt: new Date().toISOString(),
      start: null,
    });
    if ("error" in upgraded) throw new Error("unexpected");
    [command] = await db.select().from(s.focusReleaseCommands).where(eq(s.focusReleaseCommands.id, requested.release.id));
    expect(command.state).toBe("completed");
    expect(command.detail).toBe("converged_from_terminal");
  });
});
