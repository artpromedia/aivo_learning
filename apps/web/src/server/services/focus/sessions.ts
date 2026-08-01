/**
 * Focus sessions — protocol v2 server engine (Phases 8–9).
 *
 * Idempotency contract (@aivo/focus-contract protocol.ts):
 *  - `clientOperationId` identifies ONE session across start + terminal;
 *    unique per device. A replayed start returns the same serverSessionId
 *    (and the settled outcome once terminal).
 *  - A terminal settles its operation EVEN IF the start never landed — the
 *    row is reconstructed from the echoed start envelope. Out-of-order safe:
 *    a late start replay after settlement returns the settled outcome;
 *    queued starts are never deleted for lack of a response.
 *  - At most ONE active Focus session per device: a new start supersedes the
 *    open one (guarded transition, lock-sessions conventions).
 *  - Lazy expiry: any read past `localDeadline` settles the session as
 *    expired — an offline device is never stranded by a missing callback.
 *
 * v1 coexistence: every v2 session maintains a lock_sessions MIRROR row
 * (state map: active→locked, completed→completed, released/overridden→
 * overridden, expired→expired) so the existing Pad admin surfaces
 * (GET /api/devices/lock-sessions, /api/devices/sync) keep reading one feed
 * during rollout. Mirror writes are silent (the focus_session_* audit is the
 * single audit trail for v2); the v1 routes stay fully functional for old
 * Pad clients, which simply never send a clientOperationId.
 */
import { and, desc, eq } from "drizzle-orm";
import {
  isProtectedSessionType,
  isFocusCapability,
  FOCUS_RELEASE_REASONS,
  type FocusSessionStartRequest,
  type FocusSessionStartResponse,
  type FocusSessionTerminalRequest,
  type FocusSessionTerminalResponse,
  type FocusTerminalOutcome,
  type FocusReleaseReason,
} from "@aivo/focus-contract";
import type { Db } from "../../db/client";
import * as s from "../../db/schema";
import { appendAudit } from "../../core/audit";
import { publish } from "../../events/bus";
import { EVENTS, type FocusSessionEventPayload } from "../../events/types";
import { resolveLearnerFocusEntitlement } from "./entitlement";
import { effectiveFocusPolicyForDevice, activeLinkedLearnerId, isManagedDevice } from "./policy";

const deviceActor = (device: s.DeviceRow) => ({ actorId: `device:${device.id}`, actorRole: "device" });

/** Grace added to the policy cap before the server force-expires (clock skew). */
const DEADLINE_TOLERANCE_MS = 5 * 60_000;

export interface FocusSessionView {
  id: string;
  clientOperationId: string;
  deviceId: string;
  learnerId: string;
  sessionType: string;
  sessionRef: string;
  entitlementSource: string;
  requestedCapability: string;
  verifiedCapability: string | null;
  policyVersion: number;
  policyChecksum: string;
  state: "active" | "settled";
  outcome: FocusTerminalOutcome | null;
  releaseReason: FocusReleaseReason | null;
  startedAt: string;
  localDeadline: string;
  settledAt: string | null;
}

function toView(row: s.FocusSessionRow): FocusSessionView {
  return {
    id: row.id,
    clientOperationId: row.clientOperationId,
    deviceId: row.deviceId,
    learnerId: row.learnerId,
    sessionType: row.sessionType,
    sessionRef: row.sessionRef,
    entitlementSource: row.entitlementSource,
    requestedCapability: row.requestedCapability,
    verifiedCapability: row.verifiedCapability,
    policyVersion: row.policyVersion,
    policyChecksum: row.policyChecksum,
    state: row.state as "active" | "settled",
    outcome: (row.outcome as FocusTerminalOutcome | null) ?? null,
    releaseReason: (row.releaseReason as FocusReleaseReason | null) ?? null,
    startedAt: new Date(row.startedAt).toISOString(),
    localDeadline: new Date(row.localDeadline).toISOString(),
    settledAt: row.settledAt ? new Date(row.settledAt).toISOString() : null,
  };
}

const MIRROR_STATE: Record<FocusTerminalOutcome, string> = {
  completed: "completed",
  released: "overridden",
  overridden: "overridden",
  expired: "expired",
};

/** Silent lock_sessions mirror maintenance (v1 admin-surface coexistence). */
async function settleMirror(db: Db, row: s.FocusSessionRow, outcome: FocusTerminalOutcome, endedAt: Date): Promise<void> {
  if (!row.lockSessionId) return;
  await db
    .update(s.lockSessions)
    .set({
      state: MIRROR_STATE[outcome],
      endedAt,
      ...(MIRROR_STATE[outcome] === "overridden" ? { overriddenBy: "focus" } : {}),
    })
    .where(and(eq(s.lockSessions.id, row.lockSessionId), eq(s.lockSessions.state, "locked")));
}

