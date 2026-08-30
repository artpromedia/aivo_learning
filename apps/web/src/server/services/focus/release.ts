/**
 * Adult release + offline recovery rails (Phase 17).
 *
 * Remote release lifecycle (FocusReleaseCommandState): requested → delivered
 * (handed to the device's authenticated sync) → device_acknowledged →
 * platform_release_verified → completed | timed_out | failed. EVERY forward
 * transition needs device evidence — "Released ✓" is only true at
 * platform_release_verified/completed, never at dispatch or timer.
 *
 * Offline recovery: a server-signed single-use QR payload (HMAC-SHA256 with
 * the server session secret — the same fail-closed key discipline as the
 * session cookie), 10-minute TTL, bound to ONE clientOperationId. Attempts
 * are throttled (3 → 5-minute cooldown) with a security audit event.
 *
 * Never logged: recovery tokens, pairing codes, passcodes (only sha256
 * digests ever land in rows; audits carry ids and outcomes only).
 */
import { createHmac, createHash, randomBytes, timingSafeEqual } from "node:crypto";
import { and, eq, inArray } from "drizzle-orm";
import {
  FOCUS_RECOVERY_QR,
  FOCUS_RELEASE_THROTTLE,
  type FocusReleaseRole,
  type FocusDeviceCommand,
  type FocusNativeReleaseEvidence,
} from "@aivo/focus-contract";
import type { Db } from "../../db/client";
import * as s from "../../db/schema";
import type { Actor } from "../../core/rbac";
import { appendAudit } from "../../core/audit";
import { publish } from "../../events/bus";
import { EVENTS, type FocusReleaseEventPayload } from "../../events/types";
import { checkRateLimitPolicy } from "../../core/ratelimit";
import { sessionSecret } from "@/lib/auth/cookie-crypto";
import {
  activeFocusSession,
  focusSessionsAwaitingRecovery,
  settleFocusSession,
  type FocusSessionView,
} from "./sessions";
import { effectiveFocusPolicyForDevice } from "./policy";

/** A requested/delivered command older than this lazily times out on read. */
const RELEASE_TIMEOUT_MINUTES = 15;

export interface FocusReleaseView {
  id: string;
  deviceId: string;
  sessionId: string | null;
  requestedBy: string;
  requestedRole: string;
  state: string;
  detail: string;
  requestedAt: string;
  deliveredAt: string | null;
  acknowledgedAt: string | null;
  verifiedAt: string | null;
  completedAt: string | null;
}

function toView(row: s.FocusReleaseCommandRow): FocusReleaseView {
  const iso = (d: Date | null) => (d ? new Date(d).toISOString() : null);
  return {
    id: row.id,
    deviceId: row.deviceId,
    sessionId: row.sessionId,
    requestedBy: row.requestedBy,
    requestedRole: row.requestedRole,
    state: row.state,
    detail: row.detail,
    requestedAt: new Date(row.requestedAt).toISOString(),
    deliveredAt: iso(row.deliveredAt),
    acknowledgedAt: iso(row.acknowledgedAt),
    verifiedAt: iso(row.verifiedAt),
    completedAt: iso(row.completedAt),
  };
}

async function publishRelease(db: Db, row: s.FocusReleaseCommandRow, type: (typeof EVENTS)["FOCUS_RELEASE_REQUESTED" | "FOCUS_RELEASE_VERIFIED"], learnerId: string): Promise<void> {
  const payload: FocusReleaseEventPayload = {
    commandId: row.id,
    deviceId: row.deviceId,
    sessionId: row.sessionId,
    requestedRole: row.requestedRole,
    state: row.state,
  };
  await publish(db, {
    type,
    tenantId: row.tenantId,
    subjectId: learnerId,
    source: "focus",
    payload: payload as unknown as Record<string, unknown>,
  });
}

