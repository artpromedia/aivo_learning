/**
 * Browser-owned Focus sessions (audit F10 / Code 6).
 *
 * THE BOUNDARY: a browser session belongs to THIS browser tab and proves
 * nothing beyond it. Its scope is always the in-app/tab guard — a browser
 * cannot pin, shield or lock a device, and no copy derived from these rows
 * may claim otherwise. Native device sessions live in focus_sessions and
 * are surfaced as REMOTE state attributed to their device; neither feed may
 * impersonate the other. Authentication is the learner's own web session
 * (the routes enforce learn:participate + learner access) — device bearer
 * credentials never reach browser JavaScript.
 *
 * Lifecycle: start (idempotent by the browser-minted operationId; a fresh
 * start in the same browser context supersedes its predecessor) → reconcile
 * heartbeats (lazy expiry past the server-set absolute deadline; the
 * deadline can never stretch because a tab was suspended) → terminal
 * (completed | released). Admission mirrors the device start path: the
 * global kill and tenant rollout gate NEW starts only, entitlement comes
 * from the learner's own resolution (a linked Pad's hardware inclusion is
 * DEVICE-scoped and deliberately does not transfer to a browser), and the
 * parent Focus policy must protect the session type.
 */
import { and, desc, eq, inArray } from "drizzle-orm";
import { isProtectedSessionType, type ProtectedSessionType } from "@aivo/focus-contract";
import { isFocusGloballyKilled } from "@aivo/feature-flags";
import type { Db } from "../../db/client";
import * as s from "../../db/schema";
import type { Actor } from "../../core/rbac";
import { appendAudit } from "../../core/audit";
import { resolveLearnerFocusEntitlement } from "./entitlement";
import { getParentFocusPolicy } from "./policy";
import { focusStartRolloutDisabled } from "./sessions";
import { queueNotifications } from "../iep/notify";
import type { FocusReleaseRole } from "@aivo/focus-contract";

/** Same grace past maxSessionMinutes as the device engine (sessions.ts). */
const DEADLINE_TOLERANCE_MS = 5 * 60_000;
export const RELEASE_REQUEST_COOLDOWN_MS = 5 * 60_000;

/** Matches RECONCILE_MS in useBrowserFocusSession.ts (30 s). */
export const BROWSER_RECONCILE_INTERVAL_MS = 30_000;
/** Grace period after pagehide so an ordinary reload never alerts a parent. */
export const BROWSER_LEAVE_GRACE_MS = 60_000;
/** Missing heartbeats past three reconcile intervals count as left even if a beacon was dropped. */
export const BROWSER_STALE_LEAVE_MS = 3 * BROWSER_RECONCILE_INTERVAL_MS;
/** Threshold before an active session shifts from "In the lesson now" to "Last seen N minutes ago". */
export const BROWSER_LAST_SEEN_THRESHOLD_MS = 60_000;
/** Cooldown between focus_learner_left alerts across return + second leave. */
export const LEARNER_LEFT_NOTIFY_COOLDOWN_MS = RELEASE_REQUEST_COOLDOWN_MS;

const LEFT_AUDIT_ACTION = "focus_browser_session_left";
const RETURNED_AUDIT_ACTION = "focus_browser_session_returned";
export const FOCUS_LEARNER_LEFT_NOTIFICATION_KIND = "focus_learner_left";

export type BrowserFocusOutcome = "completed" | "released" | "expired" | "superseded";
export type BrowserFocusPresenceState = "in_lesson" | "last_seen" | "left";

export interface BrowserFocusPresence {
  state: BrowserFocusPresenceState;
  sinceAt: string;
}

export type BrowserSessionLeaveDecision =
  | { left: false }
  | { left: true; reason: "pagehide" | "stale_heartbeat"; sinceAt: string; episodeKey: string };

/**
 * The ONE decision for "the learner has left a browser Focus session":
 * active (strict or save-and-exit alike), and either `leftAt` is older than
 * `BROWSER_LEAVE_GRACE_MS` with no reconcile since, or `lastSeenAt` is older
 * than three reconcile intervals (`BROWSER_STALE_LEAVE_MS`).
 */
export function evaluateBrowserSessionLeft(
  session: {
    state: string;
    lastSeenAt: Date | string;
    leftAt: string | null;
  },
  now: Date = new Date(),
): BrowserSessionLeaveDecision {
  if (session.state !== "active") return { left: false };
  const nowMs = now.getTime();
  const lastSeenMs = new Date(session.lastSeenAt).getTime();
  if (session.leftAt) {
    const leftMs = new Date(session.leftAt).getTime();
    if (
      Number.isFinite(leftMs) &&
      (!Number.isFinite(lastSeenMs) || lastSeenMs <= leftMs) &&
      nowMs - leftMs >= BROWSER_LEAVE_GRACE_MS
    ) {
      const sinceAt = new Date(leftMs).toISOString();
      return {
        left: true,
        reason: "pagehide",
        sinceAt,
        episodeKey: `pagehide:${sinceAt}`,
      };
    }
  }
  if (Number.isFinite(lastSeenMs) && nowMs - lastSeenMs > BROWSER_STALE_LEAVE_MS) {
    const sinceAt = new Date(lastSeenMs).toISOString();
    return {
      left: true,
      reason: "stale_heartbeat",
      sinceAt,
      episodeKey: `stale:${sinceAt}`,
    };
  }
  return { left: false };
}

