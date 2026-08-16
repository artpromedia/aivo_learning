/**
 * Invitation acceptance bridge (ADR 0022 Phase 6, design contract screen F).
 *
 * POST {token} — requires a LIVE Clerk session. Forwards the invitation token
 * with the server-minted Clerk session JWT to identity-svc
 * POST /api/auth/clerk/accept-invite, which validates the token, enforces the
 * identity match, and adopts the invited scope server-side (the invited
 * role/tenant/school are read exclusively from the invitation record — this
 * route never sends or mutates any of them). Status + JSON come back verbatim;
 * no cookies are written here — after a 200 the UI re-runs the session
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
  try {
    const body = (await req.json()) as { token?: unknown } | null;
    if (body && typeof body.token === "string" && body.token.trim().length > 0) {
      token = body.token.trim();
    }
  } catch {
    /* fall through to invite_invalid */
  }
  if (!token) return err("invite_invalid", 400);

  let upstream: Response;
  try {
    upstream = await fetch(`${baseUrl.replace(/\/+$/, "")}/api/auth/clerk/accept-invite`, {
      method: "POST",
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
  return new NextResponse(text.length > 0 ? text : JSON.stringify({}), {
    status: upstream.status,
    headers: { "content-type": "application/json" },
  });
}
