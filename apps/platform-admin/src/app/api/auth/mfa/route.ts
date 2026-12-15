import { NextResponse, type NextRequest } from "next/server";
import { cookies } from "next/headers";
import { platformVerifyMfa } from "@/lib/auth/identity";
import { buildVerifiedPlatformSession } from "@/lib/auth/mfa-complete";
import { writePlatformSession } from "@/lib/auth/session";
import { CF_ACCESS_EMAIL_HEADER } from "@/lib/security/request-gate";

const MFA_CHALLENGE_COOKIE = "aivo_platform_mfa_challenge";
const MFA_METHOD_COOKIE = "aivo_platform_mfa_method";

/**
 * Code-based platform MFA completion: email OTP, TOTP, or a recovery code —
 * identity-svc's internal-key-gated admin door accepts all three under the
 * same `{ mfaToken, code }` body. The passkey factor completes through
 * /api/auth/mfa/webauthn/* instead.
 */
export async function POST(req: NextRequest) {
  const body = (await req.json().catch(() => ({}))) as { code?: string };
  const store = await cookies();
  const challengeToken = store.get(MFA_CHALLENGE_COOKIE)?.value;
  if (!challengeToken) {
    // Stable codes only — the client renders the sentence from its own catalogs.
    return NextResponse.json({ code: "CHALLENGE_EXPIRED" }, { status: 440 });
  }
  if (!body.code) return NextResponse.json({ code: "CODE_REQUIRED" }, { status: 400 });

  const result = await platformVerifyMfa(challengeToken, body.code);
  if (!result.ok) {
    const code =
      result.error === "ROLE_NOT_AUTHORIZED" ? "ROLE_NOT_AUTHORIZED" : "VERIFICATION_FAILED";
    return NextResponse.json({ code }, { status: result.status });
  }

  store.delete(MFA_CHALLENGE_COOKIE);
  store.delete(MFA_METHOD_COOKIE);

  const cfEmail = req.headers.get(CF_ACCESS_EMAIL_HEADER)?.trim().toLowerCase() || null;
  await writePlatformSession(buildVerifiedPlatformSession(result, cfEmail));
  return NextResponse.json({ next: "/platform" });
}