/**
 * Derive the parent-visible presence state for an active browser Focus session
 * from the ONE leave rule (`evaluateBrowserSessionLeft`) plus `lastSeenAt`.
 * UI components render this directly and never recompute "left".
 */
export function deriveBrowserSessionPresence(
  session: {
    state: string;
    lastSeenAt: Date | string;
    leftAt: string | null;
  },
  now: Date = new Date(),
): BrowserFocusPresence | null {
  if (session.state !== "active") return null;
  const decision = evaluateBrowserSessionLeft(session, now);
  if (decision.left) {
    return { state: "left", sinceAt: decision.sinceAt };
  }
  const lastSeenIso = new Date(session.lastSeenAt).toISOString();
  const ageMs = now.getTime() - new Date(session.lastSeenAt).getTime();
  if (Number.isFinite(ageMs) && ageMs >= BROWSER_LAST_SEEN_THRESHOLD_MS) {
    return { state: "last_seen", sinceAt: lastSeenIso };
  }
  return { state: "in_lesson", sinceAt: lastSeenIso };
}

export interface BrowserFocusSessionView {
  id: string;
  learnerId: string;
  operationId: string;
  browserContextId: string;
  sessionType: string;
  sessionRef: string;
  /** Always "tab": the ceiling on every word derived from this row. */
  scope: "tab";
  state: "active" | "settled";
  outcome: BrowserFocusOutcome | null;
  releaseReason: string | null;
  lockMode: "save_and_exit" | "strict";
  releaseRequestedAt: string | null;
  releasedBy: { actorId: string; role: string } | null;
  startedAt: string;
  localDeadline: string;
  lastSeenAt: string;
  /** Set when the tab fires pagehide; cleared on the next same-context reconcile. */
  leftAt: string | null;
  /** Server-derived presence state for active sessions; null when settled. */
  presence: BrowserFocusPresence | null;
  settledAt: string | null;
}

function browserSessionResource(learnerId: string, sessionId: string): string {
  return `learner/${learnerId}/browser-focus/${sessionId}`;
}

/**
 * Resolve the current un-cleared `leftAt` timestamp for one or more browser
 * Focus sessions from the append-only audit log (`browser_focus_sessions` has
 * no spare column or JSON field). Ordered by monotonic per-tenant `seq`, so
 * a same-context reconcile appending `focus_browser_session_returned` clears
 * the prior `focus_browser_session_left` deterministically even within one ms.
 */
async function loadBrowserSessionLeftAtMap(
  db: Db,
  tenantId: string,
  learnerId: string,
  sessionIds: readonly string[],
): Promise<Map<string, string | null>> {
  const result = new Map<string, string | null>();
  if (sessionIds.length === 0) return result;
  const resourceToId = new Map<string, string>();
  for (const id of sessionIds) {
    resourceToId.set(browserSessionResource(learnerId, id), id);
    result.set(id, null);
  }
  const events = await db
    .select({
      action: s.auditEvents.action,
      resource: s.auditEvents.resource,
      occurredAt: s.auditEvents.occurredAt,
      details: s.auditEvents.details,
    })
    .from(s.auditEvents)
    .where(
      and(
        eq(s.auditEvents.tenantId, tenantId),
        eq(s.auditEvents.subjectId, learnerId),
        inArray(s.auditEvents.action, [LEFT_AUDIT_ACTION, RETURNED_AUDIT_ACTION]),
      ),
    )
    .orderBy(desc(s.auditEvents.seq));

  const seen = new Set<string>();
  for (const ev of events) {
    const id = resourceToId.get(ev.resource);
    if (!id || seen.has(id)) continue;
    seen.add(id);
    if (ev.action === LEFT_AUDIT_ACTION) {
      const details = ev.details as { leftAt?: unknown } | null;
      const iso = typeof details?.leftAt === "string" ? details.leftAt : new Date(ev.occurredAt).toISOString();
      result.set(id, iso);
    } else {
      result.set(id, null);
    }
  }
  return result;
}

function toView(
  row: s.BrowserFocusSessionRow,
  opts: { leftAt?: string | null; now?: Date } = {},
): BrowserFocusSessionView {
  const leftAt = row.state === "active" ? (opts.leftAt ?? null) : null;
  return {
    id: row.id,
    learnerId: row.learnerId,
    operationId: row.operationId,
    browserContextId: row.browserContextId,
    sessionType: row.sessionType,
    sessionRef: row.sessionRef,
    scope: "tab",
    state: row.state as "active" | "settled",
    outcome: (row.outcome as BrowserFocusOutcome | null) ?? null,
    releaseReason: row.releaseReason,
    lockMode: row.lockMode as "save_and_exit" | "strict",
    releaseRequestedAt: row.releaseRequestedAt ? new Date(row.releaseRequestedAt).toISOString() : null,
    releasedBy: row.releasedBy ? { actorId: row.releasedBy, role: row.releasedByRole ?? "" } : null,
    startedAt: new Date(row.startedAt).toISOString(),
    localDeadline: new Date(row.localDeadline).toISOString(),
    lastSeenAt: new Date(row.lastSeenAt).toISOString(),
    leftAt,
    presence: deriveBrowserSessionPresence(
      { state: row.state, lastSeenAt: row.lastSeenAt, leftAt },
      opts.now ?? new Date(),
    ),
    settledAt: row.settledAt ? new Date(row.settledAt).toISOString() : null,
  };
}

