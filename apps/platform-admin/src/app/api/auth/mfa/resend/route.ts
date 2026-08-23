import { NextResponse } from "next/server";
import { cookies } from "next/headers";

const MFA_CHALLENGE_COOKIE = "aivo_platform_mfa_challenge";

/**
 * Re-issue the MFA challenge for an in-flight sign-in. Requires the partial
 * session (the short-lived challenge cookie set by /api/auth/login); without it
 * there is nothing to resend and the operator must start over. Forwards to
 * identity-svc's resend endpoint with the existing `mfaToken`.
 */
export async function POST() {
  const store = await cookies();
  const challengeToken = store.get(MFA_CHALLENGE_COOKIE)?.value;
  if (!challengeToken) {
    return NextResponse.json({ error: "Challenge expired. Sign in again." }, { status: 440 });
  }

  const url = process.env.IDENTITY_SVC_URL;
  if (!url) {
    // No identity-svc wired (local/preview): nothing to resend, but don't error
    // the UX — the existing challenge is still valid until it expires.
    return NextResponse.json({ ok: true, resent: false });
  }

  const internalKey = process.env.INTERNAL_SERVICE_KEY;
  if (!internalKey) {
    // Same posture as no identity-svc: the challenge stays valid; only the
    // resend convenience is unavailable in an unwired environment.
    return NextResponse.json({ ok: true, resent: false });
  }

  try {
    // Red-team round 3: platform challenges resend only through the
    // internal-key-gated control-plane door (the public resend refuses them).
    const res = await fetch(`${url.replace(/\/$/, "")}/api/auth/admin/mfa/resend`, {
      method: "POST",
      headers: { "content-type": "application/json", "x-internal-key": internalKey },
      body: JSON.stringify({ mfaToken: challengeToken }),
      signal: AbortSignal.timeout(10000),
    });
    if (!res.ok) return NextResponse.json({ error: "Could not resend code." }, { status: res.status });
    return NextResponse.json({ ok: true, resent: true });
  } catch {
    return NextResponse.json({ error: "Verification service unreachable." }, { status: 502 });
  }
}