async function publishSettled(db: Db, row: s.FocusSessionRow, outcome: FocusTerminalOutcome, reason: FocusReleaseReason | null): Promise<void> {
  const payload: FocusSessionEventPayload = {
    sessionId: row.id,
    clientOperationId: row.clientOperationId,
    deviceId: row.deviceId,
    learnerId: row.learnerId,
    sessionType: row.sessionType,
    verifiedCapability: row.verifiedCapability,
    entitlementSource: row.entitlementSource,
    outcome,
    releaseReason: reason,
  };
  await publish(db, {
    type: EVENTS.FOCUS_SESSION_SETTLED,
    tenantId: row.tenantId,
    subjectId: row.learnerId,
    source: "focus",
    payload: payload as unknown as Record<string, unknown>,
  });
}

/** Lazily expire an ACTIVE session past its local deadline (guarded update). */
async function expireIfOverdue(db: Db, device: s.DeviceRow, row: s.FocusSessionRow): Promise<s.FocusSessionRow> {
  if (row.state !== "active" || new Date(row.localDeadline).getTime() > Date.now()) return row;
  const now = new Date();
  const [updated] = await db
    .update(s.focusSessions)
    .set({ state: "settled", outcome: "expired", releaseReason: "offline_deadline", settledAt: now })
    .where(and(eq(s.focusSessions.id, row.id), eq(s.focusSessions.state, "active")))
    .returning();
  if (!updated) return row; // concurrent transition won
  await settleMirror(db, updated, "expired", now);
  await appendAudit(db, {
    tenantId: row.tenantId,
    actorId: "system",
    actorRole: "system",
    action: "focus_session_expired",
    resource: `device/${row.deviceId}/focus-session/${row.id}`,
    subjectId: row.learnerId,
    details: { clientOperationId: row.clientOperationId, sessionType: row.sessionType },
  });
  await publishSettled(db, updated, "expired", "offline_deadline");
  return updated;
}

/** The device's active Focus session (lazy expiry applied first). */
export async function activeFocusSession(db: Db, device: s.DeviceRow): Promise<FocusSessionView | null> {
  const rows = await db
    .select()
    .from(s.focusSessions)
    .where(and(eq(s.focusSessions.tenantId, device.tenantId), eq(s.focusSessions.deviceId, device.id), eq(s.focusSessions.state, "active")))
    .orderBy(desc(s.focusSessions.startedAt));
  for (const row of rows) {
    const settled = await expireIfOverdue(db, device, row);
    if (settled.state === "active") return toView(settled);
  }
  return null;
}

export type FocusStartError =
  | "ENTITLEMENT_DENIED"
  | "POLICY_DISABLED"
  | "LEARNER_NOT_LINKED"
  | "SESSION_REF_MISMATCH"
  | "INVALID";

/**
 * Validate the session reference against the local lesson-shell store where
 * possible (follows the lock-sessions lessonRef posture: refs the web store
 * doesn't hold — tutor-runtime/homework/assessment ids served elsewhere —
 * stay opaque; a ref that IS local must belong to this tenant + learner).
 */
async function sessionRefValid(db: Db, device: s.DeviceRow, learnerId: string, sessionRef: string): Promise<boolean> {
  const [row] = await db
    .select({ tenantId: s.webLessonShellSessions.tenantId, learnerId: s.webLessonShellSessions.learnerId })
    .from(s.webLessonShellSessions)
    .where(eq(s.webLessonShellSessions.id, sessionRef));
  if (!row) return true; // not a local lesson-shell ref → opaque, accepted
  return row.tenantId === device.tenantId && row.learnerId === learnerId;
}

/**
 * Start (or replay) a Focus session — idempotent by clientOperationId.
 * Entitlement + policy validated on the CREATE path only; replays return the
 * recorded truth without re-judging it.
 */
