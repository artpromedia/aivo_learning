/**
 * AIVO Pad deposit checkout (design_handoff_aivo_pad). Public — step 2 of the
 * reserve flow: charges a refundable deposit (≥ minDeposit) for a sign-up
 * created moments earlier by POST /api/waitlist, through the country-aware
 * gateway adapters (Stripe / Razorpay / M-Pesa; deterministic sandbox in dev).
 * Returns the deposit receipt (reservation code, amount, gateway, status).
 *
 * The signup is referenced by the opaque waitlistId returned from step 1 —
 * never by email — so this endpoint cannot be used to attach deposits to
 * arbitrary addresses. Per-IP rate limited.
 */
import { NextResponse } from "next/server";
import { z } from "zod";
import { checkRateLimitPolicy } from "@/server/core/ratelimit";
import { parseJson } from "@/server/core/validate";
import { getDb } from "@/server/db/client";
import {
  createPadDepositCheckout,
  getPadSignup,
  updatePadSignupColor,
} from "@/server/services/marketing/pad-waitlist";
import { AIVO_PAD_CONFIG, isPadVariantId } from "@/lib/aivo-pad";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function jsonError(code: string, message: string, status: number) {
  return NextResponse.json(
    { status: "error", error: { code, message, ref: `AIVO-MKT-${status}` } },
    { status },
  );
}

function clientIp(req: Request): string {
  // Rightmost x-forwarded-for entry — appended by the trusted edge, not
  // client-forgeable like the leftmost (see /api/waitlist).
  const fwd = req.headers.get("x-forwarded-for");
  if (fwd) {
    const parts = fwd.split(",").map((p) => p.trim()).filter(Boolean);
    if (parts.length > 0) return parts[parts.length - 1];
  }
  return req.headers.get("x-real-ip") || "unknown";
}

const Body = z.object({
  waitlistId: z.string().trim().min(1).max(64),
  /** Deposit amount in whole USD (the UI offers 75/100/150 + custom). */
  amount: z.number().int().min(1).max(10_000),
  /** Optional last-minute color change from the payment step. */
  preferredColor: z.string().trim().max(40).default(""),
});

export async function POST(req: Request) {
  if (!AIVO_PAD_CONFIG.depositEnabled) {
    return jsonError("DEPOSITS_CLOSED", "AIVO Pad deposits are not available right now", 503);
  }

  const parsed = await parseJson(req, Body);
  if (parsed instanceof NextResponse) return parsed;
  const body = parsed.data;

  if (body.amount < AIVO_PAD_CONFIG.minDeposit) {
    return jsonError("AMOUNT_TOO_LOW", `Deposits start at $${AIVO_PAD_CONFIG.minDeposit}`, 400);
  }

  const ip = clientIp(req);
  const rl = await checkRateLimitPolicy([
    { scope: "ip", id: ip, bucket: "mkt:pad-deposit", limit: 5, windowMs: 60_000 },
  ]);
  if (!rl.ok) {
    const res = jsonError("RATE_LIMITED", "Too many requests — please try again shortly", 429);
    res.headers.set("retry-after", String(rl.retryAfterSeconds));
    return res;
  }

  const db = await getDb();
  const signup = await getPadSignup(db, body.waitlistId);
  if (!signup) return jsonError("NOT_FOUND", "Waitlist sign-up not found", 404);

  if (body.preferredColor && isPadVariantId(body.preferredColor) && body.preferredColor !== signup.preferredColor) {
    await updatePadSignupColor(db, signup.id, body.preferredColor);
    signup.preferredColor = body.preferredColor;
  }

  const receipt = await createPadDepositCheckout(db, signup, body.amount * 100);
  if (receipt.status === "failed") {
    return jsonError("server", "The payment could not be completed. No charge was made.", 502);
  }
  return NextResponse.json({ status: "success", data: receipt });
}
