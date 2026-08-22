import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { platformWebauthnOptions } from "@/lib/auth/identity";

const MFA_CHALLENGE_COOKIE = "aivo_platform_mfa_challenge";

/**
 * Open the platform passkey ceremony (red-team round 4, gap B). Requires the
 * in-flight MFA challenge cookie set by /api/auth/login; forwards it to
 * identity-svc's internal-key-gated admin WebAuthn options door and returns
 * the browser assertion options plus the ceremony token the verify step
 * round-trips. Nothing here mints any session.
 */
export async function POST() {
  const store = await cookies();
  const challengeToken = store.get(MFA_CHALLENGE_COOKIE)?.value;
  if (!challengeToken) {
    return NextResponse.json({ error: "Challenge expired. Sign in again." }, { status: 440 });
  }

  const result = await platformWebauthnOptions(challengeToken);
  if (!result.ok) {
    return NextResponse.json(
      { error: "Could not start passkey verification." },
      { status: result.status },
    );
  }
  return NextResponse.json({ options: result.options, ceremonyToken: result.ceremonyToken });
}
