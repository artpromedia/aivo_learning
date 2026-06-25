/**
 * Impersonation stop route (M4 "View As"). Restores the admin's own session from the `impersonator`
 * snapshot and best-effort notifies identity-svc POST /api/impersonation/stop (using the active
 * impersonation token) so the server-side session is ended and audited. The cookie is always
 * restored even if the identity-svc call fails, so an admin is never stranded "as" another user.
 */
import { NextResponse } from "next/server";
import { serviceBaseUrl } from "@/lib/services/registry";
import { getSession, writeSession } from "@/lib/auth/session";
import { appendAudit } from "@/server/core/audit";
import { getDb } from "@/server/db/client";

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
  // Snapshot the subject before swapping the cookie back to the admin so the audit row records
  // who the admin had been viewing as.
  const subjectUserId = session.userId;
  const impSessionId = session.impSessionId;
  await writeSession({
    userId: admin.userId,
    role: admin.role,
    accessToken: admin.accessToken,
    tenantId: admin.tenantId,
    ...(admin.permissions && admin.permissions.length > 0
      ? { permissions: admin.permissions }
      : {}),
  });

  // Append to the admin's tenant chain so the stop event sits alongside the matching start. Best-
  // effort: an audit-write failure must not strand the admin in the subject session.
  if (admin.tenantId) {
    try {
      const db = await getDb();
      await appendAudit(db, {
        tenantId: admin.tenantId,
        actorId: admin.userId,
        actorRole: admin.role,
        action: "impersonate.stop",
        resource: `user/${subjectUserId}`,
        subjectId: subjectUserId,
        outcome: "OK",
        details: { impSessionId: impSessionId ?? "" },
      });
    } catch {
      /* audit append must never break session restoration */
    }
  }

  return NextResponse.json({ status: "success", data: { stopped: true } });
}
