/**
 * AIVO → Clerk lifecycle enforcement (ADR 0022, Phase 5).
 *
 * When an AIVO account is deactivated, the external Clerk account must stop
 * authenticating too: revoke its sessions and lock the account. The retry
 * mechanism is DURABLE BY STATE, not by queue — reconcileClerkDeactivations
 * walks users.deactivated_at ⨝ identity_links(provider='clerk',
 * status='active') on every housekeeping tick, so a Clerk API outage merely
 * delays convergence. Exchange denial (account_deactivated / tenant_suspended)
 * is the primary guarantee either way: even with the Clerk account alive, no
 * AIVO token is minted.
 *
 * Reactivation is the inverse and is durable by state too. Restoring a
 * suspended link also unlocks the Clerk account that the deactivation pass
 * locked. A locked Clerk account is refused at sign-in (403) before the
 * exchange is ever reached, so a restored link alone does not let the person
 * back in. The restore marks the link `clerkUnlockPending`, tries the unlock
 * at once, and reconcileClerkUnlocks retries on every housekeeping tick until
 * Clerk accepts it.
 *
 * Tenant suspension is intentionally NOT mirrored to Clerk: the exchange
 * enforces it per-request, and unsuspending must be instant.
 */
import { users, identityLinks, auditEvents, appendAudit } from "@aivo/db";
import { eq, and, sql, isNotNull, isNull } from "drizzle-orm";
import { clerkEnabled } from "../lib/clerk/config.js";
import { revokeClerkUserAccess, unlockClerkUser } from "../lib/clerk/client.js";
import { recordClerkRevocation, recordClerkUnlock } from "../lib/clerk-observability.js";
import { createLogger } from "@aivo/observability";

const logger = createLogger("identity-svc.clerk-lifecycle");

const MAX_BATCH = 50;

/** How long one Clerk unlock may take before it is left for the next tick. */
const UNLOCK_TIMEOUT_MS = 10_000;

export interface ReconcileResult {
  scanned: number;
  revoked: number;
  failed: number;
}

/** Injectable Clerk revocation surface (tests stub this; prod uses the real client). */
export interface ClerkLifecycleDeps {
  revoke: (clerkUserId: string) => Promise<void>;
}

/** Injectable Clerk unlock surface (tests stub this; prod uses the real client). */
export interface ClerkRestoreDeps {
  unlock: (clerkUserId: string) => Promise<void>;
}

export interface UnlockReconcileResult {
  scanned: number;
  unlocked: number;
  failed: number;
}

/**
 * One reconciliation pass: find deactivated AIVO users whose Clerk link is
 * still active, revoke + lock them in Clerk, then mark the link "suspended"
 * (metadata records when). Safe to run concurrently — the link-status update
 * is the idempotency latch.
 */
export async function reconcileClerkDeactivations(
  db: any,
  deps: ClerkLifecycleDeps = { revoke: revokeClerkUserAccess },
): Promise<ReconcileResult> {
  if (!clerkEnabled()) return { scanned: 0, revoked: 0, failed: 0 };
  const rows = await db
    .select({
      linkId: identityLinks.id,
      userId: identityLinks.userId,
      tenantId: identityLinks.tenantId,
      clerkUserId: identityLinks.externalId,
      metadata: identityLinks.metadata,
    })
    .from(identityLinks)
    .innerJoin(users, eq(users.id, identityLinks.userId))
    .where(
      and(
        eq(identityLinks.provider, "clerk"),
        eq(identityLinks.status, "active"),
        isNotNull(users.deactivatedAt),
      ),
    )
    .limit(MAX_BATCH);

  let revoked = 0;
  let failed = 0;
  for (const row of rows) {
    try {
      await deps.revoke(row.clerkUserId);
      await db
        .update(identityLinks)
        .set({
          status: "suspended",
          metadata: { ...((row.metadata as object) ?? {}), revokedAt: new Date().toISOString() },
          updatedAt: new Date(),
        })
        .where(and(eq(identityLinks.id, row.linkId), eq(identityLinks.status, "active")));
      await appendAudit(db, "audit_events", auditEvents, {
        tenantId: row.tenantId,
        userId: row.userId,
        eventType: "CLERK_ACCESS_REVOKED",
        resourceType: "identity_link",
        resourceId: row.linkId,
        details: { trigger: "aivo_deactivation" },
        ipAddress: null,
        userAgent: null,
      });
      recordClerkRevocation("ok");
      revoked += 1;
    } catch (e) {
      // Left "active" on purpose: the next housekeeping tick retries. The
      // exchange already refuses deactivated users, so nothing is open.
      recordClerkRevocation("retry");
      failed += 1;
      logger.warn("clerk revocation deferred", {
        userId: row.userId,
        reason: e instanceof Error ? e.name : "unknown",
      });
    }
  }
  if (rows.length > 0) {
    logger.info("clerk deactivation reconcile", {
      scanned: rows.length,
      revoked,
      failed,
    });
  }
  return { scanned: rows.length, revoked, failed };
}

