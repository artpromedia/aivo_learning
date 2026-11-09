import { NextResponse } from "next/server";
import { authorize, ok, guard } from "@/server/core/http";
import { getSession } from "@/lib/auth/session";
import { getDb } from "@/server/db/client";
import { listOwnPadDeposits } from "@/server/services/marketing/pad-waitlist";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * GET /api/waitlist/reservations — the signed-in user's own AIVO Pad deposits,
 * matched on the session's identity email (deposits are pre-sale records keyed
 * by email, not by tenant). Powers the "AIVO Pad deposits" panel on the
 * billing tab of parent settings. `billing:manage` — the parent is the billing
 * owner of a family tenant. Sessions without an email claim simply see none.
 */
export async function GET() {
  return guard(async () => {
    const auth = await authorize("billing:manage");
    if (auth instanceof NextResponse) return auth;
    const session = await getSession();
    const db = await getDb();
    return ok({ deposits: await listOwnPadDeposits(db, session?.email ?? "") });
  });
}
