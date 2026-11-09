import { ok, fail, guard } from "@/server/core/http";
import { getDb } from "@/server/db/client";
import { handlePadDepositWebhook } from "@/server/services/marketing/pad-waitlist";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * POST /api/waitlist/deposit/webhook/:gateway — PSP confirmation for AIVO Pad
 * deposits. Mirrors /api/billing/webhook/:gateway but reconciles pad
 * reservations instead of tenant payment intents: a verified `succeeded`
 * event flips the matching reservation created → held; `failed` → canceled.
 * Unauthenticated by design (called by Stripe/Razorpay/M-Pesa) but
 * signature-verified inside the handler and idempotent — a replay or an
 * unverifiable payload changes nothing.
 */
export async function POST(req: Request, { params }: { params: Promise<{ gateway: string }> }) {
  return guard(async () => {
    const { gateway } = await params;
    const raw = await req.text();
    const signature =
      req.headers.get("x-webhook-signature") ??
      req.headers.get("x-razorpay-signature") ??
      req.headers.get("stripe-signature") ??
      "";
    const db = await getDb();
    const result = await handlePadDepositWebhook(db, gateway, raw, signature);
    if (!result.ok) return fail("WEBHOOK_REJECTED", "Invalid signature or unknown deposit", 400);
    return ok({ received: true });
  });
}
