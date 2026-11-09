/**
 * Forgot-password — proxies to identity-svc /api/auth/forgot-password. The service intentionally
 * returns a generic "if that email is registered, a reset link has been sent" envelope so we can't
 * leak account existence either way; this route just passes the body through.
 */
import { NextResponse } from "next/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  const baseUrl = process.env.IDENTITY_SVC_URL;
  if (!baseUrl) {
    return NextResponse.json(
      { status: "error", error: { code: "IDENTITY_UNCONFIGURED", message: "IDENTITY_SVC_URL not set", ref: "AIVO-AUTH-503" } },
      { status: 503 },
    );
  }
  const body = (await req.json().catch(() => null)) as { email?: string } | null;
  if (!body?.email) {
    return NextResponse.json(
      { status: "error", error: { code: "BAD_REQUEST", message: "email is required", ref: "AIVO-AUTH-400" } },
      { status: 400 },
    );
  }
  let upstream: Response;
  try {
    upstream = await fetch(`${baseUrl.replace(/\/+$/, "")}/api/auth/forgot-password`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ email: body.email }),
    });
  } catch {
    return NextResponse.json(
      { status: "error", error: { code: "IDENTITY_UNREACHABLE", message: "Could not reach identity-svc", ref: "AIVO-AUTH-502" } },
      { status: 502 },
    );
  }
  const json = await upstream.json().catch(() => ({}));
  return NextResponse.json(json, { status: upstream.status });
}
