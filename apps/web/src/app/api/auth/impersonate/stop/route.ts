/**
 * Impersonation stop route (M4 "View As"). Restores the admin's own session from the `impersonator`
 * snapshot and best-effort notifies identity-svc POST /api/impersonation/stop (using the active
 * impersonation token) so the server-side session is ended and audited. The cookie is always
 * restored even if the identity-svc call fails, so an admin is never stranded "as" another user.
 */
import { NextResponse } from "next/server";
import { serviceBaseUrl } from "@/lib/services/registry";
import { getSession, writeSession } from "@/lib/auth/session";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST() {
  const session = await getSession();
  if (!session) return NextResponse.json({ status: "success", data: { stopped: false } });

  // Not impersonating → nothing to restore.
  if (!session.impersonator) return NextResponse.json({ status: "success", data: { stopped: false } });

  const base = serviceBaseUrl("identity");
  if (base && session.accessToken) {
    try {
      await fetch(`${base}/api/impersonation/stop`, {
        method: "POST",
        headers: { "content-type": "application/json", authorization: `Bearer ${session.accessToken}` },
        body: JSON.stringify({ session_id: session.impSessionId }),
      });
    } catch {
      /* best-effort: restore the admin session regardless */
    }
  }

  const admin = session.impersonator;
  await writeSession({
    userId: admin.userId,
    role: admin.role,
    accessToken: admin.accessToken,
    tenantId: admin.tenantId,
    ...(admin.permissions && admin.permissions.length > 0
      ? { permissions: admin.permissions }
      : {}),
  });

  return NextResponse.json({ status: "success", data: { stopped: true } });
}
