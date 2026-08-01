/**
 * Lesson-lock sessions — the server-side state machine behind the AIVO Pad's
 * flagship behavior: when a lesson session starts, the Pad locks to the AIVO
 * app until the lesson completes (or a teacher/admin overrides with the kiosk
 * exit passcode).
 *
 * States: locked → completed | overridden | expired.
 *  - completed: the device reports the lesson finished (unlockOn policy).
 *  - overridden: a device:manage actor, or the device presenting the policy's
 *    exitPasscode (when allowTeacherOverride), releases the lock early.
 *  - expired: lessonLock.maxSessionMinutes elapsed — applied LAZILY whenever a
 *    session is read, so a Pad that lost connectivity still unlocks on its
 *    next sync instead of holding a child's tablet hostage.
 *
 * Every transition is audited exactly the way remoteAction audits device
 * commands (appendAudit; the device acts as actor "device:<id>").
 */
import { and, desc, eq } from "drizzle-orm";
import type { Db } from "../../db/client";
import * as s from "../../db/schema";
import type { Actor } from "../../core/rbac";
import { appendAudit } from "../../core/audit";
import { effectivePolicyFor, verifyExitPasscode } from "./policy";

export type LockSessionState = "locked" | "completed" | "overridden" | "expired";

export interface LockSessionView {
  id: string;
  deviceId: string;
  learnerId: string;
  lessonRef: string;
  state: LockSessionState;
  startedAt: string;
  endedAt: string | null;
  expiresAt: string | null;
  overriddenBy: string | null;
}

function toView(row: s.LockSessionRow): LockSessionView {
  return {
    id: row.id,
    deviceId: row.deviceId,
    learnerId: row.learnerId,
    lessonRef: row.lessonRef,
    state: row.state as LockSessionState,
    startedAt: new Date(row.startedAt).toISOString(),
    endedAt: row.endedAt ? new Date(row.endedAt).toISOString() : null,
    expiresAt: row.expiresAt ? new Date(row.expiresAt).toISOString() : null,
    overriddenBy: row.overriddenBy,
  };
}

const deviceActor = (device: s.DeviceRow) => ({ actorId: `device:${device.id}`, actorRole: "device" });

/** Lazily expire an overdue locked session (maxSessionMinutes elapsed). */
async function expireIfOverdue(db: Db, row: s.LockSessionRow): Promise<s.LockSessionRow> {
  if (row.state !== "locked" || !row.expiresAt || new Date(row.expiresAt).getTime() > Date.now()) return row;
  const [updated] = await db
    .update(s.lockSessions)
    .set({ state: "expired", endedAt: new Date() })
    .where(and(eq(s.lockSessions.id, row.id), eq(s.lockSessions.state, "locked")))
    .returning();
  if (!updated) return row; // concurrent transition won — re-read below
  await appendAudit(db, {
    tenantId: row.tenantId,
    actorId: "system",
    actorRole: "system",
    action: "lock_session_expired",
    resource: `device/${row.deviceId}/lock-session/${row.id}`,
    subjectId: row.learnerId,
    details: { lessonRef: row.lessonRef },
  });
  return updated;
}

/** The device's active (locked) session, if any — expiry applied first. */
export async function activeLockSession(db: Db, device: s.DeviceRow): Promise<LockSessionView | null> {
  const rows = await db
    .select()
    .from(s.lockSessions)
    .where(and(eq(s.lockSessions.tenantId, device.tenantId), eq(s.lockSessions.deviceId, device.id), eq(s.lockSessions.state, "locked")))
    .orderBy(desc(s.lockSessions.startedAt));
  for (const row of rows) {
    const settled = await expireIfOverdue(db, row);
    if (settled.state === "locked") return toView(settled);
  }
  return null;
}

/**
 * Device reports a lesson session start → create a 'locked' session.
 * Idempotent per (device, lessonRef): re-reporting the same lesson (offline
 * replay, watchdog re-engage) returns the existing locked session instead of
 * stacking a second one.
 */
export async function startLockSession(
  db: Db,
  device: s.DeviceRow,
  input: { learnerId: string; lessonRef: string },
): Promise<{ session: LockSessionView; created: boolean }> {
  const existing = await activeLockSession(db, device);
  if (existing && existing.lessonRef === input.lessonRef) return { session: existing, created: false };
  if (existing) {
    // A different lesson is starting while an old lock is still open (crashed
    // lesson, missed completion) — supersede it so at most ONE session is
    // active per device.
    await db
      .update(s.lockSessions)
      .set({ state: "expired", endedAt: new Date() })
      .where(and(eq(s.lockSessions.id, existing.id), eq(s.lockSessions.state, "locked")));
    await appendAudit(db, {
      tenantId: device.tenantId,
      ...deviceActor(device),
      action: "lock_session_expired",
      resource: `device/${device.id}/lock-session/${existing.id}`,
      subjectId: existing.learnerId,
      details: { lessonRef: existing.lessonRef, reason: "superseded", by: input.lessonRef },
    });
  }
  const { config } = await effectivePolicyFor(db, device);
  const max = config.lessonLock.maxSessionMinutes;
  const [row] = await db
    .insert(s.lockSessions)
    .values({
      tenantId: device.tenantId,
      deviceId: device.id,
      learnerId: input.learnerId,
      lessonRef: input.lessonRef,
      state: "locked",
      expiresAt: max ? new Date(Date.now() + max * 60_000) : null,
    })
    .returning();
  await appendAudit(db, {
    tenantId: device.tenantId,
    ...deviceActor(device),
    action: "lock_session_start",
    resource: `device/${device.id}/lock-session/${row.id}`,
    subjectId: input.learnerId,
    details: { lessonRef: input.lessonRef, maxSessionMinutes: max },
  });
  return { session: toView(row), created: true };
}