/** Lazily time out a stalled command (requested/delivered past the window). */
async function timeoutIfStalled(db: Db, row: s.FocusReleaseCommandRow): Promise<s.FocusReleaseCommandRow> {
  const STALLED = new Set(["requested", "delivered"]);
  if (!STALLED.has(row.state)) return row;
  if (Date.now() - new Date(row.requestedAt).getTime() < RELEASE_TIMEOUT_MINUTES * 60_000) return row;
  const [updated] = await db
    .update(s.focusReleaseCommands)
    .set({ state: "timed_out", detail: "no_device_acknowledgement" })
    .where(and(eq(s.focusReleaseCommands.id, row.id), eq(s.focusReleaseCommands.state, row.state)))
    .returning();
  if (updated) {
    await appendAudit(db, {
      tenantId: row.tenantId,
      actorId: "system",
      actorRole: "system",
      action: "focus_release_timeout",
      resource: `focus/release/${row.id}`,
      subjectId: row.deviceId,
      details: { previousState: row.state },
    });
  }
  return updated ?? row;
}

/** Actor role → contract release role (server-checked against policy). */
export function releaseRoleFor(actor: Actor): FocusReleaseRole | null {
  switch (actor.role) {
    case "parent":
      return "parent";
    case "caregiver":
      return "caregiver";
    case "teacher":
      return "teacher";
    case "district_admin":
    case "school_admin":
      return "district_admin";
    // platform_support is a later wave (elevated tenant context only).
    default:
      return null;
  }
}

export type ReleaseRequestError = "NOT_FOUND" | "NO_ACTIVE_SESSION" | "ROLE_NOT_PERMITTED";

/**
 * The session an adult release/recovery rail may act on: the ACTIVE session,
 * or — exactly as important — the newest settled session whose native release
 * was never verified. A device in recovery_required got there BY settling its
 * operation unverified, so a rail gated only on "active" would refuse the one
 * device the rail exists for: the adult could neither mint a recovery QR nor
 * send a release command for a tablet that may still be holding a child.
 * Nothing here weakens the active-session path; it widens reachability only
 * to rows the recovery queue already reports.
 */
async function releasableFocusSession(
  db: Db,
  device: s.DeviceRow,
): Promise<FocusSessionView | null> {
  const active = await activeFocusSession(db, device);
  if (active) return active;
  const [pending] = await focusSessionsAwaitingRecovery(db, device);
  return pending ?? null;
}

/**
 * Create a remote release command for the device's ACTIVE session — or for
 * its newest settled-but-UNVERIFIED one (the recovery channel; see
 * releasableFocusSession). The caller's release role must be allowed by the
 * session learner's effective policy `releaseRoles` (platform_support is a
 * later wave). Delivery rides the sync command channel; nothing here claims
 * a release happened.
 */
export async function requestRemoteRelease(
  db: Db,
  actor: Actor,
  args: { deviceId: string },
): Promise<{ release: FocusReleaseView } | { error: ReleaseRequestError }> {
  const [device] = await db
    .select()
    .from(s.devices)
    .where(and(eq(s.devices.tenantId, actor.tenantId), eq(s.devices.id, args.deviceId)));
  if (!device) return { error: "NOT_FOUND" };
  const active = await releasableFocusSession(db, device);
  if (!active) return { error: "NO_ACTIVE_SESSION" };

  const role = releaseRoleFor(actor);
  const policy = await effectiveFocusPolicyForDevice(db, device, { learnerId: active.learnerId });
  const allowedRoles = policy?.config.releaseRoles ?? [];
  if (!role || !allowedRoles.includes(role)) {
    await appendAudit(db, {
      tenantId: actor.tenantId,
      actorId: actor.id,
      actorRole: actor.role,
      action: "focus_release_request",
      resource: `focus/device/${args.deviceId}/release`,
      subjectId: active.learnerId,
      outcome: "Blocked",
      details: { reason: "role_not_permitted", role: role ?? actor.role },
    });
    return { error: "ROLE_NOT_PERMITTED" };
  }

  const [row] = await db
    .insert(s.focusReleaseCommands)
    .values({
      tenantId: actor.tenantId,
      deviceId: device.id,
      sessionId: active.id,
      requestedBy: actor.id,
      requestedRole: role,
      state: "requested",
    })
    .returning();
  await appendAudit(db, {
    tenantId: actor.tenantId,
    actorId: actor.id,
    actorRole: actor.role,
    action: "focus_release_request",
    resource: `focus/release/${row.id}`,
    subjectId: active.learnerId,
    details: { deviceId: device.id, sessionId: active.id, role },
  });
  await publishRelease(db, row, EVENTS.FOCUS_RELEASE_REQUESTED, active.learnerId);
  return { release: toView(row) };
}

