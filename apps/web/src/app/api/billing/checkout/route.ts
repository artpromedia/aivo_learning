import { z } from "zod";
import { authorize, ok, guard, fail } from "@/server/core/http";
import { parseJson } from "@/server/core/validate";
import { getDb } from "@/server/db/client";
import { getCheckout, createCheckout } from "@/server/services/devices/service";
import { CheckoutUnavailableError } from "@/server/services/billing/checkout";
import { authorizeEnrollment, certificationRequestContext, UnsupportedEnrollmentError } from "@aivo/billing-entitlements/qualification";
import { NextResponse } from "next/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** GET /api/billing/checkout?country=us|in|ke&plan=pro|premium — the country-appropriate gateway +
 *  the canonical offer price, or `available: false` when that rail/plan cannot take a payment. */
export async function GET(req: Request) {
  return guard(async () => {
    const auth = await authorize("billing:manage");
    if (auth instanceof NextResponse) return auth;
    const params = new URL(req.url).searchParams;
    const country = params.get("country") ?? "us";
    return ok(getCheckout(country, params.get("plan") ?? "pro"));
  });
}

const Body = z.object({ country: z.string().min(2).max(4), plan: z.string().min(1).max(40).default("family") });

/** POST /api/billing/checkout — initiate checkout via the selected gateway (audited). */
export async function POST(req: Request) {
  return guard(async () => {
    const auth = await authorize("billing:manage");
    if (auth instanceof NextResponse) return auth;
    const parsed = await parseJson(req, Body);
    if (parsed instanceof NextResponse) return parsed;
    const db = await getDb();
    try {
      await authorizeEnrollment(db, { operation: "checkout", tenantId: auth.actor.tenantId, learnerId: null, planId: parsed.data.plan ?? "family", ...certificationRequestContext(auth.actor, req.headers, "web-checkout") });
      return ok(await createCheckout(db, auth.actor, parsed.data.country, parsed.data.plan ?? "family"));
    } catch (error) {
      if (error instanceof UnsupportedEnrollmentError) return fail(error.code, error.message, error.statusCode);
      // BE-08: an unavailable rail, an unapproved plan, or a live purchase that must bind a learner
      // is refused before any intent is written.
      if (error instanceof CheckoutUnavailableError) return fail(error.code, error.message, error.statusCode);
      throw error;
    }
  });
}