/** Lazy expiry: past the absolute deadline the session settles on ANY read. */
async function expireIfOverdue(db: Db, row: s.BrowserFocusSessionRow, now = new Date()): Promise<s.BrowserFocusSessionRow> {
  if (row.state !== "active") return row;
  if (new Date(row.localDeadline).getTime() > now.getTime()) return row;
  const [updated] = await db
    .update(s.browserFocusSessions)
    .set({ state: "settled", outcome: "expired", releaseReason: "max_duration", settledAt: now })
    .where(and(eq(s.browserFocusSessions.id, row.id), eq(s.browserFocusSessions.state, "active")))
    .returning();
  return updated ?? row;
}

/**
 * Lazily queue one `focus_learner_left` guardian notification when an active
 * browser Focus session crosses the leave threshold. At most one per leave
 * episode (deduped via `iepNotificationOutbox.dedupeKey`) and throttled at
 * `LEARNER_LEFT_NOTIFY_COOLDOWN_MS` (5 min) across return + second leave.
 * Copy reports only that the lesson tab was closed or left — never a URL,
 * title, or app name.
 */
async function maybeNotifyGuardiansOfBrowserSessionLeft(
  db: Db,
  tenantId: string,
  row: s.BrowserFocusSessionRow,
  leftAt: string | null,
  now: Date,
): Promise<boolean> {
  const decision = evaluateBrowserSessionLeft(
    { state: row.state, lastSeenAt: row.lastSeenAt, leftAt },
    now,
  );
  if (!decision.left) return false;

  const sessionPrefix = `focus-learner-left:${row.id}:`;
  const episodePrefix = `${sessionPrefix}${decision.episodeKey}:`;
  const prior = await db
    .select({
      dedupeKey: s.iepNotificationOutbox.dedupeKey,
      createdAt: s.iepNotificationOutbox.createdAt,
      payload: s.iepNotificationOutbox.payload,
    })
    .from(s.iepNotificationOutbox)
    .where(
      and(
        eq(s.iepNotificationOutbox.tenantId, tenantId),
        eq(s.iepNotificationOutbox.learnerId, row.learnerId),
        eq(s.iepNotificationOutbox.kind, FOCUS_LEARNER_LEFT_NOTIFICATION_KIND),
      ),
    );

  let latestNotifiedMs = -Infinity;
  for (const existing of prior) {
    if (!existing.dedupeKey.startsWith(sessionPrefix)) continue;
    if (existing.dedupeKey.startsWith(episodePrefix)) return false;
    const payload = existing.payload as { notifiedAt?: unknown } | null;
    const ts =
      typeof payload?.notifiedAt === "string"
        ? Date.parse(payload.notifiedAt)
        : new Date(existing.createdAt).getTime();
    if (Number.isFinite(ts) && ts > latestNotifiedMs) latestNotifiedMs = ts;
  }
  if (latestNotifiedMs !== -Infinity && now.getTime() - latestNotifiedMs < LEARNER_LEFT_NOTIFY_COOLDOWN_MS) {
    return false;
  }

  const [learner] = await db
    .select({ firstName: s.learners.firstName, guardianIds: s.learners.guardianIds })
    .from(s.learners)
    .where(and(eq(s.learners.id, row.learnerId), eq(s.learners.tenantId, tenantId)));
  const guardianIds = learner?.guardianIds ?? [];
  if (guardianIds.length === 0) return false;

  const queued = await queueNotifications(db, {
    tenantId,
    learnerId: row.learnerId,
    kind: FOCUS_LEARNER_LEFT_NOTIFICATION_KIND,
    subject: "Lesson tab closed or left",
    body: `${learner?.firstName ?? "Your learner"}'s lesson tab was closed or left while Focus was active.`,
    deepLink: `/parent/focus?learner=${encodeURIComponent(row.learnerId)}`,
    payload: {
      browserSessionId: row.id,
      reason: decision.reason,
      sinceAt: decision.sinceAt,
      notifiedAt: now.toISOString(),
    },
    recipients: guardianIds.map((personId) => ({ personId, role: "parent" })),
    dedupePrefix: `${sessionPrefix}${decision.episodeKey}`,
  });
  return queued > 0;
}

/**
 * Session-ref validation, same posture as the device start path: a ref this
 * store does not hold stays opaque (tutor-runtime/homework ids served
 * elsewhere); a LOCAL lesson-shell ref must belong to this tenant + learner.
 */
