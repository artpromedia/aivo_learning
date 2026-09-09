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
import { and, desc, eq, inArray, isNull } from "drizzle-orm";
import {
  isProtectedSessionType,
  isFocusCapability,
  FOCUS_RELEASE_REASONS,
  type FocusNativeReleaseEvidence,
  type FocusSessionStartRequest,
  type FocusSessionStartResponse,
  type FocusSessionTerminalRequest,
  type FocusSessionTerminalResponse,
  type FocusTerminalOutcome,
  type FocusReleaseReason,
} from "@aivo/focus-contract";
import {
  createTenantFlagResolver,
  killSwitchEnvVar,
  isFocusGloballyKilled,
  readBooleanFromSource,
  resolveEnterpriseFlags,
  type EnterpriseFlagKey,
  type TenantFlagResolver,
  type TenantOverrides,
} from "@aivo/feature-flags";
import type { Db } from "../../db/client";
import * as s from "../../db/schema";
import { appendAudit } from "../../core/audit";
import { publish } from "../../events/bus";
import { EVENTS, type FocusReleaseEventPayload, type FocusSessionEventPayload } from "../../events/types";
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
  /**
   * Whether the DEVICE confirmed the platform protection was released.
   * null = no terminal yet, or a row that predates the column. Never
   * defaulted to true: every reader must decide what to do with "unknown"
   * rather than be handed a fabricated success.
   */
  releaseVerified: boolean | null;
  releaseEvidence: FocusNativeReleaseEvidence | null;
  releaseAttempts: number;
  quarantined: boolean;
  /**
   * TRUE while this session is settled but its release was never verified:
   * the device may still be holding a learner, and the adult recovery
   * channel must stay open. Quarantine does not clear it.
   */
  recoveryRequired: boolean;
  startedAt: string;
  localDeadline: string;
  settledAt: string | null;
  releaseVerifiedAt: string | null;
}

/**
 * Capabilities with nothing platform-side to release: the in-app guard IS the
 * protection, so a server-side settle of such a session leaves no native lock
 * anyone would need to verify. Mirrors FocusSessionMachine.guardOnly.
 */
export function focusCapabilityIsGuardOnly(capability: string | null): boolean {
  return capability === null || capability === "in_app_focus_only" || capability === "unavailable";
}