export async function startFocusSession(
  db: Db,
  device: s.DeviceRow,
  req: FocusSessionStartRequest,
): Promise<{ response: FocusSessionStartResponse; session: FocusSessionView } | { error: FocusStartError }> {
  if (!isProtectedSessionType(req.sessionType) || !isFocusCapability(req.requestedCapability) || !isFocusCapability(req.verifiedCapability)) {
    return { error: "INVALID" };
  }

  const serverTime = () => new Date().toISOString();

  // Replay path: the operation already exists for this device.
  const [existing] = await db
    .select()
    .from(s.focusSessions)
    .where(and(eq(s.focusSessions.deviceId, device.id), eq(s.focusSessions.clientOperationId, req.clientOperationId)));
  if (existing) {
    const settled = await expireIfOverdue(db, device, existing);
    return {
      response: {
        serverSessionId: settled.id,
        replayed: true,
        settledOutcome: settled.state === "settled" ? ((settled.outcome as FocusTerminalOutcome) ?? null) : null,
        serverTime: serverTime(),
      },
      session: toView(settled),
    };
  }

  // Learner link validation: BYOD devices only ever protect their LINKED
  // learner; managed (district/Pad) devices may serve any rostered learner.
  const linked = await activeLinkedLearnerId(db, device);
  if (linked && linked !== req.learnerId) return { error: "LEARNER_NOT_LINKED" };
  if (!linked && !isManagedDevice(device)) return { error: "LEARNER_NOT_LINKED" };

  // Entitlement — fail closed, audited when denied.
  const entitlement = await resolveLearnerFocusEntitlement(db, {
    tenantId: device.tenantId,
    learnerId: req.learnerId,
    device,
  });
  if (!entitlement.granted) {
    await appendAudit(db, {
      tenantId: device.tenantId,
      ...deviceActor(device),
      action: "focus_session_start",
      resource: `device/${device.id}/focus-session`,
      subjectId: req.learnerId,
      outcome: "Blocked",
      details: { reason: "entitlement_denied", decision: entitlement.decision, reconciliationDelayed: entitlement.reconciliationDelayed },
    });
    return { error: "ENTITLEMENT_DENIED" };
  }

  // Policy — must exist, be enabled, and protect this session type.
  const policy = await effectiveFocusPolicyForDevice(db, device, { learnerId: req.learnerId });
  if (!policy || !policy.config.enabled || !policy.config.protectedSessionTypes.includes(req.sessionType)) {
    await appendAudit(db, {
      tenantId: device.tenantId,
      ...deviceActor(device),
      action: "focus_session_start",
      resource: `device/${device.id}/focus-session`,
      subjectId: req.learnerId,
      outcome: "Blocked",
      details: { reason: policy ? "policy_disabled" : "no_policy", sessionType: req.sessionType },
    });
    return { error: "POLICY_DISABLED" };
  }

  if (!(await sessionRefValid(db, device, req.learnerId, req.sessionRef))) {
    await appendAudit(db, {
      tenantId: device.tenantId,
      ...deviceActor(device),
      action: "focus_session_start",
      resource: `device/${device.id}/focus-session`,
      subjectId: req.learnerId,
      outcome: "Blocked",
      details: { reason: "session_ref_mismatch" },
    });
    return { error: "SESSION_REF_MISMATCH" };
  }

  // Supersede any open session — at most ONE active per device (guarded, so
  // a concurrent start loses cleanly; the survivor is re-read below).
  const open = await db
    .select()
    .from(s.focusSessions)
    .where(and(eq(s.focusSessions.tenantId, device.tenantId), eq(s.focusSessions.deviceId, device.id), eq(s.focusSessions.state, "active")));
  for (const stale of open) {
    const now = new Date();
    const [superseded] = await db
      .update(s.focusSessions)
      .set({ state: "settled", outcome: "expired", releaseReason: "session_end", settledAt: now })
      .where(and(eq(s.focusSessions.id, stale.id), eq(s.focusSessions.state, "active")))
      .returning();
    if (superseded) {
      await settleMirror(db, superseded, "expired", now);
      await appendAudit(db, {
        tenantId: device.tenantId,
        ...deviceActor(device),
        action: "focus_session_expired",
        resource: `device/${device.id}/focus-session/${stale.id}`,
        subjectId: stale.learnerId,
        details: { reason: "superseded", by: req.clientOperationId },
      });
      await publishSettled(db, superseded, "expired", "session_end");
    }
  }

  // Server-governed deadline: never later than the policy cap (+ tolerance).
  const startedAt = new Date(req.startedAt);
  const startMs = Number.isFinite(startedAt.getTime()) ? startedAt.getTime() : Date.now();
  const policyDeadline = startMs + policy.config.maxSessionMinutes * 60_000 + DEADLINE_TOLERANCE_MS;
  const requested = new Date(req.localDeadline).getTime();
  const localDeadline = new Date(Number.isFinite(requested) ? Math.min(requested, policyDeadline) : policyDeadline);

  // v1 mirror row first (silent), then the v2 row referencing it.
  const [mirror] = await db
    .insert(s.lockSessions)
    .values({
      tenantId: device.tenantId,
      deviceId: device.id,
      learnerId: req.learnerId,
      lessonRef: req.sessionRef,
      state: "locked",
      startedAt: new Date(startMs),
      expiresAt: localDeadline,
    })
    .returning();

  const [row] = await db
    .insert(s.focusSessions)
    .values({
      tenantId: device.tenantId,
      clientOperationId: req.clientOperationId,
      deviceId: device.id,
      learnerId: req.learnerId,
      sessionType: req.sessionType,
      sessionRef: req.sessionRef,
      entitlementSource: entitlement.source,
      requestedCapability: req.requestedCapability,
      verifiedCapability: req.verifiedCapability,
      policyVersion: req.policyVersion,
      policyChecksum: req.policyChecksum,
      startedAt: new Date(startMs),
      localDeadline,
      state: "active",
      lockSessionId: mirror.id,
    })
    .onConflictDoNothing({ target: [s.focusSessions.deviceId, s.focusSessions.clientOperationId] })
    .returning();

  if (!row) {
    // Concurrent start with the SAME operation id won — drop our mirror and
    // return the winner (true idempotent replay, never a duplicate).
    await db.delete(s.lockSessions).where(and(eq(s.lockSessions.id, mirror.id), eq(s.lockSessions.state, "locked")));
    const [winner] = await db
      .select()
      .from(s.focusSessions)
      .where(and(eq(s.focusSessions.deviceId, device.id), eq(s.focusSessions.clientOperationId, req.clientOperationId)));
    return {
      response: {
        serverSessionId: winner.id,
        replayed: true,
        settledOutcome: winner.state === "settled" ? ((winner.outcome as FocusTerminalOutcome) ?? null) : null,
        serverTime: serverTime(),
      },
      session: toView(winner),
    };
  }

  await appendAudit(db, {
    tenantId: device.tenantId,
    ...deviceActor(device),
    action: "focus_session_start",
    resource: `device/${device.id}/focus-session/${row.id}`,
    subjectId: req.learnerId,
    details: {
      clientOperationId: req.clientOperationId,
      sessionType: req.sessionType,
      verifiedCapability: req.verifiedCapability,
      entitlementSource: entitlement.source,
      policyVersion: req.policyVersion,
    },
  });
  const payload: FocusSessionEventPayload = {
    sessionId: row.id,
    clientOperationId: row.clientOperationId,
    deviceId: row.deviceId,
    learnerId: row.learnerId,
    sessionType: row.sessionType,
    verifiedCapability: row.verifiedCapability,
    entitlementSource: row.entitlementSource,
  };
  await publish(db, {
    type: EVENTS.FOCUS_SESSION_STARTED,
    tenantId: device.tenantId,
    subjectId: row.learnerId,
    source: "focus",
    payload: payload as unknown as Record<string, unknown>,
  });

  return {
    response: { serverSessionId: row.id, replayed: false, settledOutcome: null, serverTime: serverTime() },
    session: toView(row),
  };
}