/**
 * The exact inverse of the suspension latch above. When an AIVO account is
 * REACTIVATED (users.deactivated_at cleared), any Clerk identity link that a
 * prior reconcile pass parked at status="suspended" MUST be flipped back to
 * "active" — otherwise gate 1 of resolveClerkIdentity (link.status !==
 * "active" ⇒ 403 account_deactivated) keeps refusing the now-active account
 * forever. Reactivation that clears deactivated_at WITHOUT restoring the link
 * is therefore only half a reactivation, and its residue survives across runs:
 * this is the leak that poisoned the deterministic WS-6 J13 fixture (a suspend
 * from one run's housekeeping tick was never undone, so every later run's
 * phase-A sign-in resolved a suspended link and failed 403 before it could
 * even deactivate).
 *
 * Only "suspended" links — the exact status reconcileClerkDeactivations writes
 * — are restored; links parked non-active for any other reason are left alone.
 *
 * The Clerk account does NOT unlock by itself on the next sign-in: Clerk
 * refuses a locked user's sign-in with 403 until the lock is lifted or its
 * configured duration runs out. (Deploy — Staging run 44560008297: the J13
 * fixture was reactivated, its link restored, and every sign-in was still
 * refused for the rest of the run.) So each restored link is marked
 * `clerkUnlockPending` and the unlock is attempted here. A failed unlock never
 * fails the reactivation: the flag stays and reconcileClerkUnlocks retries.
 *
 * Idempotent: returns 0 when there is nothing to restore, so it is safe to
 * call on every reactivation regardless of whether the account ever held a
 * Clerk link.
 */
export async function restoreClerkLinksForReactivatedUser(
  db: any,
  userId: string,
  deps: ClerkRestoreDeps = { unlock: unlockClerkUser },
): Promise<number> {
  const rows = await db
    .select({
      linkId: identityLinks.id,
      tenantId: identityLinks.tenantId,
      clerkUserId: identityLinks.externalId,
      metadata: identityLinks.metadata,
    })
    .from(identityLinks)
    .where(
      and(
        eq(identityLinks.userId, userId),
        eq(identityLinks.provider, "clerk"),
        eq(identityLinks.status, "suspended"),
      ),
    );

  let restored = 0;
  for (const row of rows) {
    // Drop the suspension marker rather than leaving a stale revokedAt behind.
    const { revokedAt: _revokedAt, ...restMeta } =
      ((row.metadata as Record<string, unknown>) ?? {}) as Record<string, unknown>;
    await db
      .update(identityLinks)
      .set({
        status: "active",
        metadata: { ...restMeta, restoredAt: new Date().toISOString(), clerkUnlockPending: true },
        updatedAt: new Date(),
      })
      // Latch on the same status we selected — a concurrent writer that already
      // moved the row makes this a no-op instead of clobbering its decision.
      .where(and(eq(identityLinks.id, row.linkId), eq(identityLinks.status, "suspended")));
    await appendAudit(db, "audit_events", auditEvents, {
      tenantId: row.tenantId,
      userId,
      eventType: "CLERK_ACCESS_RESTORED",
      resourceType: "identity_link",
      resourceId: row.linkId,
      details: { trigger: "aivo_reactivation" },
      ipAddress: null,
      userAgent: null,
    });
    await settleClerkUnlock(db, { linkId: row.linkId, userId, clerkUserId: row.clerkUserId }, deps);
    restored += 1;
  }
  return restored;
}

/**
 * Lift the Clerk lock for one restored link and clear its pending flag.
 * Returns whether the unlock landed. Never throws: a Clerk failure leaves the
 * flag in place for the next tick.
 */