/** A settled row whose release the device never confirmed. */
export function focusSessionNeedsRecovery(row: s.FocusSessionRow): boolean {
  if (row.state !== "settled") return false;
  if (row.releaseVerified === true) return false;
  // Guard-only sessions had no platform protection to confirm; a server-side
  // settle of one is complete on its own. Only rows that engaged a NATIVE
  // capability wait on device evidence.
  return !focusCapabilityIsGuardOnly(row.verifiedCapability);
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
    releaseVerified: row.releaseVerified ?? null,
    releaseEvidence: (row.releaseEvidence as FocusNativeReleaseEvidence | null) ?? null,
    releaseAttempts: row.releaseAttempts ?? 0,
    quarantined: row.quarantined === true,
    recoveryRequired: focusSessionNeedsRecovery(row),
    startedAt: new Date(row.startedAt).toISOString(),
    localDeadline: new Date(row.localDeadline).toISOString(),
    settledAt: row.settledAt ? new Date(row.settledAt).toISOString() : null,
    releaseVerifiedAt: row.releaseVerifiedAt ? new Date(row.releaseVerifiedAt).toISOString() : null,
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
    .set({
      state: "settled",
      outcome: "expired",
      releaseReason: "offline_deadline",
      settledAt: now,
      // The SERVER expired this row. For a NATIVE capability it has no device
      // evidence, so it records none: release_verified false, and the session
      // shows as needing recovery until the device's own terminal arrives
      // (which then settles the SAME clientOperationId). A guard-only session
      // had nothing platform-side to release; that is observed truth.
      releaseVerified: focusCapabilityIsGuardOnly(row.verifiedCapability),
      releaseEvidence: focusCapabilityIsGuardOnly(row.verifiedCapability) ? "released" : "unknown",
    })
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
  | "KILL_SWITCH"
  | "INVALID";

/** Which per-platform kill switch governs a capability, if any. */
const CAPABILITY_KILL_FLAG: Partial<Record<string, EnterpriseFlagKey>> = {
  ios_family_controls: "focusIosShields",
  ios_family_controls_guided_access: "focusIosShields",
  ios_supervised_single_app: "focusIosShields",
  android_screen_pinning: "focusAndroidPinning",
  managed_android_lock_task: "focusManagedAndroid",
};

/**
 * Kill switches, evaluated on the START path ONLY.
 *
 * A kill is an incident control: it stops NEW Focus sessions instantly,
 * globally or per platform tier. It is deliberately NOT consulted anywhere
 * else in this file — not on the terminal path, not on the recovery queue,
 * not on lazy expiry, not on the sync reconciliation. A kill that could
 * refuse a terminal or hide a recovery row would leave a child inside a
 * protected device with the one channel that could free them switched off,
 * which is the exact opposite of what an incident control is for. Sessions
 * already running settle through their idempotent terminal path, and
 * settled-but-unverified rows stay in the recovery queue untouched.
 */
export function focusStartKilled(
  requestedCapability: string,
  verifiedCapability: string,
  env: Record<string, string | undefined> = process.env as Record<string, string | undefined>,
): boolean {
  if (isFocusGloballyKilled(env)) return true;
  for (const capability of [verifiedCapability, requestedCapability]) {
    const key = CAPABILITY_KILL_FLAG[capability];
    if (key && readBooleanFromSource(env, killSwitchEnvVar(key), false)) return true;
  }
  return false;
}

/* ------------------------------------------------------------------ */
/* Tenant rollout admission (audit F06/Code 3)                          */
/* ------------------------------------------------------------------ */

/**
 * Tenant-resolved rollout flags for the START path. The `focusSessions`
 * rollout gate (default OFF) and the `focusSessionV2Protocol` migration
 * kill-switch (default ON) both govern NEW starts — with the SAME
 * exemptions as the kill switches: replays, terminals, lazy expiry, the
 * recovery queue and sync reconciliation are never gated, because a control
 * that could refuse a settlement would strand a child.
 *
 * Overrides resolve through the storage-agnostic tenant-flag resolver; the
 * default loader is env-only (no override source wired yet), and a loader
 * failure falls back to the env defaults rather than throwing the start.
 */
let focusRolloutLoader: (tenantId: string) => Promise<TenantOverrides | null | undefined> =
  async () => null;
let focusRolloutResolver: TenantFlagResolver | null = null;

function getFocusRolloutResolver(): TenantFlagResolver {
  if (!focusRolloutResolver) {
    focusRolloutResolver = createTenantFlagResolver({ loadOverrides: focusRolloutLoader });
  }
  return focusRolloutResolver;
}

/** Wire a per-tenant override source (district settings); null restores env-only. */
export function setFocusRolloutOverrideLoader(
  loader: ((tenantId: string) => Promise<TenantOverrides | null | undefined>) | null,
): void {
  focusRolloutLoader = loader ?? (async () => null);
  focusRolloutResolver = null;
}

/** True when the tenant's rollout does NOT admit new v2 Focus starts. */
export async function focusStartRolloutDisabled(tenantId: string): Promise<boolean> {
  try {
    const flags = await getFocusRolloutResolver().resolveForTenant(tenantId);
    return !flags.focusSessions || !flags.focusSessionV2Protocol;
  } catch {
    const flags = resolveEnterpriseFlags();
    return !flags.focusSessions || !flags.focusSessionV2Protocol;
  }
}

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

  // Kill switch + tenant rollout — NEW starts only, and never a replay: a
  // device replaying an operation it already opened is not starting a
  // session, it is finishing one, and refusing it would strand it. The
  // replay branch runs first for exactly that reason.
  const killSwitched = focusStartKilled(req.requestedCapability, req.verifiedCapability);
  const rolloutOff = killSwitched ? false : await focusStartRolloutDisabled(device.tenantId);
  const killedNewStart = killSwitched || rolloutOff;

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

  if (killedNewStart) {
    await appendAudit(db, {
      tenantId: device.tenantId,
      ...deviceActor(device),
      action: "focus_session_start",
      resource: `device/${device.id}/focus-session`,
      subjectId: req.learnerId,
      outcome: "Blocked",
      details: {
        reason: rolloutOff ? "rollout_disabled" : "kill_switch",
        requestedCapability: req.requestedCapability,
        verifiedCapability: req.verifiedCapability,
      },
    });
    return { error: "KILL_SWITCH" };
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
      .set({
        state: "settled",
        outcome: "expired",
        releaseReason: "session_end",
        settledAt: now,
        // Superseded by a NEW session on the same device: the device is
        // demonstrably running Focus again, but nothing verified that the
        // OLD session's platform protection came down. Record the honest
        // unknown for native capabilities; guard-only had nothing held.
        releaseVerified: focusCapabilityIsGuardOnly(stale.verifiedCapability),
        releaseEvidence: focusCapabilityIsGuardOnly(stale.verifiedCapability) ? "released" : "unknown",
      })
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
 * Normalize the device's release evidence. An envelope from an older build
 * carries no `releaseEvidence`, so it is derived from `releaseVerified` —
 * true means the device observed the release, false means it could not, and
 * "could not" is recorded as "unknown", never as a release.
 */
function terminalEvidence(req: FocusSessionTerminalRequest): FocusNativeReleaseEvidence {
  const supplied = req.releaseEvidence;
  if (supplied === "released" || supplied === "held" || supplied === "unknown") {
    // A device that says "released" but sets releaseVerified false is
    // contradicting itself. Take the pessimistic half of the contradiction.
    if (supplied === "released" && req.releaseVerified !== true) return "unknown";
    return supplied;
  }
  return req.releaseVerified === true ? "released" : "unknown";
}

/**
 * Terminal ⇄ release-command convergence (audit F05). A terminal carrying
 * VERIFIED release evidence arrives on the same authenticated device
 * channel as the /release/:id/verify callback and proves the same fact —
 * so open release commands targeting the settled session complete from it,
 * instead of sitting delivered/acknowledged until the lazy timeout while
 * the parent watches a spinner over a device that already released. Only
 * verified evidence converges; commands never complete from a cursor, a
 * dispatch, or an unverified terminal.
 */
async function convergeReleaseCommands(
  db: Db,
  device: s.DeviceRow,
  session: Pick<s.FocusSessionRow, "id" | "learnerId" | "clientOperationId">,
  at: Date,
): Promise<void> {
  const open = await db
    .select()
    .from(s.focusReleaseCommands)
    .where(
      and(
        eq(s.focusReleaseCommands.tenantId, device.tenantId),
        eq(s.focusReleaseCommands.deviceId, device.id),
        eq(s.focusReleaseCommands.sessionId, session.id),
        inArray(s.focusReleaseCommands.state, ["requested", "delivered", "device_acknowledged"]),
      ),
    );
  for (const row of open) {
    const [done] = await db
      .update(s.focusReleaseCommands)
      .set({
        state: "completed",
        detail: "converged_from_terminal",
        verifiedAt: at,
        completedAt: at,
        ...(row.acknowledgedAt ? {} : { acknowledgedAt: at }),
      })
      .where(and(eq(s.focusReleaseCommands.id, row.id), eq(s.focusReleaseCommands.state, row.state)))
      .returning();
    if (!done) continue; // lost a concurrent transition — that path audits
    await appendAudit(db, {
      tenantId: device.tenantId,
      ...deviceActor(device),
      action: "focus_release_verify",
      resource: `focus/release/${row.id}`,
      subjectId: device.id,
      details: {
        verified: true,
        convergedFromTerminal: true,
        clientOperationId: session.clientOperationId,
      },
    });
    const payload: FocusReleaseEventPayload = {
      commandId: done.id,
      deviceId: done.deviceId,
      sessionId: done.sessionId,
      requestedRole: done.requestedRole,
      state: done.state,
    };
    await publish(db, {
      type: EVENTS.FOCUS_RELEASE_VERIFIED,
      tenantId: device.tenantId,
      subjectId: session.learnerId,
      source: "focus",
      payload: payload as unknown as Record<string, unknown>,
    });
  }
}

/**
 * Settle a session by clientOperationId — works even when the start never
 * landed (reconstructed from the echoed start envelope). Idempotent and
 * out-of-order safe: once settled, the FIRST outcome is the truth and every
 * replay returns it.
 *
 * RELEASE VERIFICATION IS SEPARATE FROM THE OUTCOME, and follows one rule:
 * the recorded `releaseVerified` may only ever move UPWARD, and only on real
 * device evidence.
 *
 *  - A releaseVerified:false terminal is stored as false. Nothing normalizes,
 *    defaults or back-fills it to true — not a retry, not a replay, not a
 *    quarantine, not a billing change, not the passage of time.
 *  - A LATER terminal for the SAME clientOperationId that carries verified
 *    evidence upgrades the row to true and stamps release_verified_at. That
 *    is how a device that finally releases settles the operation it already
 *    opened, instead of opening a second one.
 *  - A later UNVERIFIED terminal never downgrades a verified row.
 *  - Quarantine is recorded in its own column. It is not a release, and a
 *    quarantined row keeps whatever release_verified it honestly has.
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
  const evidence = terminalEvidence(req);
  const verified = req.releaseVerified === true && evidence === "released";
  const quarantined = req.reason === "quarantined";
  const attempts =
    typeof req.releaseAttempts === "number" && Number.isFinite(req.releaseAttempts)
      ? Math.max(0, Math.min(99, Math.trunc(req.releaseAttempts)))
      : 0;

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
        releaseVerified: verified,
        releaseEvidence: evidence,
        releaseVerifiedAt: verified ? endedAt : null,
        releaseAttempts: attempts,
        quarantined,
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
        details: {
          clientOperationId: req.clientOperationId,
          outcome,
          reason: req.reason,
          reconstructed: true,
          releaseVerified: verified,
          releaseEvidence: evidence,
          releaseAttempts: attempts,
          quarantined,
        },
      });
      await publishSettled(db, row, outcome, req.reason);
      if (verified) await convergeReleaseCommands(db, device, row, endedAt);
    }
    return {
      response: {
        serverSessionId: settledRow.id,
        settled: true,
        outcome: (settledRow.outcome as FocusTerminalOutcome) ?? outcome,
        releaseVerified: settledRow.releaseVerified === true,
        recoveryRequired: focusSessionNeedsRecovery(settledRow),
        serverTime: new Date().toISOString(),
      },
    };
  }

  // Normal path: guarded active→settled transition; a lost race or an
  // already-settled row replays the recorded outcome.
  const [updated] = await db
    .update(s.focusSessions)
    .set({
      state: "settled",
      outcome,
      releaseReason: req.reason,
      settledAt: endedAt,
      releaseVerified: verified,
      releaseEvidence: evidence,
      releaseVerifiedAt: verified ? endedAt : null,
      releaseAttempts: attempts,
      quarantined,
    })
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
      details: {
        clientOperationId: req.clientOperationId,
        outcome,
        reason: req.reason,
        releaseVerified: verified,
        releaseEvidence: evidence,
        releaseAttempts: attempts,
        quarantined,
      },
    });
    await publishSettled(db, updated, outcome, req.reason);
    if (verified) await convergeReleaseCommands(db, device, updated, endedAt);
    return {
      response: {
        serverSessionId: updated.id,
        settled: true,
        outcome,
        releaseVerified: verified,
        recoveryRequired: focusSessionNeedsRecovery(updated),
        serverTime: new Date().toISOString(),
      },
    };
  }

  // Already settled. The OUTCOME is immutable — the first terminal wins and
  // every replay reads it back. Release VERIFICATION is not: a later terminal
  // carrying real verified evidence for this same clientOperationId settles
  // the operation the device already opened, which is the whole point of the
  // recovery rail. The upgrade is guarded on release_verified so a concurrent
  // duplicate cannot double-stamp, and it only ever moves false/null → true.
  const [settled] = await db
    .select()
    .from(s.focusSessions)
    .where(eq(s.focusSessions.id, existing.id));
  let current = settled;
  if (verified && current.releaseVerified !== true) {
    const [upgraded] = await db
      .update(s.focusSessions)
      .set({
        releaseVerified: true,
        releaseEvidence: "released",
        releaseVerifiedAt: endedAt,
        releaseAttempts: Math.max(current.releaseAttempts ?? 0, attempts),
        ...(quarantined ? { quarantined: true } : {}),
      })
      .where(
        and(
          eq(s.focusSessions.id, current.id),
          eq(s.focusSessions.state, "settled"),
          // Guard on the value we read, so a concurrent verified terminal
          // stamps exactly once.
          current.releaseVerified === null
            ? isNull(s.focusSessions.releaseVerified)
            : eq(s.focusSessions.releaseVerified, false),
        ),
      )
      .returning();
    if (upgraded) {
      current = upgraded;
      await appendAudit(db, {
        tenantId: device.tenantId,
        ...deviceActor(device),
        action: "focus_session_release_verified",
        resource: `device/${device.id}/focus-session/${current.id}`,
        subjectId: current.learnerId,
        details: {
          clientOperationId: req.clientOperationId,
          outcome: (current.outcome as FocusTerminalOutcome) ?? outcome,
          reason: req.reason,
          releaseAttempts: attempts,
          // The settled outcome is untouched; only the verification moved.
          upgradedFrom: settled.releaseVerified === false ? "false" : "unknown",
        },
      });
      await convergeReleaseCommands(db, device, current, endedAt);
    } else {
      const [reread] = await db
        .select()
        .from(s.focusSessions)
        .where(eq(s.focusSessions.id, current.id));
      current = reread;
    }
  } else if (!verified && current.releaseVerified !== true) {
    // A later UNVERIFIED terminal for a still-unverified row. The verdict
    // does not move, but two things it carries may: the quarantine
    // disposition (a quarantine command that arrived after the device's own
    // unverified terminal must not be lost while the release stays
    // unconfirmed), and evidence that got MORE informative (unknown → held:
    // "the device now observes the protection up" beats "nobody knows").
    const informativeEvidence =
      current.releaseEvidence === "unknown" && evidence === "held" ? { releaseEvidence: "held" } : {};
    const quarantineFlag = quarantined && current.quarantined !== true ? { quarantined: true } : {};
    if (Object.keys(informativeEvidence).length > 0 || Object.keys(quarantineFlag).length > 0) {
      const [refreshed] = await db
        .update(s.focusSessions)
        .set({
          ...informativeEvidence,
          ...quarantineFlag,
          releaseAttempts: Math.max(current.releaseAttempts ?? 0, attempts),
        })
        .where(and(eq(s.focusSessions.id, current.id), eq(s.focusSessions.state, "settled")))
        .returning();
      if (refreshed) current = refreshed;
    }
  } else if (!verified && current.releaseVerified === true) {
    // A later UNVERIFIED terminal for an already-verified operation. The
    // verified fact stands (it was observed); the contradiction is audited so
    // a device flapping between states is visible to operators rather than
    // silently rewriting history in either direction.
    await appendAudit(db, {
      tenantId: device.tenantId,
      ...deviceActor(device),
      action: "focus_session_settle",
      resource: `device/${device.id}/focus-session/${current.id}`,
      subjectId: current.learnerId,
      outcome: "Blocked",
      details: {
        clientOperationId: req.clientOperationId,
        reason: "unverified_terminal_after_verified_release",
        releaseEvidence: evidence,
      },
    });
  }
  return {
    response: {
      serverSessionId: current.id,
      settled: true,
      outcome: (current.outcome as FocusTerminalOutcome) ?? outcome,
      releaseVerified: current.releaseVerified === true,
      recoveryRequired: focusSessionNeedsRecovery(current),
      serverTime: new Date().toISOString(),
    },
  };
}

/**
 * Settled Focus sessions on this device whose release was never verified.
 * This is the RECOVERY CHANNEL: the rows an adult surface, the operator
 * console and the device's own retry all read to know a device may still be
 * holding a learner. Nothing in billing, entitlement, roster or kill-switch
 * handling deletes these rows — they are settled by verification, never by
 * a state change somewhere else in the product.
 */
export async function focusSessionsAwaitingRecovery(
  db: Db,
  device: s.DeviceRow,
): Promise<FocusSessionView[]> {
  const rows = await db
    .select()
    .from(s.focusSessions)
    .where(
      and(
        eq(s.focusSessions.tenantId, device.tenantId),
        eq(s.focusSessions.deviceId, device.id),
        eq(s.focusSessions.state, "settled"),
      ),
    )
    .orderBy(desc(s.focusSessions.settledAt));
  return rows.filter(focusSessionNeedsRecovery).map(toView);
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
      .set({
        state: "settled",
        outcome: "released",
        releaseReason: reason,
        settledAt: now,
        // A server-side safe end (device removed, link reassigned, learner
        // removed, entitlement revoked) is a BOOKKEEPING settlement: no
        // device confirmed anything. Native-capability rows are recorded
        // unverified so they stay in the recovery queue until the device's
        // own terminal arrives, and so a billing or roster change can never
        // look like a verified release of a device that is still holding a
        // child. Guard-only rows had nothing platform-side to release.
        releaseVerified: focusCapabilityIsGuardOnly(row.verifiedCapability),
        releaseEvidence: focusCapabilityIsGuardOnly(row.verifiedCapability) ? "released" : "unknown",
      })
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
