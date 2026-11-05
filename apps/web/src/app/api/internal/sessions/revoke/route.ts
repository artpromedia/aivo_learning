/**
 * POST /api/internal/sessions/revoke — identity-svc tells the web app to
 * refuse every existing session of a user (red team 4 Nov 2026, S6).
 *
 * identity-svc calls this when an account is deactivated, its role changes
 * or its password is reset. Every web session of that user issued at or
 * before now is refused on its next read, including cookies sealed before
 * session ids existed. The user's next sign-in is unaffected.
 *
 * Service-to-service only: the caller presents the internal service secret
 * on `x-service-token`, compared in constant time. Body: `{ userId, reason }`.
 */
import { NextResponse } from "next/server";
import { revokeUserSessions } from "@/lib/auth/session-revocation";
import { internalSecretCandidates, internalSecretMatches } from "@/lib/services/internal-secret";
import { appendAudit, PLATFORM_AUDIT_TENANT } from "@/server/core/audit";
import { getDb } from "@/server/db/client";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const REASONS = new Set(["deactivated", "role_changed", "password_reset", "sessions_revoked"]);
const NO_STORE = { "Cache-Control": "no-store" };

export async function POST(req: Request) {
  const candidates = internalSecretCandidates();
  if (candidates.length === 0) {
    return NextResponse.json({ error: "internal_auth_unconfigured" }, { status: 503, headers: NO_STORE });
  }
  if (!internalSecretMatches(req.headers.get("x-service-token"), candidates)) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401, headers: NO_STORE });
  }
  const body = (await req.json().catch(() => null)) as { userId?: unknown; reason?: unknown } | null;
  const userId = typeof body?.userId === "string" ? body.userId.trim() : "";
  const reason = typeof body?.reason === "string" ? body.reason : "";
  if (!userId || userId.length > 128 || !REASONS.has(reason)) {
    return NextResponse.json({ error: "invalid_request" }, { status: 400, headers: NO_STORE });
  }
  try {
    await revokeUserSessions(userId);
  } catch (err) {
    console.error(JSON.stringify({ level: "error", msg: "web_session_revoke_failed", reason, err: String(err) }));
    return NextResponse.json({ error: "revocation_unavailable" }, { status: 503, headers: NO_STORE });
  }
  console.info(JSON.stringify({ level: "info", msg: "web_sessions_revoked", reason }));
  // The request names only the user, so the row goes on the platform chain.
  // The revocation has already taken effect; a lost audit row must not undo it.
  try {
    await appendAudit(await getDb(), {
      tenantId: PLATFORM_AUDIT_TENANT,
      actorId: "service:identity-svc",
      actorRole: "service",
      action: "session.revoke_all",
      resource: `user/${userId}`,
      subjectId: userId,
      outcome: "OK",
      details: { reason },
    });
  } catch (err) {
    console.error(JSON.stringify({ level: "error", msg: "web_session_revoke_audit_failed", reason, err: String(err) }));
  }
  return NextResponse.json({ revoked: true }, { status: 200, headers: NO_STORE });
}