async function settleClerkUnlock(
  db: any,
  link: { linkId: string; userId: string; clerkUserId: string },
  deps: ClerkRestoreDeps,
): Promise<boolean> {
  // With Clerk off there is no account to unlock; the flag waits for the day
  // Clerk is back on (reconcileClerkUnlocks is gated the same way).
  if (!clerkEnabled()) return false;
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    // Bounded: a restore runs inside the request that reactivates the account,
    // and a Clerk call that never answers must not hold that request open.
    await Promise.race([
      deps.unlock(link.clerkUserId),
      new Promise<never>((_resolve, reject) => {
        timer = setTimeout(() => reject(new Error("clerk unlock timed out")), UNLOCK_TIMEOUT_MS);
      }),
    ]);
  } catch (e) {
    recordClerkUnlock("retry");
    logger.warn("clerk unlock deferred", {
      userId: link.userId,
      reason: e instanceof Error ? e.name : "unknown",
    });
    return false;
  } finally {
    if (timer) clearTimeout(timer);
  }
  const [current] = await db
    .select({ metadata: identityLinks.metadata })
    .from(identityLinks)
    .where(eq(identityLinks.id, link.linkId))
    .limit(1);
  const { clerkUnlockPending: _pending, ...restMeta } =
    ((current?.metadata as Record<string, unknown>) ?? {}) as Record<string, unknown>;
  await db
    .update(identityLinks)
    .set({
      metadata: { ...restMeta, clerkUnlockedAt: new Date().toISOString() },
      updatedAt: new Date(),
    })
    .where(eq(identityLinks.id, link.linkId));
  recordClerkUnlock("ok");
  return true;
}

/**
 * Ask again for the unlock of every ACTIVE Clerk link of a user who is not
 * deactivated: mark each `clerkUnlockPending` and try it now. For a caller
 * that knows AIVO's own deactivation pass locked the Clerk account and the
 * link has since been restored without the unlock landing (a reactivation by
 * a build that did not unlock yet, or one interrupted before it could). It is
 * not a general override of Clerk's own lockout, and no product route calls
 * it; the fixture reset does. Returns how many unlocks landed.
 */
export async function retryClerkUnlockForUser(
  db: any,
  userId: string,
  deps: ClerkRestoreDeps = { unlock: unlockClerkUser },
): Promise<number> {
  // With Clerk off there is nothing to unlock, and nothing to leave pending.
  if (!clerkEnabled()) return 0;
  const rows = await db
    .select({
      linkId: identityLinks.id,
      clerkUserId: identityLinks.externalId,
      metadata: identityLinks.metadata,
    })
    .from(identityLinks)
    .innerJoin(users, eq(users.id, identityLinks.userId))
    .where(
      and(
        eq(identityLinks.userId, userId),
        eq(identityLinks.provider, "clerk"),
        eq(identityLinks.status, "active"),
        isNull(users.deactivatedAt),
      ),
    );
  let unlocked = 0;
  for (const row of rows) {
    await db
      .update(identityLinks)
      .set({
        metadata: { ...((row.metadata as object) ?? {}), clerkUnlockPending: true },
        updatedAt: new Date(),
      })
      .where(and(eq(identityLinks.id, row.linkId), eq(identityLinks.status, "active")));
    if (await settleClerkUnlock(db, { linkId: row.linkId, userId, clerkUserId: row.clerkUserId }, deps)) {
      unlocked += 1;
    }
  }
  return unlocked;
}

/**
 * One retry pass for unlocks a restore could not land: ACTIVE links still
 * marked `clerkUnlockPending` whose user is not deactivated. A user who was
 * deactivated again in the meantime is skipped here; reconcileClerkDeactivations
 * owns that account until it is reactivated. Changes no link's status.
 */
export async function reconcileClerkUnlocks(
  db: any,
  deps: ClerkRestoreDeps = { unlock: unlockClerkUser },
): Promise<UnlockReconcileResult> {
  if (!clerkEnabled()) return { scanned: 0, unlocked: 0, failed: 0 };
  const rows = await db
    .select({
      linkId: identityLinks.id,
      userId: identityLinks.userId,
      clerkUserId: identityLinks.externalId,
    })
    .from(identityLinks)
    .innerJoin(users, eq(users.id, identityLinks.userId))
    .where(
      and(
        eq(identityLinks.provider, "clerk"),
        eq(identityLinks.status, "active"),
        isNull(users.deactivatedAt),
        sql`${identityLinks.metadata} ->> 'clerkUnlockPending' = 'true'`,
      ),
    )
    .limit(MAX_BATCH);

  let unlocked = 0;
  let failed = 0;
  for (const row of rows) {
    if (await settleClerkUnlock(db, row, deps)) unlocked += 1;
    else failed += 1;
  }
  if (rows.length > 0) {
    logger.info("clerk unlock reconcile", { scanned: rows.length, unlocked, failed });
  }
  return { scanned: rows.length, unlocked, failed };
}

/**
 * Count of webhook deliveries stuck pending/failed — exported for the
 * housekeeping log line + backlog alerting.
 */
export async function clerkWebhookBacklog(db: any): Promise<number> {
  const [row] = await db.execute(
    sql`SELECT count(*)::int AS n FROM clerk_webhook_events WHERE status IN ('pending','failed')`,
  );
  return Number((row as any)?.n ?? 0);
}
