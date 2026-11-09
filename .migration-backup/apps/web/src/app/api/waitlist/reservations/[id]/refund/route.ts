import { NextResponse } from "next/server";
import { authorize, ok, fail, guard } from "@/server/core/http";
import { getSession } from "@/lib/auth/session";
import { getDb } from "@/server/db/client";
import { normalizePadEmail } from "@/server/services/marketing/pad-waitlist";
import { requestPadDepositRefund } from "@/server/services/marketing/pad-deposit-refunds";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * POST /api/waitlist/reservations/:id/refund — request the refund of the
 * caller's own held AIVO Pad deposit ("fully refundable any time before
 * shipment"). The caller must hold `billing:manage` AND the reservation must
 * belong to the session's own email; anything else is the same 404.
 *
 * One refund operation per reservation (services/marketing/pad-deposit-
 * refunds.ts), shared with platform operators, so a parent and an operator
 * acting at once pay the deposit back once. Responses:
 *   200 { refunded: true,  receipt }  provider confirmed the refund
 *   202 { refunded: false, receipt }  requested; provider truth pending or
 *                                     being reconciled (state says which)
 *   502 REFUND_FAILED                 provider definitively refused; deposit still held
 *   409 NOT_REFUNDABLE / PAYMENT_REFERENCE_MISSING
 *   404 NOT_FOUND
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
    const { outcome, receipt } = await requestPadDepositRefund(db, {
      reservationId: id,
      actor: { id: auth.actor.id, role: auth.actor.role },
      via: "parent",
      ownerEmailNorm: normalizePadEmail(email),
    });
    const noStore = (res: NextResponse) => {
      res.headers.set("Cache-Control", "no-store");
      return res;
    };
    switch (outcome) {
      case "not_found":
        return fail("NOT_FOUND", "Deposit not found", 404);
      case "not_refundable":
        return fail("NOT_REFUNDABLE", "This deposit is not refundable", 409);
      case "payment_reference_missing":
        return fail(
          "PAYMENT_REFERENCE_MISSING",
          "This deposit has no payment record we can refund against — please contact support",
          409,
        );
      case "refund_failed":
        return fail("REFUND_FAILED", "The payment provider could not process this refund — please contact support", 502);
      case "refunded":
        return noStore(ok({ refunded: true, receipt }));
      case "refund_pending":
      case "refund_reconciling":
        // Same success envelope as ok(), with 202: accepted, not yet confirmed.
        return noStore(NextResponse.json({ status: "success", data: { refunded: false, receipt } }, { status: 202 }));
    }
  });
}
