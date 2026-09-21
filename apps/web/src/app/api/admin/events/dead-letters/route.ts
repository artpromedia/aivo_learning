import { NextResponse } from "next/server";
import { authorize, fail, guard, ok } from "@/server/core/http";
import { isAdmin } from "@/server/core/rbac";
import { getDb } from "@/server/db/client";
import { appendAudit } from "@/server/core/audit";
import { countPendingDeadLetters, listDeadLetters, listRegisteredConsumerIds } from "@/server/events/durable";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * GET /api/admin/events/dead-letters — the operator's view of this tenant's
 * dead-lettered consumer work (C10). Tenant-scoped by the caller's session;
 * admins only. Query: ?consumerId=…&status=pending|resolved&limit=N.
 * Payloads are returned (the operator needs them to judge a replay); the
 * complete envelope is what the replay endpoint uses, so the subject id and
 * the original occurrence are visible here too. Audited as a read.
 */
export async function GET(req: Request) {
  return guard(async () => {
    const auth = await authorize("audit:read");
    if (auth instanceof NextResponse) return auth;
    if (!isAdmin(auth.actor.role)) {
      return fail("FORBIDDEN", "District/school administrators only", 403);
    }
    const url = new URL(req.url);
    const consumerId = url.searchParams.get("consumerId")?.trim() || undefined;
    const statusRaw = url.searchParams.get("status")?.trim();
    const status = statusRaw === "resolved" ? "resolved" : statusRaw === "pending" || !statusRaw ? "pending" : null;
    if (status === null) return fail("BAD_REQUEST", "status must be pending or resolved", 400);
    const limitRaw = Number(url.searchParams.get("limit") ?? "100");
    const limit = Number.isFinite(limitRaw) && limitRaw > 0 ? Math.min(500, Math.floor(limitRaw)) : 100;

    const db = await getDb();
    const tenantId = auth.actor.tenantId;
    const rows = await listDeadLetters(db, { tenantId, consumerId, status, limit });
    const pending = await countPendingDeadLetters(db, tenantId);

    await appendAudit(db, {
      tenantId,
      actorId: auth.actor.id,
      actorRole: auth.actor.role,
      action: "view_event_dead_letters",
      resource: "admin/events/dead-letters",
      details: { consumerId: consumerId ?? null, status, returned: rows.length, pending },
    });
    return ok({
      pending,
      registeredConsumers: listRegisteredConsumerIds(),
      items: rows.map((r) => ({
        id: r.id,
        consumerId: r.consumerId,
        eventId: r.eventId,
        eventType: r.eventType,
        subjectId: r.subjectId,
        source: r.source,
        occurredAt: r.occurredAt ? r.occurredAt.toISOString() : null,
        envelopeComplete: Boolean((r.envelope as { id?: unknown } | null)?.id),
        status: r.status,
        resolution: r.resolution,
        attempts: r.attempts,
        error: r.error,
        createdAt: r.createdAt.toISOString(),
        lastAttemptAt: r.lastAttemptAt.toISOString(),
        resolvedAt: r.resolvedAt ? r.resolvedAt.toISOString() : null,
      })),
    });
  });
}
