/**
 * Real login (M4) — POST { email, password } → identity-svc, then store the access token + tenant
 * UUID in the session so the BFF can forward a verifiable token to every service. Env-gated on
 * IDENTITY_SVC_URL: unset → 503, and the app keeps using the mock role-picker sign-in.
 */
import { NextResponse } from "next/server";
import { loginWithIdentity } from "@/lib/auth/identity";
import { writeSession } from "@/lib/auth/session";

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
  const { email, password } = (await req.json().catch(() => ({}))) as { email?: string; password?: string };
  if (!email || !password) {
    return NextResponse.json(
      { status: "error", error: { code: "BAD_REQUEST", message: "email and password required", ref: "AIVO-AUTH-400" } },
      { status: 400 },
    );
  }
  const result = await loginWithIdentity(baseUrl, email, password);
  if (!result.ok) {
    return NextResponse.json(
      { status: "error", error: { code: "LOGIN_FAILED", message: result.error, ref: "AIVO-AUTH" } },
      { status: result.status },
    );
  }
  await writeSession({
    userId: result.userId,
    role: result.role,
    tenantId: result.tenantId,
    accessToken: result.accessToken,
    ...(result.permissions && result.permissions.length > 0
      ? { permissions: result.permissions }
      : {}),
  });
  return NextResponse.json({ status: "success", data: { userId: result.userId, role: result.role, tenantId: result.tenantId } });
}