/**
 * Settle a session by clientOperationId — works even when the start never
 * landed (reconstructed from the echoed start envelope). Idempotent and
 * out-of-order safe: once settled, the FIRST outcome is the truth and every
 * replay returns it.
 */
export async function settleFocusSession(
  db: Db,
  device: s.DeviceRow,
  req: FocusSessionTerminalRequest,
): Promise<{ response: FocusSessionTerminalResponse } | { error: "NOT_FOUND" | "INVALID" }> {
  const outcome = req.outcome;
  if (!["completed", "released", "expired", "overridden"].includes(outcome)) return { error: "INVALID" };
  if (!(FOCUS_RELEASE_REASONS as readonly string[]).includes(req.reason)) return { error: "INVALID" };
  const occurredAt = new Date(req.occurredAt);
  const endedAt = Number.isFinite(occurredAt.getTime()) ? occurredAt : new Date();

  const [existing] = await db
    .select()
    .from(s.focusSessions)
    .where(and(eq(s.focusSessions.deviceId, device.id), eq(s.focusSessions.clientOperationId, req.clientOperationId)));

  if (!existing) {
    // Response-loss path: reconstruct the operation from the echoed start and
    // settle it in one step. Without the echo there is nothing truthful to
    // settle — the device retries with the envelope, never invents state.
    const echo = req.start;
    if (!echo || echo.clientOperationId !== req.clientOperationId) return { error: "NOT_FOUND" };
    if (!isProtectedSessionType(echo.sessionType) || !isFocusCapability(echo.requestedCapability)) return { error: "INVALID" };
    const startedAt = new Date(echo.startedAt);
    const [row] = await db
      .insert(s.focusSessions)
      .values({
        tenantId: device.tenantId,
        clientOperationId: req.clientOperationId,
        deviceId: device.id,
        learnerId: echo.learnerId,
        sessionType: echo.sessionType,
        sessionRef: echo.sessionRef,
        entitlementSource: "none", // start-time entitlement was never server-verified
        requestedCapability: echo.requestedCapability,
        verifiedCapability: echo.verifiedCapability,
        policyVersion: echo.policyVersion,
        policyChecksum: echo.policyChecksum,
        startedAt: Number.isFinite(startedAt.getTime()) ? startedAt : endedAt,
        localDeadline: new Date(echo.localDeadline),
        state: "settled",
        outcome,
        releaseReason: req.reason,
        settledAt: endedAt,
      })
      .onConflictDoNothing({ target: [s.focusSessions.deviceId, s.focusSessions.clientOperationId] })
      .returning();
    const settledRow =
      row ??
      (
        await db
          .select()
          .from(s.focusSessions)
          .where(and(eq(s.focusSessions.deviceId, device.id), eq(s.focusSessions.clientOperationId, req.clientOperationId)))
      )[0];
    if (row) {
      await appendAudit(db, {
        tenantId: device.tenantId,
        ...deviceActor(device),
        action: "focus_session_settle",
        resource: `device/${device.id}/focus-session/${row.id}`,
        subjectId: row.learnerId,
        details: { clientOperationId: req.clientOperationId, outcome, reason: req.reason, reconstructed: true },
      });
      await publishSettled(db, row, outcome, req.reason);
    }
    return {
      response: {
        serverSessionId: settledRow.id,
        settled: true,
        outcome: (settledRow.outcome as FocusTerminalOutcome) ?? outcome,
        serverTime: new Date().toISOString(),
      },
    };
  }

  // Normal path: guarded active→settled transition; a lost race or an
  // already-settled row replays the recorded outcome.
  const [updated] = await db
    .update(s.focusSessions)
    .set({ state: "settled", outcome, releaseReason: req.reason, settledAt: endedAt })
    .where(and(eq(s.focusSessions.id, existing.id), eq(s.focusSessions.state, "active")))
    .returning();
  if (updated) {
    await settleMirror(db, updated, outcome, endedAt);
    await appendAudit(db, {
      tenantId: device.tenantId,
      ...deviceActor(device),
      action: "focus_session_settle",
      resource: `device/${device.id}/focus-session/${updated.id}`,
      subjectId: updated.learnerId,
      details: { clientOperationId: req.clientOperationId, outcome, reason: req.reason, releaseVerified: req.releaseVerified },
    });
    await publishSettled(db, updated, outcome, req.reason);
    return {
      response: { serverSessionId: updated.id, settled: true, outcome, serverTime: new Date().toISOString() },
    };
  }
  const [current] = await db.select().from(s.focusSessions).where(eq(s.focusSessions.id, existing.id));
  return {
    response: {
      serverSessionId: current.id,
      settled: true,
      outcome: (current.outcome as FocusTerminalOutcome) ?? outcome,
      serverTime: new Date().toISOString(),
    },
  };
}

