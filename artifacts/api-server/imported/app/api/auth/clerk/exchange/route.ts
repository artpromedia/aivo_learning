/**
 * Cookieless native passthrough for the Clerk exchange (ADR 0022 Phase 6).
 *
 * Mobile (Expo) clients hold their own Clerk session token and need the AIVO
 * access token in the response BODY — no cookies, ever. This route forwards
 * the request's Authorization header + JSON body verbatim to identity-svc's
 * POST /api/auth/clerk/exchange and returns its status + JSON verbatim. All
 * verification happens in identity-svc; this is a dumb, non-minting pipe (the
 * web's cookie flow lives at /api/auth/clerk/session instead).
 */
import { NextResponse, type NextRequest } from "next/server";
import { authProviderMode } from "@/lib/auth/provider-mode";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(req: NextRequest): Promise<NextResponse> {
  if (authProviderMode() === "legacy") {
    return NextResponse.json({ error: "auth_provider_unavailable" }, { status: 503 });
  }
  const baseUrl = process.env.IDENTITY_SVC_URL;
  if (!baseUrl) {
    return NextResponse.json({ error: "identity_temporarily_unavailable" }, { status: 502 });
  }
  const authorization = req.headers.get("authorization");
  if (!authorization) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }
  const rawBody = await req.text().catch(() => "");
  let upstream: Response;
  try {
    upstream = await fetch(`${baseUrl.replace(/\/+$/, "")}/api/auth/clerk/exchange`, {
      method: "POST",
      headers: {
        authorization,
        "content-type": req.headers.get("content-type") ?? "application/json",
      },
      body: rawBody.length > 0 ? rawBody : JSON.stringify({}),
      cache: "no-store",
    });
  } catch {
    return NextResponse.json({ error: "identity_temporarily_unavailable" }, { status: 502 });
  }
  const text = await upstream.text().catch(() => "");
  // Best-effort audit mirror of a successful native exchange (identity-svc
  // audits authoritatively; this preserves the web-side trail contract).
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
          action: "auth.clerk.exchange",
          resource: `user/${data.user.id}`,
          subjectId: data.user.id,
          outcome: "OK",
          details: { surface: "native" },
        });
      }
    } catch {
      /* audit append must never break the exchange */
    }
  }
  // Status + JSON verbatim; NEVER set cookies on this surface.
  return new NextResponse(text.length > 0 ? text : JSON.stringify({}), {
    status: upstream.status,
    headers: { "content-type": "application/json" },
  });
}
