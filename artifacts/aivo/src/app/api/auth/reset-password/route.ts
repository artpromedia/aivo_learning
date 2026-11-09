/**
 * Reset-password — proxies to identity-svc /api/auth/reset-password. The browser POSTs
 * { token, newPassword }; identity-svc validates the single-use token, applies password policy
 * (incl. password-history), updates the hash, and revokes all live sessions for the user.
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
  const body = (await req.json().catch(() => null)) as { token?: string; newPassword?: string } | null;
  if (!body?.token || !body?.newPassword) {
    return NextResponse.json(
      { status: "error", error: { code: "BAD_REQUEST", message: "token and newPassword are required", ref: "AIVO-AUTH-400" } },
      { status: 400 },
    );
  }
  let upstream: Response;
  try {
    upstream = await fetch(`${baseUrl.replace(/\/+$/, "")}/api/auth/reset-password`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ token: body.token, newPassword: body.newPassword }),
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
