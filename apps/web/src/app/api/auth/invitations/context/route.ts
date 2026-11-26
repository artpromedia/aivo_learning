import { createHash } from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";
import { accessEntryEnabled } from "@/lib/auth/access-entry";
import { clientIpFromHeaders } from "@/lib/client-ip";
import { buildUpstreamUrl, serviceBaseUrl } from "@/lib/services/registry";

const privacy = { "cache-control": "no-store", "referrer-policy": "no-referrer" };
// The identity service validates the single-use invitation and its recipient
// scope before releasing context. This route never grants a membership.
async function requireInvitationContext(base: string, token: string, ip: string) {
  return fetch(buildUpstreamUrl(base, ["api", "auth", "invitations", "context"], ""), {
    method: "POST",
    cache: "no-store",
    redirect: "error",
    headers: { "content-type": "application/json", ...(ip !== "unknown" ? { "x-forwarded-for": ip } : {}) },
    body: JSON.stringify({ token }),
    signal: AbortSignal.timeout(10000),
  });
}

export async function POST(req: NextRequest) {
  if (!accessEntryEnabled())
    return NextResponse.json({ error: "unavailable" }, { status: 404, headers: privacy });
  const body = await req.json().catch(() => null);
  const token = body?.token ?? req.cookies.get("aivo_access_invitation")?.value;
  if (typeof token !== "string" || token.length < 16 || token.length > 512)
    return NextResponse.json({ error: "invalid" }, { status: 404, headers: privacy });
  const base = serviceBaseUrl("identity");
  if (!base) return NextResponse.json({ error: "unavailable" }, { status: 503, headers: privacy });
  try {
    const ip = clientIpFromHeaders(req.headers);
    const result = await requireInvitationContext(base, token, ip);
    const data = await result.json();
    const contextId = createHash("sha256").update(token).digest("hex");
    const response = NextResponse.json(result.ok ? { ...data, contextId } : data, {
      status: result.status,
      headers: privacy,
    });
    if (result.ok)
      response.cookies.set("aivo_access_invitation", token, {
        httpOnly: true,
        sameSite: "lax",
        secure: process.env.NODE_ENV === "production",
        path: "/",
        maxAge: 600,
      });
    return response;
  } catch {
    return NextResponse.json({ error: "unavailable" }, { status: 503, headers: privacy });
  }
}
