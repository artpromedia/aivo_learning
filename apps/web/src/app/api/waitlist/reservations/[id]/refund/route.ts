import { NextResponse } from "next/server";
import { authorize, ok, fail, guard } from "@/server/core/http";
import { getSession } from "@/lib/auth/session";
import { getDb } from "@/server/db/client";
import { refundPadReservation, normalizePadEmail } from "@/server/services/marketing/pad-waitlist";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * POST /api/waitlist/reservations/:id/refund — flip a held AIVO Pad deposit to
 * refunded ("fully refundable any time before shipment"). Self-service: the
 * caller must hold `billing:manage` AND the reservation must belong to the
 * session's own email — parents can only refund their own deposits. Platform
 * operators refund through the platform-admin surface (admin-svc), not here.
 * Audited; idempotent (an already-refunded deposit is NOT_REFUNDABLE).
 */
export async function POST(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  return guard(async () => {
    const auth = await authorize("billing:manage");
    if (auth instanceof NextResponse) return auth;
    const session = await getSession();
    const email = session?.email ?? "";
    if (!email) return fail("NO_EMAIL", "Your session has no email identity to match deposits against", 403);
    const { id } = await params;
    const db = await getDb();
    const outcome = await refundPadReservation(
      db,
      id,
      { id: auth.actor.id, role: auth.actor.role },
      normalizePadEmail(email),
    );
    if (outcome === "not_found") return fail("NOT_FOUND", "Deposit not found", 404);
    if (outcome === "not_refundable") return fail("NOT_REFUNDABLE", "This deposit is not refundable", 409);
    if (outcome === "refund_failed") {
      return fail("REFUND_FAILED", "The payment provider could not process this refund — please contact support", 502);
    }
    return ok({ refunded: true });
  });
}
