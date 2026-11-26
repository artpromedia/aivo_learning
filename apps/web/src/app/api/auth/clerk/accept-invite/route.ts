import { createHash } from "node:crypto";
import { accessEntryEnabled } from "@/lib/auth/access-entry";
/**
 * Invitation acceptance bridge (ADR 0022 Phase 6, design contract screen F).
 *
 * POST {token} — requires a LIVE Clerk session. Forwards the invitation token
 * with the server-minted Clerk session JWT to identity-svc
 * POST /api/auth/clerk/accept-invite, which validates the token, enforces the
 * identity match, and adopts the invited scope server-side (the invited
 * role/tenant/school are read exclusively from the invitation record). V2
 * returns a minimal receipt and clears the consumed browser invitation.
 * After a 200 the UI re-runs the session
 * exchange (/api/auth/clerk/session) so the aivo_session cookie picks up the
 * newly granted context through the one trusted mint path.
 */
import { NextResponse, type NextRequest } from "next/server";
import { authProviderMode } from "@/lib/auth/provider-mode";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function err(error: string, status: number): NextResponse {
  return NextResponse.json({ error }, { status });
}

export async function POST(req: NextRequest): Promise<NextResponse> {
  if (authProviderMode() === "legacy") return err("auth_provider_unavailable", 503);
  const baseUrl = process.env.IDENTITY_SVC_URL;
  if (!baseUrl) return err("identity_temporarily_unavailable", 502);

  let getToken: (() => Promise<string | null>) | null = null;
  let clerkUserId: string | null = null;
  try {
    const { auth } = await import("@clerk/nextjs/server");
    const state = await auth();
    clerkUserId = state.userId;
    getToken = state.getToken;
  } catch {
    return err("unauthorized", 401);
  }
  if (!clerkUserId || !getToken) return err("unauthorized", 401);
  const clerkToken = await getToken().catch(() => null);
  if (!clerkToken) return err("unauthorized", 401);

  let token: string | null = null;
  let contextId: unknown;
  try {
    const body = (await req.json()) as { token?: unknown; contextId?: unknown } | null;
    contextId = body?.contextId;
    if (body && typeof body.token === "string" && body.token.trim().length > 0) {
      token = body.token.trim();
    }
  } catch {
    /* fall through to invite_invalid */
  }
  if (!token && accessEntryEnabled()) {
    token = req.cookies.get("aivo_access_invitation")?.value ?? null;
    if (!token || contextId !== createHash("sha256").update(token).digest("hex")) return err("invitation_changed", 409);
  }
  if (!token) return err("invite_invalid", 400);

  let upstream: Response;
  try {
    upstream = await fetch(`${baseUrl.replace(/\/+$/, "")}/api/auth/clerk/accept-invite`, {
      method: "POST",
      redirect: "error",
      signal: AbortSignal.timeout(10000),
      headers: {
        authorization: `Bearer ${clerkToken}`,
        "content-type": "application/json",
      },
      body: JSON.stringify({ token }),
      cache: "no-store",
    });
  } catch {
    return err("identity_temporarily_unavailable", 502);
  }
  const text = await upstream.text().catch(() => "");
  // Best-effort audit mirror of a successful acceptance (identity-svc holds
  // the authoritative CLERK_INVITE_ACCEPTED event + invitation state).
  if (upstream.ok) {
    try {
      const data = JSON.parse(text) as {
        user?: { id?: string; tenantId?: string; role?: string };
      };
      if (data.user?.id && data.user.tenantId) {
        const { getDb } = await import("@/server/db/client");
        const { appendAudit } = await import("@/server/core/audit");
        await appendAudit(await getDb(), {
          tenantId: data.user.tenantId,
          actorId: data.user.id,
          actorRole: data.user.role ?? "unknown",
          action: "auth.clerk.invite_accept",
          resource: `user/${data.user.id}`,
          subjectId: data.user.id,
          outcome: "OK",
          // Never the invitation token — role/tenant scope only.
          details: { role: data.user.role ?? "unknown" },
        });
      }
    } catch {
      /* audit append must never break acceptance */
    }
  }
  if (upstream.ok && accessEntryEnabled()) {
    let receipt: {learnerId?: unknown; source?: unknown};
    try {receipt = JSON.parse(text);} catch {return err("identity_temporarily_unavailable",502);}
    const response = NextResponse.json({
      ok: true, ...(typeof receipt.learnerId === "string" ? {learnerId:receipt.learnerId} : {}),
      ...(receipt.source === "family" || receipt.source === "district" ? {source: receipt.source} : {}),
    }, {headers:{"cache-control":"no-store","referrer-policy":"no-referrer"}});
    response.cookies.delete("aivo_access_invitation");
    response.cookies.delete("aivo_auth_state");
    return response;
  }
  const response = new NextResponse(text.length > 0 ? text : JSON.stringify({}), {
    status: upstream.status,
    headers: { "content-type": "application/json", "cache-control": "no-store", "referrer-policy": "no-referrer" },
  });
  return response;
}