/**
 * Pending release commands for the device's sync response. Marks
 * requested → delivered (the handoff onto the device's authenticated
 * connection); acknowledgement still needs the device's own evidence.
 */
export async function deliverReleaseCommands(db: Db, device: s.DeviceRow): Promise<FocusDeviceCommand[]> {
  const rows = await db
    .select()
    .from(s.focusReleaseCommands)
    .where(
      and(
        eq(s.focusReleaseCommands.tenantId, device.tenantId),
        eq(s.focusReleaseCommands.deviceId, device.id),
        inArray(s.focusReleaseCommands.state, ["requested", "delivered"]),
      ),
    );
  const out: FocusDeviceCommand[] = [];
  for (const raw of rows) {
    const row = await timeoutIfStalled(db, raw);
    if (row.state === "requested") {
      const [updated] = await db
        .update(s.focusReleaseCommands)
        .set({ state: "delivered", deliveredAt: new Date() })
        .where(and(eq(s.focusReleaseCommands.id, row.id), eq(s.focusReleaseCommands.state, "requested")))
        .returning();
      if (updated) {
        out.push({
          id: updated.id,
          kind: "focus_release",
          state: "delivered",
          issuedAt: new Date(updated.requestedAt).toISOString(),
          payload: { sessionId: updated.sessionId, requestedRole: updated.requestedRole },
        });
        continue;
      }
    }
    if (row.state === "delivered") {
      out.push({
        id: row.id,
        kind: "focus_release",
        state: "delivered",
        issuedAt: new Date(row.requestedAt).toISOString(),
        payload: { sessionId: row.sessionId, requestedRole: row.requestedRole },
      });
    }
  }
  return out;
}

export type ReleaseAdvanceError = "NOT_FOUND" | "BAD_STATE" | "NO_EVIDENCE";

/** Device acknowledges the release command (delivered → device_acknowledged). */
export async function acknowledgeRelease(
  db: Db,
  device: s.DeviceRow,
  releaseId: string,
): Promise<{ release: FocusReleaseView } | { error: ReleaseAdvanceError }> {
  const [row] = await db
    .select()
    .from(s.focusReleaseCommands)
    .where(and(eq(s.focusReleaseCommands.tenantId, device.tenantId), eq(s.focusReleaseCommands.deviceId, device.id), eq(s.focusReleaseCommands.id, releaseId)));
  if (!row) return { error: "NOT_FOUND" };
  const settled = await timeoutIfStalled(db, row);
  if (settled.state === "device_acknowledged") return { release: toView(settled) }; // idempotent
  if (settled.state !== "delivered") return { error: "BAD_STATE" };
  const [updated] = await db
    .update(s.focusReleaseCommands)
    .set({ state: "device_acknowledged", acknowledgedAt: new Date() })
    .where(and(eq(s.focusReleaseCommands.id, settled.id), eq(s.focusReleaseCommands.state, "delivered")))
    .returning();
  if (!updated) return { error: "BAD_STATE" };
  await appendAudit(db, {
    tenantId: device.tenantId,
    actorId: `device:${device.id}`,
    actorRole: "device",
    action: "focus_release_ack",
    resource: `focus/release/${releaseId}`,
    subjectId: device.id,
  });
  return { release: toView(updated) };
}

/**
 * Platform-verification callback: the device reports the NATIVE release was
 * verified (lock task ended / shields dropped). Evidence-gated —
 * releaseVerified must be true, or the command is marked failed for retry.
 * On success: device_acknowledged → platform_release_verified → completed,
 * the linked session settles as adult-released, and focus.release.verified
 * fires. NEVER auto-completes without this call.
 */
