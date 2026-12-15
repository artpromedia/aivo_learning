import { NextResponse, type NextRequest } from "next/server";
import { cookies } from "next/headers";
import { platformWebauthnVerify } from "@/lib/auth/identity";
import { buildVerifiedPlatformSession } from "@/lib/auth/mfa-complete";
import { writePlatformSession } from "@/lib/auth/session";
import { CF_ACCESS_EMAIL_HEADER } from "@/lib/security/request-gate";

const MFA_CHALLENGE_COOKIE = "aivo_platform_mfa_challenge";
const MFA_METHOD_COOKIE = "aivo_platform_mfa_method";

/**
 * Complete the platform passkey ceremony (red-team round 4, gap B): forwards
 * the ceremony token + browser assertion to identity-svc's internal-key-gated
 * admin WebAuthn verify door; on success mints the host-only
 * aivo_platform_session — the ONLY cookie a platform MFA completion ever
 * produces (no customer aivo_session exists on this plane). Same success
 * handling as the code door (/api/auth/mfa), via the shared session builder.
 */
export async function POST(req: NextRequest) {
  const body = (await req.json().catch(() => ({}))) as {
    ceremonyToken?: string;
    response?: Record<string, unknown>;
  };
  const store = await cookies();
  // The challenge cookie must still be live — a ceremony token alone (older,
  // or replayed after the challenge lapsed) must not complete the login.
  if (!store.get(MFA_CHALLENGE_COOKIE)?.value) {
    return NextResponse.json({ code: "CHALLENGE_EXPIRED" }, { status: 440 });
  }
  if (!body.ceremonyToken || !body.response || typeof body.response !== "object") {
    return NextResponse.json({ code: "PASSKEY_RESPONSE_REQUIRED" }, { status: 400 });
  }

  const result = await platformWebauthnVerify(body.ceremonyToken, body.response);
  if (!result.ok) {
    const code =
      result.error === "ROLE_NOT_AUTHORIZED" ? "ROLE_NOT_AUTHORIZED" : "PASSKEY_VERIFY_FAILED";
    return NextResponse.json({ code }, { status: result.status });
  }

  store.delete(MFA_CHALLENGE_COOKIE);
  store.delete(MFA_METHOD_COOKIE);

  const cfEmail = req.headers.get(CF_ACCESS_EMAIL_HEADER)?.trim().toLowerCase() || null;
  await writePlatformSession(buildVerifiedPlatformSession(result, cfEmail));
  return NextResponse.json({ next: "/platform" });
}