async function sessionRefValid(
  db: Db,
  tenantId: string,
  learnerId: string,
  sessionRef: string,
): Promise<{ ok: boolean; local: boolean }> {
  const [row] = await db
    .select({ tenantId: s.webLessonShellSessions.tenantId, learnerId: s.webLessonShellSessions.learnerId })
    .from(s.webLessonShellSessions)
    .where(eq(s.webLessonShellSessions.id, sessionRef));
  if (!row) return { ok: true, local: false };
  return { ok: row.tenantId === tenantId && row.learnerId === learnerId, local: true };
}

export type BrowserFocusStartError =
  | "ENTITLEMENT_DENIED"
  | "POLICY_DISABLED"
  | "SESSION_REF_MISMATCH"
  | "FOCUS_UNAVAILABLE"
  | "INVALID";

export interface StartBrowserFocusInput {
  learnerId: string;
  /** Browser-minted idempotency identity for this start (uuid). */
  operationId: string;
  /** Opaque per-tab context identity (sessionStorage-scoped, meaningless elsewhere). */
  browserContextId: string;
  sessionType: string;
  sessionRef: string;
}

export async function startBrowserFocusSession(
  db: Db,
  actor: Actor,
  input: StartBrowserFocusInput,
): Promise<{ session: BrowserFocusSessionView; replayed: boolean } | { error: BrowserFocusStartError }> {
  if (
    !isProtectedSessionType(input.sessionType) ||
    input.operationId.length < 8 ||
    input.operationId.length > 64 ||
    input.browserContextId.length < 8 ||
    input.browserContextId.length > 64 ||
    input.sessionRef.length === 0
  ) {
    return { error: "INVALID" };
  }

  // Replay first — an operation that already exists is being FINISHED, not
  // started, and is never re-judged (nor gated by a kill/rollout flipped
  // since: refusing the replay would strand the tab's view of it).
  const [existing] = await db
    .select()
    .from(s.browserFocusSessions)
    .where(and(eq(s.browserFocusSessions.learnerId, input.learnerId), eq(s.browserFocusSessions.operationId, input.operationId)));
  if (existing) {
    const now = new Date();
    const settled = await expireIfOverdue(db, existing, now);
    if (settled.state === "active") {
      const leftMap = await loadBrowserSessionLeftAtMap(db, actor.tenantId, input.learnerId, [settled.id]);
      let leftAt = leftMap.get(settled.id) ?? null;
      if (leftAt !== null && settled.browserContextId === input.browserContextId) {
        const [seen] = await db
          .update(s.browserFocusSessions)
          .set({ lastSeenAt: now })
          .where(and(eq(s.browserFocusSessions.id, settled.id), eq(s.browserFocusSessions.state, "active")))
          .returning();
        await appendAudit(db, {
          tenantId: actor.tenantId,
          actorId: actor.id,
          actorRole: actor.role,
          action: RETURNED_AUDIT_ACTION,
          resource: browserSessionResource(input.learnerId, settled.id),
          subjectId: input.learnerId,
          details: { returnedAt: now.toISOString(), browserContextId: settled.browserContextId },
        });
        leftAt = null;
        return { session: toView(seen ?? settled, { leftAt }), replayed: true };
      }
      return { session: toView(settled, { leftAt }), replayed: true };
    }
    return { session: toView(settled, { leftAt: null }), replayed: true };
  }

  // Global kill + tenant rollout gate NEW browser starts exactly like new
  // device starts (browser focus is part of the same feature family). They
  // never touch reconcile/terminal.
  if (isFocusGloballyKilled() || (await focusStartRolloutDisabled(actor.tenantId))) {
    await appendAudit(db, {
      tenantId: actor.tenantId,
      actorId: actor.id,
      actorRole: actor.role,
      action: "focus_browser_session_start",
      resource: `learner/${input.learnerId}/browser-focus`,
      subjectId: input.learnerId,
      outcome: "Blocked",
      details: { reason: isFocusGloballyKilled() ? "kill_switch" : "rollout_disabled" },
    });
    return { error: "FOCUS_UNAVAILABLE" };
  }

  // Entitlement — the LEARNER's own resolution, deliberately device-free: a
  // linked Pad's bundled inclusion is scoped to that Pad and cannot make
  // this browser entitled (audit F10).
  const entitlement = await resolveLearnerFocusEntitlement(db, {
    tenantId: actor.tenantId,
    learnerId: input.learnerId,
  });
  if (!entitlement.granted) {
    await appendAudit(db, {
      tenantId: actor.tenantId,
      actorId: actor.id,
      actorRole: actor.role,
      action: "focus_browser_session_start",
      resource: `learner/${input.learnerId}/browser-focus`,
      subjectId: input.learnerId,
      outcome: "Blocked",
      details: { reason: "entitlement_denied", decision: entitlement.decision },
    });
    return { error: "ENTITLEMENT_DENIED" };
  }

  // Policy — the parent Focus policy must exist (defaults are disabled),
  // be enabled, and protect this session type.
  const policy = await getParentFocusPolicy(db, actor.tenantId, input.learnerId);
  if (!policy.config.enabled || !policy.config.protectedSessionTypes.includes(input.sessionType as ProtectedSessionType)) {
    return { error: "POLICY_DISABLED" };
  }

  const ref = await sessionRefValid(db, actor.tenantId, input.learnerId, input.sessionRef);
  if (!ref.ok) {
    return { error: "SESSION_REF_MISMATCH" };
  }

  // Supersede the SAME browser context's open session: one active session
  // per tab context. Other tabs and native devices are independent — the
  // client's BroadcastChannel converges duplicate owners per activity.
  const open = await db
    .select()
    .from(s.browserFocusSessions)
    .where(
      and(
        eq(s.browserFocusSessions.tenantId, actor.tenantId),
        eq(s.browserFocusSessions.browserContextId, input.browserContextId),
        eq(s.browserFocusSessions.state, "active"),
      ),
    );
  const now = new Date();
  for (const stale of open) {
    await db
      .update(s.browserFocusSessions)
      .set({ state: "settled", outcome: "superseded", releaseReason: "session_end", settledAt: now })
      .where(and(eq(s.browserFocusSessions.id, stale.id), eq(s.browserFocusSessions.state, "active")));
  }

  const cappedMinutes = Math.min(Math.max(policy.config.maxSessionMinutes, 5), 120);
  const [row] = await db
    .insert(s.browserFocusSessions)
    .values({
      tenantId: actor.tenantId,
      learnerId: input.learnerId,
      operationId: input.operationId,
      browserContextId: input.browserContextId,
      sessionType: input.sessionType,
      sessionRef: input.sessionRef,
      startedAt: now,
      localDeadline: new Date(now.getTime() + cappedMinutes * 60_000 + DEADLINE_TOLERANCE_MS),
      state: "active",
      lastSeenAt: now,
      lockMode: policy.config.browserLessonLock,
      lessonLocal: ref.local,
    })
    .onConflictDoNothing({ target: [s.browserFocusSessions.learnerId, s.browserFocusSessions.operationId] })
    .returning();
  if (!row) {
    // Concurrent start with the same operation won — replay the winner.
    const [winner] = await db
      .select()
      .from(s.browserFocusSessions)
      .where(and(eq(s.browserFocusSessions.learnerId, input.learnerId), eq(s.browserFocusSessions.operationId, input.operationId)));
    return { session: toView(winner), replayed: true };
  }

  await appendAudit(db, {
    tenantId: actor.tenantId,
    actorId: actor.id,
    actorRole: actor.role,
    action: "focus_browser_session_start",
    resource: `learner/${input.learnerId}/browser-focus/${row.id}`,
    subjectId: input.learnerId,
    details: { sessionType: input.sessionType, operationId: input.operationId },
  });
  return { session: toView(row), replayed: false };
}

