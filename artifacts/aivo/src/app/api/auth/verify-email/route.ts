/**
 * Verify-email — proxies to identity-svc /api/auth/verify-email. POST { token } redeems the
 * single-use, sha256-hashed token from the verification link in the email and flips
 * `users.email_verified` true (idempotent on replay).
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
  const body = (await req.json().catch(() => null)) as { token?: string } | null;
  if (!body?.token) {
    return NextResponse.json(
      { status: "error", error: { code: "BAD_REQUEST", message: "token is required", ref: "AIVO-AUTH-400" } },
      { status: 400 },
    );
  }
  let upstream: Response;
  try {
    upstream = await fetch(`${baseUrl.replace(/\/+$/, "")}/api/auth/verify-email`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ token: body.token }),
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
