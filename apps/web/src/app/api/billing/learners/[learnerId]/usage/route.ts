/**
 * GET /api/billing/learners/:learnerId/usage — web-local weekly-usage read.
 *
 * The weekly Free-plan usage ledger lives ONLY in billing-svc; the web-local DB has no
 * usage ledger. When BILLING_SVC_URL is configured this route proxies the canonical
 * read (same LearnerUsageInfo shape); when it is not, we answer an HONEST
 * 503 usage_unavailable — never a fabricated fresh quota of zeros — so the UI shows
 * its "usage unavailable" state instead of lying about remaining minutes.
 * Guardian/tenant scoped like the sibling plan/subjects routes.
 */
import { NextResponse } from "next/server";
import { authorize, fail, guard, ok } from "@/server/core/http";
import { getDb } from "@/server/db/client";
import { getSession } from "@/lib/auth/session";
import { mintServiceToken } from "@/lib/services/auth";
import { serviceBaseUrl } from "@/lib/services/registry";
import { scopeLocalLearner } from "@/server/services/billing/learnerPlanReads";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(_req: Request, { params }: { params: Promise<{ learnerId: string }> }) {
  return guard(async () => {
    const auth = await authorize("progress:read");
    if (auth instanceof NextResponse) return auth;
    const { learnerId } = await params;

    const base = serviceBaseUrl("billing");
    if (base) {
      // billing-svc is configured — proxy the canonical usage read with the
      // caller's identity (session token, or a minted stand-in for dev).
      const session = await getSession();
      const token =
        session?.accessToken ??
        (await mintServiceToken(
          session ?? { userId: auth.actor.id, role: auth.actor.role, tenantId: auth.actor.tenantId },
        )) ??
        undefined;
      let upstream: Response;
      try {
        upstream = await fetch(`${base}/api/billing/learners/${encodeURIComponent(learnerId)}/usage`, {
          headers: {
            accept: "application/json",
            ...(token ? { authorization: `Bearer ${token}` } : {}),
          },
        });
      } catch {
        return fail("usage_unavailable", "Could not reach the billing service for weekly usage.", 503);
      }
      const body = (await upstream.json().catch(() => null)) as Record<string, unknown> | null;
      if (upstream.ok && body) return ok(body);
      if (upstream.status === 404) return fail("NOT_FOUND", "Learner not found", 404);
      return fail("usage_unavailable", "Weekly usage could not be read from the billing service.", 503);
    }

    // Self-contained topology: still scope the learner so a truthful 404 is
    // distinguishable from the honest 503 below.
    const db = await getDb();
    const learner = await scopeLocalLearner(db, auth.actor, learnerId);
    if (!learner) return fail("NOT_FOUND", "Learner not found", 404);

    // No usage ledger exists locally — say so instead of fabricating zeros.
    return fail(
      "usage_unavailable",
      "Weekly usage tracking requires the billing service (set BILLING_SVC_URL).",
      503,
    );
  });
}
