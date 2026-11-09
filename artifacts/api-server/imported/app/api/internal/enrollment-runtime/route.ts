import {
  enrollmentObserverAuthorized,
  enrollmentRuntimeSnapshot,
} from "@aivo/billing-entitlements/qualification";
import { getDb } from "@/server/db/client";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  if (
    !enrollmentObserverAuthorized(
      request.headers.get("authorization") ?? undefined,
    )
  )
    return new Response(null, { status: 404 });
  const snapshot = await enrollmentRuntimeSnapshot(await getDb());
  return Response.json(snapshot, { headers: { "Cache-Control": "no-store" } });
}
