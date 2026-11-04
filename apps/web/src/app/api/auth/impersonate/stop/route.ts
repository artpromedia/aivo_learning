/**
 * Impersonation stop route (M4 "View As"). Restores the admin's own session and best-effort
 * notifies identity-svc POST /api/impersonation/stop (using the active impersonation token) so the
 * server-side session is ended and audited. The cookie is always restored even if the
 * identity-svc call fails, so an admin is never stranded "as" another user.
 *
 * Red team 4 Nov 2026 (S1): the admin comes back from the restore cookie written at start, which
 * keeps the admin's own session id and absolute expiry (a stop never extends the admin's login),
 * and the impersonation session id is revoked so a copied subject cookie is dead at once. This is
 * one of the two unsafe requests middleware allows a "View As" session to make.
 */
import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { serviceBaseUrl } from "@/lib/services/registry";
import { resolveSession, restoreImpersonator } from "@/lib/auth/session";
import { revokeSessionId } from "@/lib/auth/session-revocation";
import { appendAudit } from "@/server/core/audit";
import { getDb } from "@/server/db/client";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST() {
  const { session, meta, impersonationEnded } = await resolveSession({ verifyClerk: false });
  // The hard expiry already ended it on this read and restored the admin.
  if (impersonationEnded) return NextResponse.json({ status: "success", data: { stopped: true } });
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

  if (meta?.sid) {
    try {
      await revokeSessionId(meta.sid);
    } catch (err) {
      console.error(JSON.stringify({ level: "error", msg: "impersonation_sid_revoke_failed", err: String(err) }));
    }
  }

  const store = await cookies();
  const restored = await restoreImpersonator(store, session, { audit: false });
  const admin = restored?.session ?? session.impersonator;
  // Append to the admin's tenant chain so the stop event sits alongside the matching start.
  // Best-effort: an audit-write failure must not strand the admin in the subject session.
  if (admin.tenantId) {
    try {
      const db = await getDb();
      await appendAudit(db, {
        tenantId: admin.tenantId,
        actorId: admin.userId,
        actorRole: admin.role,
        action: "impersonate.stop",
        resource: `user/${session.userId}`,
        subjectId: session.userId,
        outcome: "OK",
        details: { impSessionId: session.impSessionId ?? "" },
      });
    } catch {
      /* audit append must never break session restoration */
    }
  }
  if (!restored) {
    // No restorable admin session (revoked or expired meanwhile): sign out
    // completely rather than leave the subject cookie in place.
    try {
      store.delete("aivo_session");
    } catch {
      /* route handlers can always write cookies; defensive only */
    }
  }

  return NextResponse.json({ status: "success", data: { stopped: true } });
}