/**
 * Record that the browser tab fired `pagehide` for this session.
 * Never settles the session and never rejects on an already-settled session
 * or a mismatched browserContextId (returns recorded: false, no write).
 */
export async function recordBrowserFocusSessionLeft(
  db: Db,
  actor: Actor,
  args: { learnerId: string; id: string; browserContextId: string; now?: Date },
): Promise<{ session: BrowserFocusSessionView; recorded: boolean } | null> {
  const now = args.now ?? new Date();
  const [row] = await db
    .select()
    .from(s.browserFocusSessions)
    .where(
      and(
        eq(s.browserFocusSessions.tenantId, actor.tenantId),
        eq(s.browserFocusSessions.learnerId, args.learnerId),
        eq(s.browserFocusSessions.id, args.id),
      ),
    );
  if (!row) return null;
  const current = await expireIfOverdue(db, row, now);
  if (current.state !== "active") {
    return { session: toView(current, { leftAt: null }), recorded: false };
  }
  const leftMap = await loadBrowserSessionLeftAtMap(db, actor.tenantId, args.learnerId, [current.id]);
  const existingLeftAt = leftMap.get(current.id) ?? null;
  if (current.browserContextId !== args.browserContextId) {
    return { session: toView(current, { leftAt: existingLeftAt }), recorded: false };
  }
  if (existingLeftAt !== null) {
    // Already recorded as left without an intervening return — keep the
    // original leftAt so duplicate beacons never stretch the grace period.
    return { session: toView(current, { leftAt: existingLeftAt }), recorded: false };
  }
  const leftAt = now.toISOString();
  await appendAudit(db, {
    tenantId: actor.tenantId,
    actorId: actor.id,
    actorRole: actor.role,
    action: LEFT_AUDIT_ACTION,
    resource: browserSessionResource(args.learnerId, current.id),
    subjectId: args.learnerId,
    details: { leftAt, browserContextId: args.browserContextId },
  });
  return { session: toView(current, { leftAt }), recorded: true };
}

/**
 * Heartbeat + lazy expiry. Bumps lastSeenAt on a LIVE session only; the
 * absolute deadline is never extended (a suspended tab wakes into whatever
 * is true, which may be "this expired while you slept"). A successful
 * reconcile from the same browser context clears any prior `leftAt`.
 */
