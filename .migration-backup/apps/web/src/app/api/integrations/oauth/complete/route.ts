import { authorize } from "@/server/core/http";
import { getDb } from "@/server/db/client";
import { reconcileIntegrationConnection } from "@/server/services/integrations/service";
import { NextResponse } from "next/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Authenticated final leg of provider OAuth. The public provider callback only
 * creates the canonical encrypted connection; this route binds that result to
 * the initiating tenant's web read model under the current admin session.
 */
export async function GET(req: Request) {
  const auth = await authorize("integrations:manage");
  if (auth instanceof NextResponse) return auth;

  const url = new URL(req.url);
  const remoteConnectionId = url.searchParams.get("remoteConnectionId");
  const localConnectionId = url.searchParams.get("localConnectionId");
  // The district console lives at /admin/district/integrations — the old
  // /dashboard/* path never existed in this app and 404'd the OAuth return.
  const destination = new URL("/admin/district/integrations", url.origin);

  if (!remoteConnectionId || !localConnectionId) {
    destination.searchParams.set("error", "oauth_reconciliation_context_missing");
    return NextResponse.redirect(destination);
  }

  try {
    const db = await getDb();
    await reconcileIntegrationConnection(
      db,
      auth.actor,
      localConnectionId,
      remoteConnectionId,
    );
    destination.searchParams.set("connected", localConnectionId);
  } catch {
    destination.searchParams.set("error", "oauth_reconciliation_failed");
  }
  return NextResponse.redirect(destination);
}
