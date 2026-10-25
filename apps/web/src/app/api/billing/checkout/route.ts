import { NextResponse } from "next/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Retired legacy country-gateway checkout (B15, G-048).
 *
 * It charged a flat $19 / ₹999 / KSh1500 regardless of plan and routed India
 * and Kenya to Razorpay / M-Pesa adapters that fabricated payment references,
 * and nothing it sold was ever revoked on a refund. No caller remains in
 * apps/ (web and mobile both start checkout at /api/billing/checkout/session),
 * so both methods answer 410 Gone with the replacement route.
 */
const GONE = { code: "billing.checkout_moved", use: "/api/billing/checkout/session" } as const;

export async function GET() {
  return NextResponse.json(GONE, { status: 410 });
}

export async function POST() {
  return NextResponse.json(GONE, { status: 410 });
}
