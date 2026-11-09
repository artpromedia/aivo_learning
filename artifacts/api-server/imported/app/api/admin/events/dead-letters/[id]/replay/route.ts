import { NextResponse } from "next/server";
import { authorize, fail, guard, ok } from "@/server/core/http";
import { isAdmin } from "@/server/core/rbac";
import { getDb } from "@/server/db/client";
import { appendAudit } from "@/server/core/audit";
import { replayDeadLetter } from "@/server/events/durable";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * POST /api/admin/events/dead-letters/[id]/replay — the operator replay caller
 * (C10). Body: { consumerId } — the ONE intended consumer, required. The dead
 * letter is looked up within the caller's tenant only, and it must belong to
 * that consumer: an id alone never authorizes a replay. The result is the
 * explicit replay outcome — 200 only when the consumer's effect committed
 * (or had provably already committed); a failed handler answers 409 with the
 * reason and leaves the row pending with no offset recorded. Audited either way.
 */
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  return guard(async () => {
    const auth = await authorize("integrations:manage");
    if (auth instanceof NextResponse) return auth;
    if (!isAdmin(auth.actor.role)) {
      return fail("FORBIDDEN", "District/school administrators only", 403);
    }
    const { id } = await params;
    if (!id) return fail("BAD_REQUEST", "dead-letter id required", 400);
    let body: { consumerId?: unknown } = {};
    try {
      body = (await req.json()) as { consumerId?: unknown };
    } catch {
      body = {};
    }
    const consumerId = typeof body.consumerId === "string" ? body.consumerId.trim() : "";
    if (!consumerId) {
      return fail("BAD_REQUEST", "consumerId is required: a replay targets one intended consumer", 400);
    }

    const db = await getDb();
    const tenantId = auth.actor.tenantId;
    const result = await replayDeadLetter(db, { tenantId, deadLetterId: id, consumerId });

    await appendAudit(db, {
      tenantId,
      actorId: auth.actor.id,
      actorRole: auth.actor.role,
      action: result.ok ? "replay_event_dead_letter" : "replay_event_dead_letter_failed",
      resource: `admin/events/dead-letters/${id}`,
      subjectId: result.ok ? result.subjectId : (result.subjectId ?? undefined),
      outcome: result.ok ? "OK" : "Blocked",
      details: result.ok
        ? { consumerId, eventId: result.eventId, eventType: result.eventType, outcome: result.outcome }
        : { consumerId, reason: result.reason, eventId: result.eventId ?? null, error: result.error ?? null },
    });

    if (result.ok) return ok(result);
    if (result.reason === "not_found") return fail("NOT_FOUND", "dead letter not found in this tenant", 404);
    if (result.reason === "consumer_mismatch") {
      return fail("CONSUMER_MISMATCH", "dead letter belongs to a different consumer", 409);
    }
    return NextResponse.json(
      { status: "error", error: { code: "REPLAY_FAILED", message: `replay ${result.reason}`, ref: `AIVO-409-REPLAY_FAILED` }, data: result },
      { status: 409 },
    );
  });
}
