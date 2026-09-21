import { getActor, ok, fail, guard } from "@/server/core/http";
import { checkRateLimitPolicy, DEFAULT_LIMIT, DEFAULT_TENANT_LIMIT, DEFAULT_WINDOW_MS } from "@/server/core/ratelimit";
import { getDb } from "@/server/db/client";
import { acknowledgeSafetyNotificationsForRecipient } from "@/server/services/safety/delivery";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const BUCKET = "safety:notice:ack";

/**
 * POST /api/safety/notice/:reviewId/ack — the recipient notice page's
 * "I have seen this and I am checking in".
 *
 * Any signed-in session may call it (guardians are parents, counselors are
 * staff — no role gate); the authorization is the data: only rows whose
 * recipient_id is the caller, in the caller's tenant, for this review are
 * acknowledged. Anyone else — a non-recipient in the same tenant, a caller
 * from another tenant, a made-up id — gets the same 404 and no hint whether
 * the review exists. Idempotent: a repeat answers the same acknowledgedAt.
 */
export async function POST(_req: Request, { params }: { params: Promise<{ reviewId: string }> }) {
  return guard(async () => {
    const actor = await getActor();
    if (!actor) return fail("UNAUTHENTICATED", "Sign in required", 401);
    const rl = await checkRateLimitPolicy([
      { scope: "user", id: actor.id, bucket: BUCKET, limit: DEFAULT_LIMIT, windowMs: DEFAULT_WINDOW_MS },
      { scope: "tenant", id: actor.tenantId, bucket: BUCKET, limit: DEFAULT_TENANT_LIMIT, windowMs: DEFAULT_WINDOW_MS },
    ]);
    if (!rl.ok) {
      const res = fail("RATE_LIMITED", "Too many requests — slow down", 429);
      res.headers.set("retry-after", String(rl.retryAfterSeconds));
      return res;
    }
    const { reviewId } = await params;
    const db = await getDb();
    const rows = await acknowledgeSafetyNotificationsForRecipient(db, {
      tenantId: actor.tenantId,
      reviewId,
      recipientId: actor.id,
    });
    if (rows.length === 0) return fail("NOT_FOUND", "Nothing here for your account", 404);
    // safety_notifications.acknowledged_at — the latest across the caller's rows.
    const acknowledgedAt = rows
      .map((r) => r.acknowledgedAt)
      .filter((d): d is Date => d instanceof Date)
      .sort((a, b) => b.getTime() - a.getTime())[0];
    return ok({ reviewId, acknowledged: true, acknowledgedAt: acknowledgedAt ? acknowledgedAt.toISOString() : null });
  });
}
