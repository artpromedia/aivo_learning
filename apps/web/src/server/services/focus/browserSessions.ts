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
import { and, desc, eq } from "drizzle-orm";
import { isProtectedSessionType, type ProtectedSessionType } from "@aivo/focus-contract";
import { isFocusGloballyKilled } from "@aivo/feature-flags";
import type { Db } from "../../db/client";
import * as s from "../../db/schema";
import type { Actor } from "../../core/rbac";
import { appendAudit } from "../../core/audit";
import { resolveLearnerFocusEntitlement } from "./entitlement";
import { getParentFocusPolicy } from "./policy";
import { focusStartRolloutDisabled } from "./sessions";

/** Same grace past maxSessionMinutes as the device engine (sessions.ts). */
const DEADLINE_TOLERANCE_MS = 5 * 60_000;

export type BrowserFocusOutcome = "completed" | "released" | "expired";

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
  startedAt: string;
  localDeadline: string;
  lastSeenAt: string;
  settledAt: string | null;
}

function toView(row: s.BrowserFocusSessionRow): BrowserFocusSessionView {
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
    startedAt: new Date(row.startedAt).toISOString(),
    localDeadline: new Date(row.localDeadline).toISOString(),
    lastSeenAt: new Date(row.lastSeenAt).toISOString(),
    settledAt: row.settledAt ? new Date(row.settledAt).toISOString() : null,
  };
}

/** Lazy expiry: past the absolute deadline the session settles on ANY read. */
async function expireIfOverdue(db: Db, row: s.BrowserFocusSessionRow): Promise<s.BrowserFocusSessionRow> {
  if (row.state !== "active") return row;
  if (new Date(row.localDeadline).getTime() > Date.now()) return row;
  const now = new Date();
  const [updated] = await db
    .update(s.browserFocusSessions)
    .set({ state: "settled", outcome: "expired", releaseReason: "max_duration", settledAt: now })
    .where(and(eq(s.browserFocusSessions.id, row.id), eq(s.browserFocusSessions.state, "active")))
    .returning();
  return updated ?? row;
}

/**
 * Session-ref validation, same posture as the device start path: a ref this
 * store does not hold stays opaque (tutor-runtime/homework ids served
 * elsewhere); a LOCAL lesson-shell ref must belong to this tenant + learner.
 */
async function sessionRefValid(db: Db, tenantId: string, learnerId: string, sessionRef: string): Promise<boolean> {
  const [row] = await db
    .select({ tenantId: s.webLessonShellSessions.tenantId, learnerId: s.webLessonShellSessions.learnerId })
    .from(s.webLessonShellSessions)
    .where(eq(s.webLessonShellSessions.id, sessionRef));
  if (!row) return true;
  return row.tenantId === tenantId && row.learnerId === learnerId;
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
    const settled = await expireIfOverdue(db, existing);
    return { session: toView(settled), replayed: true };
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

  if (!(await sessionRefValid(db, actor.tenantId, input.learnerId, input.sessionRef))) {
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
      .set({ state: "settled", outcome: "released", releaseReason: "session_end", settledAt: now })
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
 * Heartbeat + lazy expiry. Bumps lastSeenAt on a LIVE session only; the
 * absolute deadline is never extended (a suspended tab wakes into whatever
 * is true, which may be "this expired while you slept").
 */
export async function reconcileBrowserFocusSession(
  db: Db,
  actor: Actor,
  args: { learnerId: string; id: string },
): Promise<BrowserFocusSessionView | null> {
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
  const settled = await expireIfOverdue(db, row);
  if (settled.state !== "active") return toView(settled);
  const [seen] = await db
    .update(s.browserFocusSessions)
    .set({ lastSeenAt: new Date() })
    .where(and(eq(s.browserFocusSessions.id, settled.id), eq(s.browserFocusSessions.state, "active")))
    .returning();
  return toView(seen ?? settled);
}

/** Terminal (completed | released). Idempotent: a settled row replays itself. */
export async function settleBrowserFocusSession(
  db: Db,
  actor: Actor,
  args: { learnerId: string; id: string; outcome: "completed" | "released" },
): Promise<BrowserFocusSessionView | null> {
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
  const now = new Date();
  const [updated] = await db
    .update(s.browserFocusSessions)
    .set({
      state: "settled",
      outcome: args.outcome,
      releaseReason: args.outcome === "completed" ? "completed" : "session_end",
      settledAt: now,
      lastSeenAt: now,
    })
    .where(and(eq(s.browserFocusSessions.id, current.id), eq(s.browserFocusSessions.state, "active")))
    .returning();
  const final = updated ?? (await expireIfOverdue(db, current));
  await appendAudit(db, {
    tenantId: actor.tenantId,
    actorId: actor.id,
    actorRole: actor.role,
    action: "focus_browser_session_settle",
    resource: `learner/${args.learnerId}/browser-focus/${args.id}`,
    subjectId: args.learnerId,
    details: { outcome: args.outcome },
  });
  return toView(final);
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
    if (settled.state === "active") return toView(settled);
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
  return latestSettled ? toView(latestSettled) : null;
}