export async function reconcileBrowserFocusSession(
  db: Db,
  actor: Actor,
  args: { learnerId: string; id: string; browserContextId?: string; now?: Date },
): Promise<BrowserFocusSessionView | null> {
  const now = args.now ?? new Date();
  const [row] = await db
    .select()
    .from(s.browserFocusSessions)
    .where(
      and(
        eq(s.browserFocusSessions.tenantId, actor.tenantId),
        eq(s.browserFocusSessions.id, args.id),
        eq(s.browserFocusSessions.learnerId, args.learnerId),
      ),
    );
  if (!row) return null;
  const settled = await expireIfOverdue(db, row, now);
  if (settled.state !== "active") return toView(settled, { leftAt: null });
  if (settled.lessonLocal) {
    const [lesson] = await db
      .select({ status: s.webLessonShellSessions.status })
      .from(s.webLessonShellSessions)
      .where(
        and(
          eq(s.webLessonShellSessions.id, settled.sessionRef),
          eq(s.webLessonShellSessions.tenantId, actor.tenantId),
          eq(s.webLessonShellSessions.learnerId, args.learnerId),
        ),
      );
    if (!lesson || lesson.status === "completed") {
      const outcome = lesson ? "completed" : "released";
      const releaseReason = lesson ? "completed" : "lesson_unavailable";
      const [updated] = await db
        .update(s.browserFocusSessions)
        .set({ state: "settled", outcome, releaseReason, settledAt: now, lastSeenAt: now })
        .where(and(eq(s.browserFocusSessions.id, settled.id), eq(s.browserFocusSessions.state, "active")))
        .returning();
      if (updated) {
        await appendAudit(db, {
          tenantId: actor.tenantId,
          actorId: actor.id,
          actorRole: actor.role,
          action: "focus_browser_session_settle",
          resource: browserSessionResource(args.learnerId, args.id),
          subjectId: args.learnerId,
          details: { outcome, source: "lesson_shell_reconcile", releaseReason },
        });
        return toView(updated, { leftAt: null });
      }
      const [raced] = await db.select().from(s.browserFocusSessions).where(eq(s.browserFocusSessions.id, settled.id));
      return raced ? toView(raced, { leftAt: null }) : null;
    }
  }
  const leftMap = await loadBrowserSessionLeftAtMap(db, actor.tenantId, args.learnerId, [settled.id]);
  let leftAt = leftMap.get(settled.id) ?? null;
  await maybeNotifyGuardiansOfBrowserSessionLeft(db, actor.tenantId, settled, leftAt, now);
  const sameContext = args.browserContextId === undefined || args.browserContextId === settled.browserContextId;
  const [seen] = await db
    .update(s.browserFocusSessions)
    .set({ lastSeenAt: now })
    .where(and(eq(s.browserFocusSessions.id, settled.id), eq(s.browserFocusSessions.state, "active")))
    .returning();
  if (seen && leftAt !== null && sameContext) {
    await appendAudit(db, {
      tenantId: actor.tenantId,
      actorId: actor.id,
      actorRole: actor.role,
      action: RETURNED_AUDIT_ACTION,
      resource: browserSessionResource(args.learnerId, settled.id),
      subjectId: args.learnerId,
      details: { returnedAt: now.toISOString(), browserContextId: settled.browserContextId },
    });
    leftAt = null;
  }
  return toView(seen ?? settled, { leftAt });
}

/** Learner terminal (released only). Idempotent: a settled row replays itself. */
export async function settleBrowserFocusSession(
  db: Db,
  actor: Actor,
  args: { learnerId: string; id: string; outcome: "released" },
): Promise<BrowserFocusSessionView | { error: "STRICT_LOCKED" } | null> {
  const [row] = await db
    .select()
    .from(s.browserFocusSessions)
    .where(
      and(
        eq(s.browserFocusSessions.tenantId, actor.tenantId),
        eq(s.browserFocusSessions.id, args.id),
        eq(s.browserFocusSessions.learnerId, args.learnerId),
      ),
    );
  if (!row) return null;
  const current = await expireIfOverdue(db, row);
  if (current.state !== "active") return toView(current); // first outcome wins
  if (current.lockMode === "strict") {
    await appendAudit(db, {
      tenantId: actor.tenantId,
      actorId: actor.id,
      actorRole: actor.role,
      action: "focus_browser_session_settle",
      resource: `learner/${args.learnerId}/browser-focus/${args.id}`,
      subjectId: args.learnerId,
      outcome: "Blocked",
      details: { reason: "strict_lock", outcome: "released" },
    });
    return { error: "STRICT_LOCKED" };
  }
  const now = new Date();
  const [updated] = await db
    .update(s.browserFocusSessions)
    .set({
      state: "settled",
      outcome: "released",
      releaseReason: "session_end",
      settledAt: now,
      lastSeenAt: now,
    })
    .where(and(eq(s.browserFocusSessions.id, current.id), eq(s.browserFocusSessions.state, "active")))
    .returning();
  if (!updated) {
    const [raced] = await db.select().from(s.browserFocusSessions).where(eq(s.browserFocusSessions.id, current.id));
    return raced ? toView(raced) : null;
  }
  const final = updated;
  await appendAudit(db, {
    tenantId: actor.tenantId,
    actorId: actor.id,
    actorRole: actor.role,
    action: "focus_browser_session_settle",
    resource: `learner/${args.learnerId}/browser-focus/${args.id}`,
    subjectId: args.learnerId,
    details: { outcome: "released" },
  });
  return toView(final);
}