export async function verifyRelease(
  db: Db,
  device: s.DeviceRow,
  releaseId: string,
  evidence: {
    releaseVerified: boolean;
    /** The device's tri-state evidence; absent is derived, never assumed. */
    releaseEvidence?: FocusNativeReleaseEvidence;
    detail?: string;
  },
): Promise<{ release: FocusReleaseView } | { error: ReleaseAdvanceError }> {
  const [row] = await db
    .select()
    .from(s.focusReleaseCommands)
    .where(and(eq(s.focusReleaseCommands.tenantId, device.tenantId), eq(s.focusReleaseCommands.deviceId, device.id), eq(s.focusReleaseCommands.id, releaseId)));
  if (!row) return { error: "NOT_FOUND" };
  if (row.state === "completed") return { release: toView(row) }; // idempotent
  if (row.state !== "device_acknowledged") return { error: "BAD_STATE" };

  // A contradictory envelope — releaseVerified:true with evidence saying the
  // protection is still up or unqueried — is treated as UNVERIFIED, mirroring
  // terminalEvidence's pessimism. Without this the rail marked the command
  // completed ("Released" renders) while the session row honestly stayed
  // unverified: two surfaces telling the adult opposite things.
  const claimVerified =
    evidence.releaseVerified === true &&
    evidence.releaseEvidence !== "held" &&
    evidence.releaseEvidence !== "unknown";
  if (!claimVerified) {
    const [failed] = await db
      .update(s.focusReleaseCommands)
      .set({ state: "failed", detail: (evidence.detail ?? "native_release_unverified").slice(0, 240) })
      .where(and(eq(s.focusReleaseCommands.id, row.id), eq(s.focusReleaseCommands.state, "device_acknowledged")))
      .returning();
    await appendAudit(db, {
      tenantId: device.tenantId,
      actorId: `device:${device.id}`,
      actorRole: "device",
      action: "focus_release_verify",
      resource: `focus/release/${releaseId}`,
      subjectId: device.id,
      outcome: "Blocked",
      details: { reason: "release_not_verified" },
    });
    return failed ? { release: toView(failed) } : { error: "BAD_STATE" };
  }

  const now = new Date();
  const [verified] = await db
    .update(s.focusReleaseCommands)
    .set({ state: "completed", verifiedAt: now, completedAt: now })
    .where(and(eq(s.focusReleaseCommands.id, row.id), eq(s.focusReleaseCommands.state, "device_acknowledged")))
    .returning();
  if (!verified) return { error: "BAD_STATE" };

  // Settle the targeted session as adult-released. Deliberately NOT gated on
  // the session still being active: when the device already settled the
  // operation UNVERIFIED (its own terminal beat this callback), this verified
  // evidence is exactly what upgrades that row — settleFocusSession keys on
  // the clientOperationId, keeps the first outcome, and moves releaseVerified
  // upward only. Gating on "active" here would strand the row unverified with
  // the confirming evidence in hand.
  let learnerId = device.id;
  if (verified.sessionId) {
    const [session] = await db.select().from(s.focusSessions).where(eq(s.focusSessions.id, verified.sessionId));
    if (session) {
      learnerId = session.learnerId;
      await settleFocusSession(db, device, {
        protocolVersion: 2,
        clientOperationId: session.clientOperationId,
        serverSessionId: session.id,
        outcome: "released",
        reason: "adult_release_remote",
        // The DEVICE reported this verification through the authenticated
        // verify callback, so it is real platform evidence — this branch is
        // unreachable unless evidence.releaseVerified was true.
        releaseVerified: true,
        releaseEvidence: evidence.releaseEvidence ?? "released",
        occurredAt: now.toISOString(),
        start: null,
      });
    }
  }

  await appendAudit(db, {
    tenantId: device.tenantId,
    actorId: `device:${device.id}`,
    actorRole: "device",
    action: "focus_release_verify",
    resource: `focus/release/${releaseId}`,
    subjectId: device.id,
    details: { verified: true },
  });
  await publishRelease(db, verified, EVENTS.FOCUS_RELEASE_VERIFIED, learnerId);
  return { release: toView(verified) };
}

