import { NextResponse } from "next/server";
import { and, eq } from "drizzle-orm";
import { getAddOnDisplayPrice } from "@aivo/billing-entitlements";
import { authorize, ok, fail, guard } from "@/server/core/http";
import { getDb } from "@/server/db/client";
import * as s from "@/server/db/schema";
import { resolveLearnerFocusEntitlement } from "@/server/services/focus/entitlement";
import { scopeGuardianLearner } from "../shared";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Origin-routed manage info: which rail owns the subscription and where it
 * is managed. A cross-rail purchase attempt is blocked with exactly this
 * "managed on <origin>" answer; cancelling Focus never touches the base plan.
 */
function manageInfo(origin: string | null): { origin: string | null; managedOn: string | null; manageUrl: string | null } {
  switch (origin) {
    case "stripe":
      return { origin, managedOn: "web", manageUrl: "/parent/settings?tab=billing" };
    case "apple":
      return { origin, managedOn: "apple", manageUrl: "https://apps.apple.com/account/subscriptions" };
    case "google":
      return { origin, managedOn: "google", manageUrl: "https://play.google.com/store/account/subscriptions" };
    case "contract":
      return { origin, managedOn: "contract", manageUrl: null };
    case "device_included":
      return { origin, managedOn: "device_included", manageUrl: null };
    default:
      return { origin: null, managedOn: null, manageUrl: null };
  }
}

/**
 * GET /api/parent/learners/:learnerId/focus/entitlement — the learner's
 * Focus entitlement resolution + origin-routed manage info + the canonical
 * catalog display price (web surfaces only). Guardian-scoped; success
 * screens re-read THIS (never trust a redirect back from checkout).
 */
export async function GET(_req: Request, { params }: { params: Promise<{ learnerId: string }> }) {
  return guard(async () => {
    const auth = await authorize("billing:manage");
    if (auth instanceof NextResponse) return auth;
    const { learnerId } = await params;
    const db = await getDb();
    if (!(await scopeGuardianLearner(db, auth.actor, learnerId))) return fail("NOT_FOUND", "Learner not found", 404);

    const resolution = await resolveLearnerFocusEntitlement(db, { tenantId: auth.actor.tenantId, learnerId });
    const [row] = await db
      .select({ origin: s.focusAddonEntitlements.origin, cancelAtPeriodEnd: s.focusAddonEntitlements.cancelAtPeriodEnd })
      .from(s.focusAddonEntitlements)
      .where(
        and(
          eq(s.focusAddonEntitlements.tenantId, auth.actor.tenantId),
          eq(s.focusAddonEntitlements.learnerId, learnerId),
          eq(s.focusAddonEntitlements.addOnId, "focus"),
        ),
      );
    return ok({
      resolution,
      manage: manageInfo(resolution.granted ? resolution.source : (row?.origin ?? null)),
      cancelAtPeriodEnd: row?.cancelAtPeriodEnd ?? false,
      displayPrice: getAddOnDisplayPrice("focus"),
    });
  });
}
