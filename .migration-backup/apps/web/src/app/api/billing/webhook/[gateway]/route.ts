import { ok, fail, guard } from "@/server/core/http";
import { getDb } from "@/server/db/client";
import { handleWebhook } from "@/server/services/billing/checkout";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * POST /api/billing/webhook/:gateway — gateway → platform payment confirmation. Unauthenticated by
 * design (called by Stripe/Razorpay/M-Pesa), but signature-verified inside handleWebhook and
 * idempotent (a replay is a no-op). Returns 400 on an invalid signature / unknown intent.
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
    const result = await handleWebhook(db, gateway, raw, signature);
    if (!result.ok) return fail("WEBHOOK_REJECTED", "Invalid signature or unknown payment", 400);
    return ok({ status: result.status });
  });
}