/**
 * Safely end every active Focus session on a device (remove/reassign/link
 * changes — design doc 06: nothing is removed while a child is mid-lock).
 * Settles as released with the given reason; mirrors + events included.
 */
export async function safelyEndActiveFocusSessions(
  db: Db,
  device: s.DeviceRow,
  reason: FocusReleaseReason,
  actor: { actorId: string; actorRole: string },
): Promise<number> {
  const open = await db
    .select()
    .from(s.focusSessions)
    .where(and(eq(s.focusSessions.tenantId, device.tenantId), eq(s.focusSessions.deviceId, device.id), eq(s.focusSessions.state, "active")));
  let ended = 0;
  const now = new Date();
  for (const row of open) {
    const [updated] = await db
      .update(s.focusSessions)
      .set({ state: "settled", outcome: "released", releaseReason: reason, settledAt: now })
      .where(and(eq(s.focusSessions.id, row.id), eq(s.focusSessions.state, "active")))
      .returning();
    if (!updated) continue;
    await settleMirror(db, updated, "released", now);
    await appendAudit(db, {
      tenantId: device.tenantId,
      ...actor,
      action: "focus_session_settle",
      resource: `device/${device.id}/focus-session/${row.id}`,
      subjectId: row.learnerId,
      details: { clientOperationId: row.clientOperationId, outcome: "released", reason },
    });
    await publishSettled(db, updated, "released", reason);
    ended += 1;
  }
  return ended;
}
