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
 * Tenant suspension is intentionally NOT mirrored to Clerk: the exchange
 * enforces it per-request, and unsuspending must be instant.
 */
import { users, identityLinks, auditEvents, appendAudit } from "@aivo/db";
import { eq, and, sql, isNotNull } from "drizzle-orm";
import { clerkEnabled } from "../lib/clerk/config.js";
import { revokeClerkUserAccess } from "../lib/clerk/client.js";
import { recordClerkRevocation } from "../lib/clerk-observability.js";
import { createLogger } from "@aivo/observability";

const logger = createLogger("identity-svc.clerk-lifecycle");

const MAX_BATCH = 50;

export interface ReconcileResult {
  scanned: number;
  revoked: number;
  failed: number;
}

/** Injectable Clerk revocation surface (tests stub this; prod uses the real client). */
export interface ClerkLifecycleDeps {
  revoke: (clerkUserId: string) => Promise<void>;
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
 * Count of webhook deliveries stuck pending/failed — exported for the
 * housekeeping log line + backlog alerting.
 */
export async function clerkWebhookBacklog(db: any): Promise<number> {
  const [row] = await db.execute(
    sql`SELECT count(*)::int AS n FROM clerk_webhook_events WHERE status IN ('pending','failed')`,
  );
  return Number((row as any)?.n ?? 0);
}
