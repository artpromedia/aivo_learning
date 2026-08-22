import { NextResponse, type NextRequest } from "next/server";
import { cookies } from "next/headers";
import { platformVerifyMfa } from "@/lib/auth/identity";
import { buildVerifiedPlatformSession } from "@/lib/auth/mfa-complete";
import { writePlatformSession } from "@/lib/auth/session";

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
    return NextResponse.json({ error: "Challenge expired. Sign in again." }, { status: 440 });
  }
  if (!body.code) return NextResponse.json({ error: "Code required." }, { status: 400 });

  const result = await platformVerifyMfa(challengeToken, body.code);
  if (!result.ok) {
    const msg =
      result.error === "ROLE_NOT_AUTHORIZED"
        ? "This account is not authorized for the platform control plane."
        : "Verification failed.";
    return NextResponse.json({ error: msg }, { status: result.status });
  }

  store.delete(MFA_CHALLENGE_COOKIE);
  store.delete(MFA_METHOD_COOKIE);

  await writePlatformSession(buildVerifiedPlatformSession(result));
  return NextResponse.json({ next: "/platform" });
}