/** Admin/parent view of a device's release commands (lazy timeout applied). */
export async function listReleaseCommands(db: Db, tenantId: string, deviceId: string): Promise<FocusReleaseView[]> {
  const rows = await db
    .select()
    .from(s.focusReleaseCommands)
    .where(and(eq(s.focusReleaseCommands.tenantId, tenantId), eq(s.focusReleaseCommands.deviceId, deviceId)));
  const out: FocusReleaseView[] = [];
  for (const row of rows) out.push(toView(await timeoutIfStalled(db, row)));
  return out.sort((a, b) => b.requestedAt.localeCompare(a.requestedAt));
}

// ---------------------------------------------------------------------------
// Signed offline recovery QR (single-use, TTL-bound, operation-bound)
// ---------------------------------------------------------------------------

function hmacSign(payload: string): string {
  return createHmac("sha256", Buffer.from(sessionSecret())).update(payload).digest("base64url");
}

const sha256hex = (v: string) => createHash("sha256").update(v).digest("hex");

export interface RecoveryChallengeIssue {
  challengeId: string;
  /** The full signed token (QR content). Shown exactly once; only its sha256 is stored. */
  token: string;
  expiresAt: string;
}

/**
 * Issue a signed offline-recovery challenge for a device's active session.
 * Token = base64url(payload).signature — payload binds tenant, device and
 * clientOperationId, expires in 10 minutes, single-use at verification.
 */
export async function issueRecoveryChallenge(
  db: Db,
  actor: Actor,
  args: { deviceId: string },
): Promise<RecoveryChallengeIssue | { error: "NOT_FOUND" | "NO_ACTIVE_SESSION" }> {
  const [device] = await db
    .select()
    .from(s.devices)
    .where(and(eq(s.devices.tenantId, actor.tenantId), eq(s.devices.id, args.deviceId)));
  if (!device) return { error: "NOT_FOUND" };
  // Recovery QRs are for stuck devices above all: a settled-but-unverified
  // session is mintable, bound to the SAME clientOperationId the device is
  // still trying to settle (releasableFocusSession).
  const active = await releasableFocusSession(db, device);
  if (!active) return { error: "NO_ACTIVE_SESSION" };

  const expiresAt = new Date(Date.now() + FOCUS_RECOVERY_QR.ttlMinutes * 60_000);
  const payload = Buffer.from(
    JSON.stringify({
      v: 1,
      t: actor.tenantId,
      d: device.id,
      op: active.clientOperationId,
      exp: expiresAt.getTime(),
      n: randomBytes(8).toString("base64url"),
    }),
  ).toString("base64url");
  const token = `${payload}.${hmacSign(payload)}`;

  const [row] = await db
    .insert(s.focusRecoveryChallenges)
    .values({
      tenantId: actor.tenantId,
      deviceId: device.id,
      clientOperationId: active.clientOperationId,
      tokenHash: sha256hex(token),
      state: "issued",
      issuedBy: actor.id,
      issuedRole: actor.role,
      expiresAt,
    })
    .returning();
  await appendAudit(db, {
    tenantId: actor.tenantId,
    actorId: actor.id,
    actorRole: actor.role,
    action: "focus_recovery_issue",
    resource: `focus/recovery/${row.id}`,
    subjectId: active.learnerId,
    details: { deviceId: device.id, ttlMinutes: FOCUS_RECOVERY_QR.ttlMinutes },
  });
  return { challengeId: row.id, token, expiresAt: expiresAt.toISOString() };
}

export type RecoveryVerifyError = "RECOVERY_DENIED" | "RATE_LIMITED";

/**
 * Device-side verification of a recovery token. Signature (timing-safe),
 * TTL, tenant/device binding, clientOperationId binding and single-use are
 * all enforced; failures collapse to one generic denial. 3 attempts →
 * 5-minute cooldown + a security audit event.
 */