export async function completeBrowserFocusSessionsForLesson(
  db: Db,
  args: { tenantId: string; learnerId: string; sessionRef: string; actor: Actor },
): Promise<number> {
  const rows = await db
    .select()
    .from(s.browserFocusSessions)
    .where(
      and(
        eq(s.browserFocusSessions.tenantId, args.tenantId),
        eq(s.browserFocusSessions.learnerId, args.learnerId),
        eq(s.browserFocusSessions.sessionRef, args.sessionRef),
        eq(s.browserFocusSessions.state, "active"),
      ),
    );
  let count = 0;
  for (const row of rows) {
    const now = new Date();
    const [updated] = await db
      .update(s.browserFocusSessions)
      .set({ state: "settled", outcome: "completed", releaseReason: "completed", settledAt: now, lastSeenAt: now })
      .where(and(eq(s.browserFocusSessions.id, row.id), eq(s.browserFocusSessions.state, "active")))
      .returning();
    if (!updated) continue;
    count += 1;
    await appendAudit(db, {
      tenantId: args.tenantId,
      actorId: args.actor.id,
      actorRole: args.actor.role,
      action: "focus_browser_session_settle",
      resource: `learner/${args.learnerId}/browser-focus/${row.id}`,
      subjectId: args.learnerId,
      details: { outcome: "completed", source: "lesson_shell_complete" },
    });
  }
  return count;
}

export async function requestBrowserFocusRelease(
  db: Db,
  actor: Actor,
  args: { learnerId: string; id: string },
): Promise<{ session: BrowserFocusSessionView; notified: boolean; throttled: boolean } | null> {
  const [row] = await db
    .select()
    .from(s.browserFocusSessions)
    .where(
      and(
        eq(s.browserFocusSessions.tenantId, actor.tenantId),
        eq(s.browserFocusSessions.learnerId, args.learnerId),
        eq(s.browserFocusSessions.id, args.id),
      ),
    );
  if (!row) return null;
  const current = await expireIfOverdue(db, row);
  if (current.state !== "active") return { session: toView(current), notified: false, throttled: false };
  const now = new Date();
  if (
    current.releaseRequestedAt &&
    now.getTime() - new Date(current.releaseRequestedAt).getTime() < RELEASE_REQUEST_COOLDOWN_MS
  ) {
    return { session: toView(current), notified: false, throttled: true };
  }
  const [updated] = await db
    .update(s.browserFocusSessions)
    .set({ releaseRequestedAt: now })
    .where(and(eq(s.browserFocusSessions.id, current.id), eq(s.browserFocusSessions.state, "active")))
    .returning();
  if (!updated) return requestBrowserFocusRelease(db, actor, args);
  await appendAudit(db, {
    tenantId: actor.tenantId,
    actorId: actor.id,
    actorRole: actor.role,
    action: "focus_browser_session_release_request",
    resource: `learner/${args.learnerId}/browser-focus/${args.id}`,
    subjectId: args.learnerId,
    details: { releaseRequestedAt: now.toISOString() },
  });
  const [learner] = await db
    .select({ firstName: s.learners.firstName, guardianIds: s.learners.guardianIds })
    .from(s.learners)
    .where(and(eq(s.learners.id, args.learnerId), eq(s.learners.tenantId, actor.tenantId)));
  const guardianIds = learner?.guardianIds ?? [];
  const notified =
    guardianIds.length > 0 &&
    (await queueNotifications(db, {
      tenantId: actor.tenantId,
      learnerId: args.learnerId,
      kind: "focus_release_requested",
      subject: "Browser lesson unlock requested",
      body: `${learner?.firstName ?? "Your learner"} asked to be unlocked from a browser lesson.`,
      deepLink: `/parent/focus?learner=${encodeURIComponent(args.learnerId)}&browserSession=${encodeURIComponent(args.id)}`,
      recipients: guardianIds.map((personId) => ({ personId, role: "parent" })),
      dedupePrefix: `focus-release-request:${args.id}:${now.toISOString()}`,
    })) > 0;
  return { session: toView(updated), notified, throttled: false };
}

