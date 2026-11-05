/**
 * POST /api/auth/signout — end the session from a route handler.
 *
 * The same work as signOutAction (lib/auth/actions.ts) without the redirect,
 * for callers that need JSON: the "View As" banner (middleware lets a
 * read-only impersonation session make only this request and
 * /api/auth/impersonate/stop) and any client that signs out with fetch.
 *
 * Revokes the session id server-side (red team 4 Nov 2026, S6), clears the
 * session and restore cookies, and asks identity-svc to burn the refresh
 * family. `next` tells a Clerk-backed client to finish at /signout so the
 * Clerk browser session ends too.
 */
import { NextResponse } from "next/server";
import { endCurrentSession } from "@/lib/auth/session";
import { authProviderMode } from "@/lib/auth/provider-mode";
import { appendAudit, PLATFORM_AUDIT_TENANT } from "@/server/core/audit";
import { getDb } from "@/server/db/client";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST() {
  const { session, admin } = await endCurrentSession();
  const baseUrl = process.env.IDENTITY_SVC_URL;
  const token = admin?.accessToken ?? session?.impersonator?.accessToken ?? session?.accessToken;
  if (baseUrl && token) {
    try {
      await fetch(`${baseUrl.replace(/\/+$/, "")}/api/auth/logout`, {
        method: "POST",
        headers: { authorization: `Bearer ${token}` },
      });
    } catch {
      /* local sign-out already happened */
    }
  }
  // The admin (when a View As session ends here) is the one who signed out.
  const actor = admin ?? session;
  if (actor) {
    try {
      await appendAudit(await getDb(), {
        tenantId: actor.tenantId ?? PLATFORM_AUDIT_TENANT,
        actorId: actor.userId,
        actorRole: actor.role,
        action: "session.signout",
        resource: `user/${actor.userId}`,
        subjectId: actor.userId,
        outcome: "OK",
        details: { endedImpersonation: !!admin },
      });
    } catch (err) {
      // The sign-out already happened; a lost audit row must not undo it.
      console.error(JSON.stringify({ level: "error", msg: "signout_audit_failed", err: String(err) }));
    }
  }
  const next = session?.provider === "clerk" && authProviderMode() !== "legacy" ? "/signout" : "/signin";
  return NextResponse.json({ status: "success", data: { signedOut: true, next } });
}