export async function verifyRecoveryChallenge(
  db: Db,
  device: s.DeviceRow,
  args: { token: string; clientOperationId: string },
): Promise<{ verified: true } | { error: RecoveryVerifyError; retryAfterSeconds?: number }> {
  const rl = await checkRateLimitPolicy([
    {
      scope: "user",
      id: `device:${device.id}`,
      bucket: "focus:recovery",
      limit: FOCUS_RELEASE_THROTTLE.maxAttempts,
      windowMs: FOCUS_RELEASE_THROTTLE.cooldownMinutes * 60_000,
    },
  ]);
  if (!rl.ok) {
    await appendAudit(db, {
      tenantId: device.tenantId,
      actorId: `device:${device.id}`,
      actorRole: "device",
      action: "focus_recovery_cooldown",
      resource: `focus/device/${device.id}/recovery`,
      subjectId: device.id,
      outcome: "Blocked",
      details: { reason: "attempt_throttle", cooldownMinutes: FOCUS_RELEASE_THROTTLE.cooldownMinutes },
    });
    return { error: "RATE_LIMITED", retryAfterSeconds: rl.retryAfterSeconds };
  }

  const denied = async (reason: string) => {
    await appendAudit(db, {
      tenantId: device.tenantId,
      actorId: `device:${device.id}`,
      actorRole: "device",
      action: "focus_recovery_verify",
      resource: `focus/device/${device.id}/recovery`,
      subjectId: device.id,
      outcome: "Blocked",
      details: { reason },
    });
    return { error: "RECOVERY_DENIED" as const };
  };

  const [payload, sig] = args.token.split(".");
  if (!payload || !sig) return denied("malformed");
  const expected = Buffer.from(hmacSign(payload));
  const presented = Buffer.from(sig);
  if (expected.length !== presented.length || !timingSafeEqual(expected, presented)) return denied("bad_signature");

  let decoded: { t?: string; d?: string; op?: string; exp?: number };
  try {
    decoded = JSON.parse(Buffer.from(payload, "base64url").toString("utf8")) as typeof decoded;
  } catch {
    return denied("malformed");
  }
  if (decoded.t !== device.tenantId || decoded.d !== device.id) return denied("binding_mismatch");
  if (decoded.op !== args.clientOperationId) return denied("operation_mismatch");
  if (typeof decoded.exp !== "number" || decoded.exp < Date.now()) return denied("expired");

  // Single-use: guarded issued → used flip on the stored digest.
  const [row] = await db
    .select()
    .from(s.focusRecoveryChallenges)
    .where(eq(s.focusRecoveryChallenges.tokenHash, sha256hex(args.token)));
  if (!row || row.state !== "issued") return denied("consumed_or_unknown");
  const [used] = await db
    .update(s.focusRecoveryChallenges)
    .set({ state: "used", usedAt: new Date() })
    .where(and(eq(s.focusRecoveryChallenges.id, row.id), eq(s.focusRecoveryChallenges.state, "issued")))
    .returning();
  if (!used) return denied("consumed_or_unknown");

  // The device performs the local release; settle the session server-side
  // with the offline-recovery reason (idempotent if it reports again later).
  const [session] = await db
    .select()
    .from(s.focusSessions)
    .where(and(eq(s.focusSessions.deviceId, device.id), eq(s.focusSessions.clientOperationId, args.clientOperationId)));
  if (session && session.state === "active") {
    await settleFocusSession(db, device, {
      protocolVersion: 2,
      clientOperationId: session.clientOperationId,
      serverSessionId: session.id,
      outcome: "released",
      reason: "offline_recovery_release",
      // A verified recovery TOKEN proves the ADULT is authorized. It proves
      // nothing about the platform: the device performs the native release
      // after this call, and only the device can say whether it worked. So
      // this settles the operation UNVERIFIED, and the device's own terminal
      // — carrying real evidence for the same clientOperationId — upgrades
      // it to verified when the release actually lands. Claiming true here
      // would turn "an adult tapped the right QR" into "the device unlocked".
      releaseVerified: false,
      releaseEvidence: "unknown",
      occurredAt: new Date().toISOString(),
      start: null,
    });
  }

  await appendAudit(db, {
    tenantId: device.tenantId,
    actorId: `device:${device.id}`,
    actorRole: "device",
    action: "focus_recovery_verify",
    resource: `focus/recovery/${row.id}`,
    subjectId: device.id,
    details: { verified: true },
  });
  return { verified: true };
}
