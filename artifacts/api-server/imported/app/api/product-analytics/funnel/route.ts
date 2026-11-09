/**
 * GET /api/product-analytics/funnel — the admin reporting view over the
 * first-party funnel (queries 1–10 of the analytics brief, aggregated).
 *
 * AUDIT-read gated: funnel aggregates are operational product measurement,
 * scoped to the roles that already read governed operational evidence. The
 * response contains AGGREGATES ONLY — counts and rates over anonymous
 * sessions; no session ids, no user linkage, no event rows.
 *
 * Slices: ?platform=ios|android|web and ?appVersion=… re-run the activation
 * funnel per slice (query 9's drop-off view).
 */
import { NextResponse } from "next/server";
import { authorize, guard, ok } from "@/server/core/http";
import { getDb } from "@/server/db/client";
import {
  activationFunnel,
  browserHandoffRate,
  planMix,
  returnRates,
  trialToPaid,
} from "@/server/services/analytics/productAnalytics";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  return guard(async () => {
    const auth = await authorize("audit:read");
    if (auth instanceof NextResponse) return auth;
    const url = new URL(req.url);
    const platform = url.searchParams.get("platform") ?? undefined;
    const appVersion = url.searchParams.get("appVersion") ?? undefined;
    const slice =
      platform || appVersion
        ? { platform: platform ?? undefined, appVersion: appVersion ?? undefined }
        : undefined;
    const db = await getDb();
    return ok({
      funnel: await activationFunnel(db, slice),
      planMix: await planMix(db),
      trialToPaid: await trialToPaid(db),
      returns: await returnRates(db),
      browserHandoff: await browserHandoffRate(db),
      slice: slice ?? null,
    });
  });
}