export type LockTransitionError = "NOT_FOUND" | "NOT_LOCKED" | "FORBIDDEN";

async function findForDevice(db: Db, device: s.DeviceRow, sessionId: string): Promise<s.LockSessionRow | null> {
  const [row] = await db
    .select()
    .from(s.lockSessions)
    .where(and(eq(s.lockSessions.tenantId, device.tenantId), eq(s.lockSessions.deviceId, device.id), eq(s.lockSessions.id, sessionId)));
  return row ?? null;
}

/** Device reports lesson completion → locked → completed → unlock. */
export async function completeLockSession(
  db: Db,
  device: s.DeviceRow,
  sessionId: string,
): Promise<{ session: LockSessionView } | { error: LockTransitionError }> {
  const row = await findForDevice(db, device, sessionId);
  if (!row) return { error: "NOT_FOUND" };
  const settled = await expireIfOverdue(db, row);
  // An expired session is already unlocked — completing it again is a no-op
  // for the device, but we keep the terminal state honest (no resurrection).
  if (settled.state !== "locked") return settled.state === "completed" ? { session: toView(settled) } : { error: "NOT_LOCKED" };
  const [updated] = await db
    .update(s.lockSessions)
    .set({ state: "completed", endedAt: new Date() })
    .where(and(eq(s.lockSessions.id, settled.id), eq(s.lockSessions.state, "locked")))
    .returning();
  if (!updated) return { error: "NOT_LOCKED" };
  await appendAudit(db, {
    tenantId: device.tenantId,
    ...deviceActor(device),
    action: "lock_session_complete",
    resource: `device/${device.id}/lock-session/${sessionId}`,
    subjectId: updated.learnerId,
    details: { lessonRef: updated.lessonRef },
  });
  return { session: toView(updated) };
}

/**
 * Early unlock. Two authorization paths:
 *  - an admin actor holding device:manage (no passcode needed) — recorded as
 *    the actor's id;
 *  - the device itself presenting the policy's kiosk exitPasscode, permitted
 *    only when lessonLock.allowTeacherOverride — recorded as "passcode".
 * Wrong/absent passcode, no passcode configured, or override disallowed →
 * FORBIDDEN (and an audited denial, since this is a child-safety control).
 */
export async function overrideLockSession(
  db: Db,
  device: s.DeviceRow,
  sessionId: string,
  by: { actor: Actor } | { passcode: string },
): Promise<{ session: LockSessionView } | { error: LockTransitionError }> {
  const row = await findForDevice(db, device, sessionId);
  if (!row) return { error: "NOT_FOUND" };
  const settled = await expireIfOverdue(db, row);
  if (settled.state !== "locked") return { error: "NOT_LOCKED" };

  let overriddenBy: string;
  let audit: { actorId: string; actorRole: string };
  if ("actor" in by) {
    overriddenBy = by.actor.id;
    audit = { actorId: by.actor.id, actorRole: by.actor.role };
  } else {
    const { config } = await effectivePolicyFor(db, device);
    const expected = config.kiosk.exitPasscode;
    // Timing-safe, hash-aware compare (write-only passcode migration): the
    // stored value may be `sha256:<hex>` or a legacy plaintext row.
    const allowed = config.lessonLock.allowTeacherOverride && verifyExitPasscode(by.passcode, expected);
    if (!allowed) {
      await appendAudit(db, {
        tenantId: device.tenantId,
        ...deviceActor(device),
        action: "lock_session_override",
        resource: `device/${device.id}/lock-session/${sessionId}`,
        subjectId: settled.learnerId,
        outcome: "Blocked",
        details: { reason: config.lessonLock.allowTeacherOverride ? "bad_passcode" : "override_disallowed" },
      });
      return { error: "FORBIDDEN" };
    }
    overriddenBy = "passcode";
    audit = deviceActor(device);
  }

  const [updated] = await db
    .update(s.lockSessions)
    .set({ state: "overridden", endedAt: new Date(), overriddenBy })
    .where(and(eq(s.lockSessions.id, settled.id), eq(s.lockSessions.state, "locked")))
    .returning();
  if (!updated) return { error: "NOT_LOCKED" };
  await appendAudit(db, {
    tenantId: device.tenantId,
    ...audit,
    action: "lock_session_override",
    resource: `device/${device.id}/lock-session/${sessionId}`,
    subjectId: updated.learnerId,
    details: { lessonRef: updated.lessonRef, overriddenBy },
  });
  return { session: toView(updated) };
}

/** Recent lock-session activity for the admin console (expiry applied). */
export async function listLockSessions(db: Db, actor: Actor, limit = 50): Promise<LockSessionView[]> {
  const rows = await db
    .select()
    .from(s.lockSessions)
    .where(eq(s.lockSessions.tenantId, actor.tenantId))
    .orderBy(desc(s.lockSessions.startedAt))
    .limit(limit);
  const out: LockSessionView[] = [];
  for (const row of rows) out.push(toView(await expireIfOverdue(db, row)));
  return out;
}