export async function releaseBrowserFocusSessionAsGuardian(
  db: Db,
  actor: Actor,
  args: { learnerId: string; id: string },
): Promise<{ session: BrowserFocusSessionView; replayed: boolean } | { error: "ROLE_NOT_ALLOWED" } | null> {
  const [row] = await db
    .select()
    .from(s.browserFocusSessions)
    .where(
      and(
        eq(s.browserFocusSessions.tenantId, actor.tenantId),
        eq(s.browserFocusSessions.learnerId, args.learnerId),
        eq(s.browserFocusSessions.id, args.id),
      ),
    );
  if (!row) return null;
  const current = await expireIfOverdue(db, row);
  if (current.state !== "active") return { session: toView(current), replayed: true };
  const policy = await getParentFocusPolicy(db, actor.tenantId, args.learnerId);
  const releaseRole = (policy.config.releaseRoles as readonly string[]).includes(actor.role)
    ? (actor.role as FocusReleaseRole)
    : null;
  if (!releaseRole) {
    await appendAudit(db, {
      tenantId: actor.tenantId,
      actorId: actor.id,
      actorRole: actor.role,
      action: "focus_browser_session_release",
      resource: `learner/${args.learnerId}/browser-focus/${args.id}`,
      subjectId: args.learnerId,
      outcome: "Blocked",
      details: { reason: "role_not_allowed" },
    });
    return { error: "ROLE_NOT_ALLOWED" };
  }
  const now = new Date();
  const [updated] = await db
    .update(s.browserFocusSessions)
    .set({
      state: "settled",
      outcome: "released",
      releaseReason: "adult_release",
      releasedBy: actor.id,
      releasedByRole: actor.role,
      settledAt: now,
      lastSeenAt: now,
    })
    .where(and(eq(s.browserFocusSessions.id, current.id), eq(s.browserFocusSessions.state, "active")))
    .returning();
  if (!updated) {
    const [raced] = await db.select().from(s.browserFocusSessions).where(eq(s.browserFocusSessions.id, current.id));
    return raced ? { session: toView(raced), replayed: true } : null;
  }
  await appendAudit(db, {
    tenantId: actor.tenantId,
    actorId: actor.id,
    actorRole: actor.role,
    action: "focus_browser_session_release",
    resource: `learner/${args.learnerId}/browser-focus/${args.id}`,
    subjectId: args.learnerId,
    details: { releaseReason: "adult_release" },
  });
  return { session: toView(updated), replayed: false };
}

export async function listBrowserFocusSessionsForGuardian(
  db: Db,
  tenantId: string,
  learnerId: string,
  opts: { now?: Date } = {},
): Promise<{ active: BrowserFocusSessionView[]; history: BrowserFocusSessionView[] }> {
  const now = opts.now ?? new Date();
  const rows = await db
    .select()
    .from(s.browserFocusSessions)
    .where(and(eq(s.browserFocusSessions.tenantId, tenantId), eq(s.browserFocusSessions.learnerId, learnerId)))
    .orderBy(desc(s.browserFocusSessions.startedAt));
  const activeRows: s.BrowserFocusSessionRow[] = [];
  const history: BrowserFocusSessionView[] = [];
  for (const row of rows) {
    const current = await expireIfOverdue(db, row, now);
    if (current.state === "active") activeRows.push(current);
    else if (history.length < 10) history.push(toView(current, { leftAt: null }));
  }
  const leftMap = await loadBrowserSessionLeftAtMap(
    db,
    tenantId,
    learnerId,
    activeRows.map((r) => r.id),
  );
  for (const activeRow of activeRows) {
    await maybeNotifyGuardiansOfBrowserSessionLeft(db, tenantId, activeRow, leftMap.get(activeRow.id) ?? null, now);
  }
  const active = activeRows.map((r) => toView(r, { leftAt: leftMap.get(r.id) ?? null, now }));
  return { active, history };
}

/**
 * The learner's newest browser session worth showing: the live one (lazily
 * expired first), else the most recently settled one. The GET route derives
 * the browser-facing learnerFocus reading from THIS — never from a linked
 * native device (audit F10).
 */
export async function latestBrowserFocusSession(
  db: Db,
  tenantId: string,
  learnerId: string,
): Promise<BrowserFocusSessionView | null> {
  const active = await db
    .select()
    .from(s.browserFocusSessions)
    .where(
      and(
        eq(s.browserFocusSessions.tenantId, tenantId),
        eq(s.browserFocusSessions.learnerId, learnerId),
        eq(s.browserFocusSessions.state, "active"),
      ),
    )
    .orderBy(desc(s.browserFocusSessions.startedAt));
  for (const row of active) {
    const settled = await expireIfOverdue(db, row);
    if (settled.state === "active") {
      const leftMap = await loadBrowserSessionLeftAtMap(db, tenantId, learnerId, [settled.id]);
      return toView(settled, { leftAt: leftMap.get(settled.id) ?? null });
    }
  }
  const [latestSettled] = await db
    .select()
    .from(s.browserFocusSessions)
    .where(
      and(
        eq(s.browserFocusSessions.tenantId, tenantId),
        eq(s.browserFocusSessions.learnerId, learnerId),
        eq(s.browserFocusSessions.state, "settled"),
      ),
    )
    .orderBy(desc(s.browserFocusSessions.settledAt))
    .limit(1);
  return latestSettled ? toView(latestSettled, { leftAt: null }) : null;
}
